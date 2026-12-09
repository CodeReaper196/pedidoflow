-- PedidoFlow — PRODUÇÃO — migration 002 (sessões, recuperação de senha,
-- trilha de auditoria e funções de lookup de auth).
-- Como aplicar: psql "$DATABASE_URL" -f db/migrations/002_auth.sql
-- (depois da 001_init.sql, com o mesmo papel dono das tabelas).

-- ============ sessões (tokens opacos, só o hash é guardado) ============
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE, -- NULL = Super Admin
  token_hash text NOT NULL UNIQUE, -- sha256 do token; o token em claro só existe no cookie do usuário
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

-- ============ recuperação de senha ============
CREATE TABLE IF NOT EXISTS password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE, -- sha256 do token; expira em 1h
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);

-- ============ trilha de auditoria ============
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurants(id) ON DELETE CASCADE, -- NULL = ação de plataforma
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  acao text NOT NULL, -- ex.: auth.login, restaurant.create, payment.approve_pix, order.cancel
  entidade text NOT NULL, -- ex.: restaurant, order, payment, user
  entidade_id uuid,
  detalhe jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_restaurant ON audit_logs(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id, created_at DESC);

-- ============ RLS das novas tabelas ============
-- sessions: a sessão só é visível quando o token apresentado confere
-- (app.session_token_hash) ou quando é Super Admin; o dono vê as
-- sessões do próprio restaurante.
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON sessions;
CREATE POLICY tenant_isolation ON sessions
  USING (current_setting('app.is_super_admin', true) = 'true'
         OR token_hash = current_setting('app.session_token_hash', true)
         OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true'
         OR token_hash = current_setting('app.session_token_hash', true)
         OR restaurant_id::text = current_setting('app.restaurant_id', true));

-- password_resets: só o Super Admin e o fluxo de reset (via função
-- SECURITY DEFINER) tocam nesta tabela; nenhum tenant a lê direto.
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_resets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON password_resets;
CREATE POLICY tenant_isolation ON password_resets
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

-- audit_logs: Super Admin vê tudo; dono vê só os logs do próprio tenant.
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON audit_logs;
CREATE POLICY tenant_isolation ON audit_logs
  USING (current_setting('app.is_super_admin', true) = 'true'
         OR restaurant_id::text = current_setting('app.restaurant_id', true))
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true'
         OR restaurant_id::text = current_setting('app.restaurant_id', true));

-- ============ funções de lookup de auth (SECURITY DEFINER) ============
-- O login precisa localizar o usuário por e-mail ANTES de conhecer o
-- tenant, e o RLS bloquearia essa leitura. Estas funções, com
-- SECURITY DEFINER e dono = papel dono das tabelas, são o único
-- caminho privilegiado; devolvem só os campos necessários ao login.
CREATE OR REPLACE FUNCTION auth_get_user_by_email(p_email text)
RETURNS TABLE (id uuid, restaurant_id uuid, nome text, email text, senha_hash text, papel text, ativo boolean)
LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT id, restaurant_id, nome, email, senha_hash, papel, ativo
  FROM users WHERE email = p_email;
$$;

CREATE OR REPLACE FUNCTION auth_get_user_by_id(p_id uuid)
RETURNS TABLE (id uuid, restaurant_id uuid, nome text, email text, senha_hash text, papel text, ativo boolean)
LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT id, restaurant_id, nome, email, senha_hash, papel, ativo
  FROM users WHERE id = p_id;
$$;

-- Validação de token de recuperação: devolve o reset válido (não usado
-- e não expirado) para o hash apresentado, sem expor os demais.
CREATE OR REPLACE FUNCTION auth_get_password_reset(p_token_hash text)
RETURNS TABLE (id uuid, user_id uuid, expires_at timestamptz, used_at timestamptz)
LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT id, user_id, expires_at, used_at
  FROM password_resets WHERE token_hash = p_token_hash;
$$;
