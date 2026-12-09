'use strict';
// PedidoFlow — produção — pool do Neon (@neondatabase/serverless).
// Usado quando DATABASE_URL aponta para *.neon.tech, tanto no Node
// (atrás do proxy de egresso, que só permite HTTPS) quanto no
// Cloudflare Workers (sem TCP na porta 5432). O Pool do driver fala
// WebSocket (wss, ou seja, TLS na porta 443) e expõe a mesma
// interface do `pg`: query(text, params) -> { rows },
// connect() -> client com query/BEGIN/COMMIT, release() e end().

const { Pool } = require('@neondatabase/serverless');

function createNeonPool(databaseUrl) {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  pool.isNeon = true;
  // Sem este handler, um erro de cliente ocioso derruba o processo.
  pool.on('error', (err) => {
    console.error('[pedidoflow] erro no pool do Neon:', err && err.message ? err.message : err);
  });
  return pool;
}

module.exports = { createNeonPool };
