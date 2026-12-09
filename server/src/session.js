'use strict';
// PedidoFlow — produção — contexto de sessão/tenant (sem dependências).
// Separado de db.js para que o Worker (Cloudflare) possa usá-lo sem
// puxar o driver `pg` para o bundle: o Worker só fala com o Neon
// pelo driver HTTP/WebSocket (@neondatabase/serverless).

/**
 * Executa fn(client) numa transação com o contexto de tenant da sessão.
 * ctx: { restaurantId?: string|null, isSuperAdmin?: boolean, sessionTokenHash?: string }
 * Sem restaurantId e sem super_admin, nada é visível (RLS bloqueia tudo).
 * O pool pode ser um Pool do `pg` ou um Pool do driver do Neon — ambos
 * expõem connect() -> client com query(text, params) -> { rows }.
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

/** Contexto administrativo (setup/criação de tenant): só para operações que
 *  criam o primeiro Super Admin ou um novo tenant; nunca para ler
 *  dados de restaurante. */
const ADMIN_CTX = { restaurantId: '', isSuperAdmin: true, sessionTokenHash: '' };

module.exports = { withSession, ADMIN_CTX };
