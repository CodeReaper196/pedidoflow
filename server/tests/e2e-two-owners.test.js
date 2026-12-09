'use strict';
// PedidoFlow — produção — teste de ponta a ponta com dois donos.
// Sobe a API de verdade (HTTP) contra o PostgreSQL local e executa
// via HTTP o fluxo completo: setup do Super Admin, registro e login
// de dois donos em restaurantes diferentes, pedidos, isolamento
// entre tenants (leituras e escritas), PIX bloqueando o preparo,
// aprovação liberando, ciclo até concluído e logout revogando.
//
// E2E REAL: exige PostgreSQL real — o emulador pg-mem não executa
// RLS, então o teste falha explicitamente se o banco real não
// estiver disponível (nada de passar em silêncio no emulador).

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer, stopTestServer, cleanDatabase, applyMigrations,
  req, registerOwner, login, seedMenu, sessionTokenFrom,
} = require('./helpers');

let ctx;
let admin;
let A; let B; let menuA; let menuB; let pedidoA; let pedidoB;

test.before(async () => {
  ctx = await startTestServer();
  console.log(`[e2e-dois-donos] banco dos testes: ${ctx.mode} — ${ctx.version}`);
  assert.equal(
    ctx.mode, 'postgres-real',
    'o e2e exige PostgreSQL real (o emulador pg-mem não executa RLS); ' +
    'instale o PostgreSQL 16 local e crie o banco de teste (ver server/README.md)',
  );
  const chk = await ctx.pool.query(`SELECT to_regclass('public.users') AS t`);
  if (!chk.rows[0].t) await applyMigrations(ctx.pool);
  await cleanDatabase(ctx.pool);
});
test.after(async () => { await stopTestServer(ctx); });

async function avancarAte(token, pedidoId, alvo) {
  for (;;) {
    const atual = await req(ctx.baseUrl, 'GET', `/api/orders/${pedidoId}`, { token });
    assert.equal(atual.status, 200, JSON.stringify(atual.body));
    if (atual.body.pedido.status === alvo) return atual.body.pedido;
    const av = await req(ctx.baseUrl, 'POST', `/api/orders/${pedidoId}/advance`, { token, body: {} });
    assert.equal(av.status, 200, `avanço para ${alvo} falhou: ${JSON.stringify(av.body)}`);
  }
}

test('setup do Super Admin funciona uma vez e depois é bloqueado', async () => {
  const r1 = await req(ctx.baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Admin Plataforma', email: 'admin@pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  assert.equal(r1.body.usuario.papel, 'super_admin');
  admin = { token: sessionTokenFrom(r1), usuario: r1.body.usuario };
  assert.ok(admin.token, 'o setup autentica via cookie de sessão');

  const r2 = await req(ctx.baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Outro Admin', email: 'admin2@pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(r2.status, 403, 'o segundo setup deve ser bloqueado');
});

test('dois donos se registram e fazem login, cada um no seu restaurante', async () => {
  A = await registerOwner(ctx.baseUrl, 'e2e-a');
  B = await registerOwner(ctx.baseUrl, 'e2e-b');
  assert.notEqual(A.restaurante.id, B.restaurante.id, 'cada dono tem seu próprio tenant');
  assert.equal(A.restaurante.nome, 'Restaurante e2e-a');
  assert.equal(B.restaurante.nome, 'Restaurante e2e-b');

  const loginA = await login(ctx.baseUrl, A.email, 'SenhaForte123');
  const loginB = await login(ctx.baseUrl, B.email, 'SenhaForte123');
  A.token = loginA.token;
  B.token = loginB.token;

  const meA = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: A.token });
  const meB = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: B.token });
  assert.equal(meA.body.restaurante.id, A.restaurante.id);
  assert.equal(meB.body.restaurante.id, B.restaurante.id);
  assert.notEqual(meA.body.restaurante.id, meB.body.restaurante.id);

  menuA = await seedMenu(ctx.baseUrl, A.token);
  menuB = await seedMenu(ctx.baseUrl, B.token);
  assert.notEqual(menuA.pizza.id, menuB.pizza.id, 'os cardápios são registros distintos por tenant');
});

test('cada dono cria seu pedido, com total calculado no servidor', async () => {
  const rA = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: A.token,
    body: {
      tipo: 'entrega', metodo_pagamento: 'pix', nome_cliente: 'Maria A',
      endereco_entrega: 'Rua A, 10',
      customer: { nome: 'Maria A', whatsapp: '5511998880001', endereco: 'Rua A, 10' },
      itens: [
        { produtoId: menuA.pizza.id, tamanho: 'grande', sabor: 'calabresa', quantidade: 1 },
        { produtoId: menuA.coca.id, quantidade: 1 },
      ],
    },
  });
  assert.equal(rA.status, 201, JSON.stringify(rA.body));
  pedidoA = rA.body.pedido;
  // Pizza grande R$ 45,00 + Coca promocional R$ 13,99 + taxa R$ 0,00 = R$ 58,99.
  assert.equal(pedidoA.total_centavos, 5899);
  assert.equal(pedidoA.status, 'novo');
  assert.equal(pedidoA.status_pagamento, 'pendente');

  const rB = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: B.token,
    body: {
      tipo: 'entrega', metodo_pagamento: 'dinheiro', nome_cliente: 'João B',
      endereco_entrega: 'Rua B, 20', troco_para_centavos: 10000,
      customer: { nome: 'João B', whatsapp: '5511998880002', endereco: 'Rua B, 20' },
      itens: [{ produtoId: menuB.pizza.id, tamanho: 'grande', sabor: 'calabresa', quantidade: 1 }],
    },
  });
  assert.equal(rB.status, 201, JSON.stringify(rB.body));
  pedidoB = rB.body.pedido;
  assert.equal(pedidoB.total_centavos, 4500);
  assert.equal(pedidoB.numero, 1, 'a numeração de pedidos é por restaurante');
});

test('isolamento: o dono A não lê nada do dono B (e vice-versa)', async () => {
  const getPedidoB = await req(ctx.baseUrl, 'GET', `/api/orders/${pedidoB.id}`, { token: A.token });
  assert.equal(getPedidoB.status, 404, 'pedido do outro tenant não pode ser lido');

  const getRestB = await req(ctx.baseUrl, 'GET', `/api/restaurants/${B.restaurante.id}`, { token: A.token });
  assert.equal(getRestB.status, 404, 'restaurante do outro tenant não pode ser lido');

  const getPedidoA = await req(ctx.baseUrl, 'GET', `/api/orders/${pedidoA.id}`, { token: B.token });
  assert.equal(getPedidoA.status, 404, 'isolamento é simétrico');

  const prodsA = await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: A.token });
  assert.equal(prodsA.status, 200);
  assert.equal(prodsA.body.produtos.length, 2, 'o dono A vê só os 2 produtos dele');
  assert.deepEqual(
    prodsA.body.produtos.map((p) => p.id).sort(),
    [menuA.pizza.id, menuA.coca.id].sort(),
  );

  const clientesA = await req(ctx.baseUrl, 'GET', '/api/customers', { token: A.token });
  assert.equal(clientesA.body.clientes.length, 1, 'o dono A vê só o cliente dele');
  assert.equal(clientesA.body.clientes[0].whatsapp, '5511998880001');

  const pagA = await req(ctx.baseUrl, 'GET', '/api/payments', { token: A.token });
  assert.equal(pagA.body.pagamentos.length, 1, 'o dono A vê só o pagamento dele');
  assert.equal(pagA.body.pagamentos[0].valor_centavos, 5899);

  const dashA = await req(ctx.baseUrl, 'GET', '/api/dashboard', { token: A.token });
  assert.equal(dashA.body.pedidos_hoje, 1);
  assert.equal(dashA.body.vendas_hoje_centavos, 5899, 'o dashboard não soma o pedido do outro tenant');

  const kdsA = await req(ctx.baseUrl, 'GET', '/api/kitchen', { token: A.token });
  assert.equal(kdsA.body.colunas.novo.length, 1);
  assert.equal(kdsA.body.colunas.novo[0].id, pedidoA.id);
});

test('isolamento: o dono A não escreve nada no tenant do dono B', async () => {
  const pagB = await req(ctx.baseUrl, 'GET', '/api/payments', { token: B.token });
  const pagamentoB = pagB.body.pagamentos[0];

  const casos = [
    ['avançar pedido', await req(ctx.baseUrl, 'POST', `/api/orders/${pedidoB.id}/advance`, { token: A.token, body: {} })],
    ['cancelar pedido', await req(ctx.baseUrl, 'POST', `/api/orders/${pedidoB.id}/cancel`, { token: A.token, body: { motivo: 'tentativa indevida' } })],
    ['editar restaurante', await req(ctx.baseUrl, 'PATCH', `/api/restaurants/${B.restaurante.id}`, { token: A.token, body: { nome: 'Hackeado' } })],
    ['editar produto', await req(ctx.baseUrl, 'PATCH', `/api/menu/products/${menuB.pizza.id}`, { token: A.token, body: { nome: 'Hackeado' } })],
    ['aprovar pagamento', await req(ctx.baseUrl, 'POST', `/api/payments/${pagamentoB.id}/approve`, { token: A.token, body: {} })],
    ['excluir produto', await req(ctx.baseUrl, 'DELETE', `/api/menu/products/${menuB.pizza.id}`, { token: A.token })],
  ];
  for (const [nome, r] of casos) {
    assert.equal(r.status, 404, `${nome}: esperado 404 (não revela existência), veio ${r.status}: ${JSON.stringify(r.body)}`);
  }

  // Nada mudou no tenant B.
  const depois = await req(ctx.baseUrl, 'GET', `/api/orders/${pedidoB.id}`, { token: B.token });
  assert.equal(depois.status, 200);
  assert.equal(depois.body.pedido.status, 'novo');
  const pizzaB = (await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: B.token })).body.produtos
    .find((p) => p.id === menuB.pizza.id);
  assert.equal(pizzaB.nome, 'Pizza de Calabresa');
});

test('PIX pendente bloqueia o preparo; aprovação manual libera o ciclo', async () => {
  const bloqueado = await req(ctx.baseUrl, 'POST', `/api/orders/${pedidoA.id}/advance`, { token: A.token, body: {} });
  // Primeiro avanço é novo -> confirmado (não exige pagamento); o
  // bloqueio aparece no avanço confirmado -> preparando.
  assert.equal(bloqueado.status, 200, JSON.stringify(bloqueado.body));
  assert.equal(bloqueado.body.pedido.status, 'confirmado');

  const paraPreparo = await req(ctx.baseUrl, 'POST', `/api/orders/${pedidoA.id}/advance`, { token: A.token, body: {} });
  assert.equal(paraPreparo.status, 409, 'PIX pendente deve bloquear o preparo');
  assert.equal(paraPreparo.body.codigo, 'pagamento_pendente');

  const pagA = await req(ctx.baseUrl, 'GET', '/api/payments', { token: A.token });
  const pagamentoA = pagA.body.pagamentos.find((p) => p.order_id === pedidoA.id);
  assert.ok(pagamentoA, 'o pedido PIX tem um pagamento pendente');
  assert.equal(pagamentoA.status, 'pendente');

  const aprovar = await req(ctx.baseUrl, 'POST', `/api/payments/${pagamentoA.id}/approve`, { token: A.token, body: {} });
  assert.equal(aprovar.status, 200, JSON.stringify(aprovar.body));
  assert.equal(aprovar.body.pagamento.status, 'aprovado_manualmente');

  const final = await avancarAte(A.token, pedidoA.id, 'concluido');
  assert.equal(final.status, 'concluido');
  assert.equal(final.status_pagamento, 'aprovado_manualmente');
});

test('o pedido em dinheiro do dono B completa o ciclo', async () => {
  const final = await avancarAte(B.token, pedidoB.id, 'concluido');
  assert.equal(final.status, 'concluido');
  assert.equal(final.total_centavos, 4500);
});

test('Super Admin vê os dois restaurantes e gerencia o ciclo de vida de um terceiro', async () => {
  const lista = await req(ctx.baseUrl, 'GET', '/api/restaurants', { token: admin.token });
  assert.equal(lista.status, 200);
  const ids = lista.body.restaurantes.map((r) => r.id);
  assert.ok(ids.includes(A.restaurante.id) && ids.includes(B.restaurante.id));

  const criado = await req(ctx.baseUrl, 'POST', '/api/restaurants', {
    token: admin.token,
    body: {
      nome: 'Restaurante E2E C', cnpj: '98765432000110', telefone: '11988887777',
      owner: { nome: 'Dona C', email: 'e2e-c@teste.pedidoflow.local', senha: 'SenhaForte123' },
    },
  });
  assert.equal(criado.status, 201, JSON.stringify(criado.body));
  const restC = criado.body.restaurante;

  const desat = await req(ctx.baseUrl, 'POST', `/api/restaurants/${restC.id}/deactivate`, { token: admin.token, body: {} });
  assert.equal(desat.status, 200);
  assert.equal(desat.body.restaurante.ativo, false);

  const loginBloqueado = await req(ctx.baseUrl, 'POST', '/api/auth/login', {
    body: { email: 'e2e-c@teste.pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(loginBloqueado.status, 401, 'dono de restaurante desativado não entra');

  const reat = await req(ctx.baseUrl, 'POST', `/api/restaurants/${restC.id}/activate`, { token: admin.token, body: {} });
  assert.equal(reat.status, 200);
  const loginOk = await login(ctx.baseUrl, 'e2e-c@teste.pedidoflow.local', 'SenhaForte123');
  assert.ok(loginOk.token);

  const del = await req(ctx.baseUrl, 'DELETE', `/api/restaurants/${restC.id}`, {
    token: admin.token, body: { confirmacao: 'Restaurante E2E C' },
  });
  assert.equal(del.status, 200, JSON.stringify(del.body));
  const loginDepois = await req(ctx.baseUrl, 'POST', '/api/auth/login', {
    body: { email: 'e2e-c@teste.pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(loginDepois.status, 401, 'dono do restaurante excluído não entra mais');

  const listaDepois = await req(ctx.baseUrl, 'GET', '/api/restaurants', { token: admin.token });
  assert.ok(!listaDepois.body.restaurantes.map((r) => r.id).includes(restC.id));
  assert.ok(listaDepois.body.restaurantes.map((r) => r.id).includes(A.restaurante.id), 'a exclusão não tocou nos demais tenants');
});

test('logout revoga a sessão do dono A', async () => {
  const out = await req(ctx.baseUrl, 'POST', '/api/auth/logout', { token: A.token });
  assert.equal(out.status, 200);
  const me = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: A.token });
  assert.equal(me.status, 401, 'token revogado não pode mais ser usado');
  const lista = await req(ctx.baseUrl, 'GET', '/api/orders', { token: A.token });
  assert.equal(lista.status, 401);

  // O dono B não foi afetado pelo logout do A.
  const meB = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: B.token });
  assert.equal(meB.status, 200);
});
