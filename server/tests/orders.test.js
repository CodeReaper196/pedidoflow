'use strict';
// PedidoFlow — produção — testes de pedidos e pagamentos.
// Cobre: cardápio, criação de pedido com total calculado no servidor
// (preço enviado pelo cliente é ignorado), PIX pendente bloqueando a
// produção, aprovação manual liberando, ciclo completo do pedido,
// cancelamento com motivo e KPIs do dashboard.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { startTestServer, stopTestServer, cleanDatabase, req, registerOwner, seedMenu } = require('./helpers');

let ctx;
let D; let menu;
test.before(async () => {
  ctx = await startTestServer();
  console.log(`[pedidos] banco dos testes: ${ctx.mode} — ${ctx.version}`);
  await cleanDatabase(ctx.pool);
  D = await registerOwner(ctx.baseUrl, 'pedidos');
  menu = await seedMenu(ctx.baseUrl, D.token);
});
test.after(async () => { await stopTestServer(ctx); });

function novoPedido(overrides = {}) {
  return {
    tipo: 'entrega',
    metodo_pagamento: 'pix',
    nome_cliente: 'Maria Teste',
    endereco_entrega: 'Rua das Flores, 100',
    customer: { nome: 'Maria Teste', whatsapp: '5511998887777', endereco: 'Rua das Flores, 100' },
    itens: [{ produtoId: menu.pizza.id, tamanho: 'grande', sabor: 'calabresa', quantidade: 1 }],
    ...overrides,
  };
}

test('pedido PIX é criado com total calculado no servidor (preço do cliente é ignorado)', async () => {
  const r = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: D.token,
    body: novoPedido({ itens: [{ produtoId: menu.pizza.id, tamanho: 'grande', sabor: 'calabresa', quantidade: 1, preco_unitario_centavos: 1 }] }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const p = r.body.pedido;
  assert.equal(p.numero, 1);
  // Pizza grande R$ 45,00 + taxa R$ 0,00 (taxa do restaurante novo = 0) = R$ 45,00.
  assert.equal(p.total_centavos, 4500, 'o total vem do cardápio, não do cliente');
  assert.equal(p.itens[0].preco_unitario_centavos, 4500);
  assert.equal(p.status, 'novo');
  assert.equal(p.status_pagamento, 'pendente');
});

test('pedido com vários itens, adicional e refrigerante soma corretamente', async () => {
  const coca = (await req(ctx.baseUrl, 'GET', '/api/menu/products', { token: D.token })).body.produtos
    .find((x) => x.nome === 'Coca-Cola 2L');
  const r = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: D.token,
    body: novoPedido({
      metodo_pagamento: 'dinheiro', troco_para_centavos: 10000,
      itens: [
        { produtoId: menu.pizza.id, tamanho: 'grande', sabor: 'calabresa', quantidade: 1, adicionais: [{ id: menu.pizza.adicionais[0].id }] },
        { produtoId: coca.id, quantidade: 2 },
      ],
    }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  // (4500 + 800) + 2×1399 (promocional) = 8098.
  assert.equal(r.body.pedido.total_centavos, 8098);
  assert.equal(r.body.pedido.troco_para_centavos, 10000);
});

test('pedido com produto inativo, tamanho ou sabor inválido é rejeitado', async () => {
  const r1 = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: D.token, body: novoPedido({ itens: [{ produtoId: menu.pizza.id, tamanho: 'gigante', quantidade: 1 }] }),
  });
  assert.equal(r1.status, 400);
  const r2 = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: D.token, body: novoPedido({ itens: [{ produtoId: menu.pizza.id, tamanho: 'grande', sabor: 'frango', quantidade: 1 }] }),
  });
  assert.equal(r2.status, 400);
  const r3 = await req(ctx.baseUrl, 'POST', '/api/orders', {
    token: D.token, body: novoPedido({ itens: [{ produtoId: crypto.randomUUID(), tamanho: 'grande', quantidade: 1 }] }),
  });
  assert.equal(r3.status, 400);
});

test('PIX pendente bloqueia o preparo; aprovação manual libera; ciclo completo até concluído', async () => {
  const criado = await req(ctx.baseUrl, 'POST', '/api/orders', { token: D.token, body: novoPedido() });
  assert.equal(criado.status, 201);
  const pedido = criado.body.pedido;

  const conf = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/advance`, { token: D.token, body: {} });
  assert.equal(conf.status, 200, 'novo → confirmado não exige pagamento');
  assert.equal(conf.body.pedido.status, 'confirmado');

  const bloqueado = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/advance`, { token: D.token, body: {} });
  assert.equal(bloqueado.status, 409, 'PIX pendente não pode entrar em preparo');
  assert.match(bloqueado.body.erro, /PIX pendente/);

  const pagamentos = await req(ctx.baseUrl, 'GET', '/api/payments?status=pendente', { token: D.token });
  const pagamento = pagamentos.body.pagamentos.find((p) => p.order_id === pedido.id);
  assert.ok(pagamento, 'existe um pagamento PIX pendente');
  assert.equal(pagamento.status, 'pendente', 'comprovante nenhum foi considerado prova: só aprovação manual confirma');

  const aprova = await req(ctx.baseUrl, 'POST', `/api/payments/${pagamento.id}/approve`, { token: D.token });
  assert.equal(aprova.status, 200);
  assert.equal(aprova.body.pagamento.status, 'aprovado_manualmente');

  for (const esperado of ['preparando', 'pronto', 'saiu_para_entrega', 'concluido']) {
    const av = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/advance`, { token: D.token, body: {} });
    assert.equal(av.status, 200, JSON.stringify(av.body));
    assert.equal(av.body.pedido.status, esperado);
  }
  const fim = await req(ctx.baseUrl, 'GET', `/api/orders/${pedido.id}`, { token: D.token });
  assert.equal(fim.body.pedido.status_pagamento, 'aprovado_manualmente');
});

test('dinheiro e cartão entram em produção sem aprovação prévia', async () => {
  const r = await req(ctx.baseUrl, 'POST', '/api/orders', { token: D.token, body: novoPedido({ metodo_pagamento: 'dinheiro' }) });
  const pedido = r.body.pedido;
  await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/advance`, { token: D.token, body: {} });
  const prep = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/advance`, { token: D.token, body: {} });
  assert.equal(prep.status, 200);
  assert.equal(prep.body.pedido.status, 'preparando');
});

test('cancelamento exige motivo e é auditado', async () => {
  const criado = await req(ctx.baseUrl, 'POST', '/api/orders', { token: D.token, body: novoPedido({ metodo_pagamento: 'cartao' }) });
  const pedido = criado.body.pedido;
  const semMotivo = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/cancel`, { token: D.token, body: {} });
  assert.equal(semMotivo.status, 400);
  const canc = await req(ctx.baseUrl, 'POST', `/api/orders/${pedido.id}/cancel`, { token: D.token, body: { motivo: 'cliente desistiu' } });
  assert.equal(canc.status, 200);
  assert.equal(canc.body.pedido.status, 'cancelado');
  assert.equal(canc.body.pedido.motivo_cancelamento, 'cliente desistiu');
  const audit = await req(ctx.baseUrl, 'GET', '/api/audit?entidade=order', { token: D.token });
  assert.ok(audit.body.auditoria.some((e) => e.acao === 'order.cancel'));
});

test('dashboard mostra KPIs coerentes e cozinha (KDS) agrupa por status', async () => {
  const dash = await req(ctx.baseUrl, 'GET', '/api/dashboard', { token: D.token });
  assert.equal(dash.status, 200);
  assert.ok(dash.body.pedidos_hoje >= 4, `pedidos_hoje=${dash.body.pedidos_hoje}`);
  assert.ok(dash.body.vendas_hoje_centavos > 0);
  assert.ok(dash.body.ticket_medio_centavos > 0);
  const kds = await req(ctx.baseUrl, 'GET', '/api/kitchen', { token: D.token });
  assert.equal(kds.status, 200);
  assert.ok(Array.isArray(kds.body.colunas.novo) && Array.isArray(kds.body.colunas.preparando));
  const totalKds = Object.values(kds.body.colunas).reduce((s, c) => s + c.length, 0);
  assert.ok(totalKds >= 1, 'há pedidos em produção no KDS');
});

test('clientes: criação, histórico e total comprado', async () => {
  const lista = await req(ctx.baseUrl, 'GET', '/api/customers', { token: D.token });
  assert.equal(lista.status, 200);
  const maria = lista.body.clientes.find((c) => c.whatsapp === '5511998887777');
  assert.ok(maria, 'a cliente do pedido via WhatsApp foi registrada');
  assert.ok(maria.total_pedidos >= 4);
  assert.ok(maria.total_centavos > 0);
});
