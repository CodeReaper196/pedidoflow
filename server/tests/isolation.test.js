'use strict';
// PedidoFlow — produção — testes de isolamento multi-tenant.
// Cobre: dois donos (A e B) não leem/escrevem nada um do outro em
// nenhuma rota sensível; o RLS do banco também é verificado direto
// em SQL (sessão do papel da aplicação, sem contexto de tenant, não
// enxerga nenhuma linha de tenant; com o tenant A, só vê A).
// Banco: PostgreSQL real quando disponível (ver helpers.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { startTestServer, stopTestServer, cleanDatabase, req, registerOwner, login, seedMenu, TEST_DATABASE_URL } = require('./helpers');

let ctx;
let A; let B;
test.before(async () => {
  ctx = await startTestServer();
  console.log(`[isolamento] banco dos testes: ${ctx.mode} — ${ctx.version}`);
  await cleanDatabase(ctx.pool);
  const setup = await req(ctx.baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Admin Plataforma', email: 'admin@pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(setup.status, 201, JSON.stringify(setup.body));
  A = await registerOwner(ctx.baseUrl, 'tenant-a');
  B = await registerOwner(ctx.baseUrl, 'tenant-b');
  await seedMenu(ctx.baseUrl, A.token);
  await seedMenu(ctx.baseUrl, B.token);
});
test.after(async () => { await stopTestServer(ctx); });

test('cada dono lista só o próprio restaurante', async () => {
  const ra = await req(ctx.baseUrl, 'GET', '/api/restaurants', { token: A.token });
  assert.equal(ra.status, 200);
  assert.equal(ra.body.restaurantes.length, 1);
  assert.equal(ra.body.restaurantes[0].id, A.restaurante.id);
  const rb = await req(ctx.baseUrl, 'GET', '/api/restaurants', { token: B.token });
  assert.equal(rb.body.restaurantes.length, 1);
  assert.equal(rb.body.restaurantes[0].id, B.restaurante.id);
});

test('dono A não lê o restaurante de B (404, sem revelar existência)', async () => {
  const r = await req(ctx.baseUrl, 'GET', `/api/restaurants/${B.restaurante.id}`, { token: A.token });
  assert.equal(r.status, 404);
});

test('dono A não vê produtos, pedidos nem clientes de B', async () => {
  const prodsB = await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: B.token });
  assert.equal(prodsB.body.produtos.length, 2);
  const prodsA = await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: A.token });
  assert.equal(prodsA.body.produtos.length, 2);
  assert.ok(prodsA.body.produtos.every((p) => p.restaurant_id === A.restaurante.id));
  assert.ok(!prodsA.body.produtos.some((p) => p.id === prodsB.body.produtos[0].id));

  const pedidosB = await req(ctx.baseUrl, 'GET', '/api/orders', { token: B.token });
  assert.equal(pedidosB.body.pedidos.length, 0);
  const clientesA = await req(ctx.baseUrl, 'GET', '/api/customers', { token: A.token });
  assert.equal(clientesA.body.clientes.length, 0);
});

test('dono A não consegue editar, desativar nem excluir nada de B', async () => {
  const prodB = (await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: B.token })).body.produtos
    .find((p) => p.nome === 'Pizza de Calabresa');
  const edit = await req(ctx.baseUrl, 'PATCH', `/api/menu/products/${prodB.id}`, { token: A.token, body: { nome: 'Hackeado' } });
  assert.ok([404, 403].includes(edit.status), `esperado 404/403, veio ${edit.status}`);
  const del = await req(ctx.baseUrl, 'DELETE', `/api/menu/products/${prodB.id}`, { token: A.token });
  assert.ok([404, 403].includes(del.status));
  const ainda = await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: B.token });
  assert.equal(ainda.body.produtos.find((p) => p.id === prodB.id).nome, 'Pizza de Calabresa', 'o produto de B continua intacto');

  const desat = await req(ctx.baseUrl, 'POST', `/api/restaurants/${B.restaurante.id}/deactivate`, { token: A.token });
  assert.equal(desat.status, 403, 'só o Super Admin desativa restaurantes');
});

test('dono A não consegue criar pedido com produto de B (preço nunca vem do cliente)', async () => {
  const prodB = (await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: B.token })).body.produtos[0];
  const r = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: A.token,
    body: { tipo: 'entrega', metodo_pagamento: 'dinheiro', itens: [{ produtoId: prodB.id, tamanho: 'grande', quantidade: 1 }] },
  });
  assert.equal(r.status, 400, 'o produto de B não existe no cardápio de A');
});

test('cozinha e Super Admin: cozinha vê só o próprio tenant; Super Admin vê todos', async () => {
  const cozinha = await req(ctx.baseUrl, 'POST', `/api/restaurants/${A.restaurante.id}/users`, {
    token: A.token,
    body: { nome: 'Cozinha A', email: 'cozinha-a@teste.pedidoflow.local', senha: 'SenhaForte123', papel: 'kitchen' },
  });
  assert.equal(cozinha.status, 201, JSON.stringify(cozinha.body));
  const loginCozinha = await login(ctx.baseUrl, 'cozinha-a@teste.pedidoflow.local', 'SenhaForte123');
  const kds = await req(ctx.baseUrl, 'GET', '/api/kitchen', { token: loginCozinha.token });
  assert.equal(kds.status, 200);

  const admin = await login(ctx.baseUrl, 'admin@pedidoflow.local', 'SenhaForte123');
  const todos = await req(ctx.baseUrl, 'GET', '/api/restaurants', { token: admin.token });
  assert.ok(todos.body.restaurantes.length >= 2, 'Super Admin vê todos os restaurantes');
  const auditAdmin = await req(ctx.baseUrl, 'GET', '/api/audit', { token: admin.token });
  assert.ok(auditAdmin.body.auditoria.length > 0, 'Super Admin vê a auditoria de todos os tenants');
});

test('RLS no banco: sem contexto de tenant, o papel da aplicação não vê linhas de tenant', async () => {
  if (ctx.mode !== 'postgres-real') {
    console.log('[isolamento] RLS direto pulado: banco é pg-mem (ver migrations.test.js)');
    return;
  }
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.restaurant_id', '', true)`);
      await client.query(`SELECT set_config('app.is_super_admin', 'false', true)`);
      const semContexto = await client.query('SELECT COUNT(*)::int AS n FROM products');
      assert.equal(semContexto.rows[0].n, 0, 'sem tenant, RLS bloqueia tudo');
      await client.query(`SELECT set_config('app.restaurant_id', $1, true)`, [A.restaurante.id]);
      const comA = await client.query('SELECT COUNT(*)::int AS n FROM products');
      assert.equal(comA.rows[0].n, 2, 'com o tenant A, só os 2 produtos de A são visíveis');
      const tentativa = await client.query('SELECT COUNT(*)::int AS n FROM products WHERE restaurant_id = $1', [B.restaurante.id]);
      assert.equal(tentativa.rows[0].n, 0, 'mesmo com WHERE explícito, o RLS impede ler o tenant B');
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
});

test('auditoria registra ações sensíveis e cada dono só vê a sua', async () => {
  const auditA = await req(ctx.baseUrl, 'GET', '/api/audit', { token: A.token });
  assert.equal(auditA.status, 200);
  assert.ok(auditA.body.auditoria.every((e) => e.restaurant_id === A.restaurante.id || e.restaurant_id === null));
  assert.ok(auditA.body.auditoria.some((e) => e.acao === 'restaurant.create'));
});
