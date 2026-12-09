'use strict';
// PedidoFlow — chatbot WhatsApp (fluxo de pedido por conversa).
// Lógica pura e determinística: recebe o texto do cliente, a conversa
// atual e o cardápio real; devolve a resposta e a ação.
// - Nunca inventa produto, preço ou total: itens e totais passam por
//   parsePedido + calcularTotalPeloCardapio (validação contra o cardápio).
// - O pedido só é criado depois da confirmação do cliente (ação
//   'criar_pedido'); antes disso, nada é registrado no painel.
// - Não envia nada por aqui: quem envia é o webhook (com o token do
//   ambiente). Este módulo só decide o que responder.

const { parsePedido, normalizar, formatarCardapio } = require('../../src/whatsapp');
const { calcularTotalPeloCardapio, formatarBRL } = require('../../src/domain');

const ESTADOS = ['inicio', 'montando', 'modalidade', 'endereco', 'confirmacao'];

function conversaVazia() {
  return { estado: 'inicio', carrinho: [], endereco: null, tipo: null, nome_cliente: null };
}

function normalizarConversa(c) {
  const base = conversaVazia();
  if (!c || typeof c !== 'object') return base;
  return {
    estado: ESTADOS.includes(c.estado) ? c.estado : 'inicio',
    carrinho: Array.isArray(c.carrinho) ? c.carrinho : [],
    endereco: typeof c.endereco === 'string' ? c.endereco : null,
    tipo: c.tipo === 'entrega' || c.tipo === 'retirada' ? c.tipo : null,
    nome_cliente: typeof c.nome_cliente === 'string' ? c.nome_cliente : null,
  };
}

function saudacao(nomeRestaurante) {
  return `Olá! Bem-vindo(a) à ${nomeRestaurante} 🍕`;
}

function textoAjuda() {
  return [
    'Você pode:',
    '• digitar "cardápio" para ver o menu;',
    '• pedir direto, ex.: "quero uma pizza de calabresa e uma coca";',
    '• digitar "finalizar" quando terminar;',
    '• digitar "cancelar" para começar de novo.',
  ].join('\n');
}

function chaveItem(item) {
  return JSON.stringify([
    item.produtoId,
    item.tamanho || null,
    item.sabor || null,
    item.sabores || null,
    (item.adicionais || []).map((a) => a.id).sort(),
  ]);
}

function somarAoCarrinho(carrinho, novos) {
  const out = carrinho.map((it) => ({ ...it }));
  for (const novo of novos) {
    const chave = chaveItem(novo);
    const existente = out.find((it) => chaveItem(it) === chave);
    if (existente) existente.quantidade += novo.quantidade;
    else out.push({ ...novo, adicionais: novo.adicionais || [] });
  }
  return out;
}

function rotuloItem(item, menu) {
  const p = (menu.produtos || []).find((x) => x.id === item.produtoId);
  if (!p) return 'item';
  let rotulo = p.nome;
  if (item.tamanho) rotulo += ` (${item.tamanho})`;
  if (item.sabor) rotulo += ` de ${item.sabor}`;
  if (item.sabores && item.sabores.length > 0) rotulo += ` meio ${item.sabores.join(' / meio ')}`;
  return rotulo;
}

/** Totais autoritativos (servidor) do carrinho; null se inválido. */
function totaisDoCarrinho(carrinho, menu, restaurante, tipo) {
  if (carrinho.length === 0) return null;
  try {
    const taxa = tipo === 'entrega' ? (restaurante.taxa_entrega_centavos || 0) : 0;
    const calc = calcularTotalPeloCardapio({
      restaurantId: menu.restaurantId,
      itens: carrinho.map((it) => ({ ...it, adicionais: it.adicionais || [] })),
      taxaEntrega: taxa,
      desconto: 0,
    }, menu);
    return { calc, taxaEntrega: taxa };
  } catch {
    return null;
  }
}

function resumirCarrinho(carrinho, menu, restaurante, tipo) {
  const totais = totaisDoCarrinho(carrinho, menu, restaurante, tipo);
  if (!totais) return null;
  const { calc, taxaEntrega } = totais;
  const linhas = ['*Seu pedido*'];
  calc.itens.forEach((itemCalc, i) => {
    linhas.push(`• ${carrinho[i].quantidade}x ${rotuloItem(carrinho[i], menu)} — ${formatarBRL(itemCalc.subtotal)}`);
  });
  const subtotal = calc.itens.reduce((s, it) => s + it.subtotal, 0);
  linhas.push(`Subtotal: ${formatarBRL(subtotal)}`);
  if (tipo === 'entrega') linhas.push(`Taxa de entrega: ${formatarBRL(taxaEntrega)}`);
  linhas.push(`*Total: ${formatarBRL(calc.total)}*`);
  return linhas.join('\n');
}

function resumoConfirmacao(carrinho, menu, restaurante, tipo, endereco) {
  const resumo = resumirCarrinho(carrinho, menu, restaurante, tipo);
  if (!resumo) return null;
  const linhas = [resumo, '', tipo === 'entrega' ? `Entrega em: ${endereco}` : 'Retirada no restaurante'];
  linhas.push('', 'Confirma o pedido? Responda *SIM* para confirmar ou *NÃO* para voltar e mudar algo.');
  return linhas.join('\n');
}

const SAUDACOES = ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'hello', 'opa'];

/**
 * Processa uma mensagem do cliente.
 * @param {{texto:string, textoOriginal:string, conversa:Object, menu:Object, restaurante:Object}} args
 * @returns {{resposta:string|null, acao:'nada'|'criar_pedido'|'limpar', conversa:Object, entendido:boolean}}
 */
function processarMensagem({ texto, textoOriginal, conversa, menu, restaurante }) {
  const c = normalizarConversa(conversa);
  const norm = normalizar(texto);
  const nome = restaurante.nome || 'PedidoFlow';

  // Comandos globais (valem em qualquer estado).
  if (norm === 'cancelar' || norm === 'cancela' || norm === 'cancelar pedido') {
    return {
      resposta: 'Pedido cancelado. Quando quiser, digite "cardápio" para ver o menu e começar de novo.',
      acao: 'limpar', conversa: conversaVazia(), entendido: true,
    };
  }
  if (norm === 'ajuda' || norm === 'help') {
    return { resposta: `${saudacao(nome)}\n\n${textoAjuda()}`, acao: 'nada', conversa: c, entendido: true };
  }
  if (norm === 'cardapio' || norm === 'menu' || norm === 'ver cardapio' || norm === 'ver o cardapio') {
    return { resposta: formatarCardapio({ nome, produtos: menu.produtos }), acao: 'nada', conversa: c, entendido: true };
  }

  if (c.estado === 'inicio') {
    const parsed = parsePedido(texto, menu);
    if (parsed.valido && parsed.itens.length > 0) {
      const carrinho = somarAoCarrinho(c.carrinho, parsed.itens);
      const resumo = resumirCarrinho(carrinho, menu, restaurante, null);
      return {
        resposta: `${resumo}\n\nQuer mais alguma coisa? Se já terminou, digite "finalizar".`,
        acao: 'nada', conversa: { ...c, estado: 'montando', carrinho }, entendido: true,
      };
    }
    if (SAUDACOES.some((s) => norm === s || norm.startsWith(`${s} `))) {
      return {
        resposta: `${saudacao(nome)}\n\n${formatarCardapio({ nome, produtos: menu.produtos })}`,
        acao: 'nada', conversa: { ...c, estado: 'montando' }, entendido: true,
      };
    }
    return {
      resposta: `${saudacao(nome)}\n\n${formatarCardapio({ nome, produtos: menu.produtos })}\n\n${textoAjuda()}`,
      acao: 'nada', conversa: { ...c, estado: 'montando' }, entendido: false,
    };
  }

  if (c.estado === 'montando') {
    if (norm === 'finalizar' || norm === 'fechar' || norm === 'finalizar pedido' || norm === 'confirmar') {
      if (c.carrinho.length === 0) {
        return { resposta: 'Seu carrinho ainda está vazio. Diga o que você quer ou digite "cardápio" para ver o menu.', acao: 'nada', conversa: c, entendido: true };
      }
      const totais = totaisDoCarrinho(c.carrinho, menu, restaurante, null);
      if (!totais) {
        return { resposta: 'Não consegui calcular o seu pedido. Digite "cancelar" e comece de novo, por favor.', acao: 'nada', conversa: c, entendido: false };
      }
      const minimo = restaurante.pedido_minimo_centavos || 0;
      const subtotal = totais.calc.itens.reduce((s, it) => s + it.subtotal, 0);
      if (minimo > 0 && subtotal < minimo) {
        return { resposta: `O pedido mínimo é ${formatarBRL(minimo)} e o seu está em ${formatarBRL(subtotal)}. Quer adicionar mais alguma coisa?`, acao: 'nada', conversa: c, entendido: true };
      }
      if (!restaurante.aceita_retirada) {
        return {
          resposta: 'Qual o endereço de entrega? (rua, número e bairro)',
          acao: 'nada', conversa: { ...c, estado: 'endereco', tipo: 'entrega' }, entendido: true,
        };
      }
      return {
        resposta: 'Entrega ou retirada?\n\nResponda *1* para entrega ou *2* para retirada.',
        acao: 'nada', conversa: { ...c, estado: 'modalidade' }, entendido: true,
      };
    }
    const parsed = parsePedido(texto, menu);
    if (parsed.valido && parsed.itens.length > 0) {
      const carrinho = somarAoCarrinho(c.carrinho, parsed.itens);
      const resumo = resumirCarrinho(carrinho, menu, restaurante, null);
      return {
        resposta: `${resumo}\n\nQuer mais alguma coisa? Se já terminou, digite "finalizar".`,
        acao: 'nada', conversa: { ...c, carrinho }, entendido: true,
      };
    }
    return {
      resposta: 'Não encontrei esse item no cardápio. Digite "cardápio" para ver o menu ou "ajuda" para ver as opções.',
      acao: 'nada', conversa: c, entendido: false,
    };
  }

  if (c.estado === 'modalidade') {
    if (norm === '1' || norm === 'entrega' || norm === 'quero entrega') {
      return {
        resposta: 'Qual o endereço de entrega? (rua, número e bairro)',
        acao: 'nada', conversa: { ...c, estado: 'endereco', tipo: 'entrega' }, entendido: true,
      };
    }
    if (norm === '2' || norm === 'retirada' || norm === 'quero retirada' || norm === 'retirar') {
      const resumo = resumoConfirmacao(c.carrinho, menu, restaurante, 'retirada', null);
      return {
        resposta: resumo,
        acao: 'nada', conversa: { ...c, estado: 'confirmacao', tipo: 'retirada', endereco: null }, entendido: true,
      };
    }
    return {
      resposta: 'Entrega ou retirada?\n\nResponda *1* para entrega ou *2* para retirada.',
      acao: 'nada', conversa: c, entendido: false,
    };
  }

  if (c.estado === 'endereco') {
    const endereco = (textoOriginal || '').trim();
    if (endereco.length < 5) {
      return { resposta: 'Não entendi o endereço. Pode escrever a rua, o número e o bairro?', acao: 'nada', conversa: c, entendido: false };
    }
    const resumo = resumoConfirmacao(c.carrinho, menu, restaurante, 'entrega', endereco);
    return {
      resposta: resumo,
      acao: 'nada', conversa: { ...c, estado: 'confirmacao', tipo: 'entrega', endereco }, entendido: true,
    };
  }

  if (c.estado === 'confirmacao') {
    if (norm === 'sim' || norm === 'confirmar' || norm === 'confirmo' || norm === 'pode confirmar' || norm === 'ok') {
      return { resposta: null, acao: 'criar_pedido', conversa: c, entendido: true };
    }
    if (norm === 'nao' || norm === 'não' || norm === 'voltar' || norm === 'mudar') {
      const resumo = resumirCarrinho(c.carrinho, menu, restaurante, c.tipo);
      return {
        resposta: `${resumo}\n\nO que você quer mudar? Diga o item ou digite "finalizar" quando estiver certo.`,
        acao: 'nada', conversa: { ...c, estado: 'montando' }, entendido: true,
      };
    }
    const resumo = resumoConfirmacao(c.carrinho, menu, restaurante, c.tipo, c.endereco);
    return {
      resposta: `${resumo}\n\nResponda *SIM* para confirmar ou *NÃO* para voltar.`,
      acao: 'nada', conversa: c, entendido: false,
    };
  }

  return { resposta: textoAjuda(), acao: 'nada', conversa: conversaVazia(), entendido: false };
}

module.exports = {
  ESTADOS,
  conversaVazia,
  normalizarConversa,
  processarMensagem,
  resumirCarrinho,
  resumoConfirmacao,
  textoAjuda,
};
