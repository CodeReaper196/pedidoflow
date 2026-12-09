'use strict';
// PedidoFlow — produção — cria o papel da aplicação VIA SQL e verifica o RLS.
// Uso:
//   node server/scripts/setup-app-role-sql.cjs --owner-uri-file /tmp/neon-owner-uri.txt --app-uri-file /tmp/neon-app-uri.txt
// Por que via SQL: papéis criados pela API do Neon nascem com
// BYPASSRLS (e o dono não pode revogar: "permission denied to alter
// role"), o que torna o RLS inerte. Um papel criado por SQL nasce
// SEM bypassrls. A senha é gerada aqui (nunca impressa) e a URI do
// papel é escrita no arquivo 0600 indicado; os arquivos NÃO são
// apagados aqui (o chamador apaga após usar a URI como segredo).

const crypto = require('crypto');
const fs = require('fs');
const { neon } = require('@neondatabase/serverless');
const { createPool } = require('../src/db');
const { withSession, ADMIN_CTX } = require('../src/session');

const ROLE = 'pf_app';
const GRANTS = [
  'GRANT USAGE ON SCHEMA public TO pf_app',
  'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO pf_app',
  'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pf_app',
  'GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO pf_app',
  'ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pf_app',
  'ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO pf_app',
  'ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO pf_app',
];

function escapeLiteral(s) {
  return "'" + s.replace(/'/g, "''") + "'";
}

async function tryAppUri(appUri) {
  const pool = createPool(appUri);
  try {
    const r = await pool.query('SELECT 1 AS um');
    return r.rows[0].um === 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

async function main() {
  const args = process.argv.slice(2);
  let ownerFile = null;
  let appFile = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--owner-uri-file') ownerFile = args[++i];
    if (args[i] === '--app-uri-file') appFile = args[++i];
  }
  if (!ownerFile || !appFile) throw new Error('informe --owner-uri-file e --app-uri-file');
  const ownerUri = fs.readFileSync(ownerFile, 'utf8').trim();
  const ownerSql = neon(ownerUri);

  // Remove o papel criado pela API (com BYPASSRLS), se possível.
  let dropped = false;
  try {
    await ownerSql.query('DROP ROLE IF EXISTS pf_app');
    dropped = true;
  } catch (err) {
    dropped = false;
  }

  const password = crypto.randomBytes(32).toString('base64url');
  await ownerSql.query(
    `CREATE ROLE pf_app WITH LOGIN PASSWORD ${escapeLiteral(password)}`,
  );
  for (const stmt of GRANTS) await ownerSql.query(stmt);
  const role = await ownerSql.query(
    "SELECT rolbypassrls FROM pg_roles WHERE rolname = 'pf_app'",
  );
  const bypassrls = role[0] && role[0].rolbypassrls;

  // Monta a URI do papel (pooled primeiro; direto se o pooler não
  // aceitar papel criado por SQL) e testa a conexão.
  const base = new URL(ownerUri);
  const pooled = new URL(ownerUri);
  pooled.username = ROLE;
  pooled.password = password;
  let appUri = pooled.toString();
  let variant = 'pooled';
  let ok = false;
  try {
    ok = await tryAppUri(appUri);
  } catch {
    ok = false;
  }
  if (!ok) {
    const direct = new URL(ownerUri);
    direct.hostname = direct.hostname.replace('-pooler', '');
    direct.username = ROLE;
    direct.password = password;
    appUri = direct.toString();
    variant = 'direct';
    ok = await tryAppUri(appUri);
    if (!ok) throw new Error('o papel da aplicação não conectou nem via pooler nem direto');
  }
  const fd = fs.openSync(appFile, 'w', 0o600);
  try { fs.writeSync(fd, appUri); } finally { fs.closeSync(fd); }

  // Verificação do RLS com o papel da aplicação.
  const created = await withSession(createPool(ownerUri), ADMIN_CTX, async (c) => {
    const r = await c.query(
      "INSERT INTO restaurants (nome, slug) VALUES ('Restaurante Diag App', 'restaurante-diag-app') RETURNING id",
    );
    return r.rows[0].id;
  });
  const appPool = createPool(appUri);
  const counts = {};
  try {
    counts.other_tenant = await withSession(appPool, { restaurantId: '00000000-0000-0000-0000-000000000000', isSuperAdmin: false, sessionTokenHash: '' }, async (c) => {
      const r = await c.query('SELECT count(*)::int AS n FROM restaurants');
      return r.rows[0].n;
    });
    counts.own_tenant = await withSession(appPool, { restaurantId: created, isSuperAdmin: false, sessionTokenHash: '' }, async (c) => {
      const r = await c.query('SELECT count(*)::int AS n FROM restaurants');
      return r.rows[0].n;
    });
    counts.no_ctx = await withSession(appPool, { restaurantId: '', isSuperAdmin: false, sessionTokenHash: '' }, async (c) => {
      const r = await c.query('SELECT count(*)::int AS n FROM restaurants');
      return r.rows[0].n;
    });
    counts.app_write = await withSession(appPool, ADMIN_CTX, async (c) => {
      const r = await c.query(
        "INSERT INTO categories (restaurant_id, nome) VALUES ($1, 'Diag') RETURNING id",
        [created],
      );
      return !!r.rows[0].id;
    });
  } finally {
    await appPool.end().catch(() => {});
  }
  await withSession(createPool(ownerUri), ADMIN_CTX, async (c) => {
    await c.query("DELETE FROM restaurants WHERE slug = 'restaurante-diag-app'");
  });

  const rlsOk = bypassrls === false && counts.other_tenant === 0 && counts.own_tenant === 1 && counts.no_ctx === 0 && counts.app_write === true;
  console.log(JSON.stringify({ role_dropped_first: dropped, app_role_bypassrls: bypassrls, uri_variant: variant, counts, rls_enforced: rlsOk }, null, 2));
  if (!rlsOk) throw new Error('RLS não está filtrando para o papel da aplicação');
}

main().catch((err) => {
  console.error('FALHA:', err.message.slice(0, 500));
  process.exit(1);
});
