-- PedidoFlow — migration 004 (conversa do chatbot WhatsApp).
-- Estado da conversa por cliente (um por restaurante + número), para o
-- fluxo em várias mensagens: cardápio → carrinho → entrega/retirada →
-- endereço → confirmação → pedido. Nenhum token ou segredo aqui: só o
-- estado da conversa (itens já validados contra o cardápio real).
-- Como aplicar: node server/scripts/apply-migrations.cjs
-- (idempotente: pode rodar de novo).

CREATE TABLE IF NOT EXISTS wa_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  whatsapp text NOT NULL,
  estado text NOT NULL DEFAULT 'inicio' CHECK (estado IN ('inicio','montando','modalidade','endereco','confirmacao')),
  carrinho jsonb NOT NULL DEFAULT '[]'::jsonb,
  endereco text,
  tipo text CHECK (tipo IS NULL OR tipo IN ('entrega','retirada')),
  nome_cliente text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, whatsapp)
);
CREATE INDEX IF NOT EXISTS idx_wa_conversations_restaurante ON wa_conversations(restaurant_id);

ALTER TABLE wa_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_conversations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON wa_conversations;
CREATE POLICY tenant_isolation ON wa_conversations
  USING (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true' OR restaurant_id::text = current_setting('app.restaurant_id', true));
