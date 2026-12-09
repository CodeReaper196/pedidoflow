'use strict';
// PedidoFlow — produção — entrypoint do servidor da API.
// Uso: DATABASE_URL=postgres://... node server/index.js
// Variáveis: ver server/.env.example e server/README.md.

const path = require('path');
const { createPool } = require('./src/db');
const { createServer } = require('./src/app');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('[pedidoflow] DATABASE_URL não configurada. Copie server/.env.example para server/.env e preencha.');
    process.exit(1);
  }
  const pool = createPool(process.env.DATABASE_URL);
  await pool.query('SELECT 1');
  const server = createServer(pool, {
    waAppSecret: process.env.WA_APP_SECRET || '',
    waVerifyToken: process.env.WA_VERIFY_TOKEN || '',
    waAccessToken: process.env.WA_ACCESS_TOKEN || '',
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    // O cliente web de produção (web/) é servido na mesma origem
    // da API, em /, /app.js, /styles.css e /config.js.
    staticDir: path.join(__dirname, '..', 'web'),
  });
  server.listen(PORT, HOST, () => {
    console.log(`[pedidoflow] API + cliente web de produção ouvindo em http://${HOST}:${PORT}`);
  });
}

main().catch((err) => {
  console.error('[pedidoflow] falha ao iniciar:', err.message);
  process.exit(1);
});
