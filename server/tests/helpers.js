'use strict';
// PedidoFlow — produção — harness dos testes do servidor.
// Banco dos testes: PostgreSQL REAL quando TEST_DATABASE_URL aponta
// para ele (local ou um branch de teste no Neon, via driver HTTP);
// caso contrário, cai para pg-mem (emulador em memória) e os testes
// de RLS passam a ser apenas estáticos (ver migrations.test.js).
// O modo usado é impresso no início de cada arquivo de teste.
// ATENÇÃO: os testes apagam todos os dados do banco apontado
// (cleanDatabase) — nunca aponte para o branch `production`.

const fs = require('fs');
const path = require('path');
const { createPool, withSession, ADMIN_CTX } = require('../src/db');
const { createServer } = require('../src/app');

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL
  || 'postgres://pedidoflow_app:pedidoflow_test_app_pw@localhost:5432/pedidoflow_test';

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'db', 'migrations');

function readMigration(name) {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
}

/** Aplica as migrations. Em modo pg-mem, remove as partes que o
 *  emulador não suporta (RLS, SECURITY DEFINER, extensões, blocos DO)
 *  — o isolamento passa a ser testado só na camada da aplicação, e o
 *  arquivo migrations.test.js verifica que o SQL real contém o RLS. */
async function applyMigrations(pool, { compat = false } = {}) {
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    let sql = readMigration(file);
    if (compat) {
      sql = sql.split(/;\s*\n/).filter((stmt) => {
        const s = stmt.trim();
        if (!s) return false;
        return !/ROW LEVEL SECURITY|CREATE POLICY|DROP POLICY|SECURITY DEFINER|CREATE OR REPLACE FUNCTION|CREATE EXTENSION|^\s*DO\s+\$\$/im.test(s);
      }).join(';\n');
    }
    await pool.query(sql);
  }
}

async function setupDatabase() {
  const { Pool } = require('pg');
  // URL do Neon (*.neon.tech): o driver HTTP do Neon (createPool já
  // detecta e usa @neondatabase/serverless), porque o TCP direto na
  // 5432 é bloqueado pelo proxy de egresso. URL local: `pg` normal.
  const pool = TEST_DATABASE_URL.includes('neon.tech')
    ? createPool(TEST_DATABASE_URL)
    : new Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await pool.query('SELECT 1');
    const v = await pool.query('SELECT version()');
    return { pool, mode: 'postgres-real', version: v.rows[0].version };
  } catch (err) {
    await pool.end().catch(() => {});
    const { newDb } = require('pg-mem');
    const db = newDb();
    // pg-mem não implementa gen_random_uuid (usado como default dos
    // ids uuid nas migrations); registra a função com o crypto nativo.
    db.public.registerFunction({
      name: 'gen_random_uuid', args: [], returns: 'uuid',
      implementation: () => require('node:crypto').randomUUID(),
    });
    const pgMem = db.adapters.createPg();
    const memPool = new pgMem.Pool();
    await applyMigrations(memPool, { compat: true });
    return { pool: memPool, mode: 'pg-mem', version: 'pg-mem (emulador em memória)' };
  }
}

/** Apaga todos os dados de teste (ordem respeita as FKs). */
async function cleanDatabase(pool) {
  await withSession(pool, ADMIN_CTX, async (client) => {
    for (const t of ['audit_logs', 'payment_events', 'payments', 'notifications', 'order_items', 'orders', 'customers', 'product_toppings', 'product_flavors', 'product_sizes', 'products', 'categories', 'sessions', 'password_resets', 'users', 'wa_configs', 'restaurants']) {
      await client.query(`DELETE FROM ${t}`);
    }
  });
}

async function startTestServer() {
  const { pool, mode, version } = await setupDatabase();
  const server = createServer(pool, {
    waAppSecret: 'segredo-teste-whatsapp',
    waVerifyToken: 'token-verificacao-teste',
    waAccessToken: '',
    metaAppId: 'app-teste',
    metaAppSecret: 'segredo-app-teste',
    waTokenKey: 'chave-teste-whatsapp',
    cookieSecure: false,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { pool, mode, version, server, baseUrl };
}

async function stopTestServer(ctx) {
  await new Promise((resolve) => ctx.server.close(resolve));
  await ctx.pool.end().catch(() => {});
}

/** Cliente HTTP mínimo sobre fetch. */
async function req(baseUrl, method, path, { body, token, cookie, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, body: parsed, headers: res.headers, setCookie };
}

function cookieFrom(res) {
  if (!res.setCookie) return null;
  return res.setCookie.split(';')[0];
}

/** Extrai o token de sessão bruto do cookie Set-Cookie da resposta. */
function sessionTokenFrom(res) {
  const cookie = cookieFrom(res);
  if (!cookie) return null;
  const eq = cookie.indexOf('=');
  return eq >= 0 ? decodeURIComponent(cookie.slice(eq + 1)) : null;
}

/**
 * Cria um dono (restaurante + conta) pelo fluxo do Super Admin e
 * devolve {token, usuario, restaurante}.
 *
 * Não existe auto-registro público: só o Super Admin cria restaurantes
 * e contas de dono (POST /api/restaurants, com o dono no corpo).
 * O Super Admin de teste é criado uma vez por arquivo de teste
 * (setup só funciona uma vez; depois, entra com login).
 */
const ADMIN_TESTE = { email: 'admin@pedidoflow.local', senha: 'SenhaForte123' };
let adminToken = null;
async function ensureAdmin(baseUrl) {
  if (adminToken) return adminToken;
  const setup = await req(baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Admin Plataforma', email: ADMIN_TESTE.email, senha: ADMIN_TESTE.senha },
  });
  if (setup.status === 201) {
    adminToken = setup.body.token || sessionTokenFrom(setup);
    return adminToken;
  }
  const l = await login(baseUrl, ADMIN_TESTE.email, ADMIN_TESTE.senha);
  adminToken = l.token;
  return adminToken;
}
async function registerOwner(baseUrl, tag) {
  const admin = await ensureAdmin(baseUrl);
  const email = `${tag}@teste.pedidoflow.local`;
  const r = await req(baseUrl, 'POST', '/api/restaurants', {
    token: admin,
    body: {
      nome: `Restaurante ${tag}`, cnpj: '12345678000190', telefone: '11999999999', endereco: 'Rua Teste, 1',
      owner: { nome: `Dono ${tag}`, email, senha: 'SenhaForte123' },
    },
  });
  if (r.status !== 201) throw new Error(`criar restaurante ${tag} falhou (${r.status}): ${JSON.stringify(r.body)}`);
  const ownerLogin = await login(baseUrl, email, 'SenhaForte123');
  return { token: ownerLogin.token, usuario: ownerLogin.usuario, restaurante: r.body.restaurante, email };
}

async function login(baseUrl, email, senha) {
  const r = await req(baseUrl, 'POST', '/api/auth/login', { body: { email, senha } });
  if (r.status !== 200) throw new Error(`login ${email} falhou (${r.status}): ${JSON.stringify(r.body)}`);
  return { token: r.body.token, usuario: r.body.usuario };
}

/** Cria categoria + pizza grande de calabresa + coca no cardápio do dono. */
async function seedMenu(baseUrl, token) {
  const cat = await req(baseUrl, 'POST', '/api/menu/categories', { token, body: { nome: 'Pizzas' } });
  if (cat.status !== 201) throw new Error(`categoria falhou: ${JSON.stringify(cat.body)}`);
  const catBeb = await req(baseUrl, 'POST', '/api/menu/categories', { token, body: { nome: 'Bebidas' } });
  const pizza = await req(baseUrl, 'POST', '/api/menu/products', {
    token,
    body: {
      nome: 'Pizza de Calabresa', category_id: cat.body.categoria.id, descricao: 'Calabresa, cebola e azeitona',
      tamanhos: [
        { nome: 'media', preco_centavos: 3500 },
        { nome: 'grande', preco_centavos: 4500 },
      ],
      sabores: ['calabresa', 'mussarela'],
      adicionais: [{ nome: 'borda de catupiry', preco_centavos: 800 }],
      permite_meio_a_meio: true,
    },
  });
  if (pizza.status !== 201) throw new Error(`pizza falhou: ${JSON.stringify(pizza.body)}`);
  const coca = await req(baseUrl, 'POST', '/api/menu/products', {
    token,
    body: { nome: 'Coca-Cola 2L', category_id: catBeb.body.categoria.id, preco_centavos: 1500, promocao_centavos: 1399 },
  });
  if (coca.status !== 201) throw new Error(`coca falhou: ${JSON.stringify(coca.body)}`);
  // Rebusca os produtos para trazer tamanhos/sabores/adicionais com IDs.
  const lista = await req(baseUrl, 'GET', '/api/menu/products', { token });
  if (lista.status !== 200) throw new Error(`lista de produtos falhou: ${JSON.stringify(lista.body)}`);
  const pizzaFull = lista.body.produtos.find((p) => p.nome === 'Pizza de Calabresa');
  const cocaFull = lista.body.produtos.find((p) => p.nome === 'Coca-Cola 2L');
  return { categoria: cat.body.categoria, pizza: pizzaFull, coca: cocaFull };
}

module.exports = {
  TEST_DATABASE_URL, setupDatabase, applyMigrations, cleanDatabase,
  startTestServer, stopTestServer, req, cookieFrom, sessionTokenFrom, registerOwner, login, seedMenu,
};
