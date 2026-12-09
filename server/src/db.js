'use strict';
// PedidoFlow — produção — acesso ao PostgreSQL.
// Um pool por processo (DATABASE_URL).
// - URL local / genérica: `pg` Pool (desenvolvimento e testes).
// - URL do Neon (*.neon.tech): Pool do driver do Neon
//   (@neondatabase/serverless, WebSocket), que funciona através do
//   proxy de egresso (só HTTPS) e no Cloudflare Workers — onde TCP
//   direto na porta 5432 não existe. A interface é a mesma do `pg`
//   (connect() -> client.query(text, params) -> { rows }), então
//   withSession (server/src/session.js) não muda.

function isNeonUrl(databaseUrl) {
  return typeof databaseUrl === 'string' && databaseUrl.includes('neon.tech');
}

function createPool(databaseUrl) {
  if (!databaseUrl) throw new Error('DATABASE_URL não configurada');
  if (isNeonUrl(databaseUrl)) {
    const { createNeonPool } = require('./db-neon');
    return createNeonPool(databaseUrl);
  }
  // O `pg` é carregado só aqui: o Worker (server/worker.js) nunca
  // chama este caminho e nunca carrega o driver TCP no bundle.
  const { Pool } = require('pg');
  return new Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30000 });
}

module.exports = { createPool, isNeonUrl, ...require('./session') };
