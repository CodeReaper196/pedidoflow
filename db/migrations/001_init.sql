-- PedidoFlow — PRODUÇÃO — migration 001 (schema multi-tenant + RLS).
-- Banco-alvo: PostgreSQL (Supabase/Neon ou Postgres próprio).
-- Esta migration é a versão de produção de migrations/001_init.sql
-- (que permanece como histórico). Diferenças: papéis em inglês
-- (super_admin | owner | manager | kitchen), políticas RLS que
-- reconhecem o Super Admin, FORCE ROW LEVEL SECURITY, endereço do
-- restaurante e política para a tabela users.
--
-- Modelo de sessão da aplicação (uma conexão = um usuário autenticado):
--   SET LOCAL app.restaurant_id = '<uuid do restaurante>'  (tenant)
--   SET LOCAL app.is_super_admin = 'true' | 'false'
--   SET LOCAL app.session_token_hash = '<sha256 do token da sessão>'
-- O Super Admin define app.is_super_admin='true' e app.restaurant_id=''.
-- NENHUMA credencial/token é guardada aqui: wa_configs NÃO tem coluna
-- de token (o token permanente da Meta vive em variável de ambiente
-- no servidor, por restaurante, fora do banco).
-- Como aplicar: psql "$DATABASE_URL" -f db/migrations/001_init.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ restaurantes (tenants) ============
CREATE TABLE IF NOT EXISTS restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  slug text NOT NULL UNIQUE,
  cnpj text,
  telefone text,
  email text,
  endereco text,
  logo_url text,
  ativo boolean NOT NULL DEFAULT true,
  plano text NOT NULL DEFAULT 'gratuito',
  taxa_entrega_centavos integer NOT NULL DEFAULT 0 CHECK (taxa_entrega_centavos >= 0),
  pedido_minimo_centavos integer NOT NULL DEFAULT 0 CHECK (pedido_minimo_centavos >= 0),
  tempo_preparo_minutos integer NOT NULL DEFAULT 30,
  aceita_retirada boolean NOT NULL DEFAULT true,
  horario_abertura time,
  horario_fechamento time,
  pix_chave text,
  pix_instrucoes text,
  dinheiro_entra_em_producao boolean NOT NULL DEFAULT true,
  cartao_entra_em_producao boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ usuários e papéis ============
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE, -- NULL = Super Admin
  nome text NOT NULL,
  email text NOT NULL UNIQUE,
  senha_hash text NOT NULL, -- scrypt (Node crypto); NUNCA senha em claro
  papel text NOT NULL CHECK (papel IN ('super_admin','owner','manager','kitchen')),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_restaurant ON users(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============ cardápio ============
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  ativa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_categories_restaurant ON categories(restaurant_id);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  nome text NOT NULL,
  descricao text,
  preco_centavos integer CHECK (preco_centavos >= 0),
  imagem_url text,
  promocao_centavos integer CHECK (promocao_centavos >= 0),
  ativo boolean NOT NULL DEFAULT true,
  permite_meio_a_meio boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_restaurant ON products(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

CREATE TABLE IF NOT EXISTS product_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nome text NOT NULL,
  preco_centavos integer NOT NULL CHECK (preco_centavos >= 0),
  UNIQUE (product_id, nome)
);
CREATE INDEX IF NOT EXISTS idx_sizes_product ON product_sizes(product_id);

CREATE TABLE IF NOT EXISTS product_flavors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nome text NOT NULL,
  UNIQUE (product_id, nome)
);
CREATE INDEX IF NOT EXISTS idx_flavors_product ON product_flavors(product_id);

CREATE TABLE IF NOT EXISTS product_toppings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nome text NOT NULL,
  preco_centavos integer NOT NULL DEFAULT 0 CHECK (preco_centavos >= 0)
);
CREATE INDEX IF NOT EXISTS idx_toppings_product ON product_toppings(product_id);

-- ============ clientes ============
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  nome text,
  whatsapp text NOT NULL,
  endereco text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, whatsapp)
);
CREATE INDEX IF NOT EXISTS idx_customers_restaurant ON customers(restaurant_id);

-- ============ pedidos ============
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  numero integer NOT NULL,
  status text NOT NULL DEFAULT 'novo' CHECK (status IN ('novo','confirmado','preparando','pronto','saiu_para_entrega','concluido','cancelado')),
  tipo text NOT NULL DEFAULT 'entrega' CHECK (tipo IN ('entrega','retirada')),
  nome_cliente text,
  endereco_entrega text,
  observacoes text,
  subtotal_centavos integer NOT NULL DEFAULT 0 CHECK (subtotal_centavos >= 0),
  taxa_entrega_centavos integer NOT NULL DEFAULT 0 CHECK (taxa_entrega_centavos >= 0),
  desconto_centavos integer NOT NULL DEFAULT 0 CHECK (desconto_centavos >= 0),
  total_centavos integer NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
  metodo_pagamento text CHECK (metodo_pagamento IN ('pix','dinheiro','cartao')),
  status_pagamento text NOT NULL DEFAULT 'pendente' CHECK (status_pagamento IN ('pendente','confirmado','aprovado_manualmente','recusado')),
  troco_para_centavos integer,
  motivo_cancelamento text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, numero)
);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON orders(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(restaurant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  nome_produto text NOT NULL,
  tamanho text,
  sabor text,
  sabores text[],
  adicionais jsonb NOT NULL DEFAULT '[]'::jsonb,
  quantidade integer NOT NULL CHECK (quantidade >= 1),
  preco_unitario_centavos integer NOT NULL CHECK (preco_unitario_centavos >= 0),
  subtotal_centavos integer NOT NULL CHECK (subtotal_centavos >= 0),
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- ============ pagamentos (auditoria) ============
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  metodo text NOT NULL CHECK (metodo IN ('pix','dinheiro','cartao')),
  status text NOT NULL CHECK (status IN ('pendente','confirmado','aprovado_manualmente','recusado')),
  valor_centavos integer NOT NULL CHECK (valor_centavos >= 0),
  comprovante_url text, -- comprovante NÃO é prova: só webhook verificado ou aprovação manual confirma
  aprovado_por uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);

CREATE TABLE IF NOT EXISTS payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  evento text NOT NULL,
  detalhe text,
  autor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_events_order ON payment_events(order_id);

-- ============ notificações ao cliente ============
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id uuid REFERENCES orders(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  tipo text NOT NULL,
  canal text NOT NULL DEFAULT 'whatsapp',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','falhou')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_order ON notifications(order_id);

-- ============ configuração WhatsApp (SEM token) ============
CREATE TABLE IF NOT EXISTS wa_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES restaurants(id) ON DELETE CASCADE,
  phone_number_id text,
  waba_id text,
  numero_exibicao text,
  status text NOT NULL DEFAULT 'desconectado' CHECK (status IN ('desconectado','teste','conectado')),
  webhook_verify_token_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Row Level Security ============
-- Políticas por tenant: a sessão da aplicação define
-- app.restaurant_id e app.is_super_admin (SET LOCAL por transação).
-- Super Admin (app.is_super_admin='true') vê todos os tenants;
-- usuário de restaurante vê só o seu restaurant_id.
-- (Instruções literais, uma por tabela, para que o RLS seja
-- verificável no catálogo e no próprio arquivo da migration.)
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON categories;
CREATE POLICY tenant_isolation ON categories
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON products;
CREATE POLICY tenant_isolation ON products
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE product_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sizes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON product_sizes;
CREATE POLICY tenant_isolation ON product_sizes
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE product_flavors ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_flavors FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON product_flavors;
CREATE POLICY tenant_isolation ON product_flavors
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE product_toppings ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_toppings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON product_toppings;
CREATE POLICY tenant_isolation ON product_toppings
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON customers;
CREATE POLICY tenant_isolation ON customers
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON orders;
CREATE POLICY tenant_isolation ON orders
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON order_items;
CREATE POLICY tenant_isolation ON order_items
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON payments;
CREATE POLICY tenant_isolation ON payments
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON payment_events;
CREATE POLICY tenant_isolation ON payment_events
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON notifications;
CREATE POLICY tenant_isolation ON notifications
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
ALTER TABLE wa_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_configs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON wa_configs;
CREATE POLICY tenant_isolation ON wa_configs
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));

-- users: restaurant_id NULL = Super Admin. Um dono vê só os usuários
-- do próprio restaurante; o Super Admin vê todos.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON users;
CREATE POLICY tenant_isolation ON users
  USING (current_setting('app.is_super_admin', true) = 'true'
         OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true'
         OR restaurant_id::text = current_setting('app.restaurant_id', true));

-- restaurants: Super Admin gerencia todos; dono vê só o próprio.
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON restaurants;
CREATE POLICY tenant_isolation ON restaurants
  USING (current_setting('app.is_super_admin', true) = 'true'
         OR id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true'
         OR id::text = current_setting('app.restaurant_id', true));
