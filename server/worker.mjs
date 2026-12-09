// PedidoFlow — produção — entrada fetch do Cloudflare Worker (ES Module).
// Reutiliza createFetchHandler (server/src/app.js) com as mesmas
// rotas e regras do servidor Node. O pool do Neon é criado por
// requisição e fechado ao final (o driver do Neon exige uso e
// fechamento dentro do handler em ambientes edge). O Worker não
// importa server/src/db.js (que carrega o `pg`, sem suporte no
// Workers) — usa o pool do Neon direto (server/src/db-neon.js).
// DATABASE_URL vem como segredo do Worker (nunca no código).

import { createFetchHandler } from './src/app.js';
import { createNeonPool } from './src/db-neon.js';

export default {
  async fetch(request, env, ctx) {
    if (!env.DATABASE_URL) {
      return new Response(
        JSON.stringify({ erro: 'DATABASE_URL não configurada no Worker', codigo: 'configuracao' }),
        { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }
    const pool = createNeonPool(env.DATABASE_URL);
    try {
      const handle = createFetchHandler(pool, {
        waAppSecret: env.WA_APP_SECRET || '',
        waVerifyToken: env.WA_VERIFY_TOKEN || '',
        waAccessToken: env.WA_ACCESS_TOKEN || '',
        metaAppId: env.META_APP_ID || '',
        metaAppSecret: env.META_APP_SECRET || '',
        waTokenKey: env.WHATSAPP_TOKEN_KEY || '',
        cookieSecure: true,
        allowedOrigins: ['https://pedidoflow-web.pages.dev'],
      });
      return await handle(request);
    } finally {
      await pool.end().catch(() => {});
    }
  },
};
