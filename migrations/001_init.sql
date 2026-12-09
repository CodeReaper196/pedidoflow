-- PedidoFlow — schema PostgreSQL multi-tenant (MVP).
-- Banco-alvo para produção futura: Supabase Free (Postgres).
-- Regras: toda tabela de dados de um restaurante tem restaurant_id;
-- o isolamento é garantido por Row Level Security (RLS) + índices.
-- NENHUMA credencial/token é guardada aqui: wa_configs NÃO tem coluna
-- de token (o token permanente da Meta vive em variável de ambiente
-- no servidor, por restaurante, fora do banco).
-- Status das migrations: 001_init.sql = este schema (aplicada em
-- ambiente local? NÃO — ainda não há banco provisionado; o SQL está
-- pronto para rodar em Supabase/Neon com `psql -f migrations/001_init.sql`).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ restaurantes (tenants) ============
CREATE TABLE IF NOT EXISTS restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  slug text NOT NULL UNIQUE,
  cnpj text,
  telefone text,
  email text,
  logo_url text,
  ativo boolean NOT NULL DEFAULT true,
  plano text NOT NULL DEFAULT 'gratuito', -- gratuito | pago (futuro; sem cobrança hoje)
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
COMMENT ON TABLE restaurants IS 'Tenants do SaaS: um restaurante por linha. Isolamento por restaurant_id nas demais tabelas.';

-- ============ usuários e papéis ============
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE, -- NULL = Super Admin da plataforma
  nome text NOT NULL,
  email text NOT NULL UNIQUE,
  senha_hash text NOT NULL, -- nunca guardar senha em claro; hash bcrypt/argon2 na aplicação
  papel text NOT NULL CHECK (papel IN ('super_admin','dono','gerente','cozinha')),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_restaurant ON users(restaurant_id);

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
  preco_centavos integer CHECK (preco_centavos >= 0), -- preço base (sem tamanho)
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
  nome text NOT NULL, -- pequena | media | grande
  preco_centavos integer NOT NULL CHECK (preco_centavos >= 0),
  UNIQUE (product_id, nome)
);
CREATE INDEX IF NOT EXISTS idx_sizes_product ON product_sizes(product_id);

CREATE TABLE IF NOT EXISTS product_flavors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nome text NOT NULL, -- calabresa | mussarela | ...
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
  whatsapp text NOT NULL, -- E.164, ex.: 5511999999999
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
  numero integer NOT NULL, -- número sequencial por restaurante (controlado na aplicação)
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
  troco_para_centavos integer, -- dinheiro: valor para o qual precisa de troco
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
  nome_produto text NOT NULL, -- snapshot do nome no momento do pedido
  tamanho text,
  sabor text,
  sabores text[], -- meio a meio: [sabor1, sabor2]
  adicionais jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{nome, preco_centavos}]
  quantidade integer NOT NULL CHECK (quantidade >= 1),
  preco_unitario_centavos integer NOT NULL CHECK (preco_unitario_centavos >= 0),
  subtotal_centavos integer NOT NULL CHECK (subtotal_centavos >= 0),
  observacoes text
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
  evento text NOT NULL, -- criado | confirmado | aprovado_manualmente | recusado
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
  tipo text NOT NULL, -- pedido_recebido | pagamento_confirmado | preparando | pronto | saiu_para_entrega | entregue
  canal text NOT NULL DEFAULT 'whatsapp',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','falhou')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_order ON notifications(order_id);

-- ============ configuração WhatsApp (SEM token) ============
CREATE TABLE IF NOT EXISTS wa_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES restaurants(id) ON DELETE CASCADE,
  phone_number_id text, -- ID do número na Meta (não é segredo)
  waba_id text,
  numero_exibicao text,
  status text NOT NULL DEFAULT 'desconectado' CHECK (status IN ('desconectado','teste','conectado')),
  webhook_verify_token_hash text, -- hash do token de verificação; o valor em claro fica só no ambiente
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE wa_configs IS 'Sem coluna de token: o token permanente da Meta fica em variável de ambiente no servidor, por restaurante.';

-- ============ Row Level Security (isolamento por tenant) ============
-- Ativar RLS em todas as tabelas com restaurant_id. A política de exemplo
-- abaixo usa app.restaurant_id (definido pela aplicação por sessão, ex.:
-- SET LOCAL app.restaurant_id = '<uuid>'). O Super Admin usa uma sessão
-- sem esse valor e passa por política separada na camada de aplicação.
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_flavors ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_toppings ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Política genérica por tabela (exemplo para orders; repetir o padrão nas demais):
-- CREATE POLICY tenant_isolation ON orders
--   USING (restaurant_id::text = current_setting('app.restaurant_id', true))
--   WITH CHECK (restaurant_id::text = current_setting('app.restaurant_id', true));
-- As políticas são criadas pela migration 001_init.sql junto com as tabelas.

-- ============ Políticas RLS (migration 001) ============
-- Padrão: cada sessão da aplicação define SET LOCAL app.restaurant_id.
-- Super Admin: sessões administrativas sem app.restaurant_id são tratadas
-- na camada de aplicação (service role), nunca com bypass no app comum.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categories','products','product_sizes','product_flavors','product_toppings','customers','orders','order_items','payments','payment_events','notifications','wa_configs']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (restaurant_id::text = current_setting(%L, true)) WITH CHECK (restaurant_id::text = current_setting(%L, true))', t, 'app.restaurant_id', 'app.restaurant_id');
  END LOOP;
END $$;
