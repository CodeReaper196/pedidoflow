// PedidoFlow — testes do parser de WhatsApp e do payload do webhook.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  parsePedido,
  montarMensagemWhatsApp,
  montarTemplateWhatsApp,
  validarAssinaturaWebhook,
  verificarWebhook,
} = require('../src/whatsapp');

const cardapio = {
  restaurantId: 'rest-a',
  produtos: [
    {
      id: 'pizza-calabresa', restaurantId: 'rest-a', nome: 'Pizza de Calabresa', ativo: true,
      precosPorTamanho: { pequena: 3500, media: 4500, grande: 5500 },
      sabores: ['calabresa', 'mussarela', 'pepperoni'],
      adicionais: [],
    },
    {
      id: 'coca', restaurantId: 'rest-a', nome: 'Coca-Cola 350ml', ativo: true, alias: ['coca', 'coca-cola'],
      preco: 600, sabores: [], adicionais: [],
    },
  ],
};

test('parser: "quero uma pizza grande de calabresa e uma coca"', () => {
  const r = parsePedido('quero uma pizza grande de calabresa e uma coca', cardapio);
  assert.equal(r.valido, true);
  assert.deepEqual(r.itens, [
    { produtoId: 'pizza-calabresa', quantidade: 1, tamanho: 'grande', sabor: 'calabresa' },
    { produtoId: 'coca', quantidade: 1 },
  ]);
});

test('parser: quantidade por extenso e por dígito', () => {
  const r = parsePedido('quero duas pizzas medias de mussarela e 2 cocas', cardapio);
  assert.equal(r.valido, true);
  const pizza = r.itens.find((i) => i.produtoId === 'pizza-calabresa');
  assert.equal(pizza.quantidade, 2);
  assert.equal(pizza.tamanho, 'media');
  assert.equal(pizza.sabor, 'mussarela');
});

test('parser: meio a meio — "meio calabresa meio mussarela"', () => {
  const r = parsePedido('quero uma pizza meio calabresa meio mussarela', cardapio);
  assert.equal(r.valido, true);
  const pizza = r.itens[0];
  assert.equal(pizza.meioAMeio, true);
  assert.deepEqual(pizza.sabores, ['calabresa', 'mussarela']);
});

test('parser: frase sem produto do cardápio não inventa pedido', () => {
  const r = parsePedido('quero um sushi e um refrigerante de laranja', cardapio);
  assert.equal(r.valido, false);
  assert.equal(r.itens.length, 0);
  assert.ok(r.naoEntendido.length > 0);
});

test('payload de envio: POST graph.facebook.com/<phone_number_id>/messages, sem token real', () => {
  const p = montarMensagemWhatsApp({
    phoneNumberId: '123456789', para: '5511999999999', texto: 'Olá! Pedido recebido.',
  });
  assert.equal(p.method, 'POST');
  assert.equal(p.url, 'https://graph.facebook.com/v21.0/123456789/messages');
  assert.equal(p.body.messaging_product, 'whatsapp');
  assert.equal(p.body.to, '5511999999999');
  assert.equal(p.body.text.body, 'Olá! Pedido recebido.');
  assert.ok(!JSON.stringify(p).includes('EAAB')); // nenhum token real no payload
  assert.match(p.headers.Authorization, /nunca versionar/);
});

test('payload de template usa nome do template e parâmetros', () => {
  const p = montarTemplateWhatsApp({
    phoneNumberId: '123', para: '5511999999999',
    nomeTemplate: 'pedido_confirmado', parametros: ['#1', 'R$ 66,00'],
  });
  assert.equal(p.body.type, 'template');
  assert.equal(p.body.template.name, 'pedido_confirmado');
  assert.equal(p.body.template.language.code, 'pt_BR');
});

test('validação HMAC do webhook: assinatura correta aceita, errada rejeita', () => {
  const corpo = Buffer.from('{"test":1}');
  const secret = 'segredo-teste';
  const assinatura = `sha256=${crypto.createHmac('sha256', secret).update(corpo).digest('hex')}`;
  assert.equal(validarAssinaturaWebhook({ corpoRaw: corpo, assinatura, appSecret: secret }), true);
  assert.equal(validarAssinaturaWebhook({ corpoRaw: corpo, assinatura: 'sha256=errada', appSecret: secret }), false);
  assert.equal(validarAssinaturaWebhook({ corpoRaw: corpo, assinatura, appSecret: 'outro' }), false);
});

test('verificação do webhook só devolve o challenge com o token certo', () => {
  assert.equal(
    verificarWebhook({ mode: 'subscribe', verifyToken: 'abc', challenge: 'CH', tokenEsperado: 'abc' }),
    'CH',
  );
  assert.equal(
    verificarWebhook({ mode: 'subscribe', verifyToken: 'errado', challenge: 'CH', tokenEsperado: 'abc' }),
    null,
  );
});
