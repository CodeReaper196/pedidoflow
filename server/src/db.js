'use strict';
// PedidoFlow — produção — acesso ao PostgreSQL.
// Um pool por processo (DATABASE_URL). Cada requisição autenticada roda
// numa transação com SET LOCAL do tenant, para que o RLS do banco
// (db/migrations/001_init.sql e 002_auth.sql) filtre tudo no servidor.

const { Pool } = require('pg');

function createPool(databaseUrl) {
  if (!databaseUrl) throw new Error('DATABASE_URL não configurada');
  return new Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30000 });
}

/**
 * Executa fn(client) numa transação com o contexto de tenant da sessão.
 * ctx: { restaurantId?: string|null, isSuperAdmin?: boolean, sessionTokenHash?: string }
 * Sem restaurantId e sem super_admin, nada é visível (RLS bloqueia tudo).
 */
async function withSession(pool, ctx, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', ['app.restaurant_id', ctx.restaurantId || '']);
    await client.query('SELECT set_config($1, $2, true)', ['app.is_super_admin', ctx.isSuperAdmin ? 'true' : 'false']);
    await client.query('SELECT set_config($1, $2, true)', ['app.session_token_hash', ctx.sessionTokenHash || '']);
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Contexto administrativo (setup/registro): só para operações que
 *  criam o primeiro Super Admin ou um novo tenant; nunca para ler
 *  dados de restaurante. */
const ADMIN_CTX = { restaurantId: '', isSuperAdmin: true, sessionTokenHash: '' };

module.exports = { createPool, withSession, ADMIN_CTX };
