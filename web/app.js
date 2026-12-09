'use strict';
/* PedidoFlow — produção — cliente web.
 * Fala SOMENTE com a API de produção (base em web/config.js).
 * Autenticação: token de sessão (Bearer; também vai no cookie
 * HttpOnly que a API define). O token fica em sessionStorage
 * apenas enquanto a aba está aberta — o sessionStorage NÃO é um
 * banco: nenhum dado de restaurante, pedido ou cliente é guardado
 * nele. Sem dados fixos de demonstração e sem credenciais exibidas.
 */

const API_BASE = (window.PEDIDOFLOW_API_BASE || '/api').replace(/\/$/, '').replace(/\/api$/, '');
// A base é a origem da API, sem '/api' (os caminhos já incluem o
// prefixo). A remoção do sufixo '/api' é uma proteção: se a config
// trouxer a base com '/api', as chamadas não viram '/api/api/...'.
const state = {
  token: sessionStorage.getItem('pf_token') || null,
  usuario: null,
  restaurante: null,
  view: 'auth',
  authTab: 'login',
  dados: {}, // caches curtos da tela atual (nunca persistem)
};

const $view = document.getElementById('view');
const $msg = document.getElementById('msg');
const $menu = document.getElementById('menu');
const $sessao = document.getElementById('sessao');

function brl(centavos) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format((centavos || 0) / 100);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function reaisParaCentavos(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).trim().replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function centavosParaReais(c) {
  if (c === null || c === undefined) return '';
  return (c / 100).toFixed(2).replace('.', ',');
}

function mostrarMsg(texto, tipo) {
  $msg.innerHTML = texto
    ? `<div class="msg ${tipo || 'info'}">${esc(texto)}</div>` : '';
}

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Não foi possível conectar. Verifique sua conexão e tente novamente.');
  }
  const texto = await res.text();
  let data = null;
  try { data = JSON.parse(texto); } catch { data = null; }
  if (!res.ok) {
    throw new Error((data && data.erro) || ('erro ' + res.status));
  }
  return data;
}

function guardarSessao(token, usuario, restaurante) {
  state.token = token || state.token;
  if (state.token) sessionStorage.setItem('pf_token', state.token);
  if (usuario) state.usuario = usuario;
  if (restaurante !== undefined) state.restaurante = restaurante;
}

function limparSessao() {
  state.token = null;
  state.usuario = null;
  state.restaurante = null;
  state.dados = {};
  sessionStorage.removeItem('pf_token');
}

async function carregarSessao() {
  if (!state.token) return false;
  try {
    const me = await api('GET', '/api/auth/me');
    state.usuario = me.usuario;
    state.restaurante = me.restaurante || null;
    return true;
  } catch {
    limparSessao();
    return false;
  }
}

async function sair() {
  try { await api('POST', '/api/auth/logout'); } catch { /* sessão já inválida */ }
  limparSessao();
  state.view = 'auth';
  state.authTab = 'login';
  mostrarMsg('Sessão encerrada.', 'ok');
  render();
}

/* ---------------- navegação ---------------- */

const VIEWS = {
  owner: [
    ['dashboard', 'Painel'], ['cardapio', 'Cardápio'], ['pedidos', 'Pedidos'],
    ['clientes', 'Clientes'], ['pagamentos', 'Pagamentos'], ['cozinha', 'Cozinha'],
    ['config', 'Configurações'], ['whatsapp', 'WhatsApp'], ['auditoria', 'Auditoria'],
  ],
  super_admin: [
    ['admin', 'Restaurantes'], ['auditoria', 'Auditoria'],
  ],
  manager: [
    ['dashboard', 'Painel'], ['cardapio', 'Cardápio'], ['pedidos', 'Pedidos'],
    ['clientes', 'Clientes'], ['pagamentos', 'Pagamentos'], ['cozinha', 'Cozinha'],
    ['config', 'Configurações'], ['whatsapp', 'WhatsApp'], ['auditoria', 'Auditoria'],
  ],
  kitchen: [
    ['cozinha', 'Cozinha'], ['pedidos', 'Pedidos'],
  ],
};

function renderMenu() {
  if (!state.usuario) { $menu.style.display = 'none'; $menu.innerHTML = ''; $sessao.textContent = ''; return; }
  const papel = state.usuario.papel;
  const itens = VIEWS[papel] || VIEWS.owner;
  $menu.style.display = 'flex';
  $menu.innerHTML = itens.map(([id, rotulo]) =>
    `<button data-view="${id}" class="${state.view === id ? 'ativo' : ''}">${esc(rotulo)}</button>`).join('')
    + `<button class="sair" data-acao="sair">Sair</button>`;
  $menu.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
    state.view = b.dataset.view;
    mostrarMsg('');
    render();
  }));
  $menu.querySelector('[data-acao="sair"]').addEventListener('click', sair);
  const rotuloPapel = { super_admin: 'Super Admin', owner: 'Dono', manager: 'Gerente', kitchen: 'Cozinha' }[papel] || papel;
  $sessao.textContent = `${state.usuario.nome} · ${rotuloPapel}`
    + (state.restaurante ? ` · ${state.restaurante.nome}` : '');
}

async function render() {
  renderMenu();
  const v = state.view;
  try {
    if (!state.usuario) { renderAuth(); return; }
    if (v === 'dashboard') await renderDashboard();
    else if (v === 'cardapio') await renderCardapio();
    else if (v === 'pedidos') await renderPedidos();
    else if (v === 'clientes') await renderClientes();
    else if (v === 'pagamentos') await renderPagamentos();
    else if (v === 'cozinha') await renderCozinha();
    else if (v === 'config') await renderConfig();
    else if (v === 'whatsapp') await renderWhatsapp();
    else if (v === 'admin') await renderAdmin();
    else if (v === 'auditoria') await renderAuditoria();
    else await renderDashboard();
  } catch (err) {
    mostrarMsg(err.message || 'Ocorreu um erro. Tente novamente.', 'erro');
  }
}

/* ---------------- autenticação ---------------- */

function renderAuth() {
  const tab = state.authTab;
  const tabs = [
    ['login', 'Entrar'],
    ['setup', 'Primeiro acesso do Super Admin'], ['recuperar', 'Recuperar senha'],
  ];
  $view.innerHTML = `
    <div class="card" style="max-width:560px;margin:0 auto">
      <h2>Entrar no PedidoFlow</h2>
      <p class="muted">Acesso com e-mail e senha. Nenhuma credencial é exibida nesta tela.</p>
      <p class="muted">As contas são criadas pelo administrador da plataforma. Se você ainda não tem acesso, peça ao administrador.</p>
      <div class="acoes" style="margin:12px 0">${tabs.map(([id, r]) =>
        `<button data-tab="${id}" class="${tab === id ? '' : 'secundario'}">${r}</button>`).join('')}</div>
      <div id="auth-form"></div>
    </div>`;
  $view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    state.authTab = b.dataset.tab;
    mostrarMsg('');
    renderAuth();
  }));
  const f = document.getElementById('auth-form');
  if (tab === 'login') {
    f.innerHTML = `<form id="f-login">
      <label>E-mail <input name="email" type="email" required autocomplete="email"></label>
      <label>Senha <input name="senha" type="password" required autocomplete="current-password"></label>
      <div class="acoes"><button type="submit">Entrar</button></div></form>`;
    f.querySelector('#f-login').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      try {
        const out = await api('POST', '/api/auth/login', { email: d.get('email'), senha: d.get('senha') });
        guardarSessao(out.token, out.usuario, null);
        const me = await api('GET', '/api/auth/me');
        state.usuario = me.usuario; state.restaurante = me.restaurante || null;
        state.view = state.usuario.papel === 'super_admin' ? 'admin' : 'dashboard';
        mostrarMsg('Login realizado.', 'ok');
        render();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  } else if (tab === 'setup') {
    f.innerHTML = `<form id="f-setup">
      <p class="muted">Só funciona uma vez, enquanto nenhum Super Admin existir. Depois disso, esta opção é bloqueada.</p>
      <label>Nome <input name="nome" required></label>
      <label>E-mail <input name="email" type="email" required></label>
      <label>Senha (mínimo 8 caracteres) <input name="senha" type="password" required minlength="8" autocomplete="new-password"></label>
      <div class="acoes"><button type="submit">Criar Super Admin</button></div></form>`;
    f.querySelector('#f-setup').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      try {
        const out = await api('POST', '/api/auth/setup-super-admin', { nome: d.get('nome'), email: d.get('email'), senha: d.get('senha') });
        // Guarda o token Bearer como no login: o cookie de sessão é
        // SameSite=Lax e não é enviado no fetch entre origens
        // (Pages -> Workers), então o `me` abaixo precisa do Bearer.
        guardarSessao(out.token, out.usuario, null);
        const me = await api('GET', '/api/auth/me');
        state.usuario = me.usuario; state.restaurante = null;
        state.view = 'admin';
        mostrarMsg('Super Admin criado.', 'ok');
        render();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  } else if (tab === 'recuperar') {
    f.innerHTML = `<form id="f-rec">
      <p class="muted">Informe seu e-mail. Se existir uma conta ativa, um código de recuperação será gerado e enviado para o seu e-mail.</p>
      <label>E-mail <input name="email" type="email" required></label>
      <div class="acoes"><button type="submit">Solicitar recuperação</button></div></form>
      <form id="f-reset" style="margin-top:16px">
      <h3>Já tenho o token</h3>
      <label>Token <input name="token" required></label>
      <label>Nova senha (mínimo 8 caracteres) <input name="novaSenha" type="password" required minlength="8" autocomplete="new-password"></label>
      <div class="acoes"><button type="submit">Redefinir senha</button></div></form>`;
    f.querySelector('#f-rec').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('POST', '/api/auth/recover', { email: new FormData(e.target).get('email') });
        mostrarMsg('Solicitação registrada. Se a conta existir, as instruções de recuperação serão enviadas para o seu e-mail.', 'ok');
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
    f.querySelector('#f-reset').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      try {
        await api('POST', '/api/auth/reset', { token: d.get('token'), novaSenha: d.get('novaSenha') });
        mostrarMsg('Senha redefinida. Entre com a nova senha.', 'ok');
        state.authTab = 'login';
        renderAuth();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  }
}

/* ---------------- painel ---------------- */

async function renderDashboard() {
  const d = await api('GET', '/api/dashboard');
  const nome = state.restaurante ? state.restaurante.nome : 'Plataforma';
  $view.innerHTML = `
    <div class="card"><h2>Painel — ${esc(nome)}</h2>
      <div class="kpis">
        <div class="kpi"><div class="rotulo">Pedidos hoje</div><div class="valor">${d.pedidos_hoje}</div></div>
        <div class="kpi"><div class="rotulo">Vendas hoje</div><div class="valor">${brl(d.vendas_hoje_centavos)}</div></div>
        <div class="kpi"><div class="rotulo">Aguardando</div><div class="valor">${d.aguardando}</div></div>
        <div class="kpi"><div class="rotulo">Em produção</div><div class="valor">${d.em_producao}</div></div>
        <div class="kpi"><div class="rotulo">Concluídos</div><div class="valor">${d.concluidos}</div></div>
        <div class="kpi"><div class="rotulo">Ticket médio</div><div class="valor">${brl(d.ticket_medio_centavos)}</div></div>
      </div>
      <h3>Pedidos recentes</h3>
      ${d.pedidos_recentes.length ? `<table><thead><tr><th>#</th><th>Cliente</th><th>Status</th><th>Pagamento</th><th>Total</th></tr></thead><tbody>
        ${d.pedidos_recentes.map((p) => `<tr><td>${p.numero}</td><td>${esc(p.nome_cliente || '—')}</td>
        <td><span class="tag ${p.status}">${esc(p.status)}</span></td><td>${esc(p.metodo_pagamento || '—')} · ${esc(p.status_pagamento)}</td>
        <td>${brl(p.total_centavos)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhum pedido ainda.</p>'}
    </div>`;
}

/* ---------------- cardápio ---------------- */

async function renderCardapio() {
  const [cats, prods] = await Promise.all([
    api('GET', '/api/menu/categories'),
    api('GET', '/api/menu/products'),
  ]);
  state.dados.categorias = cats.categorias;
  state.dados.produtos = prods.produtos;
  const catNome = (id) => (cats.categorias.find((c) => c.id === id) || {}).nome || '—';
  $view.innerHTML = `
    <div class="card"><h2>Cardápio</h2>
      <h3>Categorias</h3>
      <form id="f-cat" class="linha" style="align-items:end">
        <label>Nome da categoria <input name="nome" required></label>
        <div><button type="submit">Criar categoria</button></div>
      </form>
      <table><thead><tr><th>Categoria</th><th>Ativa</th><th></th></tr></thead><tbody>
        ${cats.categorias.map((c) => `<tr><td>${esc(c.nome)}</td><td>${c.ativa ? 'sim' : 'não'}</td>
        <td><div class="acoes"><button class="secundario pequeno" data-cat-toggle="${c.id}">${c.ativa ? 'Desativar' : 'Ativar'}</button>
        <button class="perigo pequeno" data-cat-del="${c.id}">Excluir</button></div></td></tr>`).join('')}
      </tbody></table>
      <h3>Produtos</h3>
      <div class="acoes"><button id="btn-novo-produto">Novo produto</button></div>
      <div id="form-produto"></div>
      <table><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Promoção</th><th>Ativo</th><th></th></tr></thead><tbody>
        ${prods.produtos.map((p) => `<tr><td><strong>${esc(p.nome)}</strong><br><span class="muted">${esc(p.descricao || '')}</span></td>
        <td>${esc(catNome(p.category_id))}</td><td>${brl(p.preco_centavos)}</td>
        <td>${p.promocao_centavos != null ? brl(p.promocao_centavos) : '—'}</td><td>${p.ativo ? 'sim' : 'não'}</td>
        <td><div class="acoes"><button class="secundario pequeno" data-prod-edit="${p.id}">Editar</button>
        <button class="secundario pequeno" data-prod-toggle="${p.id}">${p.ativo ? 'Desativar' : 'Ativar'}</button>
        <button class="perigo pequeno" data-prod-del="${p.id}">Excluir</button></div></td></tr>`).join('')}
      </tbody></table>
    </div>`;

  $view.querySelector('#f-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('POST', '/api/menu/categories', { nome: new FormData(e.target).get('nome') });
      mostrarMsg('Categoria criada.', 'ok'); render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
  $view.querySelectorAll('[data-cat-toggle]').forEach((b) => b.addEventListener('click', async () => {
    const c = cats.categorias.find((x) => x.id === b.dataset.catToggle);
    try { await api('PATCH', `/api/menu/categories/${c.id}`, { ativa: !c.ativa }); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelectorAll('[data-cat-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm('Excluir esta categoria? Os produtos ficam sem categoria.')) return;
    try { await api('DELETE', `/api/menu/categories/${b.dataset.catDel}`); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));

  const formProduto = (produto) => {
    const p = produto || {};
    const tamanhosTxt = (p.tamanhos || []).map((t) => `${t.nome}:${centavosParaReais(t.preco_centavos)}`).join('\n');
    const saboresTxt = (p.sabores || []).join('\n');
    const adicTxt = (p.adicionais || []).map((t) => `${t.nome}:${centavosParaReais(t.preco_centavos)}`).join('\n');
    document.getElementById('form-produto').innerHTML = `<form id="f-prod">
      <h3>${p.id ? 'Editar produto' : 'Novo produto'}</h3>
      <label>Nome <input name="nome" value="${esc(p.nome || '')}" required></label>
      <div class="linha">
        <label>Categoria <select name="category_id">
          <option value="">— sem categoria —</option>
          ${cats.categorias.map((c) => `<option value="${c.id}" ${p.category_id === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
        </select></label>
        <label>Preço base (R$) <input name="preco" value="${centavosParaReais(p.preco_centavos)}" placeholder="45,00"></label>
        <label>Preço promocional (R$, opcional) <input name="promocao" value="${centavosParaReais(p.promocao_centavos)}"></label>
      </div>
      <label>Descrição <input name="descricao" value="${esc(p.descricao || '')}"></label>
      <label><input type="checkbox" name="meio_a_meio" ${p.permite_meio_a_meio ? 'checked' : ''} style="width:auto"> Permite meio a meio</label>
      <label>Tamanhos — um por linha, formato nome:preço (ex.: grande:45,00) <textarea name="tamanhos" rows="3">${esc(tamanhosTxt)}</textarea></label>
      <label>Sabores — um por linha <textarea name="sabores" rows="3">${esc(saboresTxt)}</textarea></label>
      <label>Adicionais — um por linha, formato nome:preço <textarea name="adicionais" rows="3">${esc(adicTxt)}</textarea></label>
      <div class="acoes"><button type="submit">${p.id ? 'Salvar alterações' : 'Criar produto'}</button>
      <button type="button" class="secundario" id="btn-cancelar-produto">Cancelar</button></div></form>`;
    document.getElementById('btn-cancelar-produto').addEventListener('click', () => render());
    document.getElementById('f-prod').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const parseListaPreco = (txt) => txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [nome, preco] = l.split(':');
        return { nome: (nome || '').trim(), preco_centavos: reaisParaCentavos(preco) };
      });
      const body = {
        nome: d.get('nome'),
        category_id: d.get('category_id') || null,
        descricao: d.get('descricao') || null,
        preco_centavos: reaisParaCentavos(d.get('preco')),
        promocao_centavos: d.get('promocao') ? reaisParaCentavos(d.get('promocao')) : null,
        permite_meio_a_meio: d.get('meio_a_meio') === 'on',
        tamanhos: parseListaPreco(d.get('tamanhos') || ''),
        sabores: (d.get('sabores') || '').split('\n').map((s) => s.trim()).filter(Boolean),
        adicionais: parseListaPreco(d.get('adicionais') || ''),
      };
      try {
        if (p.id) await api('PATCH', `/api/menu/products/${p.id}`, body);
        else await api('POST', '/api/menu/products', body);
        mostrarMsg('Produto salvo.', 'ok'); render();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  };
  $view.querySelector('#btn-novo-produto').addEventListener('click', () => formProduto(null));
  $view.querySelectorAll('[data-prod-edit]').forEach((b) => b.addEventListener('click', () => {
    formProduto(prods.produtos.find((x) => x.id === b.dataset.prodEdit));
  }));
  $view.querySelectorAll('[data-prod-toggle]').forEach((b) => b.addEventListener('click', async () => {
    const p = prods.produtos.find((x) => x.id === b.dataset.prodToggle);
    try { await api('PATCH', `/api/menu/products/${p.id}`, { ativo: !p.ativo }); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelectorAll('[data-prod-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm('Excluir este produto?')) return;
    try { await api('DELETE', `/api/menu/products/${b.dataset.prodDel}`); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
}

/* ---------------- pedidos ---------------- */

async function renderPedidos() {
  const [pedidos, prods] = await Promise.all([
    api('GET', '/api/orders'),
    api('GET', '/api/menu/products'),
  ]);
  state.dados.produtos = prods.produtos;
  const filtro = state.dados.filtroPedidos || '';
  const lista = filtro ? pedidos.pedidos.filter((p) => p.status === filtro) : pedidos.pedidos;
  $view.innerHTML = `
    <div class="card"><h2>Pedidos</h2>
      <div class="acoes">
        <select id="filtro-status"><option value="">Todos os status</option>
          ${['novo', 'confirmado', 'preparando', 'pronto', 'saiu_para_entrega', 'concluido', 'cancelado'].map((s) =>
            `<option ${filtro === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <button id="btn-novo-pedido">Novo pedido (manual)</button>
      </div>
      <div id="form-pedido"></div>
      <table><thead><tr><th>#</th><th>Cliente</th><th>Itens</th><th>Status</th><th>Pagamento</th><th>Total</th><th></th></tr></thead><tbody>
        ${lista.map((p) => `<tr><td>${p.numero}</td><td>${esc(p.nome_cliente || '—')}</td>
        <td>${p.itens.map((i) => `${i.quantidade}× ${esc(i.nome_produto)}${i.tamanho ? ` (${esc(i.tamanho)})` : ''}`).join('<br>')}</td>
        <td><span class="tag ${p.status}">${esc(p.status)}</span></td>
        <td>${esc(p.metodo_pagamento || '—')} · ${esc(p.status_pagamento)}</td>
        <td>${brl(p.total_centavos)}</td>
        <td><div class="acoes">
          ${p.status !== 'concluido' && p.status !== 'cancelado' ? `<button class="secundario pequeno" data-avancar="${p.id}">Avançar</button>` : ''}
          ${p.status !== 'concluido' && p.status !== 'cancelado' ? `<button class="perigo pequeno" data-cancelar="${p.id}">Cancelar</button>` : ''}
        </div></td></tr>`).join('')}
      </tbody></table>
      ${lista.length === 0 ? '<p class="muted">Nenhum pedido neste filtro.</p>' : ''}
    </div>`;

  $view.querySelector('#filtro-status').addEventListener('change', (e) => {
    state.dados.filtroPedidos = e.target.value; render();
  });
  $view.querySelectorAll('[data-avancar]').forEach((b) => b.addEventListener('click', async () => {
    try { await api('POST', `/api/orders/${b.dataset.avancar}/advance`, {}); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelectorAll('[data-cancelar]').forEach((b) => b.addEventListener('click', async () => {
    const motivo = window.prompt('Motivo do cancelamento (obrigatório):');
    if (!motivo) return;
    try { await api('POST', `/api/orders/${b.dataset.cancelar}/cancel`, { motivo }); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelector('#btn-novo-pedido').addEventListener('click', () => renderFormPedido(prods.produtos));
}

function renderFormPedido(produtos) {
  const carrinho = [];
  const box = document.getElementById('form-pedido');
  box.innerHTML = `<form id="f-pedido">
    <h3>Novo pedido</h3>
    <div class="linha">
      <label>Produto <select id="sel-produto">
        ${produtos.map((p) => `<option value="${p.id}">${esc(p.nome)} — ${brl(p.preco_centavos)}</option>`).join('')}
      </select></label>
      <label>Tamanho <input id="sel-tamanho" placeholder="ex.: grande"></label>
      <label>Sabor <input id="sel-sabor" placeholder="ex.: calabresa"></label>
      <label>Quantidade <input id="sel-qtd" type="number" min="1" value="1"></label>
    </div>
    <div class="acoes"><button type="button" id="btn-add-item">Adicionar item</button></div>
    <div id="carrinho"><p class="muted">Nenhum item ainda.</p></div>
    <div class="linha">
      <label>Nome do cliente <input name="nome_cliente"></label>
      <label>WhatsApp <input name="whatsapp" placeholder="5511999999999"></label>
    </div>
    <label>Endereço de entrega <input name="endereco"></label>
    <div class="linha">
      <label>Tipo <select name="tipo"><option value="entrega">Entrega</option><option value="retirada">Retirada</option></select></label>
      <label>Pagamento <select name="metodo_pagamento"><option value="pix">PIX</option><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão na entrega</option></select></label>
      <label>Troco para (R$, só dinheiro) <input name="troco" placeholder="100,00"></label>
    </div>
    <label>Observações <input name="observacoes"></label>
    <div class="acoes"><button type="submit">Criar pedido</button></div></form>`;

  const desenharCarrinho = () => {
    document.getElementById('carrinho').innerHTML = carrinho.length
      ? `<ul>${carrinho.map((i, idx) => `<li>${i.quantidade}× ${esc(i.nome)}${i.tamanho ? ` (${esc(i.tamanho)})` : ''}${i.sabor ? ` — ${esc(i.sabor)}` : ''} <button type="button" class="secundario pequeno" data-remover="${idx}">remover</button></li>`).join('')}</ul>`
      : '<p class="muted">Nenhum item ainda.</p>';
    document.querySelectorAll('[data-remover]').forEach((b) => b.addEventListener('click', () => {
      carrinho.splice(Number(b.dataset.remover), 1); desenharCarrinho();
    }));
  };
  document.getElementById('btn-add-item').addEventListener('click', () => {
    const id = document.getElementById('sel-produto').value;
    const p = produtos.find((x) => x.id === id);
    const qtd = Number(document.getElementById('sel-qtd').value) || 1;
    carrinho.push({
      produtoId: p.id, nome: p.nome,
      tamanho: document.getElementById('sel-tamanho').value || undefined,
      sabor: document.getElementById('sel-sabor').value || undefined,
      quantidade: qtd, adicionais: [],
    });
    desenharCarrinho();
  });
  document.getElementById('f-pedido').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!carrinho.length) { mostrarMsg('Adicione ao menos um item.', 'erro'); return; }
    const d = new FormData(e.target);
    const troco = reaisParaCentavos(d.get('troco'));
    try {
      const out = await api('POST', '/api/orders', {
        tipo: d.get('tipo'), metodo_pagamento: d.get('metodo_pagamento'),
        nome_cliente: d.get('nome_cliente') || undefined,
        endereco_entrega: d.get('endereco') || undefined,
        observacoes: d.get('observacoes') || undefined,
        troco_para_centavos: troco,
        customer: d.get('whatsapp') ? { nome: d.get('nome_cliente') || undefined, whatsapp: d.get('whatsapp'), endereco: d.get('endereco') || undefined } : undefined,
        itens: carrinho.map(({ nome, ...resto }) => resto),
      });
      mostrarMsg(`Pedido #${out.pedido.numero} criado — total ${brl(out.pedido.total_centavos)}${out.pedido.metodo_pagamento === 'pix' ? ' (PIX pendente: aprove o pagamento em Pagamentos antes do preparo).' : '.'}`, 'ok');
      render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
}

/* ---------------- clientes / pagamentos / cozinha ---------------- */

async function renderClientes() {
  const out = await api('GET', '/api/customers');
  $view.innerHTML = `
    <div class="card"><h2>Clientes</h2>
      <form id="f-cli" class="linha" style="align-items:end">
        <label>Nome <input name="nome"></label>
        <label>WhatsApp <input name="whatsapp" required placeholder="5511999999999"></label>
        <label>Endereço <input name="endereco"></label>
        <div><button type="submit">Cadastrar</button></div>
      </form>
      <table><thead><tr><th>Nome</th><th>WhatsApp</th><th>Endereço</th><th>Pedidos</th><th>Total comprado</th></tr></thead><tbody>
        ${out.clientes.map((c) => `<tr><td>${esc(c.nome || '—')}</td><td>${esc(c.whatsapp)}</td><td>${esc(c.endereco || '—')}</td>
        <td>${c.total_pedidos}</td><td>${brl(c.total_centavos)}</td></tr>`).join('')}
      </tbody></table>
      ${out.clientes.length === 0 ? '<p class="muted">Nenhum cliente ainda.</p>' : ''}
    </div>`;
  $view.querySelector('#f-cli').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    try {
      await api('POST', '/api/customers', { nome: d.get('nome') || undefined, whatsapp: d.get('whatsapp'), endereco: d.get('endereco') || undefined });
      mostrarMsg('Cliente cadastrado.', 'ok'); render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
}

async function renderPagamentos() {
  const out = await api('GET', '/api/payments');
  $view.innerHTML = `
    <div class="card"><h2>Pagamentos</h2>
      <p class="muted">O PIX nunca é confirmado automaticamente: um pagamento PIX começa como pendente e só libera o pedido após a aprovação manual aqui.</p>
      <table><thead><tr><th>Pedido</th><th>Método</th><th>Status</th><th>Valor</th><th></th></tr></thead><tbody>
        ${out.pagamentos.map((p) => `<tr><td>#${p.pedido_numero}</td><td>${esc(p.metodo)}</td>
        <td><span class="tag ${p.status}">${esc(p.status)}</span></td><td>${brl(p.valor_centavos)}</td>
        <td>${p.status === 'pendente' ? `<div class="acoes">
          <button class="pequeno" data-aprovar="${p.id}">Aprovar</button>
          <button class="perigo pequeno" data-recusar="${p.id}">Recusar</button></div>` : ''}</td></tr>`).join('')}
      </tbody></table>
      ${out.pagamentos.length === 0 ? '<p class="muted">Nenhum pagamento ainda.</p>' : ''}
    </div>`;
  $view.querySelectorAll('[data-aprovar]').forEach((b) => b.addEventListener('click', async () => {
    try { await api('POST', `/api/payments/${b.dataset.aprovar}/approve`, {}); mostrarMsg('Pagamento aprovado. O pedido já pode ir para a cozinha.', 'ok'); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelectorAll('[data-recusar]').forEach((b) => b.addEventListener('click', async () => {
    try { await api('POST', `/api/payments/${b.dataset.recusar}/reject`, {}); mostrarMsg('Pagamento recusado.', 'ok'); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
}

async function renderCozinha() {
  const out = await api('GET', '/api/kitchen');
  const colunas = [
    ['novo', 'Novos'], ['confirmado', 'Confirmados'], ['preparando', 'Preparando'],
    ['pronto', 'Prontos'], ['saiu_para_entrega', 'Saiu p/ entrega'],
  ];
  $view.innerHTML = `
    <div class="card"><h2>Cozinha — pedidos ao vivo</h2>
      <div class="kanban">
        ${colunas.map(([chave, rotulo]) => `<div class="coluna"><h3>${rotulo} (${out.colunas[chave].length})</h3>
          ${out.colunas[chave].map((p) => `<div class="pedido">
            <strong>#${p.numero} — ${esc(p.nome_cliente || '—')}</strong><br>
            ${p.itens.map((i) => `${i.quantidade}× ${esc(i.nome_produto)}${i.tamanho ? ` (${esc(i.tamanho)})` : ''}${i.sabor ? ` — ${esc(i.sabor)}` : ''}`).join('<br>')}
            ${p.observacoes ? `<br><span class="muted">Obs.: ${esc(p.observacoes)}</span>` : ''}
            <br><span class="muted">${esc(p.metodo_pagamento || '')} · ${esc(p.status_pagamento)} · ${brl(p.total_centavos)}</span>
            <div class="acoes"><button class="pequeno" data-avancar="${p.id}">Avançar</button></div>
          </div>`).join('') || '<p class="muted">Vazio.</p>'}
        </div>`).join('')}
      </div>
    </div>`;
  $view.querySelectorAll('[data-avancar]').forEach((b) => b.addEventListener('click', async () => {
    try { await api('POST', `/api/orders/${b.dataset.avancar}/advance`, {}); render(); }
    catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
}

/* ---------------- configurações / whatsapp / admin / auditoria ---------------- */

async function renderConfig() {
  const r = state.restaurante;
  if (!r) { $view.innerHTML = '<div class="card"><p class="muted">O Super Admin não tem restaurante próprio.</p></div>'; return; }
  const me = await api('GET', `/api/restaurants/${r.id}`);
  const rest = me.restaurante;
  $view.innerHTML = `
    <div class="card"><h2>Configurações — ${esc(rest.nome)}</h2>
      <form id="f-config">
        <div class="linha">
          <label>Nome <input name="nome" value="${esc(rest.nome)}" required></label>
          <label>Telefone <input name="telefone" value="${esc(rest.telefone || '')}"></label>
        </div>
        <label>E-mail <input name="email" type="email" value="${esc(rest.email || '')}"></label>
        <label>Endereço <input name="endereco" value="${esc(rest.endereco || '')}"></label>
        <div class="linha">
          <label>Taxa de entrega (R$) <input name="taxa_entrega_centavos" value="${centavosParaReais(rest.taxa_entrega_centavos)}"></label>
          <label>Pedido mínimo (R$) <input name="pedido_minimo_centavos" value="${centavosParaReais(rest.pedido_minimo_centavos)}"></label>
          <label>Tempo de preparo (min) <input name="tempo_preparo_minutos" type="number" min="0" value="${rest.tempo_preparo_minutos ?? ''}"></label>
        </div>
        <div class="linha">
          <label>Abertura <input name="horario_abertura" value="${esc(rest.horario_abertura || '')}" placeholder="18:00"></label>
          <label>Fechamento <input name="horario_fechamento" value="${esc(rest.horario_fechamento || '')}" placeholder="23:00"></label>
          <label><input type="checkbox" name="aceita_retirada" ${rest.aceita_retirada ? 'checked' : ''} style="width:auto"> Aceita retirada</label>
        </div>
        <label>Chave PIX <input name="pix_chave" value="${esc(rest.pix_chave || '')}"></label>
        <label>Instruções do PIX <textarea name="pix_instrucoes" rows="2">${esc(rest.pix_instrucoes || '')}</textarea></label>
        <label><input type="checkbox" name="dinheiro_entra_em_producao" ${rest.dinheiro_entra_em_producao ? 'checked' : ''} style="width:auto"> Pedido em dinheiro vai direto para a cozinha, sem confirmação</label>
        <label><input type="checkbox" name="cartao_entra_em_producao" ${rest.cartao_entra_em_producao ? 'checked' : ''} style="width:auto"> Pedido no cartão vai direto para a cozinha, sem confirmação</label>
        <div class="acoes"><button type="submit">Salvar configurações</button></div>
      </form>
    </div>`;
  $view.querySelector('#f-config').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const body = {
      nome: d.get('nome'), telefone: d.get('telefone') || null, email: d.get('email') || null,
      endereco: d.get('endereco') || null,
      taxa_entrega_centavos: reaisParaCentavos(d.get('taxa_entrega_centavos')) ?? 0,
      pedido_minimo_centavos: reaisParaCentavos(d.get('pedido_minimo_centavos')) ?? 0,
      tempo_preparo_minutos: d.get('tempo_preparo_minutos') === '' ? null : Number(d.get('tempo_preparo_minutos')),
      horario_abertura: d.get('horario_abertura') || null,
      horario_fechamento: d.get('horario_fechamento') || null,
      aceita_retirada: d.get('aceita_retirada') === 'on',
      pix_chave: d.get('pix_chave') || null,
      pix_instrucoes: d.get('pix_instrucoes') || null,
      dinheiro_entra_em_producao: d.get('dinheiro_entra_em_producao') === 'on',
      cartao_entra_em_producao: d.get('cartao_entra_em_producao') === 'on',
    };
    try {
      const out = await api('PATCH', `/api/restaurants/${rest.id}`, body);
      state.restaurante = out.restaurante;
      mostrarMsg('Configurações salvas.', 'ok'); render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
}

async function renderWhatsapp() {
  const out = await api('GET', '/api/whatsapp/config');
  const c = out.configuracao || {};
  const emb = out.embedded_signup_configurado;
  const embPronto = emb && c.embedded_config_id;
  $view.innerHTML = `
    <div class="card"><h2>WhatsApp — conexão oficial</h2>
      <p class="muted">Status atual: <strong>${esc(c.status || 'desconectado')}</strong> · Conexão configurada: <strong>${out.token_configurado || out.token_restaurante_configurado ? 'sim' : 'não'}</strong>.</p>
      <p class="muted">Para receber pedidos pelo WhatsApp, o restaurante conecta um número da Meta. O número de teste da Meta é gratuito e não exige verificação empresarial; o número comercial de produção exige conta comercial verificada.</p>
      ${embPronto ? `
      <div class="acoes" style="margin-bottom:12px"><button type="button" id="b-emb">Conectar com WhatsApp</button></div>
      <p class="muted">Conecta o número do restaurante pela conta da Meta (Embedded Signup). O token fica guardado cifrado no servidor e nunca aparece nesta tela.</p>`
      : emb ? `
      <p class="muted">O Embedded Signup está configurado no servidor, mas falta o <strong>ID da configuração</strong> criado no painel da Meta. Informe-o no campo abaixo e salve para ativar o botão "Conectar com WhatsApp".</p>`
      : `
      <p class="muted">O Embedded Signup ainda não está configurado no servidor (precisa do app da Meta). Enquanto isso, use a configuração manual abaixo com o número de teste da Meta.</p>`}
      <form id="f-wa">
        <label>Phone Number ID <input name="phone_number_id" value="${esc(c.phone_number_id || '')}"></label>
        <label>WABA ID <input name="waba_id" value="${esc(c.waba_id || '')}"></label>
        <label>Número exibido <input name="numero_exibicao" value="${esc(c.numero_exibicao || '')}"></label>
        <label>ID da configuração do Embedded Signup <input name="embedded_config_id" value="${esc(c.embedded_config_id || '')}" placeholder="criado no painel da Meta"></label>
        <label>Status <select name="status">
          ${['desconectado', 'teste', 'conectado'].map((s) => `<option ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></label>
        <div class="acoes"><button type="submit">Salvar configuração</button></div>
      </form>
    </div>`;
  $view.querySelector('#f-wa').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    try {
      await api('PUT', '/api/whatsapp/config', {
        phone_number_id: d.get('phone_number_id') || null,
        waba_id: d.get('waba_id') || null,
        numero_exibicao: d.get('numero_exibicao') || null,
        embedded_config_id: d.get('embedded_config_id') || null,
        status: d.get('status'),
      });
      mostrarMsg('Configuração do WhatsApp salva.', 'ok'); render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
  const btnEmb = $view.querySelector('#b-emb');
  if (btnEmb) btnEmb.addEventListener('click', async () => {
    try {
      await carregarSdkFacebook(out.meta_app_id);
      window.FB.login(async (resp) => {
        try {
          if (!resp.authResponse || !resp.authResponse.code) { mostrarMsg('Conexão cancelada ou não autorizada.', 'erro'); return; }
          const r = await api('POST', '/api/whatsapp/embedded-signup/exchange', { code: resp.authResponse.code });
          mostrarMsg(`WhatsApp conectado! Número ${r.configuracao.numero_exibicao || ''} pronto para testes.`, 'ok');
          render();
        } catch (err) { mostrarMsg(err.message, 'erro'); }
      }, { config_id: c.embedded_config_id, response_type: 'code', override_default_response_type: true, scope: 'whatsapp_business_management,whatsapp_business_messaging' });
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  });
}

/** Carrega o SDK do Facebook (login do Embedded Signup) sob demanda. */
function carregarSdkFacebook(appId) {
  return new Promise((resolve, reject) => {
    if (window.FB) return resolve();
    window.fbAsyncInit = () => { window.FB.init({ appId, autoLogAppEvents: true, xfbml: true, version: 'v21.0' }); resolve(); };
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/pt_BR/sdk.js';
    s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
    s.onerror = () => reject(new Error('não foi possível carregar o SDK do Facebook'));
    document.head.appendChild(s);
  });
}

async function renderAdmin() {
  const out = await api('GET', '/api/restaurants');
  $view.innerHTML = `
    <div class="card"><h2>Super Admin — Restaurantes</h2>
      <div class="acoes"><button id="btn-novo-rest">+ Adicionar restaurante</button></div>
      <div id="form-rest"></div>
      <table><thead><tr><th>Restaurante</th><th>Contato</th><th>Plano</th><th>Ativo</th><th></th></tr></thead><tbody>
        ${out.restaurantes.map((r) => `<tr><td><strong>${esc(r.nome)}</strong><br><span class="muted">${esc(r.cnpj || '')}</span></td>
        <td>${esc(r.email || '—')}<br>${esc(r.telefone || '')}</td><td>${esc(r.plano || '—')}</td><td>${r.ativo ? 'sim' : 'não'}</td>
        <td><div class="acoes">
          <button class="secundario pequeno" data-rest-edit="${r.id}">Editar</button>
          <button class="secundario pequeno" data-rest-user="${r.id}">Criar dono</button>
          <button class="secundario pequeno" data-rest-toggle="${r.id}">${r.ativo ? 'Desativar' : 'Ativar'}</button>
          <button class="perigo pequeno" data-rest-del="${r.id}">Excluir</button>
        </div></td></tr>`).join('')}
      </tbody></table>
    </div>`;

  const formRest = (r) => {
    document.getElementById('form-rest').innerHTML = `<form id="f-rest">
      <h3>${r ? 'Editar restaurante' : 'Novo restaurante'}</h3>
      <label>Nome <input name="nome" value="${esc(r ? r.nome : '')}" required></label>
      <div class="linha">
        <label>CNPJ (opcional, 14 dígitos) <input name="cnpj" value="${esc(r ? (r.cnpj || '') : '')}"></label>
        <label>Telefone <input name="telefone" value="${esc(r ? (r.telefone || '') : '')}"></label>
      </div>
      <label>E-mail <input name="email" type="email" value="${esc(r ? (r.email || '') : '')}"></label>
      <label>Endereço <input name="endereco" value="${esc(r ? (r.endereco || '') : '')}"></label>
      ${r ? '' : `<h3>Conta do dono</h3>
      <label>Nome do dono <input name="owner_nome" required></label>
      <div class="linha">
        <label>E-mail do dono <input name="owner_email" type="email" required></label>
        <label>Senha do dono (mínimo 8 caracteres) <input name="owner_senha" type="password" required minlength="8"></label>
      </div>`}
      <div class="acoes"><button type="submit">${r ? 'Salvar alterações' : 'Criar restaurante e dono'}</button>
      <button type="button" class="secundario" id="btn-cancelar-rest">Cancelar</button></div></form>`;
    document.getElementById('btn-cancelar-rest').addEventListener('click', () => render());
    document.getElementById('f-rest').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      try {
        if (r) {
          await api('PATCH', `/api/restaurants/${r.id}`, {
            nome: d.get('nome'), cnpj: d.get('cnpj') || null, telefone: d.get('telefone') || null,
            email: d.get('email') || null, endereco: d.get('endereco') || null,
          });
          mostrarMsg('Restaurante atualizado.', 'ok');
        } else {
          await api('POST', '/api/restaurants', {
            nome: d.get('nome'), cnpj: d.get('cnpj') || undefined, telefone: d.get('telefone') || undefined,
            email: d.get('email') || undefined, endereco: d.get('endereco') || undefined,
            owner: { nome: d.get('owner_nome'), email: d.get('owner_email'), senha: d.get('owner_senha') },
          });
          mostrarMsg('Restaurante e conta do dono criados.', 'ok');
        }
        render();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  };
  $view.querySelector('#btn-novo-rest').addEventListener('click', () => formRest(null));
  $view.querySelectorAll('[data-rest-edit]').forEach((b) => b.addEventListener('click', () => {
    formRest(out.restaurantes.find((x) => x.id === b.dataset.restEdit));
  }));
  $view.querySelectorAll('[data-rest-user]').forEach((b) => b.addEventListener('click', () => {
    const r = out.restaurantes.find((x) => x.id === b.dataset.restUser);
    document.getElementById('form-rest').innerHTML = `<form id="f-user">
      <h3>Criar conta para ${esc(r.nome)}</h3>
      <label>Nome <input name="nome" required></label>
      <div class="linha">
        <label>E-mail <input name="email" type="email" required></label>
        <label>Senha (mínimo 8 caracteres) <input name="senha" type="password" required minlength="8"></label>
        <label>Papel <select name="papel"><option value="owner">Dono</option><option value="manager">Gerente</option><option value="kitchen">Cozinha</option></select></label>
      </div>
      <div class="acoes"><button type="submit">Criar conta</button>
      <button type="button" class="secundario" id="btn-cancelar-user">Cancelar</button></div></form>`;
    document.getElementById('btn-cancelar-user').addEventListener('click', () => render());
    document.getElementById('f-user').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      try {
        await api('POST', `/api/restaurants/${r.id}/users`, {
          nome: d.get('nome'), email: d.get('email'), senha: d.get('senha'), papel: d.get('papel'),
        });
        mostrarMsg('Conta criada.', 'ok'); render();
      } catch (err) { mostrarMsg(err.message, 'erro'); }
    });
  }));
  $view.querySelectorAll('[data-rest-toggle]').forEach((b) => b.addEventListener('click', async () => {
    const r = out.restaurantes.find((x) => x.id === b.dataset.restToggle);
    try {
      await api('POST', `/api/restaurants/${r.id}/${r.ativo ? 'deactivate' : 'activate'}`, {});
      mostrarMsg(r.ativo ? 'Restaurante desativado (dados preservados).' : 'Restaurante reativado.', 'ok');
      render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
  $view.querySelectorAll('[data-rest-del]').forEach((b) => b.addEventListener('click', async () => {
    const r = out.restaurantes.find((x) => x.id === b.dataset.restDel);
    const conf = window.prompt(`Para excluir "${r.nome}" definitivamente, digite o nome exato do restaurante:`);
    if (conf === null) return;
    try {
      await api('DELETE', `/api/restaurants/${r.id}`, { confirmacao: conf });
      mostrarMsg('Restaurante excluído.', 'ok'); render();
    } catch (err) { mostrarMsg(err.message, 'erro'); }
  }));
}

async function renderAuditoria() {
  const out = await api('GET', '/api/audit');
  $view.innerHTML = `
    <div class="card"><h2>Auditoria</h2>
      <table><thead><tr><th>Quando</th><th>Ação</th><th>Entidade</th><th>Detalhe</th></tr></thead><tbody>
        ${out.auditoria.map((a) => `<tr><td>${esc(new Date(a.created_at).toLocaleString('pt-BR'))}</td>
        <td>${esc(a.acao)}</td><td>${esc(a.entidade || '')}</td><td class="muted">${esc(JSON.stringify(a.detalhe || {}))}</td></tr>`).join('')}
      </tbody></table>
      ${out.auditoria.length === 0 ? '<p class="muted">Nenhum evento registrado.</p>' : ''}
    </div>`;
}

/* ---------------- início ---------------- */

(async function init() {
  if (state.token) {
    const ok = await carregarSessao();
    if (ok) {
      state.view = state.usuario.papel === 'super_admin' ? 'admin' : 'dashboard';
      mostrarMsg('');
      render();
      return;
    }
  }
  state.view = 'auth';
  render();
})();
