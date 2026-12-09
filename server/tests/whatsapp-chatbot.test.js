'use strict';
// PedidoFlow — testes do chatbot WhatsApp (fluxo de pedido por conversa).
// Cobre a máquina de estados sem banco: saudação/cardápio, pedido direto,
// finalizar → entrega/retirada → endereço → confirmação → criar_pedido,
// "não" voltando, cancelar, pedido mínimo, mensagem sem produto e o envio
// real (fetch mockado — nada vai para a Meta aqui).

const test = require('node:test');
const assert = require('node:assert/strict');
const { processarMensagem, conversaVazia } = require('../src/chatbot');
const { formatarCardapio, enviarMensagemTexto } = require('../../src/whatsapp');

const MENU = {
  restaurantId: 'rest-1',
  nome: 'Bella Massa Pizzaria',
  produtos: [
    {
      id: 'pizza', restaurantId: 'rest-1', nome: 'Pizza de Calabresa', ativo: true,
      categoria: 'Pizzas', preco: 3500, precosPorTamanho: { media: 3500, grande: 4500 },
      sabores: ['calabresa', 'mussarela'], adicionais: [],
    },
    {
      id: 'coca', restaurantId: 'rest-1', nome: 'Coca-Cola 2L', ativo: true,
      categoria: 'Bebidas', preco: 1399, precosPorTamanho: null, sabores: [], adicionais: [],
    },
  ],
};
const RESTAURANTE = {
  nome: 'Bella Massa Pizzaria', taxa_entrega_centavos: 500,
  pedido_minimo_centavos: 4000, aceita_retirada: true,
};

function msg(texto, conversa, restaurante = RESTAURANTE) {
  return processarMensagem({ texto, textoOriginal: texto, conversa, menu: MENU, restaurante });
}

test('saudação mostra o cardápio e abre a conversa', () => {
  const r = msg('oi', conversaVazia());
  assert.equal(r.acao, 'nada');
  assert.equal(r.conversa.estado, 'montando');
  assert.match(r.resposta, /Bella Massa Pizzaria/);
  assert.match(r.resposta, /Pizza de Calabresa/);
  assert.match(r.resposta, /R\$\s45,00/);
  assert.match(r.resposta, /Coca-Cola 2L/);
});

test('pedido direto soma ao carrinho e mostra o total do cardápio', () => {
  const r = msg('quero uma pizza grande de calabresa e uma coca', conversaVazia());
  assert.equal(r.acao, 'nada');
  assert.equal(r.entendido, true);
  assert.equal(r.conversa.estado, 'montando');
  assert.equal(r.conversa.carrinho.length, 2);
  assert.match(r.resposta, /R\$\s58,99/);
});

test('fluxo completo de entrega: pedido → finalizar → 1 → endereço → sim cria o pedido', () => {
  let c = conversaVazia();
  let r = msg('quero uma pizza grande de calabresa e uma coca', c);
  c = r.conversa;
  r = msg('finalizar', c);
  assert.equal(r.conversa.estado, 'modalidade');
  assert.match(r.resposta, /Entrega ou retirada/);
  c = r.conversa;
  r = msg('1', c);
  assert.equal(r.conversa.estado, 'endereco');
  assert.equal(r.conversa.tipo, 'entrega');
  c = r.conversa;
  r = msg('Rua Teste, 123 - Centro', c);
  assert.equal(r.conversa.estado, 'confirmacao');
  assert.match(r.resposta, /Rua Teste, 123 - Centro/);
  assert.match(r.resposta, /R\$\s63,99/);
  assert.match(r.resposta, /Taxa de entrega: R\$\s5,00/);
  c = r.conversa;
  r = msg('sim', c);
  assert.equal(r.acao, 'criar_pedido');
  assert.equal(r.conversa.tipo, 'entrega');
  assert.equal(r.conversa.endereco, 'Rua Teste, 123 - Centro');
  assert.equal(r.conversa.carrinho.length, 2);
});

test('fluxo de retirada: finalizar → 2 → sim cria o pedido sem taxa', () => {
  let c = conversaVazia();
  let r = msg('quero uma coca', c);
  c = r.conversa;
  r = msg('quero uma pizza de calabresa', c);
  c = r.conversa;
  r = msg('finalizar', c);
  c = r.conversa;
  r = msg('2', c);
  assert.equal(r.conversa.estado, 'confirmacao');
  assert.equal(r.conversa.tipo, 'retirada');
  assert.match(r.resposta, /Retirada no restaurante/);
  assert.doesNotMatch(r.resposta, /Taxa de entrega/);
  c = r.conversa;
  r = msg('sim', c);
  assert.equal(r.acao, 'criar_pedido');
  assert.equal(r.conversa.tipo, 'retirada');
});

test('"não" na confirmação volta para montar o pedido, sem criar nada', () => {
  let c = conversaVazia();
  let r = msg('quero uma coca', c);
  c = r.conversa;
  r = msg('quero uma pizza de calabresa', c);
  c = r.conversa;
  r = msg('finalizar', c);
  c = r.conversa;
  r = msg('2', c);
  c = r.conversa;
  r = msg('não', c);
  assert.equal(r.acao, 'nada');
  assert.equal(r.conversa.estado, 'montando');
  assert.equal(r.conversa.carrinho.length, 2);
});

test('cancelar limpa o carrinho em qualquer estado', () => {
  let c = conversaVazia();
  let r = msg('quero uma coca', c);
  c = r.conversa;
  r = msg('cancelar', c);
  assert.equal(r.acao, 'limpar');
  assert.deepEqual(r.conversa, conversaVazia());
});

test('pedido mínimo bloqueia o finalizar', () => {
  let c = conversaVazia();
  let r = msg('quero uma coca', c);
  c = r.conversa;
  r = msg('finalizar', c);
  assert.equal(r.conversa.estado, 'montando');
  assert.match(r.resposta, /pedido mínimo é R\$\s40,00/);
});

test('mensagem sem produto não cria pedido nem inventa nada', () => {
  const r = msg('qual é o horário de funcionamento?', conversaVazia());
  assert.equal(r.entendido, false);
  assert.equal(r.acao, 'nada');
  assert.equal(r.conversa.carrinho.length, 0);
});

test('formatarCardapio agrupa por categoria com preços do servidor', () => {
  const texto = formatarCardapio({ nome: 'Bella Massa Pizzaria', produtos: MENU.produtos });
  assert.match(texto, /\*Pizzas\*/);
  assert.match(texto, /Pizza de Calabresa — media R\$\s35,00 · grande R\$\s45,00/);
  assert.match(texto, /\*Bebidas\*/);
  assert.match(texto, /Coca-Cola 2L — R\$\s13,99/);
});

test('enviarMensagemTexto chama a Graph API com Bearer e corpo certo', async () => {
  const chamadas = [];
  const fetchFalso = async (url, opts) => {
    chamadas.push({ url, opts });
    return { ok: true, json: async () => ({ messages: [{ id: 'wamid.123' }] }) };
  };
  const out = await enviarMensagemTexto({
    phoneNumberId: '5511999999999', para: '5511988887777', texto: 'Olá!',
    accessToken: 'TOKEN-TESTE', fetchImpl: fetchFalso,
  });
  assert.equal(out.messages[0].id, 'wamid.123');
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://graph.facebook.com/v21.0/5511999999999/messages');
  assert.equal(chamadas[0].opts.headers.Authorization, 'Bearer TOKEN-TESTE');
  const corpo = JSON.parse(chamadas[0].opts.body);
  assert.equal(corpo.messaging_product, 'whatsapp');
  assert.equal(corpo.to, '5511988887777');
  assert.equal(corpo.text.body, 'Olá!');
});

test('enviarMensagemTexto sem token não envia; erro da Meta lança exceção', async () => {
  await assert.rejects(
    enviarMensagemTexto({ phoneNumberId: '1', para: '2', texto: 'x', accessToken: '' }),
    /token de acesso/,
  );
  const fetchErro = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'número inválido' } }) });
  await assert.rejects(
    enviarMensagemTexto({ phoneNumberId: '1', para: '2', texto: 'x', accessToken: 'T', fetchImpl: fetchErro }),
    /envio WhatsApp falhou \(400\)/,
  );
});

test('cifrar/decifrar o token do restaurante: volta e meia com a chave certa, inútil sem ela', () => {
  const { cifrarTexto, decifrarTexto } = require('../src/crypto');
  const cifrado = cifrarTexto('TOKEN-SECRETO-123', 'chave-mestra-teste');
  assert.notEqual(cifrado, 'TOKEN-SECRETO-123');
  assert.equal(decifrarTexto(cifrado, 'chave-mestra-teste'), 'TOKEN-SECRETO-123');
  assert.throws(() => decifrarTexto(cifrado, 'chave-errada'));
  assert.throws(() => cifrarTexto('x', ''));
});
