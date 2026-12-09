'use strict';
// PedidoFlow — produção — API HTTP (Node stdlib, sem framework).
// Todas as rotas de dados exigem sessão válida; o tenant é imposto
// no servidor (SET LOCAL app.restaurant_id + RLS) e nunca vem do
// corpo da requisição. Preços/totais são sempre recalculados no
// servidor a partir do cardápio real — nunca confiados do cliente.

const { withSession, ADMIN_CTX } = require('./session');
const auth = require('./auth');
const { auditLog } = require('./audit');
const { cifrarTexto, decifrarTexto } = require('./crypto');
const domain = require('../../src/domain');
const wa = require('../../src/whatsapp');
const chatbot = require('./chatbot');
const {
  ApiError, badRequest, unauthorized, forbidden, notFound, conflict,
  isEmail, isUuid, isNonEmptyString, isOptionalString, isInt, isCnpj,
} = require('./validation');

const ORDER_FLOW = ['novo', 'confirmado', 'preparando', 'pronto', 'saiu_para_entrega', 'concluido'];
const NEXT_STATUS = { novo: 'confirmado', confirmado: 'preparando', preparando: 'pronto', pronto: 'saiu_para_entrega', saiu_para_entrega: 'concluido' };

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function sendError(res, err) {
  if (err instanceof ApiError) {
    sendJson(res, err.status, { erro: err.message, codigo: err.code });
    return;
  }
  console.error('[pedidoflow] erro interno:', err && err.stack ? err.stack : err);
  sendJson(res, 500, { erro: 'erro interno do servidor', codigo: 'erro_interno' });
}

function readBody(req, { raw = false } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1024 * 1024) { reject(badRequest('corpo muito grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      if (raw) return resolve(buf);
      if (buf.length === 0) return resolve({});
      try { resolve(JSON.parse(buf.toString('utf8'))); }
      catch { reject(badRequest('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  }
  return out;
}

function getToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return parseCookies(req).pf_session || null;
}

function sessionCookie(token, { secure, maxAgeSec }) {
  let c = `pf_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
  if (secure) c += '; Secure';
  return c;
}

function publicRestaurant(row) {
  if (!row) return null;
  const { ...rest } = row;
  return rest;
}

function ctxFor(user) {
  return {
    restaurantId: user.papel === 'super_admin' ? '' : (user.restaurant_id || ''),
    isSuperAdmin: user.papel === 'super_admin',
    sessionTokenHash: '',
  };
}

function requireRoles(user, roles) {
  if (!user) throw unauthorized();
  if (!roles.includes(user.papel)) throw forbidden('papel sem permissão para esta operação');
}

/** Carrega o cardápio do tenant no formato esperado por src/domain.js. */
async function loadMenu(client, restaurantId) {
  const prods = await client.query(
    `SELECT p.id, p.restaurant_id, p.nome, p.preco_centavos, p.promocao_centavos, p.ativo, c.nome AS categoria
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.restaurant_id = $1 ORDER BY p.nome`,
    [restaurantId],
  );
  const sizes = await client.query(
    `SELECT product_id, nome, preco_centavos FROM product_sizes WHERE restaurant_id = $1`,
    [restaurantId],
  );
  const flavors = await client.query(
    `SELECT product_id, nome FROM product_flavors WHERE restaurant_id = $1`,
    [restaurantId],
  );
  const toppings = await client.query(
    `SELECT product_id, id, nome, preco_centavos FROM product_toppings WHERE restaurant_id = $1`,
    [restaurantId],
  );
  const produtos = prods.rows.map((p) => {
    const ps = sizes.rows.filter((s) => s.product_id === p.id);
    const precosPorTamanho = ps.length > 0
      ? Object.fromEntries(ps.map((s) => [s.nome, s.preco_centavos]))
      : null;
    return {
      id: p.id, restaurantId: p.restaurant_id, nome: p.nome, ativo: p.ativo,
      categoria: p.categoria || 'Cardápio',
      preco: p.promocao_centavos !== null && p.promocao_centavos !== undefined ? p.promocao_centavos : p.preco_centavos,
      precosPorTamanho,
      sabores: flavors.rows.filter((f) => f.product_id === p.id).map((f) => f.nome),
      adicionais: toppings.rows.filter((t) => t.product_id === p.id)
        .map((t) => ({ id: t.id, nome: t.nome, preco: t.preco_centavos })),
    };
  });
  return { restaurantId, produtos };
}

/**
 * Cria o pedido do WhatsApp a partir do carrinho já validado (itens e
 * totais recalculados no servidor a partir do cardápio real). Devolve
 * { pedido, total_centavos }. O chamador decide quando chamar: só após
 * a confirmação do cliente no chatbot.
 */
async function criarPedidoWhatsApp(client, { restaurantId, customerId, carrinho, tipo, endereco, nomeCliente }) {
  const menu = await loadMenu(client, restaurantId);
  const rest = await client.query('SELECT taxa_entrega_centavos FROM restaurants WHERE id = $1', [restaurantId]);
  const pedido = {
    restaurantId,
    itens: carrinho.map((it) => ({ ...it, adicionais: it.adicionais || [] })),
    taxaEntrega: tipo === 'retirada' ? 0 : rest.rows[0].taxa_entrega_centavos,
    desconto: 0,
  };
  const calc = domain.calcularTotalPeloCardapio(pedido, menu);
  const num = await client.query('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM orders WHERE restaurant_id = $1', [restaurantId]);
  const subtotal = calc.itens.reduce((s, i) => s + i.subtotal, 0);
  const order = await client.query(
    `INSERT INTO orders (restaurant_id, customer_id, numero, status, tipo, nome_cliente, endereco_entrega, subtotal_centavos, taxa_entrega_centavos, desconto_centavos, total_centavos, status_pagamento)
     VALUES ($1,$2,$3,'novo',$4,$5,$6,$7,$8,0,$9,'pendente') RETURNING *`,
    [restaurantId, customerId, num.rows[0].n, tipo, nomeCliente || null, endereco || null,
     subtotal, pedido.taxaEntrega, calc.total],
  );
  for (let i = 0; i < calc.itens.length; i++) {
    const item = calc.itens[i];
    const origem = carrinho[i] || {};
    await client.query(
      `INSERT INTO order_items (restaurant_id, order_id, product_id, nome_produto, tamanho, sabor, sabores, adicionais, quantidade, preco_unitario_centavos, subtotal_centavos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [restaurantId, order.rows[0].id, item.produtoId, item.nome, origem.tamanho || null, origem.sabor || null,
       origem.sabores || null, JSON.stringify(item.adicionais || []), item.quantidade, item.precoUnitario, item.subtotal],
    );
  }
  return { pedido: order.rows[0], total_centavos: calc.total };
}

function createApp(pool, options = {}) {
  const opts = {
    waAppSecret: options.waAppSecret || process.env.WA_APP_SECRET || '',
    waVerifyToken: options.waVerifyToken || process.env.WA_VERIFY_TOKEN || '',
    waAccessToken: options.waAccessToken || process.env.WA_ACCESS_TOKEN || '',
    metaAppId: options.metaAppId || process.env.META_APP_ID || '',
    metaAppSecret: options.metaAppSecret || process.env.META_APP_SECRET || '',
    waTokenKey: options.waTokenKey || process.env.WHATSAPP_TOKEN_KEY || '',
    cookieSecure: options.cookieSecure ?? (process.env.COOKIE_SECURE === 'true'),
    ...options,
  };

  async function loadUser(req) {
    const token = getToken(req);
    if (!token) return null;
    const user = await auth.validateSession(pool, token);
    return user ? { ...user, _token: token } : null;
  }

  async function requireAuth(req, roles) {
    const user = await loadUser(req);
    if (!user) throw unauthorized();
    if (roles) requireRoles(user, roles);
    return user;
  }

  // ---------- handlers ----------
  const handlers = {};

  handlers.health = async (req, res) => {
    await pool.query('SELECT 1');
    sendJson(res, 200, { ok: true, servico: 'pedidoflow-api', banco: 'conectado' });
  };

  handlers.setupSuperAdmin = async (req, res) => {
    const body = await readBody(req);
    const out = await auth.setupSuperAdmin(pool, body);
    res.setHeader('Set-Cookie', sessionCookie(out.token, { secure: opts.cookieSecure, maxAgeSec: 12 * 3600 }));
    // O token vai no corpo como em login/registro: o cliente web o
    // guarda como Bearer. Só o cookie não basta quando o cliente está
    // em outra origem (Pages x Workers): o cookie é SameSite=Lax e o
    // navegador não o envia no fetch entre origens.
    sendJson(res, 201, { usuario: out.user, token: out.token });
  };

  handlers.login = async (req, res) => {
    const body = await readBody(req);
    const out = await auth.login(pool, body);
    res.setHeader('Set-Cookie', sessionCookie(out.token, { secure: opts.cookieSecure, maxAgeSec: 12 * 3600 }));
    sendJson(res, 200, { usuario: out.user, token: out.token });
  };

  handlers.logout = async (req, res) => {
    const user = await loadUser(req);
    if (user) await auth.logout(pool, user._token);
    res.setHeader('Set-Cookie', 'pf_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    sendJson(res, 200, { ok: true });
  };

  handlers.recover = async (req, res) => {
    const body = await readBody(req);
    const out = await auth.recoverPassword(pool, body);
    sendJson(res, 200, out);
  };

  handlers.reset = async (req, res) => {
    const body = await readBody(req);
    await auth.resetPassword(pool, body);
    sendJson(res, 200, { ok: true });
  };

  handlers.me = async (req, res) => {
    const user = await requireAuth(req);
    let restaurant = null;
    if (user.restaurant_id) {
      restaurant = await withSession(pool, ctxFor(user), async (client) => {
        const r = await client.query('SELECT * FROM restaurants WHERE id = $1', [user.restaurant_id]);
        return r.rows[0] || null;
      });
    }
    sendJson(res, 200, { usuario: auth.publicUser(user), restaurante: publicRestaurant(restaurant) });
  };

  // ---------- restaurantes ----------
  handlers.listRestaurants = async (req, res) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      if (user.papel === 'super_admin') {
        const r = await client.query('SELECT * FROM restaurants ORDER BY nome');
        return r.rows;
      }
      const r = await client.query('SELECT * FROM restaurants WHERE id = $1', [user.restaurant_id]);
      return r.rows;
    });
    sendJson(res, 200, { restaurantes: rows.map(publicRestaurant) });
  };

  handlers.createRestaurant = async (req, res) => {
    const user = await requireAuth(req, ['super_admin']);
    const body = await readBody(req);
    const { nome, cnpj, telefone, email, endereco, owner } = body || {};
    if (!isNonEmptyString(nome, 150)) throw badRequest('nome do restaurante é obrigatório');
    if (cnpj !== undefined && !isCnpj(cnpj)) throw badRequest('CNPJ inválido (14 dígitos)');
    if (!owner || !isNonEmptyString(owner.nome, 100)) throw badRequest('nome do dono é obrigatório');
    if (!owner || !isEmail(owner.email)) throw badRequest('e-mail do dono inválido');
    if (!owner || typeof owner.senha !== 'string' || owner.senha.length < 8) throw badRequest('a senha do dono precisa ter ao menos 8 caracteres');
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const existente = await client.query('SELECT id FROM users WHERE email = $1', [owner.email.trim().toLowerCase()]);
      if (existente.rows.length > 0) throw conflict('já existe uma conta com este e-mail');
      const slugBase = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'restaurante';
      let slug = slugBase;
      for (let i = 2; ; i++) {
        const r = await client.query('SELECT id FROM restaurants WHERE slug = $1', [slug]);
        if (r.rows.length === 0) break;
        slug = `${slugBase}-${i}`;
      }
      const rest = await client.query(
        `INSERT INTO restaurants (nome, slug, cnpj, telefone, email, endereco) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [nome.trim(), slug, cnpj || null, telefone || null, email || null, endereco || null],
      );
      const restaurant = rest.rows[0];
      const ownerRow = await client.query(
        `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4,'owner') RETURNING *`,
        [restaurant.id, owner.nome.trim(), owner.email.trim().toLowerCase(), require('./crypto').hashPassword(owner.senha)],
      );
      await client.query('INSERT INTO wa_configs (restaurant_id) VALUES ($1) ON CONFLICT (restaurant_id) DO NOTHING', [restaurant.id]);
      await auditLog(client, { restaurantId: restaurant.id, actorId: user.id, acao: 'restaurant.create', entidade: 'restaurant', entidadeId: restaurant.id, detalhe: { nome: restaurant.nome } });
      return { restaurant, owner: auth.publicUser(ownerRow.rows[0]) };
    });
    sendJson(res, 201, { restaurante: publicRestaurant(out.restaurant), dono: out.owner });
  };

  handlers.getRestaurant = async (req, res, params) => {
    const user = await requireAuth(req);
    const id = params.id;
    if (!isUuid(id)) throw notFound();
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM restaurants WHERE id = $1', [id]);
      return r.rows[0] || null;
    });
    if (!row) throw notFound('restaurante não encontrado'); // 404 também para outro tenant: não revela existência
    sendJson(res, 200, { restaurante: publicRestaurant(row) });
  };

  handlers.patchRestaurant = async (req, res, params) => {
    const user = await requireAuth(req);
    const id = params.id;
    if (!isUuid(id)) throw notFound();
    const body = await readBody(req);
    const allowedAdmin = ['nome', 'cnpj', 'telefone', 'email', 'endereco', 'logo_url', 'plano', 'taxa_entrega_centavos', 'pedido_minimo_centavos', 'tempo_preparo_minutos', 'aceita_retirada', 'horario_abertura', 'horario_fechamento', 'pix_chave', 'pix_instrucoes', 'dinheiro_entra_em_producao', 'cartao_entra_em_producao'];
    const allowedOwner = ['nome', 'telefone', 'email', 'endereco', 'logo_url', 'taxa_entrega_centavos', 'pedido_minimo_centavos', 'tempo_preparo_minutos', 'aceita_retirada', 'horario_abertura', 'horario_fechamento', 'pix_chave', 'pix_instrucoes', 'dinheiro_entra_em_producao', 'cartao_entra_em_producao'];
    const allowed = user.papel === 'super_admin' ? allowedAdmin : allowedOwner;
    if (user.papel !== 'super_admin' && user.restaurant_id !== id) throw notFound('restaurante não encontrado');
    const sets = [];
    const values = [];
    for (const key of allowed) {
      if (body[key] === undefined) continue;
      if ((key === 'taxa_entrega_centavos' || key === 'pedido_minimo_centavos' || key === 'tempo_preparo_minutos') && !isInt(body[key], 0)) throw badRequest(`${key} inválido`);
      if (key === 'cnpj' && !isCnpj(body[key])) throw badRequest('CNPJ inválido');
      if ((key === 'nome' || key === 'email') && !isNonEmptyString(body[key], 200)) throw badRequest(`${key} inválido`);
      values.push(body[key]);
      sets.push(`${key} = $${values.length}`);
    }
    if (sets.length === 0) throw badRequest('nenhum campo válido para atualizar');
    const row = await withSession(pool, ctxFor(user), async (client) => {
      values.push(id);
      const r = await client.query(`UPDATE restaurants SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`, values);
      if (r.rows.length === 0) throw notFound('restaurante não encontrado');
      await auditLog(client, { restaurantId: id, actorId: user.id, acao: 'restaurant.update', entidade: 'restaurant', entidadeId: id, detalhe: { campos: sets.map((s) => s.split(' ')[0]) } });
      return r.rows[0];
    });
    sendJson(res, 200, { restaurante: publicRestaurant(row) });
  };

  handlers.setRestaurantActive = async (req, res, params, ativo) => {
    const user = await requireAuth(req, ['super_admin']);
    const id = params.id;
    if (!isUuid(id)) throw notFound();
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('UPDATE restaurants SET ativo = $1, updated_at = now() WHERE id = $2 RETURNING *', [ativo, id]);
      if (r.rows.length === 0) throw notFound('restaurante não encontrado');
      if (!ativo) {
        // Desativar encerra as sessões ativas do restaurante na hora.
        await client.query(`UPDATE sessions SET revoked_at = now() WHERE restaurant_id = $1 AND revoked_at IS NULL`, [id]);
      }
      await auditLog(client, { restaurantId: id, actorId: user.id, acao: ativo ? 'restaurant.activate' : 'restaurant.deactivate', entidade: 'restaurant', entidadeId: id, detalhe: {} });
      return r.rows[0];
    });
    sendJson(res, 200, { restaurante: publicRestaurant(row) });
  };

  handlers.deleteRestaurant = async (req, res, params) => {
    const user = await requireAuth(req, ['super_admin']);
    const id = params.id;
    if (!isUuid(id)) throw notFound();
    const body = await readBody(req);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM restaurants WHERE id = $1', [id]);
      if (r.rows.length === 0) throw notFound('restaurante não encontrado');
      if (!body || body.confirmacao !== r.rows[0].nome) throw badRequest('confirmação inválida: digite o nome exato do restaurante');
      await auditLog(client, { restaurantId: id, actorId: user.id, acao: 'restaurant.delete', entidade: 'restaurant', entidadeId: id, detalhe: { nome: r.rows[0].nome } });
      await client.query('DELETE FROM restaurants WHERE id = $1', [id]);
      return r.rows[0];
    });
    sendJson(res, 200, { ok: true, removido: row.nome });
  };

  handlers.createRestaurantUser = async (req, res, params) => {
    const user = await requireAuth(req);
    const id = params.id;
    if (!isUuid(id)) throw notFound();
    if (user.papel !== 'super_admin' && user.restaurant_id !== id) throw forbidden('só o Super Admin ou o dono do restaurante');
    if (user.papel === 'kitchen') throw forbidden();
    const body = await readBody(req);
    const { nome, email, senha, papel } = body || {};
    if (!isNonEmptyString(nome, 100)) throw badRequest('nome é obrigatório');
    if (!isEmail(email)) throw badRequest('e-mail inválido');
    if (typeof senha !== 'string' || senha.length < 8) throw badRequest('a senha precisa ter ao menos 8 caracteres');
    if (!['owner', 'manager', 'kitchen'].includes(papel)) throw badRequest('papel inválido (owner, manager ou kitchen)');
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const rest = await client.query('SELECT id FROM restaurants WHERE id = $1', [id]);
      if (rest.rows.length === 0) throw notFound('restaurante não encontrado');
      const existente = await client.query('SELECT id FROM users WHERE email = $1', [email.trim().toLowerCase()]);
      if (existente.rows.length > 0) throw conflict('já existe uma conta com este e-mail');
      const u = await client.query(
        `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [id, nome.trim(), email.trim().toLowerCase(), require('./crypto').hashPassword(senha), papel],
      );
      await auditLog(client, { restaurantId: id, actorId: user.id, acao: 'user.create', entidade: 'user', entidadeId: u.rows[0].id, detalhe: { papel } });
      return u.rows[0];
    });
    sendJson(res, 201, { usuario: auth.publicUser(out) });
  };

  // ---------- dashboard ----------
  handlers.dashboard = async (req, res) => {
    const user = await requireAuth(req);
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `SELECT
           COUNT(*) FILTER (WHERE created_at >= date_trunc('day', now()))::int AS pedidos_hoje,
           COALESCE(SUM(total_centavos) FILTER (WHERE created_at >= date_trunc('day', now()) AND status <> 'cancelado'), 0)::int AS vendas_hoje_centavos,
           COUNT(*) FILTER (WHERE status = 'novo')::int AS aguardando,
           COUNT(*) FILTER (WHERE status IN ('confirmado','preparando','pronto','saiu_para_entrega'))::int AS em_producao,
           COUNT(*) FILTER (WHERE status = 'concluido')::int AS concluidos,
           COUNT(*) FILTER (WHERE created_at >= date_trunc('day', now()) AND status <> 'cancelado')::int AS pedidos_validos_hoje
         FROM orders`,
      );
      const row = r.rows[0];
      const recentes = await client.query(
        `SELECT id, numero, status, total_centavos, metodo_pagamento, status_pagamento, nome_cliente, created_at
         FROM orders ORDER BY created_at DESC LIMIT 10`,
      );
      return {
        pedidos_hoje: row.pedidos_hoje,
        vendas_hoje_centavos: row.vendas_hoje_centavos,
        aguardando: row.aguardando,
        em_producao: row.em_producao,
        concluidos: row.concluidos,
        ticket_medio_centavos: row.pedidos_validos_hoje > 0 ? Math.round(row.vendas_hoje_centavos / row.pedidos_validos_hoje) : 0,
        pedidos_recentes: recentes.rows,
      };
    });
    sendJson(res, 200, out);
  };

  // ---------- cardápio ----------
  function tenantId(user) {
    if (user.papel === 'super_admin') throw forbidden('o Super Admin não tem cardápio próprio');
    return user.restaurant_id;
  }

  handlers.listCategories = async (req, res) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM categories ORDER BY ordem, nome');
      return r.rows;
    });
    sendJson(res, 200, { categorias: rows });
  };

  handlers.createCategory = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (!isNonEmptyString(body.nome, 100)) throw badRequest('nome da categoria é obrigatório');
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        'INSERT INTO categories (restaurant_id, nome, ordem) VALUES ($1,$2,$3) RETURNING *',
        [tenantId(user), body.nome.trim(), isInt(body.ordem, 0) ? body.ordem : 0],
      );
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'menu.category_create', entidade: 'category', entidadeId: r.rows[0].id, detalhe: { nome: body.nome } });
      return r.rows[0];
    });
    sendJson(res, 201, { categoria: row });
  };

  handlers.patchCategory = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const sets = []; const values = [];
      if (body.nome !== undefined) { if (!isNonEmptyString(body.nome, 100)) throw badRequest('nome inválido'); values.push(body.nome.trim()); sets.push(`nome = $${values.length}`); }
      if (body.ativa !== undefined) { values.push(!!body.ativa); sets.push(`ativa = $${values.length}`); }
      if (body.ordem !== undefined) { if (!isInt(body.ordem, 0)) throw badRequest('ordem inválida'); values.push(body.ordem); sets.push(`ordem = $${values.length}`); }
      if (sets.length === 0) throw badRequest('nenhum campo válido');
      values.push(params.id);
      const r = await client.query(`UPDATE categories SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING *`, values);
      if (r.rows.length === 0) throw notFound('categoria não encontrada');
      return r.rows[0];
    });
    sendJson(res, 200, { categoria: row });
  };

  handlers.deleteCategory = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('DELETE FROM categories WHERE id = $1 RETURNING id', [params.id]);
      if (r.rows.length === 0) throw notFound('categoria não encontrada');
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'menu.category_delete', entidade: 'category', entidadeId: params.id, detalhe: {} });
    });
    sendJson(res, 200, { ok: true });
  };

  handlers.listProducts = async (req, res, params, query) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      let sql = 'SELECT * FROM products';
      const values = [];
      if (query.categoria) { values.push(query.categoria); sql += ` WHERE category_id = $${values.length}`; }
      if (query.ativo === 'true' || query.ativo === 'false') { values.push(query.ativo === 'true'); sql += `${values.length > 1 ? ' AND' : ' WHERE'} ativo = $${values.length}`; }
      sql += ' ORDER BY nome';
      const r = await client.query(sql, values);
      const out = [];
      for (const p of r.rows) {
        const sizes = await client.query('SELECT nome, preco_centavos FROM product_sizes WHERE product_id = $1 ORDER BY preco_centavos', [p.id]);
        const flavors = await client.query('SELECT nome FROM product_flavors WHERE product_id = $1 ORDER BY nome', [p.id]);
        const toppings = await client.query('SELECT id, nome, preco_centavos FROM product_toppings WHERE product_id = $1 ORDER BY nome', [p.id]);
        out.push({ ...p, tamanhos: sizes.rows, sabores: flavors.rows.map((f) => f.nome), adicionais: toppings.rows });
      }
      return out;
    });
    sendJson(res, 200, { produtos: rows });
  };

  async function saveProductChildren(client, restaurantId, productId, body) {
    await client.query('DELETE FROM product_sizes WHERE product_id = $1', [productId]);
    await client.query('DELETE FROM product_flavors WHERE product_id = $1', [productId]);
    await client.query('DELETE FROM product_toppings WHERE product_id = $1', [productId]);
    for (const s of body.tamanhos || []) {
      if (!isNonEmptyString(s.nome, 50) || !isInt(s.preco_centavos, 0)) throw badRequest('tamanho inválido');
      await client.query('INSERT INTO product_sizes (restaurant_id, product_id, nome, preco_centavos) VALUES ($1,$2,$3,$4)',
        [restaurantId, productId, s.nome.trim(), s.preco_centavos]);
    }
    for (const f of body.sabores || []) {
      if (!isNonEmptyString(f, 100)) throw badRequest('sabor inválido');
      await client.query('INSERT INTO product_flavors (restaurant_id, product_id, nome) VALUES ($1,$2,$3)',
        [restaurantId, productId, typeof f === 'string' ? f.trim() : f.nome.trim()]);
    }
    for (const t of body.adicionais || []) {
      if (!isNonEmptyString(t.nome, 100) || !isInt(t.preco_centavos, 0)) throw badRequest('adicional inválido');
      await client.query('INSERT INTO product_toppings (restaurant_id, product_id, nome, preco_centavos) VALUES ($1,$2,$3,$4)',
        [restaurantId, productId, t.nome.trim(), t.preco_centavos]);
    }
  }

  handlers.createProduct = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (!isNonEmptyString(body.nome, 150)) throw badRequest('nome do produto é obrigatório');
    if (body.preco_centavos !== undefined && body.preco_centavos !== null && !isInt(body.preco_centavos, 0)) throw badRequest('preço inválido');
    if (body.promocao_centavos !== undefined && body.promocao_centavos !== null && !isInt(body.promocao_centavos, 0)) throw badRequest('preço promocional inválido');
    if (body.category_id !== undefined && body.category_id !== null && !isUuid(body.category_id)) throw badRequest('categoria inválida');
    const row = await withSession(pool, ctxFor(user), async (client) => {
      if (body.category_id) {
        const c = await client.query('SELECT id FROM categories WHERE id = $1', [body.category_id]);
        if (c.rows.length === 0) throw badRequest('categoria não encontrada neste restaurante');
      }
      const r = await client.query(
        `INSERT INTO products (restaurant_id, category_id, nome, descricao, preco_centavos, imagem_url, promocao_centavos, permite_meio_a_meio)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [tenantId(user), body.category_id || null, body.nome.trim(), body.descricao || null,
         body.preco_centavos ?? null, body.imagem_url || null, body.promocao_centavos ?? null,
         !!body.permite_meio_a_meio],
      );
      await saveProductChildren(client, tenantId(user), r.rows[0].id, body);
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'menu.product_create', entidade: 'product', entidadeId: r.rows[0].id, detalhe: { nome: body.nome } });
      return r.rows[0];
    });
    sendJson(res, 201, { produto: row });
  };

  handlers.patchProduct = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const allowed = ['category_id', 'nome', 'descricao', 'preco_centavos', 'imagem_url', 'promocao_centavos', 'ativo', 'permite_meio_a_meio'];
      const sets = []; const values = [];
      for (const key of allowed) {
        if (body[key] === undefined) continue;
        if (key === 'nome' && !isNonEmptyString(body[key], 150)) throw badRequest('nome inválido');
        if ((key === 'preco_centavos' || key === 'promocao_centavos') && body[key] !== null && !isInt(body[key], 0)) throw badRequest('preço inválido');
        if (key === 'category_id' && body[key] !== null && !isUuid(body[key])) throw badRequest('categoria inválida');
        values.push(body[key]);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length > 0) {
        values.push(params.id);
        const r = await client.query(`UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`, values);
        if (r.rows.length === 0) throw notFound('produto não encontrado');
      } else {
        const r = await client.query('SELECT * FROM products WHERE id = $1', [params.id]);
        if (r.rows.length === 0) throw notFound('produto não encontrado');
      }
      if (body.tamanhos !== undefined || body.sabores !== undefined || body.adicionais !== undefined) {
        await saveProductChildren(client, tenantId(user), params.id, body);
      }
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'menu.product_update', entidade: 'product', entidadeId: params.id, detalhe: {} });
      const r = await client.query('SELECT * FROM products WHERE id = $1', [params.id]);
      return r.rows[0];
    });
    sendJson(res, 200, { produto: row });
  };

  handlers.deleteProduct = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('DELETE FROM products WHERE id = $1 RETURNING id', [params.id]);
      if (r.rows.length === 0) throw notFound('produto não encontrado');
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'menu.product_delete', entidade: 'product', entidadeId: params.id, detalhe: {} });
    });
    sendJson(res, 200, { ok: true });
  };

  // ---------- pedidos ----------
  async function orderWithItems(client, orderId) {
    const items = await client.query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY created_at', [orderId]);
    return items.rows;
  }

  handlers.listOrders = async (req, res, params, query) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      const values = [];
      let sql = 'SELECT * FROM orders';
      const conds = [];
      if (query.status) { values.push(query.status); conds.push(`status = $${values.length}`); }
      if (query.busca) { values.push(`%${query.busca}%`); conds.push(`(nome_cliente ILIKE $${values.length} OR CAST(numero AS text) = $${values.length})`); }
      if (conds.length) sql += ` WHERE ${conds.join(' AND ')}`;
      sql += ' ORDER BY created_at DESC LIMIT 100';
      const r = await client.query(sql, values);
      const out = [];
      for (const o of r.rows) out.push({ ...o, itens: await orderWithItems(client, o.id) });
      return out;
    });
    sendJson(res, 200, { pedidos: rows });
  };

  handlers.createOrder = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager', 'kitchen']);
    const body = await readBody(req);
    if (!Array.isArray(body.itens) || body.itens.length === 0) throw badRequest('pedido sem itens');
    if (body.tipo && !['entrega', 'retirada'].includes(body.tipo)) throw badRequest('tipo inválido (entrega ou retirada)');
    if (body.metodo_pagamento && !['pix', 'dinheiro', 'cartao'].includes(body.metodo_pagamento)) throw badRequest('método de pagamento inválido');
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const rest = await client.query('SELECT * FROM restaurants WHERE id = $1', [tenantId(user)]);
      if (rest.rows.length === 0) throw notFound('restaurante não encontrado');
      const restaurant = rest.rows[0];
      const menu = await loadMenu(client, tenantId(user));
      const pedido = {
        restaurantId: tenantId(user),
        itens: body.itens.map((it) => ({
          produtoId: it.produtoId, tamanho: it.tamanho, sabor: it.sabor, sabores: it.sabores,
          quantidade: it.quantidade, adicionais: (it.adicionais || []).map((a) => ({ id: a.id })),
        })),
        taxaEntrega: body.tipo === 'retirada' ? 0 : restaurant.taxa_entrega_centavos,
        desconto: 0,
      };
      const validacao = domain.validarPedido(pedido, menu);
      if (!validacao.valido) throw badRequest(`pedido inválido: ${validacao.erros.join('; ')}`);
      const calc = domain.calcularTotalPeloCardapio(pedido, menu);
      let customerId = null;
      if (body.customer && body.customer.whatsapp) {
        const waNum = String(body.customer.whatsapp).replace(/\D/g, '');
        const c = await client.query(
          `INSERT INTO customers (restaurant_id, nome, whatsapp, endereco) VALUES ($1,$2,$3,$4)
           ON CONFLICT (restaurant_id, whatsapp) DO UPDATE SET nome = COALESCE(EXCLUDED.nome, customers.nome), endereco = COALESCE(EXCLUDED.endereco, customers.endereco)
           RETURNING id`,
          [tenantId(user), body.customer.nome || null, waNum, body.customer.endereco || null],
        );
        customerId = c.rows[0].id;
      }
      const num = await client.query('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM orders WHERE restaurant_id = $1', [tenantId(user)]);
      const numero = num.rows[0].n;
      const subtotal = calc.itens.reduce((s, i) => s + i.subtotal, 0);
      const order = await client.query(
        `INSERT INTO orders (restaurant_id, customer_id, numero, status, tipo, nome_cliente, endereco_entrega, observacoes,
           subtotal_centavos, taxa_entrega_centavos, desconto_centavos, total_centavos, metodo_pagamento, status_pagamento, troco_para_centavos)
         VALUES ($1,$2,$3,'novo',$4,$5,$6,$7,$8,$9,0,$10,$11,'pendente',$12) RETURNING *`,
        [tenantId(user), customerId, numero, body.tipo || 'entrega', body.nome_cliente || (body.customer && body.customer.nome) || null,
         body.endereco_entrega || (body.customer && body.customer.endereco) || null, body.observacoes || null,
         subtotal, pedido.taxaEntrega, calc.total, body.metodo_pagamento || null, body.troco_para_centavos || null],
      );
      const orderRow = order.rows[0];
      for (const item of calc.itens) {
        const orig = body.itens.find((i) => i.produtoId === item.produtoId);
        await client.query(
          `INSERT INTO order_items (restaurant_id, order_id, product_id, nome_produto, tamanho, sabor, sabores, adicionais, quantidade, preco_unitario_centavos, subtotal_centavos, observacoes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [tenantId(user), orderRow.id, item.produtoId, item.nome, item.tamanho || null, item.sabor || null,
           item.sabores || null, JSON.stringify(item.adicionais || []), item.quantidade, item.precoUnitario, item.subtotal,
           orig && orig.observacoes ? orig.observacoes : null],
        );
      }
      if (body.metodo_pagamento) {
        const pay = await client.query(
          `INSERT INTO payments (restaurant_id, order_id, metodo, status, valor_centavos) VALUES ($1,$2,$3,'pendente',$4) RETURNING *`,
          [tenantId(user), orderRow.id, body.metodo_pagamento, calc.total],
        );
        await client.query(
          `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe) VALUES ($1,$2,$3,'criado',$4)`,
          [tenantId(user), orderRow.id, pay.rows[0].id, 'pagamento criado como pendente'],
        );
      }
      await client.query(
        `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,'pedido_recebido','whatsapp','pendente')`,
        [tenantId(user), orderRow.id, customerId],
      );
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'order.create', entidade: 'order', entidadeId: orderRow.id, detalhe: { numero, total_centavos: calc.total } });
      return { ...orderRow, itens: await orderWithItems(client, orderRow.id) };
    });
    sendJson(res, 201, { pedido: out });
  };

  handlers.getOrder = async (req, res, params) => {
    const user = await requireAuth(req);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM orders WHERE id = $1', [params.id]);
      if (r.rows.length === 0) throw notFound('pedido não encontrado');
      return { ...r.rows[0], itens: await orderWithItems(client, r.rows[0].id) };
    });
    sendJson(res, 200, { pedido: row });
  };

  handlers.advanceOrder = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager', 'kitchen']);
    const body = await readBody(req);
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [params.id]);
      if (r.rows.length === 0) throw notFound('pedido não encontrado');
      const order = r.rows[0];
      const alvo = body && body.para ? body.para : NEXT_STATUS[order.status];
      if (!alvo || NEXT_STATUS[order.status] !== alvo) throw badRequest(`transição inválida de ${order.status} para ${alvo || '?'}`);
      if (alvo === 'preparando') {
        const rest = await client.query('SELECT dinheiro_entra_em_producao, cartao_entra_em_producao FROM restaurants WHERE id = $1', [order.restaurant_id]);
        const gate = domain.podeEntrarEmProducao(
          { metodoPagamento: order.metodo_pagamento, statusPagamento: order.status_pagamento },
          { dinheiroEntraEmProducao: rest.rows[0].dinheiro_entra_em_producao, cartaoEntraEmProducao: rest.rows[0].cartao_entra_em_producao },
        );
        if (!gate.podeEntrar) throw new ApiError(409, gate.motivo, 'pagamento_pendente');
      }
      const upd = await client.query(
        `UPDATE orders SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`, [alvo, order.id],
      );
      const notifTipo = { preparando: 'preparando', pronto: 'pronto', saiu_para_entrega: 'saiu_para_entrega', concluido: 'entregue' }[alvo];
      if (notifTipo) {
        await client.query(
          `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,$4,'whatsapp','pendente')`,
          [order.restaurant_id, order.id, order.customer_id, notifTipo],
        );
      }
      await auditLog(client, { restaurantId: order.restaurant_id, actorId: user.id, acao: 'order.advance', entidade: 'order', entidadeId: order.id, detalhe: { de: order.status, para: alvo } });
      return { ...upd.rows[0], itens: await orderWithItems(client, order.id) };
    });
    sendJson(res, 200, { pedido: out });
  };

  handlers.cancelOrder = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (!isNonEmptyString(body.motivo, 500)) throw badRequest('motivo do cancelamento é obrigatório');
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM orders WHERE id = $1', [params.id]);
      if (r.rows.length === 0) throw notFound('pedido não encontrado');
      if (r.rows[0].status === 'concluido' || r.rows[0].status === 'cancelado') throw badRequest('pedido não pode ser cancelado neste status');
      const upd = await client.query(
        `UPDATE orders SET status = 'cancelado', motivo_cancelamento = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [body.motivo.trim(), params.id],
      );
      await auditLog(client, { restaurantId: r.rows[0].restaurant_id, actorId: user.id, acao: 'order.cancel', entidade: 'order', entidadeId: params.id, detalhe: { motivo: body.motivo.trim() } });
      return { ...upd.rows[0], itens: await orderWithItems(client, params.id) };
    });
    sendJson(res, 200, { pedido: out });
  };

  // ---------- clientes ----------
  handlers.listCustomers = async (req, res) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `SELECT c.*, COUNT(o.id)::int AS total_pedidos, COALESCE(SUM(o.total_centavos) FILTER (WHERE o.status <> 'cancelado'), 0)::int AS total_centavos
         FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
         GROUP BY c.id ORDER BY c.nome NULLS LAST, c.created_at DESC`,
      );
      return r.rows;
    });
    sendJson(res, 200, { clientes: rows });
  };

  handlers.createCustomer = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (!isNonEmptyString(body.whatsapp, 20)) throw badRequest('WhatsApp do cliente é obrigatório');
    const waNum = String(body.whatsapp).replace(/\D/g, '');
    if (waNum.length < 10) throw badRequest('WhatsApp inválido');
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `INSERT INTO customers (restaurant_id, nome, whatsapp, endereco) VALUES ($1,$2,$3,$4)
         ON CONFLICT (restaurant_id, whatsapp) DO UPDATE SET nome = COALESCE(EXCLUDED.nome, customers.nome), endereco = COALESCE(EXCLUDED.endereco, customers.endereco)
         RETURNING *`,
        [tenantId(user), body.nome || null, waNum, body.endereco || null],
      );
      return r.rows[0];
    });
    sendJson(res, 201, { cliente: row });
  };

  // ---------- pagamentos ----------
  handlers.listPayments = async (req, res, params, query) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      const values = [];
      let sql = `SELECT p.*, o.numero AS pedido_numero FROM payments p JOIN orders o ON o.id = p.order_id`;
      if (query.status) { values.push(query.status); sql += ` WHERE p.status = $${values.length}`; }
      sql += ' ORDER BY p.created_at DESC LIMIT 100';
      const r = await client.query(sql, values);
      return r.rows;
    });
    sendJson(res, 200, { pagamentos: rows });
  };

  handlers.approvePayment = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM payments WHERE id = $1', [params.id]);
      if (r.rows.length === 0) throw notFound('pagamento não encontrado');
      const pay = r.rows[0];
      if (pay.status !== 'pendente') throw badRequest('pagamento não está pendente');
      const upd = await client.query(
        `UPDATE payments SET status = 'aprovado_manualmente', aprovado_por = $1 WHERE id = $2 RETURNING *`,
        [user.id, pay.id],
      );
      await client.query(
        `UPDATE orders SET status_pagamento = 'aprovado_manualmente', updated_at = now() WHERE id = $1`,
        [pay.order_id],
      );
      await client.query(
        `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe, autor_id) VALUES ($1,$2,$3,'aprovado_manualmente',$4,$5)`,
        [pay.restaurant_id, pay.order_id, pay.id, 'aprovado manualmente por ' + user.nome, user.id],
      );
      await client.query(
        `INSERT INTO notifications (restaurant_id, order_id, tipo, canal, status) VALUES ($1,$2,'pagamento_confirmado','whatsapp','pendente')`,
        [pay.restaurant_id, pay.order_id],
      );
      await auditLog(client, { restaurantId: pay.restaurant_id, actorId: user.id, acao: 'payment.approve_pix', entidade: 'payment', entidadeId: pay.id, detalhe: { order_id: pay.order_id, valor_centavos: pay.valor_centavos } });
      return upd.rows[0];
    });
    sendJson(res, 200, { pagamento: out });
  };

  handlers.rejectPayment = async (req, res, params) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT * FROM payments WHERE id = $1', [params.id]);
      if (r.rows.length === 0) throw notFound('pagamento não encontrado');
      const pay = r.rows[0];
      if (pay.status !== 'pendente') throw badRequest('pagamento não está pendente');
      const upd = await client.query(`UPDATE payments SET status = 'recusado' WHERE id = $1 RETURNING *`, [pay.id]);
      await client.query(`UPDATE orders SET status_pagamento = 'recusado', updated_at = now() WHERE id = $1`, [pay.order_id]);
      await client.query(
        `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe, autor_id) VALUES ($1,$2,$3,'recusado',$4,$5)`,
        [pay.restaurant_id, pay.order_id, pay.id, 'pagamento recusado manualmente', user.id],
      );
      await auditLog(client, { restaurantId: pay.restaurant_id, actorId: user.id, acao: 'payment.reject', entidade: 'payment', entidadeId: pay.id, detalhe: { order_id: pay.order_id } });
      return upd.rows[0];
    });
    sendJson(res, 200, { pagamento: out });
  };

  // ---------- cozinha (KDS) ----------
  handlers.kitchen = async (req, res) => {
    const user = await requireAuth(req);
    const out = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `SELECT * FROM orders WHERE status IN ('novo','confirmado','preparando','pronto','saiu_para_entrega') ORDER BY created_at ASC`,
      );
      const colunas = { novo: [], confirmado: [], preparando: [], pronto: [], saiu_para_entrega: [] };
      for (const o of r.rows) {
        colunas[o.status].push({ ...o, itens: await orderWithItems(client, o.id) });
      }
      return colunas;
    });
    sendJson(res, 200, { colunas: out });
  };

  // ---------- WhatsApp ----------
  handlers.getWaConfig = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query('SELECT restaurant_id, phone_number_id, waba_id, numero_exibicao, status, embedded_config_id, token_cifrado FROM wa_configs WHERE restaurant_id = $1', [tenantId(user)]);
      return r.rows[0] || null;
    });
    const configuracao = row ? { ...row, token_cifrado: undefined } : null;
    sendJson(res, 200, {
      configuracao,
      token_configurado: !!opts.waAccessToken,
      token_restaurante_configurado: !!(row && row.token_cifrado),
      token_restaurante_cifrado_no_banco: !!(row && row.token_cifrado),
      meta_app_id: opts.metaAppId || null,
      meta_app_id_configurado: !!opts.metaAppId,
      embedded_signup_configurado: !!(opts.metaAppId && opts.metaAppSecret && opts.waTokenKey),
    });
  };

  handlers.putWaConfig = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (body.token !== undefined || body.access_token !== undefined || body.accessToken !== undefined || body.token_cifrado !== undefined) {
      throw badRequest('o token da Meta não deve ser enviado pela API; configure-o por variável de ambiente no servidor');
    }
    if (body.status && !['desconectado', 'teste', 'conectado'].includes(body.status)) throw badRequest('status inválido');
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `INSERT INTO wa_configs (restaurant_id, phone_number_id, waba_id, numero_exibicao, status, embedded_config_id)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (restaurant_id) DO UPDATE SET phone_number_id = EXCLUDED.phone_number_id, waba_id = EXCLUDED.waba_id,
           numero_exibicao = EXCLUDED.numero_exibicao, status = EXCLUDED.status, embedded_config_id = EXCLUDED.embedded_config_id, updated_at = now()
         RETURNING restaurant_id, phone_number_id, waba_id, numero_exibicao, status, embedded_config_id`,
        [tenantId(user), body.phone_number_id || null, body.waba_id || null, body.numero_exibicao || null, body.status || 'desconectado', body.embedded_config_id || null],
      );
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'whatsapp.config_update', entidade: 'wa_config', entidadeId: r.rows[0].restaurant_id, detalhe: { status: r.rows[0].status } });
      return r.rows[0];
    });
    sendJson(res, 200, { configuracao: row, token_configurado: !!opts.waAccessToken, meta_app_id_configurado: !!opts.metaAppId });
  };

  /** GET na Graph API com o token do usuário (Embedded Signup). */
  async function graphGet(caminho, token) {
    const res = await fetch(`https://graph.facebook.com/${wa.GRAPH_API_VERSION}/${caminho}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (dados.error && dados.error.message) || `Graph API devolveu ${res.status}`;
      throw new Error(`Meta: ${msg}`);
    }
    return dados;
  }

  /**
   * Embedded Signup da Meta (WhatsApp): troca o `code` devolvido pelo
   * login do Facebook por um token de acesso, localiza a conta do
   * WhatsApp Business e o número do restaurante e salva os IDs na
   * configuração. O token é guardado CIFRADO (nunca em texto claro) e
   * NUNCA é devolvido na resposta. Sem META_APP_ID, META_APP_SECRET e
   * WHATSAPP_TOKEN_KEY configurados no servidor, devolve 503.
   */
  handlers.embeddedSignupExchange = async (req, res) => {
    const user = await requireAuth(req, ['owner', 'manager']);
    const body = await readBody(req);
    if (!body.code || typeof body.code !== 'string') throw badRequest('code do Embedded Signup é obrigatório');
    if (!opts.metaAppId || !opts.metaAppSecret) {
      sendJson(res, 503, { erro: 'Embedded Signup não configurado no servidor: META_APP_ID/META_APP_SECRET ausentes', codigo: 'embedded_signup_nao_configurado' });
      return;
    }
    if (!opts.waTokenKey) {
      sendJson(res, 503, { erro: 'Embedded Signup não configurado no servidor: WHATSAPP_TOKEN_KEY ausente', codigo: 'embedded_signup_nao_configurado' });
      return;
    }
    const params = new URLSearchParams({
      client_id: opts.metaAppId, client_secret: opts.metaAppSecret, code: body.code,
    });
    const troca = await fetch(`https://graph.facebook.com/${wa.GRAPH_API_VERSION}/oauth/access_token?${params.toString()}`);
    const dadosTroca = await troca.json().catch(() => ({}));
    if (!troca.ok) {
      const msg = (dadosTroca.error && dadosTroca.error.message) || `Graph API devolveu ${troca.status}`;
      sendJson(res, 502, { erro: `Meta recusou o code: ${msg}`, codigo: 'embedded_signup_recusado' });
      return;
    }
    const tokenUsuario = dadosTroca.access_token;
    if (!tokenUsuario) { sendJson(res, 502, { erro: 'Meta não devolveu token de acesso', codigo: 'embedded_signup_recusado' }); return; }
    const eu = await graphGet('me?fields=id,name', tokenUsuario);
    const empresas = await graphGet(`${eu.id}/businesses`, tokenUsuario);
    const empresa = (empresas.data || [])[0];
    if (!empresa) { sendJson(res, 502, { erro: 'nenhuma empresa encontrada na conta Meta', codigo: 'embedded_signup_sem_empresa' }); return; }
    const contas = await graphGet(`${empresa.id}/owned_whatsapp_business_accounts`, tokenUsuario);
    const waba = (contas.data || [])[0];
    if (!waba) { sendJson(res, 502, { erro: 'nenhuma conta do WhatsApp Business encontrada na empresa', codigo: 'embedded_signup_sem_waba' }); return; }
    const numeros = await graphGet(`${waba.id}/phone_numbers`, tokenUsuario);
    const numero = (numeros.data || [])[0];
    if (!numero) { sendJson(res, 502, { erro: 'nenhum número de telefone encontrado na conta do WhatsApp Business', codigo: 'embedded_signup_sem_numero' }); return; }
    const tokenCifrado = cifrarTexto(tokenUsuario, opts.waTokenKey);
    const row = await withSession(pool, ctxFor(user), async (client) => {
      const r = await client.query(
        `INSERT INTO wa_configs (restaurant_id, phone_number_id, waba_id, numero_exibicao, status, token_cifrado)
         VALUES ($1,$2,$3,$4,'teste',$5)
         ON CONFLICT (restaurant_id) DO UPDATE SET phone_number_id = EXCLUDED.phone_number_id, waba_id = EXCLUDED.waba_id,
           numero_exibicao = EXCLUDED.numero_exibicao, status = 'teste', token_cifrado = EXCLUDED.token_cifrado, updated_at = now()
         RETURNING restaurant_id, phone_number_id, waba_id, numero_exibicao, status`,
        [tenantId(user), String(numero.id), String(waba.id), numero.display_phone_number || null, tokenCifrado],
      );
      await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: 'whatsapp.embedded_signup', entidade: 'wa_config', entidadeId: r.rows[0].restaurant_id, detalhe: { waba_id: String(waba.id) } });
      return r.rows[0];
    });
    sendJson(res, 200, { configuracao: row, token_salvo: true, token_restaurante_configurado: true });
  };

  handlers.whatsappVerify = async (req, res, params, query) => {
    if (!opts.waVerifyToken) { sendJson(res, 503, { erro: 'webhook não configurado: WA_VERIFY_TOKEN ausente', codigo: 'webhook_nao_configurado' }); return; }
    const challenge = wa.verificarWebhook({
      mode: query['hub.mode'], verifyToken: query['hub.verify_token'],
      challenge: query['hub.challenge'], tokenEsperado: opts.waVerifyToken,
    });
    if (challenge === null) { sendJson(res, 403, { erro: 'token de verificação inválido', codigo: 'verify_token_invalido' }); return; }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(String(challenge));
  };

  handlers.whatsappWebhook = async (req, res) => {
    const raw = await readBody(req, { raw: true });
    if (!opts.waAppSecret) { sendJson(res, 503, { erro: 'webhook não configurado: WA_APP_SECRET ausente', codigo: 'webhook_nao_configurado' }); return; }
    const assinatura = req.headers['x-hub-signature-256'] || '';
    if (!wa.validarAssinaturaWebhook({ corpoRaw: raw, assinatura, appSecret: opts.waAppSecret })) {
      sendJson(res, 401, { erro: 'assinatura do webhook inválida', codigo: 'assinatura_invalida' });
      return;
    }
    let payload;
    try { payload = JSON.parse(raw.toString('utf8')); }
    catch { sendJson(res, 400, { erro: 'JSON inválido', codigo: 'entrada_invalida' }); return; }
    const processados = [];
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const phoneNumberId = value.metadata && value.metadata.phone_number_id;
        if (!phoneNumberId) continue;
        const restaurant = await withSession(pool, ADMIN_CTX, async (client) => {
          const r = await client.query('SELECT restaurant_id, token_cifrado FROM wa_configs WHERE phone_number_id = $1', [phoneNumberId]);
          return r.rows[0] || null;
        });
        if (!restaurant) continue;
        const restaurantId = restaurant.restaurant_id;
        // Token de envio: o do próprio restaurante (cifrado no banco) tem
        // prioridade; sem ele, o token global do servidor (WA_ACCESS_TOKEN).
        let tokenEnvio = opts.waAccessToken;
        if (restaurant.token_cifrado && opts.waTokenKey) {
          try { tokenEnvio = decifrarTexto(restaurant.token_cifrado, opts.waTokenKey); }
          catch { tokenEnvio = opts.waAccessToken; }
        }
        const nomePerfil = (value.contacts && value.contacts[0] && value.contacts[0].profile && value.contacts[0].profile.name) || null;
        for (const msg of value.messages || []) {
          if (msg.type !== 'text' || !msg.text || !msg.text.body) continue;
          const texto = msg.text.body;
          const waId = String(msg.from || '').replace(/\D/g, '');
          // 1) Processa a conversa (transação): carrega/cria o estado,
          //    roda o chatbot e, só após a confirmação do cliente, cria
          //    o pedido com os totais do cardápio real.
          const resultado = await withSession(pool, { restaurantId, isSuperAdmin: false, sessionTokenHash: '' }, async (client) => {
            let customerId = null;
            if (waId) {
              const c = await client.query(
                `INSERT INTO customers (restaurant_id, whatsapp) VALUES ($1,$2)
                 ON CONFLICT (restaurant_id, whatsapp) DO NOTHING RETURNING id`,
                [restaurantId, waId],
              );
              customerId = c.rows[0] ? c.rows[0].id : (await client.query('SELECT id FROM customers WHERE restaurant_id = $1 AND whatsapp = $2', [restaurantId, waId])).rows[0].id;
              if (nomePerfil) {
                await client.query('UPDATE customers SET nome = COALESCE(nome, $1) WHERE restaurant_id = $2 AND whatsapp = $3', [nomePerfil, restaurantId, waId]);
              }
            }
            const convRow = await client.query(
              `INSERT INTO wa_conversations (restaurant_id, whatsapp) VALUES ($1,$2)
               ON CONFLICT (restaurant_id, whatsapp) DO NOTHING RETURNING *`,
              [restaurantId, waId],
            );
            const conversaAtual = convRow.rows[0] || (await client.query(
              'SELECT * FROM wa_conversations WHERE restaurant_id = $1 AND whatsapp = $2', [restaurantId, waId])).rows[0];
            const menu = await loadMenu(client, restaurantId);
            const restRow = await client.query('SELECT nome, taxa_entrega_centavos, pedido_minimo_centavos, aceita_retirada FROM restaurants WHERE id = $1', [restaurantId]);
            const restaurante = restRow.rows[0];
            const saida = chatbot.processarMensagem({
              texto, textoOriginal: texto,
              conversa: {
                estado: conversaAtual.estado, carrinho: conversaAtual.carrinho,
                endereco: conversaAtual.endereco, tipo: conversaAtual.tipo,
                nome_cliente: conversaAtual.nome_cliente || nomePerfil,
              },
              menu: { restaurantId, nome: restaurante.nome, produtos: menu.produtos },
              restaurante,
            });
            let pedidoCriado = null;
            if (saida.acao === 'criar_pedido') {
              const out = await criarPedidoWhatsApp(client, {
                restaurantId, customerId, carrinho: saida.conversa.carrinho,
                tipo: saida.conversa.tipo, endereco: saida.conversa.endereco,
                nomeCliente: saida.conversa.nome_cliente,
              });
              pedidoCriado = out.pedido;
              await client.query(
                `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,'pedido_recebido','whatsapp','pendente')`,
                [restaurantId, pedidoCriado.id, customerId],
              );
            } else if (!saida.entendido) {
              await client.query(
                `INSERT INTO notifications (restaurant_id, customer_id, tipo, canal, status) VALUES ($1,$2,'nao_entendido','whatsapp','pendente')`,
                [restaurantId, customerId],
              );
            }
            const novaConversa = (saida.acao === 'criar_pedido' || saida.acao === 'limpar')
              ? chatbot.conversaVazia()
              : saida.conversa;
            await client.query(
              `UPDATE wa_conversations SET estado = $1, carrinho = $2::jsonb, endereco = $3, tipo = $4, nome_cliente = $5, updated_at = now()
               WHERE restaurant_id = $6 AND whatsapp = $7`,
              [novaConversa.estado, JSON.stringify(novaConversa.carrinho), novaConversa.endereco, novaConversa.tipo, novaConversa.nome_cliente, restaurantId, waId],
            );
            return { recebido: true, entendido: saida.entendido, acao: saida.acao, pedido: pedidoCriado, resposta: saida.resposta };
          });
          // 2) Responde ao cliente (fora da transação; falha no envio não
          //    recria o pedido nem devolve erro à Meta).
          let resposta = resultado.resposta;
          if (resultado.acao === 'criar_pedido' && resultado.pedido) {
            const total = domain.formatarBRL(resultado.pedido.total_centavos);
            resposta = `Pedido #${resultado.pedido.numero} confirmado! ✅\n\nTotal: ${total}\nPagamento pendente — o restaurante confirma o pagamento.\nObrigado! Qualquer coisa, é só chamar.`;
          }
          let enviado = false;
          if (resposta && tokenEnvio) {
            try {
              await wa.enviarMensagemTexto({ phoneNumberId, para: waId, texto: resposta, accessToken: tokenEnvio });
              enviado = true;
            } catch (err) {
              console.error('[whatsapp] falha ao responder', waId, err.message);
              await withSession(pool, { restaurantId, isSuperAdmin: false, sessionTokenHash: '' }, async (client) => {
                await client.query(
                  `INSERT INTO notifications (restaurant_id, order_id, tipo, canal, status) VALUES ($1,$2,'resposta_falhou','whatsapp','falhou')`,
                  [restaurantId, resultado.pedido ? resultado.pedido.id : null],
                );
              }).catch(() => {});
            }
          }
          processados.push({ recebido: true, entendido: resultado.entendido, acao: resultado.acao, pedido_numero: resultado.pedido ? resultado.pedido.numero : null, resposta_enviada: enviado });
        }
      }
    }
    sendJson(res, 200, { ok: true, processados });
  };

  // ---------- auditoria ----------
  handlers.listAudit = async (req, res, params, query) => {
    const user = await requireAuth(req);
    const rows = await withSession(pool, ctxFor(user), async (client) => {
      const values = [];
      let sql = 'SELECT * FROM audit_logs';
      if (query.entidade) { values.push(query.entidade); sql += ` WHERE entidade = $${values.length}`; }
      sql += ' ORDER BY created_at DESC LIMIT 100';
      const r = await client.query(sql, values);
      return r.rows;
    });
    sendJson(res, 200, { auditoria: rows });
  };

  return { handlers, loadUser, requireAuth };
}

function createServer(pool, options = {}) {
  const http = require('http');
  const fs = require('fs');
  const pathLib = require('path');
  const { handlers } = createApp(pool, options);
  const routes = buildRoutes(handlers);

  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  };

  /** Serve os arquivos do cliente web de produção (web/) quando
   *  `staticDir` é informado (server/index.js). Sem ele, o servidor
   *  é só API — é assim que os testes o usam, sem mudança de
   *  comportamento. Sem CORS: cliente e API na mesma origem. */
  async function serveStatic(req, res, urlPath) {
    const staticDir = options.staticDir;
    if (!staticDir) return false;
    let rel = decodeURIComponent(urlPath);
    if (rel === '/') rel = '/index.html';
    const resolved = pathLib.normalize(pathLib.join(staticDir, rel));
    if (!resolved.startsWith(pathLib.normalize(staticDir) + pathLib.sep) && resolved !== pathLib.normalize(staticDir)) return false;
    let file = resolved;
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      // Navegação sem extensão cai no index.html (SPA); arquivo com
      // extensão inexistente é 404 de verdade.
      if (pathLib.extname(file)) return false;
      file = pathLib.join(staticDir, 'index.html');
      if (!fs.existsSync(file)) return false;
    }
    const ext = pathLib.extname(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
    return true;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      const query = Object.fromEntries(url.searchParams.entries());
      if (req.method === 'GET' && !path.startsWith('/api')) {
        if (await serveStatic(req, res, path)) return;
      }
      await dispatch(routes, req, res, path, query);
    } catch (err) {
      if (res.headersSent) { res.end(); return; }
      sendError(res, err);
    }
  });

  return server;
}

/** Tabela de rotas da API, compartilhada pelo servidor Node
 *  (createServer) e pelo Worker da Cloudflare (createFetchHandler). */
function buildRoutes(handlers) {
  return [
    ['GET', /^\/api\/health$/, handlers.health],
    ['POST', /^\/api\/auth\/setup-super-admin$/, handlers.setupSuperAdmin],
    ['POST', /^\/api\/auth\/login$/, handlers.login],
    ['POST', /^\/api\/auth\/logout$/, handlers.logout],
    ['POST', /^\/api\/auth\/recover$/, handlers.recover],
    ['POST', /^\/api\/auth\/reset$/, handlers.reset],
    ['GET', /^\/api\/auth\/me$/, handlers.me],
    ['GET', /^\/api\/dashboard$/, handlers.dashboard],
    ['GET', /^\/api\/restaurants$/, handlers.listRestaurants],
    ['POST', /^\/api\/restaurants$/, handlers.createRestaurant],
    ['GET', /^\/api\/restaurants\/([^/]+)$/, handlers.getRestaurant, 'id'],
    ['PATCH', /^\/api\/restaurants\/([^/]+)$/, handlers.patchRestaurant, 'id'],
    ['POST', /^\/api\/restaurants\/([^/]+)\/activate$/, (req, res, p) => handlers.setRestaurantActive(req, res, p, true), 'id'],
    ['POST', /^\/api\/restaurants\/([^/]+)\/deactivate$/, (req, res, p) => handlers.setRestaurantActive(req, res, p, false), 'id'],
    ['DELETE', /^\/api\/restaurants\/([^/]+)$/, handlers.deleteRestaurant, 'id'],
    ['POST', /^\/api\/restaurants\/([^/]+)\/users$/, handlers.createRestaurantUser, 'id'],
    ['GET', /^\/api\/menu\/categories$/, handlers.listCategories],
    ['POST', /^\/api\/menu\/categories$/, handlers.createCategory],
    ['PATCH', /^\/api\/menu\/categories\/([^/]+)$/, handlers.patchCategory, 'id'],
    ['DELETE', /^\/api\/menu\/categories\/([^/]+)$/, handlers.deleteCategory, 'id'],
    ['GET', /^\/api\/menu\/products$/, handlers.listProducts],
    ['POST', /^\/api\/menu\/products$/, handlers.createProduct],
    ['PATCH', /^\/api\/menu\/products\/([^/]+)$/, handlers.patchProduct, 'id'],
    ['DELETE', /^\/api\/menu\/products\/([^/]+)$/, handlers.deleteProduct, 'id'],
    ['GET', /^\/api\/orders$/, handlers.listOrders],
    ['POST', /^\/api\/orders$/, handlers.createOrder],
    ['GET', /^\/api\/orders\/([^/]+)$/, handlers.getOrder, 'id'],
    ['POST', /^\/api\/orders\/([^/]+)\/advance$/, handlers.advanceOrder, 'id'],
    ['POST', /^\/api\/orders\/([^/]+)\/cancel$/, handlers.cancelOrder, 'id'],
    ['GET', /^\/api\/customers$/, handlers.listCustomers],
    ['POST', /^\/api\/customers$/, handlers.createCustomer],
    ['GET', /^\/api\/payments$/, handlers.listPayments],
    ['POST', /^\/api\/payments\/([^/]+)\/approve$/, handlers.approvePayment, 'id'],
    ['POST', /^\/api\/payments\/([^/]+)\/reject$/, handlers.rejectPayment, 'id'],
    ['GET', /^\/api\/kitchen$/, handlers.kitchen],
    ['GET', /^\/api\/whatsapp\/config$/, handlers.getWaConfig],
    ['PUT', /^\/api\/whatsapp\/config$/, handlers.putWaConfig],
    ['POST', /^\/api\/whatsapp\/embedded-signup\/exchange$/, handlers.embeddedSignupExchange],
    ['GET', /^\/api\/whatsapp\/webhook$/, handlers.whatsappVerify],
    ['POST', /^\/api\/whatsapp\/webhook$/, handlers.whatsappWebhook],
    ['GET', /^\/api\/audit$/, handlers.listAudit],
  ];
}

/** Despacha uma requisição para a rota correspondente.
 *  `path` é o pathname já decodificado; `query` é um objeto simples.
 *  Usado pelo servidor Node e pelo Worker da Cloudflare. */
async function dispatch(routes, req, res, path, query) {
  if (path === '/' && req.method === 'GET') {
    sendJson(res, 200, { servico: 'pedidoflow-api', versao: '1.0.0-producao', documentacao: 'ver server/README.md' });
    return;
  }
  for (const [method, pattern, handler, paramName] of routes) {
    if (req.method !== method) continue;
    const m = path.match(pattern);
    if (!m) continue;
    const params = paramName ? { [paramName]: decodeURIComponent(m[1]) } : {};
    await handler(req, res, params, query);
    return;
  }
  sendJson(res, 404, { erro: 'rota não encontrada', codigo: 'nao_encontrado' });
}

// ---------- entrada fetch (Cloudflare Workers) ----------
// O Worker não tem `http` nem sistema de arquivos: estas classes
// adaptam um Request/Response do Fetch para a interface (req, res)
// que os handlers já usam (req.on('data'/'end'), res.writeHead/end).

class FetchReq {
  constructor(request) {
    this.method = request.method;
    this.url = request.url;
    this.headers = {};
    request.headers.forEach((value, key) => { this.headers[key.toLowerCase()] = value; });
    this._listeners = {};
    this._pumped = false;
    this._body = request.arrayBuffer().then((b) => Buffer.from(b)).catch(() => Buffer.alloc(0));
  }

  on(event, cb) {
    (this._listeners[event] || (this._listeners[event] = [])).push(cb);
    if (event === 'data' || event === 'end') this._pump();
    return this;
  }

  _pump() {
    if (this._pumped) return;
    this._pumped = true;
    queueMicrotask(async () => {
      try {
        const buf = await this._body;
        if (buf.length > 0) (this._listeners.data || []).forEach((cb) => cb(buf));
        (this._listeners.end || []).forEach((cb) => cb());
      } catch (err) {
        (this._listeners.error || []).forEach((cb) => cb(err));
      }
    });
  }

  destroy() { /* sem corpo pendente: o arrayBuffer já foi consumido */ }
}

class FetchRes {
  constructor() {
    this.headers = new Headers();
    this.statusCode = 200;
    this.headersSent = false;
    this._chunks = [];
    this._done = new Promise((resolve) => { this._resolve = resolve; });
  }

  setHeader(name, value) { this.headers.set(name, value); }

  writeHead(status, headers) {
    this.statusCode = status;
    this.headersSent = true;
    if (headers) for (const [k, v] of Object.entries(headers)) this.headers.set(k, v);
  }

  end(body) {
    if (body !== undefined && body !== null) {
      this._chunks.push(Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
    }
    this._resolve();
  }

  async toResponse() {
    await this._done;
    return new Response(Buffer.concat(this._chunks), { status: this.statusCode, headers: this.headers });
  }
}

/** Origens autorizadas a chamar a API de outro domínio (o cliente
 *  web mora no Cloudflare Pages). Sem Origin (mesma origem) ou com
 *  Origin fora da lista, a requisição segue sem os cabeçalhos CORS
 *  e o navegador a bloqueia — o token Bearer continua sendo exigido. */
function corsHeaders(request, options) {
  const origin = request.headers.get('Origin') || '';
  const allowed = options.allowedOrigins || [];
  const ok = origin && (allowed.includes(origin) || /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(origin));
  if (!ok) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

/** Devolve um handler fetch(Request) -> Response para o Worker.
 *  Reutiliza createApp/handlers e a mesma tabela de rotas do Node. */
function createFetchHandler(pool, options = {}) {
  const { handlers } = createApp(pool, options);
  const routes = buildRoutes(handlers);
  return async function handleFetch(request) {
    const cors = corsHeaders(request, options);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors || {} });
    }
    const url = new URL(request.url);
    const req = new FetchReq(request);
    const res = new FetchRes();
    try {
      const query = Object.fromEntries(url.searchParams.entries());
      await dispatch(routes, req, res, url.pathname, query);
    } catch (err) {
      if (!res.headersSent) sendError(res, err);
      else res.end();
    }
    const response = await res.toResponse();
    if (cors) for (const [k, v] of Object.entries(cors)) response.headers.set(k, v);
    return response;
  };
}

module.exports = { createApp, createServer, createFetchHandler, ORDER_FLOW };

