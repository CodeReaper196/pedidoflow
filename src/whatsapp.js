// PedidoFlow — integração WhatsApp Cloud API (Meta).
// Parser DETERMINÍSTICO de linguagem natural + montagem de payload do webhook.
// IMPORTANTE:
// - Nenhum token, segredo ou credencial é versionado aqui. Token real vive
//   apenas em variável de ambiente no servidor (ex.: WHATSAPP_TOKEN) e
//   nunca entra em código, commit ou log.
// - Nada aqui ENVIA mensagem de verdade: montarMensagemWhatsApp() só monta
//   o payload (método + URL + corpo). O envio real depende de credenciais
//   Meta do dono, que hoje NÃO existem neste repositório (integração ao vivo
//   BLOQUEADA até o dono criar app Meta, verificação empresarial e número).
// - Nunca use automação não oficial de WhatsApp Web / QR / scraping:
//   isso viola os termos da Meta e arrisca banimento do número.

'use strict';

const crypto = require('node:crypto');
const { validarPedido } = require('./domain');

// Versão da Graph API usada nos payloads.
const GRAPH_API_VERSION = 'v21.0';

/** Remove acentos e normaliza o texto para o parser determinístico. */
function normalizar(texto) {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NUMEROS_POR_EXTENSO = {
  uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5,
};

const TAMANHOS = [
  { chave: 'grande', palavras: ['grande', 'g'] },
  { chave: 'media', palavras: ['media', 'm'] },
  { chave: 'pequena', palavras: ['pequena', 'p'] },
];

/**
 * Parser determinístico: converte uma frase do cliente em itens estruturados,
 * sempre validados contra o cardápio real (nunca inventa produto/preço).
 * Ex.: "quero uma pizza grande de calabresa e uma coca"
 *   -> [{produtoId, quantidade:1, tamanho:'grande', sabor:'calabresa'},
 *       {produtoId, quantidade:1, tamanho:'padrao'}]
 * @param {string} texto mensagem do cliente
 * @param {{restaurantId:string, produtos:Array}} cardapio
 * @returns {{itens:Array, naoEntendido:Array<string>, valido:boolean, erros:Array<string>}}
 */
function parsePedido(texto, cardapio) {
  const normalizado = normalizar(texto);
  const itens = [];
  const naoEntendido = [];
  if (!normalizado) return { itens, naoEntendido: [texto || ''], valido: false, erros: ['mensagem vazia'] };

  // Meio a meio: "meio calabresa meio mussarela" / "meia calabresa meia mussarela".
  const meioRegex = /mei[oa]\s+([a-z ]+?)\s+mei[oa]\s+([a-z ]+?)(?:\s+e\s+|\s*$)/;
  const meio = normalizado.match(meioRegex);

  for (const produto of cardapio.produtos || []) {
    if (!produto.ativo) continue;
    // Nome completo, aliases e a primeira palavra do nome (ex.: "pizza"
    // casa "Pizza de Calabresa" em "quero uma pizza meio calabresa...").
    const nomeNormalizado = normalizar(produto.nome);
    const nomes = [nomeNormalizado, ...(produto.alias || []).map(normalizar)];
    const primeiraPalavra = nomeNormalizado.split(' ')[0];
    if (primeiraPalavra && primeiraPalavra.length >= 4) nomes.push(primeiraPalavra);
    const encontrado = nomes.find((nome) => nome && new RegExp(`\\b${nome}s?\\b`).test(normalizado));
    if (!encontrado) continue;

    // Quantidade: número explícito antes do nome, ou "uma/duas", ou 1.
    let quantidade = 1;
    const antes = normalizado.slice(0, normalizado.indexOf(encontrado));
    const digito = antes.match(/(\d+)\s*$/);
    if (digito) quantidade = Number.parseInt(digito[1], 10);
    else {
      for (const [palavra, valor] of Object.entries(NUMEROS_POR_EXTENSO)) {
        if (new RegExp(`\\b${palavra}\\b`).test(antes)) quantidade = valor;
      }
    }

    const item = { produtoId: produto.id, quantidade };
    if (produto.precosPorTamanho) {
      const tamanho = TAMANHOS.find((t) => t.palavras.some((p) => new RegExp(`\\b${p}s?\\b`).test(normalizado)));
      item.tamanho = tamanho ? tamanho.chave : 'media';
    }
    // Sabores presentes na frase (só os que existem no cardápio).
    const sabores = (produto.sabores || []).filter((sabor) =>
      new RegExp(`\\b${normalizar(sabor)}s?\\b`).test(normalizado));
    if (meio && produto.sabores) {
      const s1 = (produto.sabores || []).find((s) => normalizar(s).startsWith(normalizar(meio[1]).trim().split(' ')[0]));
      const s2 = (produto.sabores || []).find((s) => normalizar(s).startsWith(normalizar(meio[2]).trim().split(' ')[0]));
      if (s1 && s2) {
        item.sabores = [s1, s2];
        item.meioAMeio = true;
      }
    } else if (sabores.length === 1) {
      item.sabor = sabores[0];
    } else if (sabores.length > 1) {
      item.sabores = sabores;
    }
    itens.push(item);
  }

  if (itens.length === 0) naoEntendido.push(texto);
  const pedido = { restaurantId: cardapio.restaurantId, itens };
  const validacao = itens.length > 0 ? validarPedido(pedido, cardapio) : { valido: false, erros: ['nenhum produto do cardápio identificado'] };
  return { itens, naoEntendido, valido: validacao.valido, erros: validacao.erros };
}

/**
 * Monta (sem enviar) o payload de envio de mensagem de texto
 * pela WhatsApp Cloud API: POST graph.facebook.com/<phone_number_id>/messages.
 * O token real NÃO é incluído: o chamador deve injetá-lo do ambiente.
 * @returns {{method:string, url:string, headers:Object, body:Object}}
 */
function montarMensagemWhatsApp({ phoneNumberId, para, texto }) {
  if (!phoneNumberId) throw new Error('phoneNumberId é obrigatório');
  if (!para) throw new Error('destinatário (para) é obrigatório');
  if (!texto) throw new Error('texto é obrigatório');
  return {
    method: 'POST',
    url: `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
    headers: {
      Authorization: 'Bearer <TOKEN_VIA_VARIAVEL_DE_AMBIENTE — nunca versionar>',
      'Content-Type': 'application/json',
    },
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: para,
      type: 'text',
      text: { preview_url: false, body: texto },
    },
  };
}

/**
 * Monta (sem enviar) o payload de mensagem de template (ex.: confirmação
 * de pedido fora da janela de 24 h). Templates precisam de aprovação da Meta.
 */
function montarTemplateWhatsApp({ phoneNumberId, para, nomeTemplate, idioma = 'pt_BR', parametros = [] }) {
  if (!phoneNumberId || !para || !nomeTemplate) throw new Error('phoneNumberId, para e nomeTemplate são obrigatórios');
  return {
    method: 'POST',
    url: `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
    headers: {
      Authorization: 'Bearer <TOKEN_VIA_VARIAVEL_DE_AMBIENTE — nunca versionar>',
      'Content-Type': 'application/json',
    },
    body: {
      messaging_product: 'whatsapp',
      to: para,
      type: 'template',
      template: {
        name: nomeTemplate,
        language: { code: idioma },
        components: parametros.length
          ? [{ type: 'body', parameters: parametros.map((t) => ({ type: 'text', text: String(t) })) }]
          : [],
      },
    },
  };
}

/**
 * Valida a assinatura do webhook da Meta (X-Hub-Signature-256):
 * HMAC-SHA256 do corpo bruto com o app secret. Comparação em tempo constante.
 * @param {{corpoRaw:Buffer|string, assinatura:string, appSecret:string}} args
 * @returns {boolean}
 */
function validarAssinaturaWebhook({ corpoRaw, assinatura, appSecret }) {
  if (!assinatura || !appSecret) return false;
  const esperado = `sha256=${crypto.createHmac('sha256', appSecret).update(corpoRaw).digest('hex')}`;
  const a = Buffer.from(assinatura);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Verificação do webhook (GET): o hub.challenge só é devolvido se o token conferir. */
function verificarWebhook({ mode, verifyToken, challenge, tokenEsperado }) {
  if (mode === 'subscribe' && verifyToken === tokenEsperado) return challenge;
  return null;
}

module.exports = {
  GRAPH_API_VERSION,
  normalizar,
  parsePedido,
  montarMensagemWhatsApp,
  montarTemplateWhatsApp,
  validarAssinaturaWebhook,
  verificarWebhook,
};
