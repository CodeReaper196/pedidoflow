// PedidoFlow — lógica de domínio pura (sem dependências externas).
// Valores monetários em CENTAVOS (inteiros) para evitar erro de ponto flutuante.
// R$ 50,00 = 5000. Regra de ouro: preço nunca é inventado —
// o total é sempre calculado a partir do cardápio real do restaurante.

'use strict';

/**
 * Garante que um registro pertence ao restaurante (tenant) informado.
 * @throws {Error} quando o registro é de outro restaurante.
 */
function exigirMesmoTenant(registro, restaurantId, nome = 'registro') {
  if (!registro || typeof registro !== 'object') {
    throw new Error(`${nome}: registro inválido`);
  }
  if (!restaurantId || typeof restaurantId !== 'string') {
    throw new Error(`${nome}: restaurantId inválido`);
  }
  if (registro.restaurantId !== restaurantId) {
    throw new Error(`${nome}: pertence a outro restaurante (isolamento por tenant)`);
  }
  return true;
}

/**
 * Filtra uma lista mantendo apenas os registros do tenant informado.
 * Nunca devolve dados de outro restaurante.
 */
function filtrarPorTenant(lista, restaurantId) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((item) => item && item.restaurantId === restaurantId);
}

/**
 * Calcula o subtotal de um item: (preço unitário + adicionais) × quantidade.
 * @param {{precoUnitario:number, quantidade:number, adicionais?:Array<{preco:number}>}} item
 */
function calcularSubtotalItem(item) {
  const precoUnitario = Number(item.precoUnitario) || 0;
  const adicionais = (item.adicionais || []).reduce(
    (soma, ad) => soma + (Number(ad.preco) || 0),
    0,
  );
  const quantidade = Number(item.quantidade) || 0;
  return (precoUnitario + adicionais) * quantidade;
}

/**
 * Calcula o total do pedido em centavos:
 * soma dos itens + taxa de entrega − desconto. Nunca fica negativo.
 * @param {{itens:Array, taxaEntrega?:number, desconto?:number}} pedido
 * @returns {number} total em centavos (>= 0)
 */
function calcularTotal(pedido) {
  if (!pedido || !Array.isArray(pedido.itens)) {
    throw new Error('calcularTotal: pedido sem itens');
  }
  const subtotal = pedido.itens.reduce((soma, item) => soma + calcularSubtotalItem(item), 0);
  const taxaEntrega = Math.max(0, Number(pedido.taxaEntrega) || 0);
  const desconto = Math.max(0, Number(pedido.desconto) || 0);
  return Math.max(0, subtotal + taxaEntrega - desconto);
}

/**
 * Calcula o total de um pedido validado contra o cardápio real.
 * Busca o preço no cardápio (por tamanho) — nunca usa preço vindo do cliente.
 * @param {{restaurantId:string, itens:Array<{produtoId:string, tamanho?:string, quantidade:number, adicionais?:Array<{id:string}>}>}} pedido
 * @param {{restaurantId:string, produtos:Array}} cardapio
 * @returns {{total:number, itens:Array<{produtoId:string, nome:string, precoUnitario:number, quantidade:number, subtotal:number}>}}
 */
function calcularTotalPeloCardapio(pedido, cardapio) {
  const validacao = validarPedido(pedido, cardapio);
  if (!validacao.valido) {
    throw new Error(`pedido inválido: ${validacao.erros.join('; ')}`);
  }
  const itens = pedido.itens.map((item) => {
    const produto = cardapio.produtos.find((p) => p.id === item.produtoId);
    const precoUnitario = produto.precosPorTamanho
      ? produto.precosPorTamanho[item.tamanho || 'padrao']
      : produto.preco;
    const adicionais = (item.adicionais || []).map((ad) => {
      const encontrado = produto.adicionais.find((a) => a.id === ad.id);
      return { id: encontrado.id, nome: encontrado.nome, preco: encontrado.preco };
    });
    const subtotal = (precoUnitario + adicionais.reduce((s, a) => s + a.preco, 0)) * item.quantidade;
    return { produtoId: produto.id, nome: produto.nome, precoUnitario, quantidade: item.quantidade, adicionais, subtotal };
  });
  const total = calcularTotal({
    itens: itens.map((i) => ({
      precoUnitario: i.precoUnitario,
      quantidade: i.quantidade,
      adicionais: i.adicionais,
    })),
    taxaEntrega: pedido.taxaEntrega || 0,
    desconto: pedido.desconto || 0,
  });
  return { total, itens };
}

/**
 * Valida um pedido contra o cardápio real do restaurante.
 * Regras: tenant igual, produto existe e está ativo, tamanho existe,
 * sabor existe (quando informado), adicionais existem, quantidade >= 1.
 * @returns {{valido:boolean, erros:Array<string>}}
 */
function validarPedido(pedido, cardapio) {
  const erros = [];
  if (!pedido || typeof pedido !== 'object') return { valido: false, erros: ['pedido inválido'] };
  if (!cardapio || typeof cardapio !== 'object') return { valido: false, erros: ['cardápio inválido'] };
  if (pedido.restaurantId !== cardapio.restaurantId) {
    return { valido: false, erros: ['pedido e cardápio de restaurantes diferentes'] };
  }
  if (!Array.isArray(pedido.itens) || pedido.itens.length === 0) {
    erros.push('pedido sem itens');
    return { valido: false, erros };
  }
  for (const [indice, item] of pedido.itens.entries()) {
    const rotulo = `item ${indice + 1}`;
    const produto = (cardapio.produtos || []).find((p) => p.id === item.produtoId);
    if (!produto) { erros.push(`${rotulo}: produto não encontrado`); continue; }
    if (produto.restaurantId !== pedido.restaurantId) {
      erros.push(`${rotulo}: produto de outro restaurante`);
      continue;
    }
    if (!produto.ativo) { erros.push(`${rotulo}: produto inativo (${produto.nome})`); continue; }
    if (!Number.isInteger(item.quantidade) || item.quantidade < 1) {
      erros.push(`${rotulo}: quantidade inválida`);
    }
    if (produto.precosPorTamanho) {
      if (!item.tamanho || !(item.tamanho in produto.precosPorTamanho)) {
        erros.push(`${rotulo}: tamanho inválido (${item.tamanho || 'ausente'})`);
      }
    }
    if (item.sabor) {
      const sabores = produto.sabores || [];
      if (!sabores.includes(item.sabor)) erros.push(`${rotulo}: sabor inválido (${item.sabor})`);
    }
    if (Array.isArray(item.sabores) && item.sabores.length > 0) {
      const sabores = produto.sabores || [];
      for (const sabor of item.sabores) {
        if (!sabores.includes(sabor)) erros.push(`${rotulo}: sabor inválido (${sabor})`);
      }
    }
    for (const ad of item.adicionais || []) {
      const adicionais = produto.adicionais || [];
      if (!adicionais.some((a) => a.id === ad.id)) {
        erros.push(`${rotulo}: adicional inválido (${ad.id})`);
      }
    }
  }
  return { valido: erros.length === 0, erros };
}

/**
 * Regra PIX (determinística, sem IA): um pedido PIX só entra em produção
 * após pagamento confirmado ou aprovado manualmente.
 * Dinheiro e cartão na entrega entram conforme a configuração do restaurante.
 * @param {{metodoPagamento:'pix'|'dinheiro'|'cartao', statusPagamento:string}} pedido
 * @param {{dinheiroEntraEmProducao?:boolean, cartaoEntraEmProducao?:boolean}} [config]
 * @returns {{podeEntrar:boolean, motivo:string}}
 */
function podeEntrarEmProducao(pedido, config = {}) {
  const dinheiroOk = config.dinheiroEntraEmProducao !== false;
  const cartaoOk = config.cartaoEntraEmProducao !== false;
  switch (pedido.metodoPagamento) {
    case 'pix': {
      const pago = pedido.statusPagamento === 'confirmado'
        || pedido.statusPagamento === 'aprovado_manualmente';
      return pago
        ? { podeEntrar: true, motivo: 'PIX confirmado/aprovado' }
        : { podeEntrar: false, motivo: 'PIX pendente: aguardando confirmação ou aprovação manual' };
    }
    case 'dinheiro':
      return dinheiroOk
        ? { podeEntrar: true, motivo: 'dinheiro: pagamento na entrega' }
        : { podeEntrar: false, motivo: 'dinheiro bloqueado pela configuração do restaurante' };
    case 'cartao':
      return cartaoOk
        ? { podeEntrar: true, motivo: 'cartão: pagamento na entrega/retirada' }
        : { podeEntrar: false, motivo: 'cartão bloqueado pela configuração do restaurante' };
    default:
      return { podeEntrar: false, motivo: `método de pagamento desconhecido (${pedido.metodoPagamento})` };
  }
}

/** Formata centavos em BRL (pt-BR). */
function formatarBRL(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

module.exports = {
  exigirMesmoTenant,
  filtrarPorTenant,
  calcularSubtotalItem,
  calcularTotal,
  calcularTotalPeloCardapio,
  validarPedido,
  podeEntrarEmProducao,
  formatarBRL,
};
