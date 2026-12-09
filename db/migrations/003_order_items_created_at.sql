-- PedidoFlow — PRODUÇÃO — migration 003 (correção).
-- order_items não tinha created_at, mas a API ordena os itens por
-- essa coluna. Bancos criados a partir da 001 revisada já têm a
-- coluna; este ALTER cobre bancos criados com a 001 original.
-- Como aplicar: psql "$DATABASE_URL" -f db/migrations/003_order_items_created_at.sql

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
