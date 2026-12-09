'use strict';
// PedidoFlow — produção — autenticação no servidor.
// - Senhas com scrypt (server/src/crypto.js); nunca em claro.
// - Sessões: token opaco (cookie HttpOnly + Bearer); no banco só o
//   sha256 do token, com expiração (12h) e revogação no logout.
// - Recuperação: token aleatório com expiração de 1h; o token em claro
//   NÃO vai ao log de auditoria nem ao banco (só o hash). Sem SMTP
//   configurado, o token não é enviado por e-mail (ver README);
//   em ambiente de teste (NODE_ENV=test) ele é devolvido na resposta
//   para que o fluxo seja testável.
// - NENHUMA conta fixa/demo: o primeiro Super Admin é criado pelo
//   setup de primeiro uso (só enquanto não existir nenhum).

const { hashPassword, verifyPassword, randomToken, sha256 } = require('./crypto');
const { withSession, ADMIN_CTX } = require('./session');
const { auditLog } = require('./audit');
const { badRequest, unauthorized, forbidden, conflict, isEmail, isNonEmptyString, isCnpj } = require('./validation');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h
const RESET_TTL_MS = 60 * 60 * 1000; // 1h

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id, restaurant_id: row.restaurant_id, nome: row.nome,
    email: row.email, papel: row.papel, ativo: row.ativo,
  };
}

/** Busca usuário por e-mail pela função SECURITY DEFINER; se o banco
 *  não tiver a função (ex.: emulador pg-mem nos testes), faz SELECT
 *  direto — caminho de compatibilidade de teste, documentado no README. */
async function getUserByEmail(client, email) {
  try {
    const r = await client.query('SELECT * FROM auth_get_user_by_email($1)', [email]);
    return r.rows[0] || null;
  } catch (err) {
    if (!/function auth_get_user_by_email/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
    const r = await client.query('SELECT * FROM users WHERE email = $1', [email]);
    return r.rows[0] || null;
  }
}

async function getUserById(client, id) {
  try {
    const r = await client.query('SELECT * FROM auth_get_user_by_id($1)', [id]);
    return r.rows[0] || null;
  } catch (err) {
    if (!/function auth_get_user_by_id/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
    const r = await client.query('SELECT * FROM users WHERE id = $1', [id]);
    return r.rows[0] || null;
  }
}

async function createSessionRecord(client, user) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await client.query(
    `INSERT INTO sessions (user_id, restaurant_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
    [user.id, user.restaurant_id || null, sha256(token), expiresAt],
  );
  return { token, expiresAt };
}

/** Valida um token de sessão e devolve o usuário (ou null).
 *  Roda em contexto administrativo: a validação da sessão é o próprio
 *  caminho privilegiado (o token apresentado é a credencial), como o
 *  login — sem ele, o JOIN com users seria bloqueado pelo RLS antes
 *  de o tenant ser conhecido. */
async function validateSession(pool, token) {
  if (!token) return null;
  const tokenHash = sha256(token);
  return withSession(pool, ADMIN_CTX, async (client) => {
    const r = await client.query(
      `SELECT s.*, u.id AS user_id, u.restaurant_id AS user_restaurant_id, u.nome AS user_nome,
              u.email AS user_email, u.papel AS user_papel, u.ativo AS user_ativo
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
      [tokenHash],
    );
    const row = r.rows[0];
    if (!row || !row.user_ativo) return null;
    // Restaurante desativado (ou excluído) invalida a sessão: o dono
    // não continua operando depois da desativação pelo Super Admin.
    if (row.user_restaurant_id) {
      const rr = await client.query('SELECT ativo FROM restaurants WHERE id = $1', [row.user_restaurant_id]);
      if (!rr.rows[0] || !rr.rows[0].ativo) return null;
    }
    return {
      id: row.user_id, restaurant_id: row.user_restaurant_id, nome: row.user_nome,
      email: row.user_email, papel: row.user_papel, ativo: row.user_ativo,
      sessionId: row.id,
    };
  });
}

async function login(pool, { email, senha }) {
  if (!isEmail(email) || typeof senha !== 'string' || !senha) {
    throw unauthorized('e-mail ou senha inválidos');
  }
  return withSession(pool, ADMIN_CTX, async (client) => {
    const user = await getUserByEmail(client, email.trim().toLowerCase());
    if (!user || !user.ativo || !verifyPassword(senha, user.senha_hash)) {
      // Resposta genérica: não revela se o e-mail existe.
      await auditLog(client, { restaurantId: user ? user.restaurant_id : null, actorId: user ? user.id : null, acao: 'auth.login_falhou', entidade: 'user', entidadeId: user ? user.id : null, detalhe: { email: email.trim().toLowerCase() } });
      throw unauthorized('e-mail ou senha inválidos');
    }
    // Restaurante desativado não entra (mesma resposta genérica).
    if (user.restaurant_id) {
      const rr = await client.query('SELECT ativo FROM restaurants WHERE id = $1', [user.restaurant_id]);
      if (!rr.rows[0] || !rr.rows[0].ativo) throw unauthorized('e-mail ou senha inválidos');
    }
    const session = await createSessionRecord(client, user);
    await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: 'auth.login', entidade: 'user', entidadeId: user.id, detalhe: {} });
    return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt };
  });
}

async function logout(pool, token) {
  if (!token) return;
  const tokenHash = sha256(token);
  await withSession(pool, { restaurantId: '', isSuperAdmin: false, sessionTokenHash: tokenHash }, async (client) => {
    await client.query(`UPDATE sessions SET revoked_at = now() WHERE token_hash = $1`, [tokenHash]);
  });
}

/** Registro de dono: cria o restaurante (tenant) + a conta do dono.
 *  E-mail único em toda a plataforma; senha mínima de 8 caracteres. */
async function registerOwner(pool, data) {
  const { nome, email, senha, restaurante } = data || {};
  if (!isNonEmptyString(nome, 100)) throw badRequest('nome do responsável é obrigatório');
  if (!isEmail(email)) throw badRequest('e-mail inválido');
  if (typeof senha !== 'string' || senha.length < 8) throw badRequest('a senha precisa ter ao menos 8 caracteres');
  if (!restaurante || !isNonEmptyString(restaurante.nome, 150)) throw badRequest('nome do restaurante é obrigatório');
  if (restaurante.cnpj !== undefined && !isCnpj(restaurante.cnpj)) throw badRequest('CNPJ inválido (14 dígitos)');

  return withSession(pool, ADMIN_CTX, async (client) => {
    const existente = await getUserByEmail(client, email.trim().toLowerCase());
    if (existente) throw conflict('já existe uma conta com este e-mail');
    const slugBase = restaurante.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'restaurante';
    let slug = slugBase;
    for (let i = 2; ; i++) {
      const r = await client.query('SELECT id FROM restaurants WHERE slug = $1', [slug]);
      if (r.rows.length === 0) break;
      slug = `${slugBase}-${i}`;
    }
    const rest = await client.query(
      `INSERT INTO restaurants (nome, slug, cnpj, telefone, email, endereco)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [restaurante.nome.trim(), slug, restaurante.cnpj || null, restaurante.telefone || null,
       restaurante.email || null, restaurante.endereco || null],
    );
    const restaurant = rest.rows[0];
    const user = await client.query(
      `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel)
       VALUES ($1, $2, $3, $4, 'owner') RETURNING *`,
      [restaurant.id, nome.trim(), email.trim().toLowerCase(), hashPassword(senha)],
    );
    await client.query(
      `INSERT INTO wa_configs (restaurant_id) VALUES ($1) ON CONFLICT (restaurant_id) DO NOTHING`,
      [restaurant.id],
    );
    await auditLog(client, { restaurantId: restaurant.id, actorId: user.rows[0].id, acao: 'auth.register', entidade: 'restaurant', entidadeId: restaurant.id, detalhe: { nome: restaurant.nome } });
    const session = await createSessionRecord(client, user.rows[0]);
    return { user: publicUser(user.rows[0]), restaurant, token: session.token, expiresAt: session.expiresAt };
  });
}

/** Setup do primeiro Super Admin: só funciona enquanto não existir
 *  nenhum super_admin no banco. Depois disso, 403. */
async function setupSuperAdmin(pool, { nome, email, senha }) {
  if (!isNonEmptyString(nome, 100)) throw badRequest('nome é obrigatório');
  if (!isEmail(email)) throw badRequest('e-mail inválido');
  if (typeof senha !== 'string' || senha.length < 8) throw badRequest('a senha precisa ter ao menos 8 caracteres');
  return withSession(pool, ADMIN_CTX, async (client) => {
    const r = await client.query(`SELECT id FROM users WHERE papel = 'super_admin' LIMIT 1`);
    if (r.rows.length > 0) throw forbidden('o Super Admin já foi configurado');
    const existente = await getUserByEmail(client, email.trim().toLowerCase());
    if (existente) throw conflict('já existe uma conta com este e-mail');
    const user = await client.query(
      `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel)
       VALUES (NULL, $1, $2, $3, 'super_admin') RETURNING *`,
      [nome.trim(), email.trim().toLowerCase(), hashPassword(senha)],
    );
    await auditLog(client, { restaurantId: null, actorId: user.rows[0].id, acao: 'auth.setup_super_admin', entidade: 'user', entidadeId: user.rows[0].id, detalhe: {} });
    const session = await createSessionRecord(client, user.rows[0]);
    return { user: publicUser(user.rows[0]), token: session.token, expiresAt: session.expiresAt };
  });
}

/** Recuperação: sempre responde OK (não revela se o e-mail existe).
 *  Em produção sem SMTP, o token é apenas armazenado (hash) e o
 *  envio depende de um provedor SMTP configurado pelo dono (ver README).
 *  Em NODE_ENV=test o token é devolvido para viabilizar o teste. */
async function recoverPassword(pool, { email }) {
  const emailNorm = typeof email === 'string' ? email.trim().toLowerCase() : '';
  let resetToken = null;
  await withSession(pool, ADMIN_CTX, async (client) => {
    const user = isEmail(emailNorm) ? await getUserByEmail(client, emailNorm) : null;
    if (user && user.ativo) {
      resetToken = randomToken();
      const expiresAt = new Date(Date.now() + RESET_TTL_MS);
      await client.query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
        [user.id, sha256(resetToken), expiresAt],
      );
      // O token em claro NUNCA vai ao audit log.
      await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: 'auth.recover_solicitado', entidade: 'user', entidadeId: user.id, detalhe: {} });
    }
  });
  const out = { ok: true };
  if (process.env.NODE_ENV === 'test' && resetToken) out.resetToken = resetToken;
  return out;
}

/** Redefinição com o token: valida expiração/uso, troca a senha e
 *  revoga todas as sessões do usuário. */
async function resetPassword(pool, { token, novaSenha }) {
  if (typeof token !== 'string' || !token) throw badRequest('token inválido');
  if (typeof novaSenha !== 'string' || novaSenha.length < 8) throw badRequest('a nova senha precisa ter ao menos 8 caracteres');
  return withSession(pool, ADMIN_CTX, async (client) => {
    let reset = null;
    try {
      const r = await client.query('SELECT * FROM auth_get_password_reset($1)', [sha256(token)]);
      reset = r.rows[0] || null;
    } catch (err) {
      if (!/function auth_get_password_reset/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
      const r = await client.query('SELECT * FROM password_resets WHERE token_hash = $1', [sha256(token)]);
      reset = r.rows[0] || null;
    }
    if (!reset || reset.used_at || new Date(reset.expires_at) <= new Date()) {
      throw badRequest('token inválido ou expirado', 'token_invalido');
    }
    const user = await getUserById(client, reset.user_id);
    if (!user || !user.ativo) throw badRequest('token inválido ou expirado', 'token_invalido');
    await client.query('UPDATE users SET senha_hash = $1, updated_at = now() WHERE id = $2', [hashPassword(novaSenha), user.id]);
    await client.query('UPDATE password_resets SET used_at = now() WHERE id = $1', [reset.id]);
    await client.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
    await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: 'auth.reset_senha', entidade: 'user', entidadeId: user.id, detalhe: {} });
    return { ok: true };
  });
}

module.exports = {
  SESSION_TTL_MS, RESET_TTL_MS, publicUser,
  getUserByEmail, getUserById, validateSession,
  login, logout, registerOwner, setupSuperAdmin, recoverPassword, resetPassword,
};
