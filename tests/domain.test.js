// PedidoFlow — testes de domínio (node:test + node:assert).
// Valores em centavos. Cardápio de teste = dados fictícios, só para teste.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calcularTotal,
  calcularTotalPeloCardapio,
  validarPedido,
  podeEntrarEmProducao,
  filtrarPorTenant,
  exigirMesmoTenant,
  formatarBRL,
} = require('../src/domain');

const REST_A = 'rest-a';
const REST_B = 'rest-b';

const cardapioA = {
  restaurantId: REST_A,
  produtos: [
    {
      id: 'pizza-calabresa', restaurantId: REST_A, nome: 'Pizza de Calabresa', ativo: true,
      precosPorTamanho: { pequena: 3500, media: 4500, grande: 5500 },
      sabores: ['calabresa', 'mussarela', 'pepperoni'],
      adicionais: [{ id: 'borda-catupiry', nome: 'Borda de catupiry', preco: 800 }],
    },
    {
      id: 'coca', restaurantId: REST_A, nome: 'Coca-Cola 350ml', ativo: true,
      preco: 600, sabores: [], adicionais: [],
    },
    {
      id: 'pizza-inativa', restaurantId: REST_A, nome: 'Pizza Antiga', ativo: false,
      precosPorTamanho: { media: 4000 }, sabores: ['mussarela'], adicionais: [],
    },
  ],
};

test('total: 1 pizza grande + 1 coca + taxa de entrega', () => {
  const total = calcularTotalPeloCardapio(
    { restaurantId: REST_A, taxaEntrega: 500, itens: [
      { produtoId: 'pizza-calabresa', tamanho: 'grande', sabor: 'calabresa', quantidade: 1 },
      { produtoId: 'coca', quantidade: 1 },
    ] },
    cardapioA,
  );
  assert.equal(total.total, 5500 + 600 + 500); // R$ 66,00
  assert.equal(formatarBRL(total.total), 'R$ 66,00');
});

test('total com adicionais: pizza grande + borda de catupiry', () => {
  const total = calcularTotal({
    itens: [{ precoUnitario: 5500, quantidade: 1, adicionais: [{ preco: 800 }] }],
    taxaEntrega: 0, desconto: 0,
  });
  assert.equal(total, 6300);
});

test('desconto nunca deixa o total negativo', () => {
  const total = calcularTotal({
    itens: [{ precoUnitario: 1000, quantidade: 1, adicionais: [] }],
    taxaEntrega: 0, desconto: 99999,
  });
  assert.equal(total, 0);
});

test('produto inativo é rejeitado', () => {
  const v = validarPedido(
    { restaurantId: REST_A, itens: [{ produtoId: 'pizza-inativa', tamanho: 'media', quantidade: 1 }] },
    cardapioA,
  );
  assert.equal(v.valido, false);
  assert.match(v.erros.join(' '), /inativo/);
});

test('tamanho inválido é rejeitado', () => {
  const v = validarPedido(
    { restaurantId: REST_A, itens: [{ produtoId: 'pizza-calabresa', tamanho: 'gigante', quantidade: 1 }] },
    cardapioA,
  );
  assert.equal(v.valido, false);
  assert.match(v.erros.join(' '), /tamanho inválido/);
});

test('sabor inválido e quantidade zero são rejeitados', () => {
  const v = validarPedido(
    { restaurantId: REST_A, itens: [
      { produtoId: 'pizza-calabresa', tamanho: 'media', sabor: 'abacaxi', quantidade: 1 },
      { produtoId: 'coca', quantidade: 0 },
    ] },
    cardapioA,
  );
  assert.equal(v.valido, false);
  assert.ok(v.erros.some((e) => e.includes('sabor inválido')));
  assert.ok(v.erros.some((e) => e.includes('quantidade inválida')));
});

test('PIX pendente bloqueia a produção; PIX confirmado libera', () => {
  assert.equal(podeEntrarEmProducao({ metodoPagamento: 'pix', statusPagamento: 'pendente' }).podeEntrar, false);
  assert.equal(podeEntrarEmProducao({ metodoPagamento: 'pix', statusPagamento: 'confirmado' }).podeEntrar, true);
  assert.equal(podeEntrarEmProducao({ metodoPagamento: 'pix', statusPagamento: 'aprovado_manualmente' }).podeEntrar, true);
});

test('dinheiro e cartão na entrega entram em produção (configuração padrão)', () => {
  assert.equal(podeEntrarEmProducao({ metodoPagamento: 'dinheiro', statusPagamento: 'pendente' }).podeEntrar, true);
  assert.equal(podeEntrarEmProducao({ metodoPagamento: 'cartao', statusPagamento: 'pendente' }).podeEntrar, true);
});

test('dinheiro pode ser bloqueado pela configuração do restaurante', () => {
  const r = podeEntrarEmProducao(
    { metodoPagamento: 'dinheiro', statusPagamento: 'pendente' },
    { dinheiroEntraEmProducao: false },
  );
  assert.equal(r.podeEntrar, false);
});

test('isolamento por tenant: filtrar e exigir rejeitam dados de outro restaurante', () => {
  const lista = [
    { id: '1', restaurantId: REST_A },
    { id: '2', restaurantId: REST_B },
  ];
  assert.deepEqual(filtrarPorTenant(lista, REST_A).map((i) => i.id), ['1']);
  assert.throws(
    () => exigirMesmoTenant({ restaurantId: REST_B }, REST_A, 'pedido'),
    /outro restaurante/,
  );
  const v = validarPedido(
    { restaurantId: REST_B, itens: [{ produtoId: 'coca', quantidade: 1 }] },
    cardapioA,
  );
  assert.equal(v.valido, false);
  assert.match(v.erros.join(' '), /restaurantes diferentes/);
});
