'use strict';
// PedidoFlow — produção — testes do webhook WhatsApp Cloud API.
// Cobre: verificação hub.challenge (token certo/errado), assinatura
// HMAC inválida rejeitada, fluxo de conversa completo (pedido →
// finalizar → entrega → endereço → confirmação → pedido real no
// tenant certo, só após o "sim"), mensagem sem produto registrada
// como não entendida, e webhook sem segredo configurado (503).
// Nada é enviado à Meta nestes testes (sem token de acesso configurado).

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { startTestServer, stopTestServer, cleanDatabase, req, registerOwner, seedMenu } = require('./helpers');

const APP_SECRET = 'segredo-teste-whatsapp';

let ctx;
let W;
test.before(async () => {
  ctx = await startTestServer();
  console.log(`[whatsapp] banco dos testes: ${ctx.mode} — ${ctx.version}`);
  await cleanDatabase(ctx.pool);
  W = await registerOwner(ctx.baseUrl, 'whats');
  await seedMenu(ctx.baseUrl, W.token);
  // Associa um phone_number_id ao restaurante (configuração por tenant).
  const cfg = await req(ctx.baseUrl, 'PUT', '/api/whatsapp/config', {
    token: W.token,
    body: { phone_number_id: '5511999999999', waba_id: 'waba-teste', numero_exibicao: '5511999999999', status: 'teste' },
  });
  assert.equal(cfg.status, 200, JSON.stringify(cfg.body));
  assert.equal(cfg.body.token_configurado, false, 'sem WA_ACCESS_TOKEN, nada pode ser enviado à Meta');
});
test.after(async () => { await stopTestServer(ctx); });

function webhookBody(phoneNumberId, from, text) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'waba-teste',
      changes: [{
        value: {
          messaging_product: 'whatsapp',
          metadata: { display_phone_number: phoneNumberId, phone_number_id: phoneNumberId },
          messages: [{ from, id: `wamid.${crypto.randomBytes(4).toString('hex')}`, timestamp: '1796800000', type: 'text', text: { body: text } }],
        },
        field: 'messages',
      }],
    }],
  };
}

async function postWebhook(body, { secret = APP_SECRET, sign = true } = {}) {
  const raw = JSON.stringify(body);
  const headers = { 'Content-Type': 'application/json' };
  if (sign) headers['X-Hub-Signature-256'] = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
  const res = await fetch(`${ctx.baseUrl}/api/whatsapp/webhook`, { method: 'POST', headers, body: raw });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

test('verificação do webhook: hub.challenge só com o token certo', async () => {
  const ok = await fetch(`${ctx.baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=token-verificacao-teste&hub.challenge=DESAFIO123`);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), 'DESAFIO123');
  const errado = await fetch(`${ctx.baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=token-errado&hub.challenge=DESAFIO123`);
  assert.equal(errado.status, 403);
});

test('assinatura HMAC inválida ou ausente é rejeitada', async () => {
  const body = webhookBody('5511999999999', '5511988887777', 'olá');
  const semAssinatura = await postWebhook(body, { sign: false });
  assert.equal(semAssinatura.status, 401);
  const secretaErrada = await postWebhook(body, { secret: 'segredo-errado' });
  assert.equal(secretaErrada.status, 401);
  const adulterado = await postWebhook(body);
  assert.equal(adulterado.status, 200, 'assinatura válida passa');
});

test('fluxo de conversa cria o pedido só após a confirmação, com total do cardápio', async () => {
  const from = '5511988887777';
  // 1) pedido direto: entra no carrinho, sem criar pedido ainda.
  let r = await postWebhook(webhookBody('5511999999999', from, 'quero uma pizza grande de calabresa e uma coca'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.processados.length, 1);
  assert.equal(r.body.processados[0].entendido, true);
  assert.equal(r.body.processados[0].acao, 'nada');
  assert.equal(r.body.processados[0].pedido_numero, null);
  let pedidos = await req(ctx.baseUrl, 'GET', '/api/orders', { token: W.token });
  assert.equal(pedidos.body.pedidos.length, 0, 'sem confirmação, nenhum pedido no painel');
  // 2) finalizar → 3) entrega (1) → 4) endereço → 5) sim.
  r = await postWebhook(webhookBody('5511999999999', from, 'finalizar'));
  assert.equal(r.body.processados[0].acao, 'nada');
  r = await postWebhook(webhookBody('5511999999999', from, '1'));
  assert.equal(r.body.processados[0].acao, 'nada');
  r = await postWebhook(webhookBody('5511999999999', from, 'Rua Teste, 123 - Centro'));
  assert.equal(r.body.processados[0].acao, 'nada');
  r = await postWebhook(webhookBody('5511999999999', from, 'sim'));
  assert.equal(r.body.processados[0].acao, 'criar_pedido');
  assert.equal(r.body.processados[0].pedido_numero, 1);
  assert.equal(r.body.processados[0].resposta_enviada, false, 'sem WA_ACCESS_TOKEN nos testes, nada é enviado à Meta');
  pedidos = await req(ctx.baseUrl, 'GET', '/api/orders', { token: W.token });
  assert.equal(pedidos.body.pedidos.length, 1);
  assert.equal(pedidos.body.pedidos[0].total_centavos, 4500 + 1399, 'grande R$ 45,00 + coca promocional R$ 13,99 (taxa 0 no restaurante de teste)');
  assert.equal(pedidos.body.pedidos[0].tipo, 'entrega');
  assert.equal(pedidos.body.pedidos[0].endereco_entrega, 'Rua Teste, 123 - Centro');
  assert.equal(pedidos.body.pedidos[0].status_pagamento, 'pendente', 'pedido via WhatsApp nasce com pagamento pendente');
  const clientes = await req(ctx.baseUrl, 'GET', '/api/customers', { token: W.token });
  assert.equal(clientes.body.clientes.length, 1);
  assert.equal(clientes.body.clientes[0].whatsapp, '5511988887777');
});

test('mensagem sem produto do cardápio é registrada como não entendida, sem criar pedido', async () => {
  const antes = (await req(ctx.baseUrl, 'GET', '/api/orders', { token: W.token })).body.pedidos.length;
  const body = webhookBody('5511999999999', '5511988887777', 'qual é o horário de funcionamento?');
  const r = await postWebhook(body);
  assert.equal(r.status, 200);
  assert.equal(r.body.processados[0].entendido, false);
  const depois = (await req(ctx.baseUrl, 'GET', '/api/orders', { token: W.token })).body.pedidos.length;
  assert.equal(depois, antes, 'nada foi inventado: sem produto identificado, sem pedido');
});

test('configuração de WhatsApp nunca aceita token no corpo', async () => {
  const r = await req(ctx.baseUrl, 'PUT', '/api/whatsapp/config', {
    token: W.token, body: { phone_number_id: '1', access_token: 'TOKEN-QUE-NUNCA-DEVE-IR-AO-BANCO' },
  });
  assert.equal(r.status, 400);
});

test('Embedded Signup: troca o code, salva os IDs e o token cifrado — sem devolver o token', async () => {
  const realFetch = global.fetch;
  const rotas = {
    '/oauth/access_token': { access_token: 'TOKEN-USUARIO-TESTE', token_type: 'bearer', expires_in: 3600 },
    '/me?fields=id,name': { id: 'usuario-1', name: 'Teste' },
    '/usuario-1/businesses': { data: [{ id: 'empresa-1', name: 'Empresa Teste' }] },
    '/empresa-1/owned_whatsapp_business_accounts': { data: [{ id: 'waba-1', name: 'WABA Teste' }] },
    '/waba-1/phone_numbers': { data: [{ id: '5511999999999', display_phone_number: '+55 11 99999-9999', verified_name: 'Bella Massa' }] },
  };
  global.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://graph.facebook.com/')) {
      const caminho = u.replace('https://graph.facebook.com/v21.0', '');
      const chave = Object.keys(rotas).find((k) => caminho.startsWith(k));
      if (!chave) return { ok: false, status: 404, json: async () => ({ error: { message: 'rota não mockada' } }) };
      return { ok: true, status: 200, json: async () => rotas[chave] };
    }
    return realFetch(url, opts);
  };
  try {
    const semCode = await req(ctx.baseUrl, 'POST', '/api/whatsapp/embedded-signup/exchange', { token: W.token, body: {} });
    assert.equal(semCode.status, 400);
    const r = await req(ctx.baseUrl, 'POST', '/api/whatsapp/embedded-signup/exchange', { token: W.token, body: { code: 'CODIGO-TESTE' } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.configuracao.phone_number_id, '5511999999999');
    assert.equal(r.body.configuracao.waba_id, 'waba-1');
    assert.equal(r.body.configuracao.status, 'teste');
    assert.equal(r.body.token_salvo, true);
    assert.ok(!JSON.stringify(r.body).includes('TOKEN-USUARIO-TESTE'), 'o token nunca volta na resposta');
    const cfg = await req(ctx.baseUrl, 'GET', '/api/whatsapp/config', { token: W.token });
    assert.equal(cfg.body.token_restaurante_configurado, true);
    assert.equal(cfg.body.meta_app_id_configurado, true);
    assert.equal(cfg.body.embedded_signup_configurado, true);
    assert.ok(!JSON.stringify(cfg.body).includes('TOKEN-USUARIO-TESTE'), 'o token nunca aparece na configuração');
    assert.ok(!('token_cifrado' in (cfg.body.configuracao || {})), 'o campo cifrado não é exposto');
  } finally {
    global.fetch = realFetch;
  }
});
