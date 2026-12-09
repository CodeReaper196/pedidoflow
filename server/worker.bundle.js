var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server/src/session.js
var require_session = __commonJS({
  "server/src/session.js"(exports, module) {
    "use strict";
    async function withSession(pool, ctx, fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT set_config($1, $2, true)", ["app.restaurant_id", ctx.restaurantId || ""]);
        await client.query("SELECT set_config($1, $2, true)", ["app.is_super_admin", ctx.isSuperAdmin ? "true" : "false"]);
        await client.query("SELECT set_config($1, $2, true)", ["app.session_token_hash", ctx.sessionTokenHash || ""]);
        const out = await fn(client);
        await client.query("COMMIT");
        return out;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {
        });
        throw err;
      } finally {
        client.release();
      }
    }
    __name(withSession, "withSession");
    var ADMIN_CTX = { restaurantId: "", isSuperAdmin: true, sessionTokenHash: "" };
    module.exports = { withSession, ADMIN_CTX };
  }
});

// node-built-in-modules:crypto
import libDefault from "crypto";
var require_crypto = __commonJS({
  "node-built-in-modules:crypto"(exports, module) {
    module.exports = libDefault;
  }
});

// server/src/crypto.js
var require_crypto2 = __commonJS({
  "server/src/crypto.js"(exports, module) {
    "use strict";
    var crypto2 = require_crypto();
    var SCRYPT_N = 16384;
    var SCRYPT_R = 8;
    var SCRYPT_P = 1;
    var KEY_LEN = 64;
    function hashPassword(senha) {
      if (typeof senha !== "string" || senha.length < 8) {
        throw new Error("a senha precisa ter ao menos 8 caracteres");
      }
      const salt = crypto2.randomBytes(16);
      const hash = crypto2.scryptSync(senha, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
      return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
    }
    __name(hashPassword, "hashPassword");
    function verifyPassword(senha, senhaHash) {
      try {
        if (typeof senha !== "string" || typeof senhaHash !== "string") return false;
        const [alg, saltHex, hashHex] = senhaHash.split("$");
        if (alg !== "scrypt" || !saltHex || !hashHex) return false;
        const hash = crypto2.scryptSync(
          senha,
          Buffer.from(saltHex, "hex"),
          KEY_LEN,
          { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }
        );
        const esperado = Buffer.from(hashHex, "hex");
        return hash.length === esperado.length && crypto2.timingSafeEqual(hash, esperado);
      } catch {
        return false;
      }
    }
    __name(verifyPassword, "verifyPassword");
    function randomToken() {
      return crypto2.randomBytes(32).toString("hex");
    }
    __name(randomToken, "randomToken");
    function sha256(token) {
      return crypto2.createHash("sha256").update(String(token)).digest("hex");
    }
    __name(sha256, "sha256");
    module.exports = { hashPassword, verifyPassword, randomToken, sha256 };
  }
});

// server/src/audit.js
var require_audit = __commonJS({
  "server/src/audit.js"(exports, module) {
    "use strict";
    async function auditLog(client, { restaurantId, actorId, acao, entidade, entidadeId, detalhe }) {
      await client.query(
        `INSERT INTO audit_logs (restaurant_id, actor_id, acao, entidade, entidade_id, detalhe)
     VALUES ($1, $2, $3, $4, $5, $6)`,
        [restaurantId || null, actorId || null, acao, entidade, entidadeId || null, JSON.stringify(detalhe || {})]
      );
    }
    __name(auditLog, "auditLog");
    module.exports = { auditLog };
  }
});

// server/src/validation.js
var require_validation = __commonJS({
  "server/src/validation.js"(exports, module) {
    "use strict";
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    var CNPJ_DIGITS_RE = /^\d{14}$/;
    function isEmail(v) {
      return typeof v === "string" && EMAIL_RE.test(v.trim());
    }
    __name(isEmail, "isEmail");
    function isUuid(v) {
      return typeof v === "string" && UUID_RE.test(v);
    }
    __name(isUuid, "isUuid");
    function isNonEmptyString(v, max = 200) {
      return typeof v === "string" && v.trim().length > 0 && v.length <= max;
    }
    __name(isNonEmptyString, "isNonEmptyString");
    function isOptionalString(v, max = 500) {
      return v === void 0 || v === null || typeof v === "string" && v.length <= max;
    }
    __name(isOptionalString, "isOptionalString");
    function isInt(v, min = 0, max = Number.MAX_SAFE_INTEGER) {
      return Number.isInteger(v) && v >= min && v <= max;
    }
    __name(isInt, "isInt");
    function isCnpj(v) {
      if (v === void 0 || v === null || v === "") return true;
      if (typeof v !== "string") return false;
      return CNPJ_DIGITS_RE.test(v.replace(/\D/g, ""));
    }
    __name(isCnpj, "isCnpj");
    var ApiError = class extends Error {
      static {
        __name(this, "ApiError");
      }
      constructor(status, message, code) {
        super(message);
        this.status = status;
        this.code = code || "erro";
      }
    };
    function badRequest(msg, code = "entrada_invalida") {
      return new ApiError(400, msg, code);
    }
    __name(badRequest, "badRequest");
    function unauthorized(msg = "n\xE3o autenticado", code = "nao_autenticado") {
      return new ApiError(401, msg, code);
    }
    __name(unauthorized, "unauthorized");
    function forbidden(msg = "acesso negado", code = "acesso_negado") {
      return new ApiError(403, msg, code);
    }
    __name(forbidden, "forbidden");
    function notFound(msg = "n\xE3o encontrado", code = "nao_encontrado") {
      return new ApiError(404, msg, code);
    }
    __name(notFound, "notFound");
    function conflict(msg, code = "conflito") {
      return new ApiError(409, msg, code);
    }
    __name(conflict, "conflict");
    module.exports = {
      isEmail,
      isUuid,
      isNonEmptyString,
      isOptionalString,
      isInt,
      isCnpj,
      ApiError,
      badRequest,
      unauthorized,
      forbidden,
      notFound,
      conflict
    };
  }
});

// server/src/auth.js
var require_auth = __commonJS({
  "server/src/auth.js"(exports, module) {
    "use strict";
    var { hashPassword, verifyPassword, randomToken, sha256 } = require_crypto2();
    var { withSession, ADMIN_CTX } = require_session();
    var { auditLog } = require_audit();
    var { badRequest, unauthorized, forbidden, conflict, isEmail, isNonEmptyString, isCnpj } = require_validation();
    var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
    var RESET_TTL_MS = 60 * 60 * 1e3;
    function publicUser(row) {
      if (!row) return null;
      return {
        id: row.id,
        restaurant_id: row.restaurant_id,
        nome: row.nome,
        email: row.email,
        papel: row.papel,
        ativo: row.ativo
      };
    }
    __name(publicUser, "publicUser");
    async function getUserByEmail(client, email) {
      try {
        const r = await client.query("SELECT * FROM auth_get_user_by_email($1)", [email]);
        return r.rows[0] || null;
      } catch (err) {
        if (!/function auth_get_user_by_email/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
        const r = await client.query("SELECT * FROM users WHERE email = $1", [email]);
        return r.rows[0] || null;
      }
    }
    __name(getUserByEmail, "getUserByEmail");
    async function getUserById(client, id) {
      try {
        const r = await client.query("SELECT * FROM auth_get_user_by_id($1)", [id]);
        return r.rows[0] || null;
      } catch (err) {
        if (!/function auth_get_user_by_id/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
        const r = await client.query("SELECT * FROM users WHERE id = $1", [id]);
        return r.rows[0] || null;
      }
    }
    __name(getUserById, "getUserById");
    async function createSessionRecord(client, user) {
      const token = randomToken();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await client.query(
        `INSERT INTO sessions (user_id, restaurant_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        [user.id, user.restaurant_id || null, sha256(token), expiresAt]
      );
      return { token, expiresAt };
    }
    __name(createSessionRecord, "createSessionRecord");
    async function validateSession(pool, token) {
      if (!token) return null;
      const tokenHash = sha256(token);
      return withSession(pool, ADMIN_CTX, async (client) => {
        const r = await client.query(
          `SELECT s.*, u.id AS user_id, u.restaurant_id AS user_restaurant_id, u.nome AS user_nome,
              u.email AS user_email, u.papel AS user_papel, u.ativo AS user_ativo
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
          [tokenHash]
        );
        const row = r.rows[0];
        if (!row || !row.user_ativo) return null;
        if (row.user_restaurant_id) {
          const rr = await client.query("SELECT ativo FROM restaurants WHERE id = $1", [row.user_restaurant_id]);
          if (!rr.rows[0] || !rr.rows[0].ativo) return null;
        }
        return {
          id: row.user_id,
          restaurant_id: row.user_restaurant_id,
          nome: row.user_nome,
          email: row.user_email,
          papel: row.user_papel,
          ativo: row.user_ativo,
          sessionId: row.id
        };
      });
    }
    __name(validateSession, "validateSession");
    async function login(pool, { email, senha }) {
      if (!isEmail(email) || typeof senha !== "string" || !senha) {
        throw unauthorized("e-mail ou senha inv\xE1lidos");
      }
      return withSession(pool, ADMIN_CTX, async (client) => {
        const user = await getUserByEmail(client, email.trim().toLowerCase());
        if (!user || !user.ativo || !verifyPassword(senha, user.senha_hash)) {
          await auditLog(client, { restaurantId: user ? user.restaurant_id : null, actorId: user ? user.id : null, acao: "auth.login_falhou", entidade: "user", entidadeId: user ? user.id : null, detalhe: { email: email.trim().toLowerCase() } });
          throw unauthorized("e-mail ou senha inv\xE1lidos");
        }
        if (user.restaurant_id) {
          const rr = await client.query("SELECT ativo FROM restaurants WHERE id = $1", [user.restaurant_id]);
          if (!rr.rows[0] || !rr.rows[0].ativo) throw unauthorized("e-mail ou senha inv\xE1lidos");
        }
        const session = await createSessionRecord(client, user);
        await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: "auth.login", entidade: "user", entidadeId: user.id, detalhe: {} });
        return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt };
      });
    }
    __name(login, "login");
    async function logout(pool, token) {
      if (!token) return;
      const tokenHash = sha256(token);
      await withSession(pool, { restaurantId: "", isSuperAdmin: false, sessionTokenHash: tokenHash }, async (client) => {
        await client.query(`UPDATE sessions SET revoked_at = now() WHERE token_hash = $1`, [tokenHash]);
      });
    }
    __name(logout, "logout");
    async function registerOwner(pool, data) {
      const { nome, email, senha, restaurante } = data || {};
      if (!isNonEmptyString(nome, 100)) throw badRequest("nome do respons\xE1vel \xE9 obrigat\xF3rio");
      if (!isEmail(email)) throw badRequest("e-mail inv\xE1lido");
      if (typeof senha !== "string" || senha.length < 8) throw badRequest("a senha precisa ter ao menos 8 caracteres");
      if (!restaurante || !isNonEmptyString(restaurante.nome, 150)) throw badRequest("nome do restaurante \xE9 obrigat\xF3rio");
      if (restaurante.cnpj !== void 0 && !isCnpj(restaurante.cnpj)) throw badRequest("CNPJ inv\xE1lido (14 d\xEDgitos)");
      return withSession(pool, ADMIN_CTX, async (client) => {
        const existente = await getUserByEmail(client, email.trim().toLowerCase());
        if (existente) throw conflict("j\xE1 existe uma conta com este e-mail");
        const slugBase = restaurante.nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "restaurante";
        let slug = slugBase;
        for (let i = 2; ; i++) {
          const r = await client.query("SELECT id FROM restaurants WHERE slug = $1", [slug]);
          if (r.rows.length === 0) break;
          slug = `${slugBase}-${i}`;
        }
        const rest = await client.query(
          `INSERT INTO restaurants (nome, slug, cnpj, telefone, email, endereco)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [
            restaurante.nome.trim(),
            slug,
            restaurante.cnpj || null,
            restaurante.telefone || null,
            restaurante.email || null,
            restaurante.endereco || null
          ]
        );
        const restaurant = rest.rows[0];
        const user = await client.query(
          `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel)
       VALUES ($1, $2, $3, $4, 'owner') RETURNING *`,
          [restaurant.id, nome.trim(), email.trim().toLowerCase(), hashPassword(senha)]
        );
        await client.query(
          `INSERT INTO wa_configs (restaurant_id) VALUES ($1) ON CONFLICT (restaurant_id) DO NOTHING`,
          [restaurant.id]
        );
        await auditLog(client, { restaurantId: restaurant.id, actorId: user.rows[0].id, acao: "auth.register", entidade: "restaurant", entidadeId: restaurant.id, detalhe: { nome: restaurant.nome } });
        const session = await createSessionRecord(client, user.rows[0]);
        return { user: publicUser(user.rows[0]), restaurant, token: session.token, expiresAt: session.expiresAt };
      });
    }
    __name(registerOwner, "registerOwner");
    async function setupSuperAdmin(pool, { nome, email, senha }) {
      if (!isNonEmptyString(nome, 100)) throw badRequest("nome \xE9 obrigat\xF3rio");
      if (!isEmail(email)) throw badRequest("e-mail inv\xE1lido");
      if (typeof senha !== "string" || senha.length < 8) throw badRequest("a senha precisa ter ao menos 8 caracteres");
      return withSession(pool, ADMIN_CTX, async (client) => {
        const r = await client.query(`SELECT id FROM users WHERE papel = 'super_admin' LIMIT 1`);
        if (r.rows.length > 0) throw forbidden("o Super Admin j\xE1 foi configurado");
        const existente = await getUserByEmail(client, email.trim().toLowerCase());
        if (existente) throw conflict("j\xE1 existe uma conta com este e-mail");
        const user = await client.query(
          `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel)
       VALUES (NULL, $1, $2, $3, 'super_admin') RETURNING *`,
          [nome.trim(), email.trim().toLowerCase(), hashPassword(senha)]
        );
        await auditLog(client, { restaurantId: null, actorId: user.rows[0].id, acao: "auth.setup_super_admin", entidade: "user", entidadeId: user.rows[0].id, detalhe: {} });
        const session = await createSessionRecord(client, user.rows[0]);
        return { user: publicUser(user.rows[0]), token: session.token, expiresAt: session.expiresAt };
      });
    }
    __name(setupSuperAdmin, "setupSuperAdmin");
    async function recoverPassword(pool, { email }) {
      const emailNorm = typeof email === "string" ? email.trim().toLowerCase() : "";
      let resetToken = null;
      await withSession(pool, ADMIN_CTX, async (client) => {
        const user = isEmail(emailNorm) ? await getUserByEmail(client, emailNorm) : null;
        if (user && user.ativo) {
          resetToken = randomToken();
          const expiresAt = new Date(Date.now() + RESET_TTL_MS);
          await client.query(
            `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
            [user.id, sha256(resetToken), expiresAt]
          );
          await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: "auth.recover_solicitado", entidade: "user", entidadeId: user.id, detalhe: {} });
        }
      });
      const out = { ok: true };
      if (false) out.resetToken = resetToken;
      return out;
    }
    __name(recoverPassword, "recoverPassword");
    async function resetPassword(pool, { token, novaSenha }) {
      if (typeof token !== "string" || !token) throw badRequest("token inv\xE1lido");
      if (typeof novaSenha !== "string" || novaSenha.length < 8) throw badRequest("a nova senha precisa ter ao menos 8 caracteres");
      return withSession(pool, ADMIN_CTX, async (client) => {
        let reset = null;
        try {
          const r = await client.query("SELECT * FROM auth_get_password_reset($1)", [sha256(token)]);
          reset = r.rows[0] || null;
        } catch (err) {
          if (!/function auth_get_password_reset/i.test(err.message) && !/does not exist/i.test(err.message)) throw err;
          const r = await client.query("SELECT * FROM password_resets WHERE token_hash = $1", [sha256(token)]);
          reset = r.rows[0] || null;
        }
        if (!reset || reset.used_at || new Date(reset.expires_at) <= /* @__PURE__ */ new Date()) {
          throw badRequest("token inv\xE1lido ou expirado", "token_invalido");
        }
        const user = await getUserById(client, reset.user_id);
        if (!user || !user.ativo) throw badRequest("token inv\xE1lido ou expirado", "token_invalido");
        await client.query("UPDATE users SET senha_hash = $1, updated_at = now() WHERE id = $2", [hashPassword(novaSenha), user.id]);
        await client.query("UPDATE password_resets SET used_at = now() WHERE id = $1", [reset.id]);
        await client.query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [user.id]);
        await auditLog(client, { restaurantId: user.restaurant_id, actorId: user.id, acao: "auth.reset_senha", entidade: "user", entidadeId: user.id, detalhe: {} });
        return { ok: true };
      });
    }
    __name(resetPassword, "resetPassword");
    module.exports = {
      SESSION_TTL_MS,
      RESET_TTL_MS,
      publicUser,
      getUserByEmail,
      getUserById,
      validateSession,
      login,
      logout,
      registerOwner,
      setupSuperAdmin,
      recoverPassword,
      resetPassword
    };
  }
});

// src/domain.js
var require_domain = __commonJS({
  "src/domain.js"(exports, module) {
    "use strict";
    function exigirMesmoTenant(registro, restaurantId, nome = "registro") {
      if (!registro || typeof registro !== "object") {
        throw new Error(`${nome}: registro inv\xE1lido`);
      }
      if (!restaurantId || typeof restaurantId !== "string") {
        throw new Error(`${nome}: restaurantId inv\xE1lido`);
      }
      if (registro.restaurantId !== restaurantId) {
        throw new Error(`${nome}: pertence a outro restaurante (isolamento por tenant)`);
      }
      return true;
    }
    __name(exigirMesmoTenant, "exigirMesmoTenant");
    function filtrarPorTenant(lista, restaurantId) {
      if (!Array.isArray(lista)) return [];
      return lista.filter((item) => item && item.restaurantId === restaurantId);
    }
    __name(filtrarPorTenant, "filtrarPorTenant");
    function calcularSubtotalItem(item) {
      const precoUnitario = Number(item.precoUnitario) || 0;
      const adicionais = (item.adicionais || []).reduce(
        (soma, ad) => soma + (Number(ad.preco) || 0),
        0
      );
      const quantidade = Number(item.quantidade) || 0;
      return (precoUnitario + adicionais) * quantidade;
    }
    __name(calcularSubtotalItem, "calcularSubtotalItem");
    function calcularTotal(pedido) {
      if (!pedido || !Array.isArray(pedido.itens)) {
        throw new Error("calcularTotal: pedido sem itens");
      }
      const subtotal = pedido.itens.reduce((soma, item) => soma + calcularSubtotalItem(item), 0);
      const taxaEntrega = Math.max(0, Number(pedido.taxaEntrega) || 0);
      const desconto = Math.max(0, Number(pedido.desconto) || 0);
      return Math.max(0, subtotal + taxaEntrega - desconto);
    }
    __name(calcularTotal, "calcularTotal");
    function calcularTotalPeloCardapio(pedido, cardapio) {
      const validacao = validarPedido(pedido, cardapio);
      if (!validacao.valido) {
        throw new Error(`pedido inv\xE1lido: ${validacao.erros.join("; ")}`);
      }
      const itens = pedido.itens.map((item) => {
        const produto = cardapio.produtos.find((p) => p.id === item.produtoId);
        const precoUnitario = produto.precosPorTamanho ? produto.precosPorTamanho[item.tamanho || "padrao"] : produto.preco;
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
          adicionais: i.adicionais
        })),
        taxaEntrega: pedido.taxaEntrega || 0,
        desconto: pedido.desconto || 0
      });
      return { total, itens };
    }
    __name(calcularTotalPeloCardapio, "calcularTotalPeloCardapio");
    function validarPedido(pedido, cardapio) {
      const erros = [];
      if (!pedido || typeof pedido !== "object") return { valido: false, erros: ["pedido inv\xE1lido"] };
      if (!cardapio || typeof cardapio !== "object") return { valido: false, erros: ["card\xE1pio inv\xE1lido"] };
      if (pedido.restaurantId !== cardapio.restaurantId) {
        return { valido: false, erros: ["pedido e card\xE1pio de restaurantes diferentes"] };
      }
      if (!Array.isArray(pedido.itens) || pedido.itens.length === 0) {
        erros.push("pedido sem itens");
        return { valido: false, erros };
      }
      for (const [indice, item] of pedido.itens.entries()) {
        const rotulo = `item ${indice + 1}`;
        const produto = (cardapio.produtos || []).find((p) => p.id === item.produtoId);
        if (!produto) {
          erros.push(`${rotulo}: produto n\xE3o encontrado`);
          continue;
        }
        if (produto.restaurantId !== pedido.restaurantId) {
          erros.push(`${rotulo}: produto de outro restaurante`);
          continue;
        }
        if (!produto.ativo) {
          erros.push(`${rotulo}: produto inativo (${produto.nome})`);
          continue;
        }
        if (!Number.isInteger(item.quantidade) || item.quantidade < 1) {
          erros.push(`${rotulo}: quantidade inv\xE1lida`);
        }
        if (produto.precosPorTamanho) {
          if (!item.tamanho || !(item.tamanho in produto.precosPorTamanho)) {
            erros.push(`${rotulo}: tamanho inv\xE1lido (${item.tamanho || "ausente"})`);
          }
        }
        if (item.sabor) {
          const sabores = produto.sabores || [];
          if (!sabores.includes(item.sabor)) erros.push(`${rotulo}: sabor inv\xE1lido (${item.sabor})`);
        }
        if (Array.isArray(item.sabores) && item.sabores.length > 0) {
          const sabores = produto.sabores || [];
          for (const sabor of item.sabores) {
            if (!sabores.includes(sabor)) erros.push(`${rotulo}: sabor inv\xE1lido (${sabor})`);
          }
        }
        for (const ad of item.adicionais || []) {
          const adicionais = produto.adicionais || [];
          if (!adicionais.some((a) => a.id === ad.id)) {
            erros.push(`${rotulo}: adicional inv\xE1lido (${ad.id})`);
          }
        }
      }
      return { valido: erros.length === 0, erros };
    }
    __name(validarPedido, "validarPedido");
    function podeEntrarEmProducao(pedido, config = {}) {
      const dinheiroOk = config.dinheiroEntraEmProducao !== false;
      const cartaoOk = config.cartaoEntraEmProducao !== false;
      switch (pedido.metodoPagamento) {
        case "pix": {
          const pago = pedido.statusPagamento === "confirmado" || pedido.statusPagamento === "aprovado_manualmente";
          return pago ? { podeEntrar: true, motivo: "PIX confirmado/aprovado" } : { podeEntrar: false, motivo: "PIX pendente: aguardando confirma\xE7\xE3o ou aprova\xE7\xE3o manual" };
        }
        case "dinheiro":
          return dinheiroOk ? { podeEntrar: true, motivo: "dinheiro: pagamento na entrega" } : { podeEntrar: false, motivo: "dinheiro bloqueado pela configura\xE7\xE3o do restaurante" };
        case "cartao":
          return cartaoOk ? { podeEntrar: true, motivo: "cart\xE3o: pagamento na entrega/retirada" } : { podeEntrar: false, motivo: "cart\xE3o bloqueado pela configura\xE7\xE3o do restaurante" };
        default:
          return { podeEntrar: false, motivo: `m\xE9todo de pagamento desconhecido (${pedido.metodoPagamento})` };
      }
    }
    __name(podeEntrarEmProducao, "podeEntrarEmProducao");
    function formatarBRL(centavos) {
      return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }
    __name(formatarBRL, "formatarBRL");
    module.exports = {
      exigirMesmoTenant,
      filtrarPorTenant,
      calcularSubtotalItem,
      calcularTotal,
      calcularTotalPeloCardapio,
      validarPedido,
      podeEntrarEmProducao,
      formatarBRL
    };
  }
});

// node-built-in-modules:node:crypto
import libDefault2 from "node:crypto";
var require_node_crypto = __commonJS({
  "node-built-in-modules:node:crypto"(exports, module) {
    module.exports = libDefault2;
  }
});

// src/whatsapp.js
var require_whatsapp = __commonJS({
  "src/whatsapp.js"(exports, module) {
    "use strict";
    var crypto2 = require_node_crypto();
    var { validarPedido } = require_domain();
    var GRAPH_API_VERSION = "v21.0";
    function normalizar(texto) {
      return (texto || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    }
    __name(normalizar, "normalizar");
    var NUMEROS_POR_EXTENSO = {
      uma: 1,
      um: 1,
      duas: 2,
      dois: 2,
      tres: 3,
      quatro: 4,
      cinco: 5
    };
    var TAMANHOS = [
      { chave: "grande", palavras: ["grande", "g"] },
      { chave: "media", palavras: ["media", "m"] },
      { chave: "pequena", palavras: ["pequena", "p"] }
    ];
    function parsePedido(texto, cardapio) {
      const normalizado = normalizar(texto);
      const itens = [];
      const naoEntendido = [];
      if (!normalizado) return { itens, naoEntendido: [texto || ""], valido: false, erros: ["mensagem vazia"] };
      const meioRegex = /mei[oa]\s+([a-z ]+?)\s+mei[oa]\s+([a-z ]+?)(?:\s+e\s+|\s*$)/;
      const meio = normalizado.match(meioRegex);
      for (const produto of cardapio.produtos || []) {
        if (!produto.ativo) continue;
        const nomeNormalizado = normalizar(produto.nome);
        const nomes = [nomeNormalizado, ...(produto.alias || []).map(normalizar)];
        const primeiraPalavra = nomeNormalizado.split(" ")[0];
        if (primeiraPalavra && primeiraPalavra.length >= 4) nomes.push(primeiraPalavra);
        const encontrado = nomes.find((nome) => nome && new RegExp(`\\b${nome}s?\\b`).test(normalizado));
        if (!encontrado) continue;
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
          item.tamanho = tamanho ? tamanho.chave : "media";
        }
        const sabores = (produto.sabores || []).filter((sabor) => new RegExp(`\\b${normalizar(sabor)}s?\\b`).test(normalizado));
        if (meio && produto.sabores) {
          const s1 = (produto.sabores || []).find((s) => normalizar(s).startsWith(normalizar(meio[1]).trim().split(" ")[0]));
          const s2 = (produto.sabores || []).find((s) => normalizar(s).startsWith(normalizar(meio[2]).trim().split(" ")[0]));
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
      const validacao = itens.length > 0 ? validarPedido(pedido, cardapio) : { valido: false, erros: ["nenhum produto do card\xE1pio identificado"] };
      return { itens, naoEntendido, valido: validacao.valido, erros: validacao.erros };
    }
    __name(parsePedido, "parsePedido");
    function montarMensagemWhatsApp({ phoneNumberId, para, texto }) {
      if (!phoneNumberId) throw new Error("phoneNumberId \xE9 obrigat\xF3rio");
      if (!para) throw new Error("destinat\xE1rio (para) \xE9 obrigat\xF3rio");
      if (!texto) throw new Error("texto \xE9 obrigat\xF3rio");
      return {
        method: "POST",
        url: `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
        headers: {
          Authorization: "Bearer <TOKEN_VIA_VARIAVEL_DE_AMBIENTE \u2014 nunca versionar>",
          "Content-Type": "application/json"
        },
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: para,
          type: "text",
          text: { preview_url: false, body: texto }
        }
      };
    }
    __name(montarMensagemWhatsApp, "montarMensagemWhatsApp");
    function montarTemplateWhatsApp({ phoneNumberId, para, nomeTemplate, idioma = "pt_BR", parametros = [] }) {
      if (!phoneNumberId || !para || !nomeTemplate) throw new Error("phoneNumberId, para e nomeTemplate s\xE3o obrigat\xF3rios");
      return {
        method: "POST",
        url: `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
        headers: {
          Authorization: "Bearer <TOKEN_VIA_VARIAVEL_DE_AMBIENTE \u2014 nunca versionar>",
          "Content-Type": "application/json"
        },
        body: {
          messaging_product: "whatsapp",
          to: para,
          type: "template",
          template: {
            name: nomeTemplate,
            language: { code: idioma },
            components: parametros.length ? [{ type: "body", parameters: parametros.map((t) => ({ type: "text", text: String(t) })) }] : []
          }
        }
      };
    }
    __name(montarTemplateWhatsApp, "montarTemplateWhatsApp");
    function validarAssinaturaWebhook({ corpoRaw, assinatura, appSecret }) {
      if (!assinatura || !appSecret) return false;
      const esperado = `sha256=${crypto2.createHmac("sha256", appSecret).update(corpoRaw).digest("hex")}`;
      const a = Buffer.from(assinatura);
      const b = Buffer.from(esperado);
      if (a.length !== b.length) return false;
      return crypto2.timingSafeEqual(a, b);
    }
    __name(validarAssinaturaWebhook, "validarAssinaturaWebhook");
    function verificarWebhook({ mode, verifyToken, challenge, tokenEsperado }) {
      if (mode === "subscribe" && verifyToken === tokenEsperado) return challenge;
      return null;
    }
    __name(verificarWebhook, "verificarWebhook");
    module.exports = {
      GRAPH_API_VERSION,
      normalizar,
      parsePedido,
      montarMensagemWhatsApp,
      montarTemplateWhatsApp,
      validarAssinaturaWebhook,
      verificarWebhook
    };
  }
});

// node-built-in-modules:http
import libDefault3 from "http";
var require_http = __commonJS({
  "node-built-in-modules:http"(exports, module) {
    module.exports = libDefault3;
  }
});

// node-built-in-modules:fs
import libDefault4 from "fs";
var require_fs = __commonJS({
  "node-built-in-modules:fs"(exports, module) {
    module.exports = libDefault4;
  }
});

// node-built-in-modules:path
import libDefault5 from "path";
var require_path = __commonJS({
  "node-built-in-modules:path"(exports, module) {
    module.exports = libDefault5;
  }
});

// server/src/app.js
var require_app = __commonJS({
  "server/src/app.js"(exports, module) {
    "use strict";
    var { withSession, ADMIN_CTX } = require_session();
    var auth = require_auth();
    var { auditLog } = require_audit();
    var domain = require_domain();
    var wa = require_whatsapp();
    var {
      ApiError,
      badRequest,
      unauthorized,
      forbidden,
      notFound,
      conflict,
      isEmail,
      isUuid,
      isNonEmptyString,
      isOptionalString,
      isInt,
      isCnpj
    } = require_validation();
    var ORDER_FLOW = ["novo", "confirmado", "preparando", "pronto", "saiu_para_entrega", "concluido"];
    var NEXT_STATUS = { novo: "confirmado", confirmado: "preparando", preparando: "pronto", pronto: "saiu_para_entrega", saiu_para_entrega: "concluido" };
    function sendJson(res, status, obj) {
      const body = JSON.stringify(obj);
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
      res.end(body);
    }
    __name(sendJson, "sendJson");
    function sendError(res, err) {
      if (err instanceof ApiError) {
        sendJson(res, err.status, { erro: err.message, codigo: err.code });
        return;
      }
      console.error("[pedidoflow] erro interno:", err && err.stack ? err.stack : err);
      sendJson(res, 500, { erro: "erro interno do servidor", codigo: "erro_interno" });
    }
    __name(sendError, "sendError");
    function readBody(req, { raw = false } = {}) {
      return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", (c) => {
          size += c.length;
          if (size > 1024 * 1024) {
            reject(badRequest("corpo muito grande"));
            req.destroy();
            return;
          }
          chunks.push(c);
        });
        req.on("end", () => {
          const buf = Buffer.concat(chunks);
          if (raw) return resolve(buf);
          if (buf.length === 0) return resolve({});
          try {
            resolve(JSON.parse(buf.toString("utf8")));
          } catch {
            reject(badRequest("JSON inv\xE1lido"));
          }
        });
        req.on("error", reject);
      });
    }
    __name(readBody, "readBody");
    function parseCookies(req) {
      const out = {};
      const header = req.headers.cookie || "";
      for (const part of header.split(";")) {
        const [k, ...v] = part.trim().split("=");
        if (k) out[k] = decodeURIComponent(v.join("="));
      }
      return out;
    }
    __name(parseCookies, "parseCookies");
    function getToken(req) {
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ")) return authHeader.slice(7).trim();
      return parseCookies(req).pf_session || null;
    }
    __name(getToken, "getToken");
    function sessionCookie(token, { secure, maxAgeSec }) {
      let c = `pf_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
      if (secure) c += "; Secure";
      return c;
    }
    __name(sessionCookie, "sessionCookie");
    function publicRestaurant(row) {
      if (!row) return null;
      const { ...rest } = row;
      return rest;
    }
    __name(publicRestaurant, "publicRestaurant");
    function ctxFor(user) {
      return {
        restaurantId: user.papel === "super_admin" ? "" : user.restaurant_id || "",
        isSuperAdmin: user.papel === "super_admin",
        sessionTokenHash: ""
      };
    }
    __name(ctxFor, "ctxFor");
    function requireRoles(user, roles) {
      if (!user) throw unauthorized();
      if (!roles.includes(user.papel)) throw forbidden("papel sem permiss\xE3o para esta opera\xE7\xE3o");
    }
    __name(requireRoles, "requireRoles");
    async function loadMenu(client, restaurantId) {
      const prods = await client.query(
        `SELECT id, restaurant_id, nome, preco_centavos, promocao_centavos, ativo FROM products WHERE restaurant_id = $1 ORDER BY nome`,
        [restaurantId]
      );
      const sizes = await client.query(
        `SELECT product_id, nome, preco_centavos FROM product_sizes WHERE restaurant_id = $1`,
        [restaurantId]
      );
      const flavors = await client.query(
        `SELECT product_id, nome FROM product_flavors WHERE restaurant_id = $1`,
        [restaurantId]
      );
      const toppings = await client.query(
        `SELECT product_id, id, nome, preco_centavos FROM product_toppings WHERE restaurant_id = $1`,
        [restaurantId]
      );
      const produtos = prods.rows.map((p) => {
        const ps = sizes.rows.filter((s) => s.product_id === p.id);
        const precosPorTamanho = ps.length > 0 ? Object.fromEntries(ps.map((s) => [s.nome, s.preco_centavos])) : null;
        return {
          id: p.id,
          restaurantId: p.restaurant_id,
          nome: p.nome,
          ativo: p.ativo,
          preco: p.promocao_centavos !== null && p.promocao_centavos !== void 0 ? p.promocao_centavos : p.preco_centavos,
          precosPorTamanho,
          sabores: flavors.rows.filter((f) => f.product_id === p.id).map((f) => f.nome),
          adicionais: toppings.rows.filter((t) => t.product_id === p.id).map((t) => ({ id: t.id, nome: t.nome, preco: t.preco_centavos }))
        };
      });
      return { restaurantId, produtos };
    }
    __name(loadMenu, "loadMenu");
    function createApp(pool, options = {}) {
      const opts = {
        waAppSecret: options.waAppSecret || process.env.WA_APP_SECRET || "",
        waVerifyToken: options.waVerifyToken || process.env.WA_VERIFY_TOKEN || "",
        waAccessToken: options.waAccessToken || process.env.WA_ACCESS_TOKEN || "",
        cookieSecure: options.cookieSecure ?? process.env.COOKIE_SECURE === "true",
        ...options
      };
      async function loadUser(req) {
        const token = getToken(req);
        if (!token) return null;
        const user = await auth.validateSession(pool, token);
        return user ? { ...user, _token: token } : null;
      }
      __name(loadUser, "loadUser");
      async function requireAuth(req, roles) {
        const user = await loadUser(req);
        if (!user) throw unauthorized();
        if (roles) requireRoles(user, roles);
        return user;
      }
      __name(requireAuth, "requireAuth");
      const handlers = {};
      handlers.health = async (req, res) => {
        await pool.query("SELECT 1");
        sendJson(res, 200, { ok: true, servico: "pedidoflow-api", banco: "conectado" });
      };
      handlers.setupSuperAdmin = async (req, res) => {
        const body = await readBody(req);
        const out = await auth.setupSuperAdmin(pool, body);
        res.setHeader("Set-Cookie", sessionCookie(out.token, { secure: opts.cookieSecure, maxAgeSec: 12 * 3600 }));
        sendJson(res, 201, { usuario: out.user });
      };
      handlers.register = async (req, res) => {
        const body = await readBody(req);
        const out = await auth.registerOwner(pool, body);
        res.setHeader("Set-Cookie", sessionCookie(out.token, { secure: opts.cookieSecure, maxAgeSec: 12 * 3600 }));
        sendJson(res, 201, { usuario: out.user, restaurante: publicRestaurant(out.restaurant), token: out.token });
      };
      handlers.login = async (req, res) => {
        const body = await readBody(req);
        const out = await auth.login(pool, body);
        res.setHeader("Set-Cookie", sessionCookie(out.token, { secure: opts.cookieSecure, maxAgeSec: 12 * 3600 }));
        sendJson(res, 200, { usuario: out.user, token: out.token });
      };
      handlers.logout = async (req, res) => {
        const user = await loadUser(req);
        if (user) await auth.logout(pool, user._token);
        res.setHeader("Set-Cookie", "pf_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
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
            const r = await client.query("SELECT * FROM restaurants WHERE id = $1", [user.restaurant_id]);
            return r.rows[0] || null;
          });
        }
        sendJson(res, 200, { usuario: auth.publicUser(user), restaurante: publicRestaurant(restaurant) });
      };
      handlers.listRestaurants = async (req, res) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          if (user.papel === "super_admin") {
            const r2 = await client.query("SELECT * FROM restaurants ORDER BY nome");
            return r2.rows;
          }
          const r = await client.query("SELECT * FROM restaurants WHERE id = $1", [user.restaurant_id]);
          return r.rows;
        });
        sendJson(res, 200, { restaurantes: rows.map(publicRestaurant) });
      };
      handlers.createRestaurant = async (req, res) => {
        const user = await requireAuth(req, ["super_admin"]);
        const body = await readBody(req);
        const { nome, cnpj, telefone, email, endereco, owner } = body || {};
        if (!isNonEmptyString(nome, 150)) throw badRequest("nome do restaurante \xE9 obrigat\xF3rio");
        if (cnpj !== void 0 && !isCnpj(cnpj)) throw badRequest("CNPJ inv\xE1lido (14 d\xEDgitos)");
        if (!owner || !isNonEmptyString(owner.nome, 100)) throw badRequest("nome do dono \xE9 obrigat\xF3rio");
        if (!owner || !isEmail(owner.email)) throw badRequest("e-mail do dono inv\xE1lido");
        if (!owner || typeof owner.senha !== "string" || owner.senha.length < 8) throw badRequest("a senha do dono precisa ter ao menos 8 caracteres");
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const existente = await client.query("SELECT id FROM users WHERE email = $1", [owner.email.trim().toLowerCase()]);
          if (existente.rows.length > 0) throw conflict("j\xE1 existe uma conta com este e-mail");
          const slugBase = nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "restaurante";
          let slug = slugBase;
          for (let i = 2; ; i++) {
            const r = await client.query("SELECT id FROM restaurants WHERE slug = $1", [slug]);
            if (r.rows.length === 0) break;
            slug = `${slugBase}-${i}`;
          }
          const rest = await client.query(
            `INSERT INTO restaurants (nome, slug, cnpj, telefone, email, endereco) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
            [nome.trim(), slug, cnpj || null, telefone || null, email || null, endereco || null]
          );
          const restaurant = rest.rows[0];
          const ownerRow = await client.query(
            `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4,'owner') RETURNING *`,
            [restaurant.id, owner.nome.trim(), owner.email.trim().toLowerCase(), require_crypto2().hashPassword(owner.senha)]
          );
          await client.query("INSERT INTO wa_configs (restaurant_id) VALUES ($1) ON CONFLICT (restaurant_id) DO NOTHING", [restaurant.id]);
          await auditLog(client, { restaurantId: restaurant.id, actorId: user.id, acao: "restaurant.create", entidade: "restaurant", entidadeId: restaurant.id, detalhe: { nome: restaurant.nome } });
          return { restaurant, owner: auth.publicUser(ownerRow.rows[0]) };
        });
        sendJson(res, 201, { restaurante: publicRestaurant(out.restaurant), dono: out.owner });
      };
      handlers.getRestaurant = async (req, res, params) => {
        const user = await requireAuth(req);
        const id = params.id;
        if (!isUuid(id)) throw notFound();
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM restaurants WHERE id = $1", [id]);
          return r.rows[0] || null;
        });
        if (!row) throw notFound("restaurante n\xE3o encontrado");
        sendJson(res, 200, { restaurante: publicRestaurant(row) });
      };
      handlers.patchRestaurant = async (req, res, params) => {
        const user = await requireAuth(req);
        const id = params.id;
        if (!isUuid(id)) throw notFound();
        const body = await readBody(req);
        const allowedAdmin = ["nome", "cnpj", "telefone", "email", "endereco", "logo_url", "plano", "taxa_entrega_centavos", "pedido_minimo_centavos", "tempo_preparo_minutos", "aceita_retirada", "horario_abertura", "horario_fechamento", "pix_chave", "pix_instrucoes", "dinheiro_entra_em_producao", "cartao_entra_em_producao"];
        const allowedOwner = ["nome", "telefone", "email", "endereco", "logo_url", "taxa_entrega_centavos", "pedido_minimo_centavos", "tempo_preparo_minutos", "aceita_retirada", "horario_abertura", "horario_fechamento", "pix_chave", "pix_instrucoes", "dinheiro_entra_em_producao", "cartao_entra_em_producao"];
        const allowed = user.papel === "super_admin" ? allowedAdmin : allowedOwner;
        if (user.papel !== "super_admin" && user.restaurant_id !== id) throw notFound("restaurante n\xE3o encontrado");
        const sets = [];
        const values = [];
        for (const key of allowed) {
          if (body[key] === void 0) continue;
          if ((key === "taxa_entrega_centavos" || key === "pedido_minimo_centavos" || key === "tempo_preparo_minutos") && !isInt(body[key], 0)) throw badRequest(`${key} inv\xE1lido`);
          if (key === "cnpj" && !isCnpj(body[key])) throw badRequest("CNPJ inv\xE1lido");
          if ((key === "nome" || key === "email") && !isNonEmptyString(body[key], 200)) throw badRequest(`${key} inv\xE1lido`);
          values.push(body[key]);
          sets.push(`${key} = $${values.length}`);
        }
        if (sets.length === 0) throw badRequest("nenhum campo v\xE1lido para atualizar");
        const row = await withSession(pool, ctxFor(user), async (client) => {
          values.push(id);
          const r = await client.query(`UPDATE restaurants SET ${sets.join(", ")}, updated_at = now() WHERE id = $${values.length} RETURNING *`, values);
          if (r.rows.length === 0) throw notFound("restaurante n\xE3o encontrado");
          await auditLog(client, { restaurantId: id, actorId: user.id, acao: "restaurant.update", entidade: "restaurant", entidadeId: id, detalhe: { campos: sets.map((s) => s.split(" ")[0]) } });
          return r.rows[0];
        });
        sendJson(res, 200, { restaurante: publicRestaurant(row) });
      };
      handlers.setRestaurantActive = async (req, res, params, ativo) => {
        const user = await requireAuth(req, ["super_admin"]);
        const id = params.id;
        if (!isUuid(id)) throw notFound();
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("UPDATE restaurants SET ativo = $1, updated_at = now() WHERE id = $2 RETURNING *", [ativo, id]);
          if (r.rows.length === 0) throw notFound("restaurante n\xE3o encontrado");
          if (!ativo) {
            await client.query(`UPDATE sessions SET revoked_at = now() WHERE restaurant_id = $1 AND revoked_at IS NULL`, [id]);
          }
          await auditLog(client, { restaurantId: id, actorId: user.id, acao: ativo ? "restaurant.activate" : "restaurant.deactivate", entidade: "restaurant", entidadeId: id, detalhe: {} });
          return r.rows[0];
        });
        sendJson(res, 200, { restaurante: publicRestaurant(row) });
      };
      handlers.deleteRestaurant = async (req, res, params) => {
        const user = await requireAuth(req, ["super_admin"]);
        const id = params.id;
        if (!isUuid(id)) throw notFound();
        const body = await readBody(req);
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM restaurants WHERE id = $1", [id]);
          if (r.rows.length === 0) throw notFound("restaurante n\xE3o encontrado");
          if (!body || body.confirmacao !== r.rows[0].nome) throw badRequest("confirma\xE7\xE3o inv\xE1lida: digite o nome exato do restaurante");
          await auditLog(client, { restaurantId: id, actorId: user.id, acao: "restaurant.delete", entidade: "restaurant", entidadeId: id, detalhe: { nome: r.rows[0].nome } });
          await client.query("DELETE FROM restaurants WHERE id = $1", [id]);
          return r.rows[0];
        });
        sendJson(res, 200, { ok: true, removido: row.nome });
      };
      handlers.createRestaurantUser = async (req, res, params) => {
        const user = await requireAuth(req);
        const id = params.id;
        if (!isUuid(id)) throw notFound();
        if (user.papel !== "super_admin" && user.restaurant_id !== id) throw forbidden("s\xF3 o Super Admin ou o dono do restaurante");
        if (user.papel === "kitchen") throw forbidden();
        const body = await readBody(req);
        const { nome, email, senha, papel } = body || {};
        if (!isNonEmptyString(nome, 100)) throw badRequest("nome \xE9 obrigat\xF3rio");
        if (!isEmail(email)) throw badRequest("e-mail inv\xE1lido");
        if (typeof senha !== "string" || senha.length < 8) throw badRequest("a senha precisa ter ao menos 8 caracteres");
        if (!["owner", "manager", "kitchen"].includes(papel)) throw badRequest("papel inv\xE1lido (owner, manager ou kitchen)");
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const rest = await client.query("SELECT id FROM restaurants WHERE id = $1", [id]);
          if (rest.rows.length === 0) throw notFound("restaurante n\xE3o encontrado");
          const existente = await client.query("SELECT id FROM users WHERE email = $1", [email.trim().toLowerCase()]);
          if (existente.rows.length > 0) throw conflict("j\xE1 existe uma conta com este e-mail");
          const u = await client.query(
            `INSERT INTO users (restaurant_id, nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
            [id, nome.trim(), email.trim().toLowerCase(), require_crypto2().hashPassword(senha), papel]
          );
          await auditLog(client, { restaurantId: id, actorId: user.id, acao: "user.create", entidade: "user", entidadeId: u.rows[0].id, detalhe: { papel } });
          return u.rows[0];
        });
        sendJson(res, 201, { usuario: auth.publicUser(out) });
      };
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
         FROM orders`
          );
          const row = r.rows[0];
          const recentes = await client.query(
            `SELECT id, numero, status, total_centavos, metodo_pagamento, status_pagamento, nome_cliente, created_at
         FROM orders ORDER BY created_at DESC LIMIT 10`
          );
          return {
            pedidos_hoje: row.pedidos_hoje,
            vendas_hoje_centavos: row.vendas_hoje_centavos,
            aguardando: row.aguardando,
            em_producao: row.em_producao,
            concluidos: row.concluidos,
            ticket_medio_centavos: row.pedidos_validos_hoje > 0 ? Math.round(row.vendas_hoje_centavos / row.pedidos_validos_hoje) : 0,
            pedidos_recentes: recentes.rows
          };
        });
        sendJson(res, 200, out);
      };
      function tenantId(user) {
        if (user.papel === "super_admin") throw forbidden("o Super Admin n\xE3o tem card\xE1pio pr\xF3prio");
        return user.restaurant_id;
      }
      __name(tenantId, "tenantId");
      handlers.listCategories = async (req, res) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM categories ORDER BY ordem, nome");
          return r.rows;
        });
        sendJson(res, 200, { categorias: rows });
      };
      handlers.createCategory = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        if (!isNonEmptyString(body.nome, 100)) throw badRequest("nome da categoria \xE9 obrigat\xF3rio");
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query(
            "INSERT INTO categories (restaurant_id, nome, ordem) VALUES ($1,$2,$3) RETURNING *",
            [tenantId(user), body.nome.trim(), isInt(body.ordem, 0) ? body.ordem : 0]
          );
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "menu.category_create", entidade: "category", entidadeId: r.rows[0].id, detalhe: { nome: body.nome } });
          return r.rows[0];
        });
        sendJson(res, 201, { categoria: row });
      };
      handlers.patchCategory = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const sets = [];
          const values = [];
          if (body.nome !== void 0) {
            if (!isNonEmptyString(body.nome, 100)) throw badRequest("nome inv\xE1lido");
            values.push(body.nome.trim());
            sets.push(`nome = $${values.length}`);
          }
          if (body.ativa !== void 0) {
            values.push(!!body.ativa);
            sets.push(`ativa = $${values.length}`);
          }
          if (body.ordem !== void 0) {
            if (!isInt(body.ordem, 0)) throw badRequest("ordem inv\xE1lida");
            values.push(body.ordem);
            sets.push(`ordem = $${values.length}`);
          }
          if (sets.length === 0) throw badRequest("nenhum campo v\xE1lido");
          values.push(params.id);
          const r = await client.query(`UPDATE categories SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`, values);
          if (r.rows.length === 0) throw notFound("categoria n\xE3o encontrada");
          return r.rows[0];
        });
        sendJson(res, 200, { categoria: row });
      };
      handlers.deleteCategory = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("DELETE FROM categories WHERE id = $1 RETURNING id", [params.id]);
          if (r.rows.length === 0) throw notFound("categoria n\xE3o encontrada");
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "menu.category_delete", entidade: "category", entidadeId: params.id, detalhe: {} });
        });
        sendJson(res, 200, { ok: true });
      };
      handlers.listProducts = async (req, res, params, query) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          let sql = "SELECT * FROM products";
          const values = [];
          if (query.categoria) {
            values.push(query.categoria);
            sql += ` WHERE category_id = $${values.length}`;
          }
          if (query.ativo === "true" || query.ativo === "false") {
            values.push(query.ativo === "true");
            sql += `${values.length > 1 ? " AND" : " WHERE"} ativo = $${values.length}`;
          }
          sql += " ORDER BY nome";
          const r = await client.query(sql, values);
          const out = [];
          for (const p of r.rows) {
            const sizes = await client.query("SELECT nome, preco_centavos FROM product_sizes WHERE product_id = $1 ORDER BY preco_centavos", [p.id]);
            const flavors = await client.query("SELECT nome FROM product_flavors WHERE product_id = $1 ORDER BY nome", [p.id]);
            const toppings = await client.query("SELECT id, nome, preco_centavos FROM product_toppings WHERE product_id = $1 ORDER BY nome", [p.id]);
            out.push({ ...p, tamanhos: sizes.rows, sabores: flavors.rows.map((f) => f.nome), adicionais: toppings.rows });
          }
          return out;
        });
        sendJson(res, 200, { produtos: rows });
      };
      async function saveProductChildren(client, restaurantId, productId, body) {
        await client.query("DELETE FROM product_sizes WHERE product_id = $1", [productId]);
        await client.query("DELETE FROM product_flavors WHERE product_id = $1", [productId]);
        await client.query("DELETE FROM product_toppings WHERE product_id = $1", [productId]);
        for (const s of body.tamanhos || []) {
          if (!isNonEmptyString(s.nome, 50) || !isInt(s.preco_centavos, 0)) throw badRequest("tamanho inv\xE1lido");
          await client.query(
            "INSERT INTO product_sizes (restaurant_id, product_id, nome, preco_centavos) VALUES ($1,$2,$3,$4)",
            [restaurantId, productId, s.nome.trim(), s.preco_centavos]
          );
        }
        for (const f of body.sabores || []) {
          if (!isNonEmptyString(f, 100)) throw badRequest("sabor inv\xE1lido");
          await client.query(
            "INSERT INTO product_flavors (restaurant_id, product_id, nome) VALUES ($1,$2,$3)",
            [restaurantId, productId, typeof f === "string" ? f.trim() : f.nome.trim()]
          );
        }
        for (const t of body.adicionais || []) {
          if (!isNonEmptyString(t.nome, 100) || !isInt(t.preco_centavos, 0)) throw badRequest("adicional inv\xE1lido");
          await client.query(
            "INSERT INTO product_toppings (restaurant_id, product_id, nome, preco_centavos) VALUES ($1,$2,$3,$4)",
            [restaurantId, productId, t.nome.trim(), t.preco_centavos]
          );
        }
      }
      __name(saveProductChildren, "saveProductChildren");
      handlers.createProduct = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        if (!isNonEmptyString(body.nome, 150)) throw badRequest("nome do produto \xE9 obrigat\xF3rio");
        if (body.preco_centavos !== void 0 && body.preco_centavos !== null && !isInt(body.preco_centavos, 0)) throw badRequest("pre\xE7o inv\xE1lido");
        if (body.promocao_centavos !== void 0 && body.promocao_centavos !== null && !isInt(body.promocao_centavos, 0)) throw badRequest("pre\xE7o promocional inv\xE1lido");
        if (body.category_id !== void 0 && body.category_id !== null && !isUuid(body.category_id)) throw badRequest("categoria inv\xE1lida");
        const row = await withSession(pool, ctxFor(user), async (client) => {
          if (body.category_id) {
            const c = await client.query("SELECT id FROM categories WHERE id = $1", [body.category_id]);
            if (c.rows.length === 0) throw badRequest("categoria n\xE3o encontrada neste restaurante");
          }
          const r = await client.query(
            `INSERT INTO products (restaurant_id, category_id, nome, descricao, preco_centavos, imagem_url, promocao_centavos, permite_meio_a_meio)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
            [
              tenantId(user),
              body.category_id || null,
              body.nome.trim(),
              body.descricao || null,
              body.preco_centavos ?? null,
              body.imagem_url || null,
              body.promocao_centavos ?? null,
              !!body.permite_meio_a_meio
            ]
          );
          await saveProductChildren(client, tenantId(user), r.rows[0].id, body);
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "menu.product_create", entidade: "product", entidadeId: r.rows[0].id, detalhe: { nome: body.nome } });
          return r.rows[0];
        });
        sendJson(res, 201, { produto: row });
      };
      handlers.patchProduct = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const allowed = ["category_id", "nome", "descricao", "preco_centavos", "imagem_url", "promocao_centavos", "ativo", "permite_meio_a_meio"];
          const sets = [];
          const values = [];
          for (const key of allowed) {
            if (body[key] === void 0) continue;
            if (key === "nome" && !isNonEmptyString(body[key], 150)) throw badRequest("nome inv\xE1lido");
            if ((key === "preco_centavos" || key === "promocao_centavos") && body[key] !== null && !isInt(body[key], 0)) throw badRequest("pre\xE7o inv\xE1lido");
            if (key === "category_id" && body[key] !== null && !isUuid(body[key])) throw badRequest("categoria inv\xE1lida");
            values.push(body[key]);
            sets.push(`${key} = $${values.length}`);
          }
          if (sets.length > 0) {
            values.push(params.id);
            const r2 = await client.query(`UPDATE products SET ${sets.join(", ")}, updated_at = now() WHERE id = $${values.length} RETURNING *`, values);
            if (r2.rows.length === 0) throw notFound("produto n\xE3o encontrado");
          } else {
            const r2 = await client.query("SELECT * FROM products WHERE id = $1", [params.id]);
            if (r2.rows.length === 0) throw notFound("produto n\xE3o encontrado");
          }
          if (body.tamanhos !== void 0 || body.sabores !== void 0 || body.adicionais !== void 0) {
            await saveProductChildren(client, tenantId(user), params.id, body);
          }
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "menu.product_update", entidade: "product", entidadeId: params.id, detalhe: {} });
          const r = await client.query("SELECT * FROM products WHERE id = $1", [params.id]);
          return r.rows[0];
        });
        sendJson(res, 200, { produto: row });
      };
      handlers.deleteProduct = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("DELETE FROM products WHERE id = $1 RETURNING id", [params.id]);
          if (r.rows.length === 0) throw notFound("produto n\xE3o encontrado");
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "menu.product_delete", entidade: "product", entidadeId: params.id, detalhe: {} });
        });
        sendJson(res, 200, { ok: true });
      };
      async function orderWithItems(client, orderId) {
        const items = await client.query("SELECT * FROM order_items WHERE order_id = $1 ORDER BY created_at", [orderId]);
        return items.rows;
      }
      __name(orderWithItems, "orderWithItems");
      handlers.listOrders = async (req, res, params, query) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          const values = [];
          let sql = "SELECT * FROM orders";
          const conds = [];
          if (query.status) {
            values.push(query.status);
            conds.push(`status = $${values.length}`);
          }
          if (query.busca) {
            values.push(`%${query.busca}%`);
            conds.push(`(nome_cliente ILIKE $${values.length} OR CAST(numero AS text) = $${values.length})`);
          }
          if (conds.length) sql += ` WHERE ${conds.join(" AND ")}`;
          sql += " ORDER BY created_at DESC LIMIT 100";
          const r = await client.query(sql, values);
          const out = [];
          for (const o of r.rows) out.push({ ...o, itens: await orderWithItems(client, o.id) });
          return out;
        });
        sendJson(res, 200, { pedidos: rows });
      };
      handlers.createOrder = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager", "kitchen"]);
        const body = await readBody(req);
        if (!Array.isArray(body.itens) || body.itens.length === 0) throw badRequest("pedido sem itens");
        if (body.tipo && !["entrega", "retirada"].includes(body.tipo)) throw badRequest("tipo inv\xE1lido (entrega ou retirada)");
        if (body.metodo_pagamento && !["pix", "dinheiro", "cartao"].includes(body.metodo_pagamento)) throw badRequest("m\xE9todo de pagamento inv\xE1lido");
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const rest = await client.query("SELECT * FROM restaurants WHERE id = $1", [tenantId(user)]);
          if (rest.rows.length === 0) throw notFound("restaurante n\xE3o encontrado");
          const restaurant = rest.rows[0];
          const menu = await loadMenu(client, tenantId(user));
          const pedido = {
            restaurantId: tenantId(user),
            itens: body.itens.map((it) => ({
              produtoId: it.produtoId,
              tamanho: it.tamanho,
              sabor: it.sabor,
              sabores: it.sabores,
              quantidade: it.quantidade,
              adicionais: (it.adicionais || []).map((a) => ({ id: a.id }))
            })),
            taxaEntrega: body.tipo === "retirada" ? 0 : restaurant.taxa_entrega_centavos,
            desconto: 0
          };
          const validacao = domain.validarPedido(pedido, menu);
          if (!validacao.valido) throw badRequest(`pedido inv\xE1lido: ${validacao.erros.join("; ")}`);
          const calc = domain.calcularTotalPeloCardapio(pedido, menu);
          let customerId = null;
          if (body.customer && body.customer.whatsapp) {
            const waNum = String(body.customer.whatsapp).replace(/\D/g, "");
            const c = await client.query(
              `INSERT INTO customers (restaurant_id, nome, whatsapp, endereco) VALUES ($1,$2,$3,$4)
           ON CONFLICT (restaurant_id, whatsapp) DO UPDATE SET nome = COALESCE(EXCLUDED.nome, customers.nome), endereco = COALESCE(EXCLUDED.endereco, customers.endereco)
           RETURNING id`,
              [tenantId(user), body.customer.nome || null, waNum, body.customer.endereco || null]
            );
            customerId = c.rows[0].id;
          }
          const num = await client.query("SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM orders WHERE restaurant_id = $1", [tenantId(user)]);
          const numero = num.rows[0].n;
          const subtotal = calc.itens.reduce((s, i) => s + i.subtotal, 0);
          const order = await client.query(
            `INSERT INTO orders (restaurant_id, customer_id, numero, status, tipo, nome_cliente, endereco_entrega, observacoes,
           subtotal_centavos, taxa_entrega_centavos, desconto_centavos, total_centavos, metodo_pagamento, status_pagamento, troco_para_centavos)
         VALUES ($1,$2,$3,'novo',$4,$5,$6,$7,$8,$9,0,$10,$11,'pendente',$12) RETURNING *`,
            [
              tenantId(user),
              customerId,
              numero,
              body.tipo || "entrega",
              body.nome_cliente || body.customer && body.customer.nome || null,
              body.endereco_entrega || body.customer && body.customer.endereco || null,
              body.observacoes || null,
              subtotal,
              pedido.taxaEntrega,
              calc.total,
              body.metodo_pagamento || null,
              body.troco_para_centavos || null
            ]
          );
          const orderRow = order.rows[0];
          for (const item of calc.itens) {
            const orig = body.itens.find((i) => i.produtoId === item.produtoId);
            await client.query(
              `INSERT INTO order_items (restaurant_id, order_id, product_id, nome_produto, tamanho, sabor, sabores, adicionais, quantidade, preco_unitario_centavos, subtotal_centavos, observacoes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
              [
                tenantId(user),
                orderRow.id,
                item.produtoId,
                item.nome,
                item.tamanho || null,
                item.sabor || null,
                item.sabores || null,
                JSON.stringify(item.adicionais || []),
                item.quantidade,
                item.precoUnitario,
                item.subtotal,
                orig && orig.observacoes ? orig.observacoes : null
              ]
            );
          }
          if (body.metodo_pagamento) {
            const pay = await client.query(
              `INSERT INTO payments (restaurant_id, order_id, metodo, status, valor_centavos) VALUES ($1,$2,$3,'pendente',$4) RETURNING *`,
              [tenantId(user), orderRow.id, body.metodo_pagamento, calc.total]
            );
            await client.query(
              `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe) VALUES ($1,$2,$3,'criado',$4)`,
              [tenantId(user), orderRow.id, pay.rows[0].id, "pagamento criado como pendente"]
            );
          }
          await client.query(
            `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,'pedido_recebido','whatsapp','pendente')`,
            [tenantId(user), orderRow.id, customerId]
          );
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "order.create", entidade: "order", entidadeId: orderRow.id, detalhe: { numero, total_centavos: calc.total } });
          return { ...orderRow, itens: await orderWithItems(client, orderRow.id) };
        });
        sendJson(res, 201, { pedido: out });
      };
      handlers.getOrder = async (req, res, params) => {
        const user = await requireAuth(req);
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM orders WHERE id = $1", [params.id]);
          if (r.rows.length === 0) throw notFound("pedido n\xE3o encontrado");
          return { ...r.rows[0], itens: await orderWithItems(client, r.rows[0].id) };
        });
        sendJson(res, 200, { pedido: row });
      };
      handlers.advanceOrder = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager", "kitchen"]);
        const body = await readBody(req);
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [params.id]);
          if (r.rows.length === 0) throw notFound("pedido n\xE3o encontrado");
          const order = r.rows[0];
          const alvo = body && body.para ? body.para : NEXT_STATUS[order.status];
          if (!alvo || NEXT_STATUS[order.status] !== alvo) throw badRequest(`transi\xE7\xE3o inv\xE1lida de ${order.status} para ${alvo || "?"}`);
          if (alvo === "preparando") {
            const rest = await client.query("SELECT dinheiro_entra_em_producao, cartao_entra_em_producao FROM restaurants WHERE id = $1", [order.restaurant_id]);
            const gate = domain.podeEntrarEmProducao(
              { metodoPagamento: order.metodo_pagamento, statusPagamento: order.status_pagamento },
              { dinheiroEntraEmProducao: rest.rows[0].dinheiro_entra_em_producao, cartaoEntraEmProducao: rest.rows[0].cartao_entra_em_producao }
            );
            if (!gate.podeEntrar) throw new ApiError(409, gate.motivo, "pagamento_pendente");
          }
          const upd = await client.query(
            `UPDATE orders SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
            [alvo, order.id]
          );
          const notifTipo = { preparando: "preparando", pronto: "pronto", saiu_para_entrega: "saiu_para_entrega", concluido: "entregue" }[alvo];
          if (notifTipo) {
            await client.query(
              `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,$4,'whatsapp','pendente')`,
              [order.restaurant_id, order.id, order.customer_id, notifTipo]
            );
          }
          await auditLog(client, { restaurantId: order.restaurant_id, actorId: user.id, acao: "order.advance", entidade: "order", entidadeId: order.id, detalhe: { de: order.status, para: alvo } });
          return { ...upd.rows[0], itens: await orderWithItems(client, order.id) };
        });
        sendJson(res, 200, { pedido: out });
      };
      handlers.cancelOrder = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        if (!isNonEmptyString(body.motivo, 500)) throw badRequest("motivo do cancelamento \xE9 obrigat\xF3rio");
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM orders WHERE id = $1", [params.id]);
          if (r.rows.length === 0) throw notFound("pedido n\xE3o encontrado");
          if (r.rows[0].status === "concluido" || r.rows[0].status === "cancelado") throw badRequest("pedido n\xE3o pode ser cancelado neste status");
          const upd = await client.query(
            `UPDATE orders SET status = 'cancelado', motivo_cancelamento = $1, updated_at = now() WHERE id = $2 RETURNING *`,
            [body.motivo.trim(), params.id]
          );
          await auditLog(client, { restaurantId: r.rows[0].restaurant_id, actorId: user.id, acao: "order.cancel", entidade: "order", entidadeId: params.id, detalhe: { motivo: body.motivo.trim() } });
          return { ...upd.rows[0], itens: await orderWithItems(client, params.id) };
        });
        sendJson(res, 200, { pedido: out });
      };
      handlers.listCustomers = async (req, res) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query(
            `SELECT c.*, COUNT(o.id)::int AS total_pedidos, COALESCE(SUM(o.total_centavos) FILTER (WHERE o.status <> 'cancelado'), 0)::int AS total_centavos
         FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
         GROUP BY c.id ORDER BY c.nome NULLS LAST, c.created_at DESC`
          );
          return r.rows;
        });
        sendJson(res, 200, { clientes: rows });
      };
      handlers.createCustomer = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        if (!isNonEmptyString(body.whatsapp, 20)) throw badRequest("WhatsApp do cliente \xE9 obrigat\xF3rio");
        const waNum = String(body.whatsapp).replace(/\D/g, "");
        if (waNum.length < 10) throw badRequest("WhatsApp inv\xE1lido");
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query(
            `INSERT INTO customers (restaurant_id, nome, whatsapp, endereco) VALUES ($1,$2,$3,$4)
         ON CONFLICT (restaurant_id, whatsapp) DO UPDATE SET nome = COALESCE(EXCLUDED.nome, customers.nome), endereco = COALESCE(EXCLUDED.endereco, customers.endereco)
         RETURNING *`,
            [tenantId(user), body.nome || null, waNum, body.endereco || null]
          );
          return r.rows[0];
        });
        sendJson(res, 201, { cliente: row });
      };
      handlers.listPayments = async (req, res, params, query) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          const values = [];
          let sql = `SELECT p.*, o.numero AS pedido_numero FROM payments p JOIN orders o ON o.id = p.order_id`;
          if (query.status) {
            values.push(query.status);
            sql += ` WHERE p.status = $${values.length}`;
          }
          sql += " ORDER BY p.created_at DESC LIMIT 100";
          const r = await client.query(sql, values);
          return r.rows;
        });
        sendJson(res, 200, { pagamentos: rows });
      };
      handlers.approvePayment = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM payments WHERE id = $1", [params.id]);
          if (r.rows.length === 0) throw notFound("pagamento n\xE3o encontrado");
          const pay = r.rows[0];
          if (pay.status !== "pendente") throw badRequest("pagamento n\xE3o est\xE1 pendente");
          const upd = await client.query(
            `UPDATE payments SET status = 'aprovado_manualmente', aprovado_por = $1 WHERE id = $2 RETURNING *`,
            [user.id, pay.id]
          );
          await client.query(
            `UPDATE orders SET status_pagamento = 'aprovado_manualmente', updated_at = now() WHERE id = $1`,
            [pay.order_id]
          );
          await client.query(
            `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe, autor_id) VALUES ($1,$2,$3,'aprovado_manualmente',$4,$5)`,
            [pay.restaurant_id, pay.order_id, pay.id, "aprovado manualmente por " + user.nome, user.id]
          );
          await client.query(
            `INSERT INTO notifications (restaurant_id, order_id, tipo, canal, status) VALUES ($1,$2,'pagamento_confirmado','whatsapp','pendente')`,
            [pay.restaurant_id, pay.order_id]
          );
          await auditLog(client, { restaurantId: pay.restaurant_id, actorId: user.id, acao: "payment.approve_pix", entidade: "payment", entidadeId: pay.id, detalhe: { order_id: pay.order_id, valor_centavos: pay.valor_centavos } });
          return upd.rows[0];
        });
        sendJson(res, 200, { pagamento: out });
      };
      handlers.rejectPayment = async (req, res, params) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT * FROM payments WHERE id = $1", [params.id]);
          if (r.rows.length === 0) throw notFound("pagamento n\xE3o encontrado");
          const pay = r.rows[0];
          if (pay.status !== "pendente") throw badRequest("pagamento n\xE3o est\xE1 pendente");
          const upd = await client.query(`UPDATE payments SET status = 'recusado' WHERE id = $1 RETURNING *`, [pay.id]);
          await client.query(`UPDATE orders SET status_pagamento = 'recusado', updated_at = now() WHERE id = $1`, [pay.order_id]);
          await client.query(
            `INSERT INTO payment_events (restaurant_id, order_id, payment_id, evento, detalhe, autor_id) VALUES ($1,$2,$3,'recusado',$4,$5)`,
            [pay.restaurant_id, pay.order_id, pay.id, "pagamento recusado manualmente", user.id]
          );
          await auditLog(client, { restaurantId: pay.restaurant_id, actorId: user.id, acao: "payment.reject", entidade: "payment", entidadeId: pay.id, detalhe: { order_id: pay.order_id } });
          return upd.rows[0];
        });
        sendJson(res, 200, { pagamento: out });
      };
      handlers.kitchen = async (req, res) => {
        const user = await requireAuth(req);
        const out = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query(
            `SELECT * FROM orders WHERE status IN ('novo','confirmado','preparando','pronto','saiu_para_entrega') ORDER BY created_at ASC`
          );
          const colunas = { novo: [], confirmado: [], preparando: [], pronto: [], saiu_para_entrega: [] };
          for (const o of r.rows) {
            colunas[o.status].push({ ...o, itens: await orderWithItems(client, o.id) });
          }
          return colunas;
        });
        sendJson(res, 200, { colunas: out });
      };
      handlers.getWaConfig = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query("SELECT restaurant_id, phone_number_id, waba_id, numero_exibicao, status FROM wa_configs WHERE restaurant_id = $1", [tenantId(user)]);
          return r.rows[0] || null;
        });
        sendJson(res, 200, { configuracao: row, token_configurado: !!opts.waAccessToken, token_nunca_armazenado_no_banco: true });
      };
      handlers.putWaConfig = async (req, res) => {
        const user = await requireAuth(req, ["owner", "manager"]);
        const body = await readBody(req);
        if (body.token !== void 0 || body.access_token !== void 0 || body.accessToken !== void 0) {
          throw badRequest("o token da Meta n\xE3o deve ser enviado pela API; configure-o por vari\xE1vel de ambiente no servidor");
        }
        if (body.status && !["desconectado", "teste", "conectado"].includes(body.status)) throw badRequest("status inv\xE1lido");
        const row = await withSession(pool, ctxFor(user), async (client) => {
          const r = await client.query(
            `INSERT INTO wa_configs (restaurant_id, phone_number_id, waba_id, numero_exibicao, status)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (restaurant_id) DO UPDATE SET phone_number_id = EXCLUDED.phone_number_id, waba_id = EXCLUDED.waba_id,
           numero_exibicao = EXCLUDED.numero_exibicao, status = EXCLUDED.status, updated_at = now()
         RETURNING restaurant_id, phone_number_id, waba_id, numero_exibicao, status`,
            [tenantId(user), body.phone_number_id || null, body.waba_id || null, body.numero_exibicao || null, body.status || "desconectado"]
          );
          await auditLog(client, { restaurantId: tenantId(user), actorId: user.id, acao: "whatsapp.config_update", entidade: "wa_config", entidadeId: r.rows[0].restaurant_id, detalhe: { status: r.rows[0].status } });
          return r.rows[0];
        });
        sendJson(res, 200, { configuracao: row, token_configurado: !!opts.waAccessToken });
      };
      handlers.whatsappVerify = async (req, res, params, query) => {
        if (!opts.waVerifyToken) {
          sendJson(res, 503, { erro: "webhook n\xE3o configurado: WA_VERIFY_TOKEN ausente", codigo: "webhook_nao_configurado" });
          return;
        }
        const challenge = wa.verificarWebhook({
          mode: query["hub.mode"],
          verifyToken: query["hub.verify_token"],
          challenge: query["hub.challenge"],
          tokenEsperado: opts.waVerifyToken
        });
        if (challenge === null) {
          sendJson(res, 403, { erro: "token de verifica\xE7\xE3o inv\xE1lido", codigo: "verify_token_invalido" });
          return;
        }
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end(String(challenge));
      };
      handlers.whatsappWebhook = async (req, res) => {
        const raw = await readBody(req, { raw: true });
        if (!opts.waAppSecret) {
          sendJson(res, 503, { erro: "webhook n\xE3o configurado: WA_APP_SECRET ausente", codigo: "webhook_nao_configurado" });
          return;
        }
        const assinatura = req.headers["x-hub-signature-256"] || "";
        if (!wa.validarAssinaturaWebhook({ corpoRaw: raw, assinatura, appSecret: opts.waAppSecret })) {
          sendJson(res, 401, { erro: "assinatura do webhook inv\xE1lida", codigo: "assinatura_invalida" });
          return;
        }
        let payload;
        try {
          payload = JSON.parse(raw.toString("utf8"));
        } catch {
          sendJson(res, 400, { erro: "JSON inv\xE1lido", codigo: "entrada_invalida" });
          return;
        }
        const processados = [];
        for (const entry of payload.entry || []) {
          for (const change of entry.changes || []) {
            const value = change.value || {};
            const phoneNumberId = value.metadata && value.metadata.phone_number_id;
            if (!phoneNumberId) continue;
            const restaurant = await withSession(pool, ADMIN_CTX, async (client) => {
              const r = await client.query("SELECT restaurant_id FROM wa_configs WHERE phone_number_id = $1", [phoneNumberId]);
              return r.rows[0] || null;
            });
            if (!restaurant) continue;
            const restaurantId = restaurant.restaurant_id;
            for (const msg of value.messages || []) {
              if (msg.type !== "text" || !msg.text || !msg.text.body) continue;
              const texto = msg.text.body;
              const waId = String(msg.from || "").replace(/\D/g, "");
              const resultado = await withSession(pool, { restaurantId, isSuperAdmin: false, sessionTokenHash: "" }, async (client) => {
                let customerId = null;
                if (waId) {
                  const c = await client.query(
                    `INSERT INTO customers (restaurant_id, whatsapp) VALUES ($1,$2)
                 ON CONFLICT (restaurant_id, whatsapp) DO NOTHING RETURNING id`,
                    [restaurantId, waId]
                  );
                  customerId = c.rows[0] ? c.rows[0].id : (await client.query("SELECT id FROM customers WHERE restaurant_id = $1 AND whatsapp = $2", [restaurantId, waId])).rows[0].id;
                }
                const menu = await loadMenu(client, restaurantId);
                const parsed = wa.parsePedido(texto, menu);
                if (!parsed.valido || parsed.itens.length === 0) {
                  await client.query(
                    `INSERT INTO notifications (restaurant_id, customer_id, tipo, canal, status) VALUES ($1,$2,'nao_entendido','whatsapp','pendente')`,
                    [restaurantId, customerId]
                  );
                  return { recebido: true, entendido: false };
                }
                const rest = await client.query("SELECT taxa_entrega_centavos FROM restaurants WHERE id = $1", [restaurantId]);
                const pedido = { restaurantId, itens: parsed.itens.map((it) => ({ ...it, adicionais: [] })), taxaEntrega: rest.rows[0].taxa_entrega_centavos, desconto: 0 };
                const calc = domain.calcularTotalPeloCardapio(pedido, menu);
                const num = await client.query("SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM orders WHERE restaurant_id = $1", [restaurantId]);
                const subtotal = calc.itens.reduce((s, i) => s + i.subtotal, 0);
                const order = await client.query(
                  `INSERT INTO orders (restaurant_id, customer_id, numero, status, tipo, nome_cliente, subtotal_centavos, taxa_entrega_centavos, desconto_centavos, total_centavos, status_pagamento)
               VALUES ($1,$2,$3,'novo','entrega',$4,$5,$6,0,$7,'pendente') RETURNING *`,
                  [restaurantId, customerId, num.rows[0].n, null, subtotal, pedido.taxaEntrega, calc.total]
                );
                for (const item of calc.itens) {
                  await client.query(
                    `INSERT INTO order_items (restaurant_id, order_id, product_id, nome_produto, tamanho, sabor, sabores, adicionais, quantidade, preco_unitario_centavos, subtotal_centavos)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
                    [
                      restaurantId,
                      order.rows[0].id,
                      item.produtoId,
                      item.nome,
                      item.tamanho || null,
                      item.sabor || null,
                      item.sabores || null,
                      JSON.stringify(item.adicionais || []),
                      item.quantidade,
                      item.precoUnitario,
                      item.subtotal
                    ]
                  );
                }
                await client.query(
                  `INSERT INTO notifications (restaurant_id, order_id, customer_id, tipo, canal, status) VALUES ($1,$2,$3,'pedido_recebido','whatsapp','pendente')`,
                  [restaurantId, order.rows[0].id, customerId]
                );
                return { recebido: true, entendido: true, pedido_id: order.rows[0].id, numero: order.rows[0].numero, total_centavos: calc.total };
              });
              processados.push(resultado);
            }
          }
        }
        sendJson(res, 200, { ok: true, processados });
      };
      handlers.listAudit = async (req, res, params, query) => {
        const user = await requireAuth(req);
        const rows = await withSession(pool, ctxFor(user), async (client) => {
          const values = [];
          let sql = "SELECT * FROM audit_logs";
          if (query.entidade) {
            values.push(query.entidade);
            sql += ` WHERE entidade = $${values.length}`;
          }
          sql += " ORDER BY created_at DESC LIMIT 100";
          const r = await client.query(sql, values);
          return r.rows;
        });
        sendJson(res, 200, { auditoria: rows });
      };
      return { handlers, loadUser, requireAuth };
    }
    __name(createApp, "createApp");
    function createServer(pool, options = {}) {
      const http = require_http();
      const fs = require_fs();
      const pathLib = require_path();
      const { handlers } = createApp(pool, options);
      const routes = buildRoutes(handlers);
      const MIME = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon"
      };
      async function serveStatic(req, res, urlPath) {
        const staticDir = options.staticDir;
        if (!staticDir) return false;
        let rel = decodeURIComponent(urlPath);
        if (rel === "/") rel = "/index.html";
        const resolved = pathLib.normalize(pathLib.join(staticDir, rel));
        if (!resolved.startsWith(pathLib.normalize(staticDir) + pathLib.sep) && resolved !== pathLib.normalize(staticDir)) return false;
        let file = resolved;
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          if (pathLib.extname(file)) return false;
          file = pathLib.join(staticDir, "index.html");
          if (!fs.existsSync(file)) return false;
        }
        const ext = pathLib.extname(file);
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
        return true;
      }
      __name(serveStatic, "serveStatic");
      const server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, "http://localhost");
          const path = url.pathname;
          const query = Object.fromEntries(url.searchParams.entries());
          if (req.method === "GET" && !path.startsWith("/api")) {
            if (await serveStatic(req, res, path)) return;
          }
          await dispatch(routes, req, res, path, query);
        } catch (err) {
          if (res.headersSent) {
            res.end();
            return;
          }
          sendError(res, err);
        }
      });
      return server;
    }
    __name(createServer, "createServer");
    function buildRoutes(handlers) {
      return [
        ["GET", /^\/api\/health$/, handlers.health],
        ["POST", /^\/api\/auth\/setup-super-admin$/, handlers.setupSuperAdmin],
        ["POST", /^\/api\/auth\/register$/, handlers.register],
        ["POST", /^\/api\/auth\/login$/, handlers.login],
        ["POST", /^\/api\/auth\/logout$/, handlers.logout],
        ["POST", /^\/api\/auth\/recover$/, handlers.recover],
        ["POST", /^\/api\/auth\/reset$/, handlers.reset],
        ["GET", /^\/api\/auth\/me$/, handlers.me],
        ["GET", /^\/api\/dashboard$/, handlers.dashboard],
        ["GET", /^\/api\/restaurants$/, handlers.listRestaurants],
        ["POST", /^\/api\/restaurants$/, handlers.createRestaurant],
        ["GET", /^\/api\/restaurants\/([^/]+)$/, handlers.getRestaurant, "id"],
        ["PATCH", /^\/api\/restaurants\/([^/]+)$/, handlers.patchRestaurant, "id"],
        ["POST", /^\/api\/restaurants\/([^/]+)\/activate$/, (req, res, p) => handlers.setRestaurantActive(req, res, p, true), "id"],
        ["POST", /^\/api\/restaurants\/([^/]+)\/deactivate$/, (req, res, p) => handlers.setRestaurantActive(req, res, p, false), "id"],
        ["DELETE", /^\/api\/restaurants\/([^/]+)$/, handlers.deleteRestaurant, "id"],
        ["POST", /^\/api\/restaurants\/([^/]+)\/users$/, handlers.createRestaurantUser, "id"],
        ["GET", /^\/api\/menu\/categories$/, handlers.listCategories],
        ["POST", /^\/api\/menu\/categories$/, handlers.createCategory],
        ["PATCH", /^\/api\/menu\/categories\/([^/]+)$/, handlers.patchCategory, "id"],
        ["DELETE", /^\/api\/menu\/categories\/([^/]+)$/, handlers.deleteCategory, "id"],
        ["GET", /^\/api\/menu\/products$/, handlers.listProducts],
        ["POST", /^\/api\/menu\/products$/, handlers.createProduct],
        ["PATCH", /^\/api\/menu\/products\/([^/]+)$/, handlers.patchProduct, "id"],
        ["DELETE", /^\/api\/menu\/products\/([^/]+)$/, handlers.deleteProduct, "id"],
        ["GET", /^\/api\/orders$/, handlers.listOrders],
        ["POST", /^\/api\/orders$/, handlers.createOrder],
        ["GET", /^\/api\/orders\/([^/]+)$/, handlers.getOrder, "id"],
        ["POST", /^\/api\/orders\/([^/]+)\/advance$/, handlers.advanceOrder, "id"],
        ["POST", /^\/api\/orders\/([^/]+)\/cancel$/, handlers.cancelOrder, "id"],
        ["GET", /^\/api\/customers$/, handlers.listCustomers],
        ["POST", /^\/api\/customers$/, handlers.createCustomer],
        ["GET", /^\/api\/payments$/, handlers.listPayments],
        ["POST", /^\/api\/payments\/([^/]+)\/approve$/, handlers.approvePayment, "id"],
        ["POST", /^\/api\/payments\/([^/]+)\/reject$/, handlers.rejectPayment, "id"],
        ["GET", /^\/api\/kitchen$/, handlers.kitchen],
        ["GET", /^\/api\/whatsapp\/config$/, handlers.getWaConfig],
        ["PUT", /^\/api\/whatsapp\/config$/, handlers.putWaConfig],
        ["GET", /^\/api\/whatsapp\/webhook$/, handlers.whatsappVerify],
        ["POST", /^\/api\/whatsapp\/webhook$/, handlers.whatsappWebhook],
        ["GET", /^\/api\/audit$/, handlers.listAudit]
      ];
    }
    __name(buildRoutes, "buildRoutes");
    async function dispatch(routes, req, res, path, query) {
      if (path === "/" && req.method === "GET") {
        sendJson(res, 200, { servico: "pedidoflow-api", versao: "1.0.0-producao", documentacao: "ver server/README.md" });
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
      sendJson(res, 404, { erro: "rota n\xE3o encontrada", codigo: "nao_encontrado" });
    }
    __name(dispatch, "dispatch");
    var FetchReq = class {
      static {
        __name(this, "FetchReq");
      }
      constructor(request) {
        this.method = request.method;
        this.url = request.url;
        this.headers = {};
        request.headers.forEach((value, key) => {
          this.headers[key.toLowerCase()] = value;
        });
        this._listeners = {};
        this._pumped = false;
        this._body = request.arrayBuffer().then((b) => Buffer.from(b)).catch(() => Buffer.alloc(0));
      }
      on(event, cb) {
        (this._listeners[event] || (this._listeners[event] = [])).push(cb);
        if (event === "data" || event === "end") this._pump();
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
      destroy() {
      }
    };
    var FetchRes = class {
      static {
        __name(this, "FetchRes");
      }
      constructor() {
        this.headers = new Headers();
        this.statusCode = 200;
        this.headersSent = false;
        this._chunks = [];
        this._done = new Promise((resolve) => {
          this._resolve = resolve;
        });
      }
      setHeader(name, value) {
        this.headers.set(name, value);
      }
      writeHead(status, headers) {
        this.statusCode = status;
        this.headersSent = true;
        if (headers) for (const [k, v] of Object.entries(headers)) this.headers.set(k, v);
      }
      end(body) {
        if (body !== void 0 && body !== null) {
          this._chunks.push(Buffer.isBuffer(body) ? body : Buffer.from(String(body)));
        }
        this._resolve();
      }
      async toResponse() {
        await this._done;
        return new Response(Buffer.concat(this._chunks), { status: this.statusCode, headers: this.headers });
      }
    };
    function corsHeaders(request, options) {
      const origin = request.headers.get("Origin") || "";
      const allowed = options.allowedOrigins || [];
      const ok = origin && (allowed.includes(origin) || /^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(origin));
      if (!ok) return null;
      return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        Vary: "Origin"
      };
    }
    __name(corsHeaders, "corsHeaders");
    function createFetchHandler2(pool, options = {}) {
      const { handlers } = createApp(pool, options);
      const routes = buildRoutes(handlers);
      return /* @__PURE__ */ __name(async function handleFetch(request) {
        const cors = corsHeaders(request, options);
        if (request.method === "OPTIONS") {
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
      }, "handleFetch");
    }
    __name(createFetchHandler2, "createFetchHandler");
    module.exports = { createApp, createServer, createFetchHandler: createFetchHandler2, ORDER_FLOW };
  }
});

// node_modules/@neondatabase/serverless/index.js
var require_serverless = __commonJS({
  "node_modules/@neondatabase/serverless/index.js"(exports, module) {
    "use strict";
    var Lo = Object.create;
    var Pe = Object.defineProperty;
    var Bo = Object.getOwnPropertyDescriptor;
    var Fo = Object.getOwnPropertyNames;
    var Mo = Object.getPrototypeOf;
    var ko = Object.prototype.hasOwnProperty;
    var Oo = /* @__PURE__ */ __name((r, e, t) => e in r ? Pe(r, e, { enumerable: true, configurable: true, writable: true, value: t }) : r[e] = t, "Oo");
    var a = /* @__PURE__ */ __name((r, e) => Pe(r, "name", { value: e, configurable: true }), "a");
    var K = /* @__PURE__ */ __name((r, e, t) => () => {
      if (t) throw t[0];
      try {
        return r && (e = r(r = 0)), e;
      } catch (n) {
        throw t = [n], n;
      }
    }, "K");
    var T = /* @__PURE__ */ __name((r, e) => () => {
      try {
        return e || r((e = { exports: {} }).exports, e), e.exports;
      } catch (t) {
        throw e = 0, t;
      }
    }, "T");
    var X = /* @__PURE__ */ __name((r, e) => {
      for (var t in e) Pe(r, t, { get: e[t], enumerable: true });
    }, "X");
    var qn = /* @__PURE__ */ __name((r, e, t, n) => {
      if (e && typeof e == "object" || typeof e == "function") for (let i of Fo(e)) !ko.call(r, i) && i !== t && Pe(r, i, { get: /* @__PURE__ */ __name(() => e[i], "get"), enumerable: !(n = Bo(e, i)) || n.enumerable });
      return r;
    }, "qn");
    var xe = /* @__PURE__ */ __name((r, e, t) => (t = r != null ? Lo(Mo(r)) : {}, qn(e || !r || !r.__esModule ? Pe(t, "default", { value: r, enumerable: true }) : t, r)), "xe");
    var O = /* @__PURE__ */ __name((r) => qn(Pe({}, "__esModule", { value: true }), r), "O");
    var E = /* @__PURE__ */ __name((r, e, t) => Oo(r, typeof e != "symbol" ? e + "" : e, t), "E");
    var Hn = T((ft) => {
      "use strict";
      h();
      ft.byteLength = Do;
      ft.toByteArray = qo;
      ft.fromByteArray = Ho;
      var le = [], ee = [], Uo = typeof Uint8Array < "u" ? Uint8Array : Array, Nt = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      for (Ce = 0, Nn = Nt.length; Ce < Nn; ++Ce) le[Ce] = Nt[Ce], ee[Nt.charCodeAt(Ce)] = Ce;
      var Ce, Nn;
      ee[45] = 62;
      ee[95] = 63;
      function Wn(r) {
        var e = r.length;
        if (e % 4 > 0) throw new Error("Invalid string. Length must be a multiple of 4");
        var t = r.indexOf("=");
        t === -1 && (t = e);
        var n = t === e ? 0 : 4 - t % 4;
        return [t, n];
      }
      __name(Wn, "Wn");
      a(Wn, "getLens");
      function Do(r) {
        var e = Wn(r), t = e[0], n = e[1];
        return (t + n) * 3 / 4 - n;
      }
      __name(Do, "Do");
      a(Do, "byteLength");
      function Qo(r, e, t) {
        return (e + t) * 3 / 4 - t;
      }
      __name(Qo, "Qo");
      a(Qo, "_byteLength");
      function qo(r) {
        var e, t = Wn(r), n = t[0], i = t[1], s = new Uo(Qo(r, n, i)), o = 0, u = i > 0 ? n - 4 : n, c;
        for (c = 0; c < u; c += 4) e = ee[r.charCodeAt(c)] << 18 | ee[r.charCodeAt(c + 1)] << 12 | ee[r.charCodeAt(c + 2)] << 6 | ee[r.charCodeAt(c + 3)], s[o++] = e >> 16 & 255, s[o++] = e >> 8 & 255, s[o++] = e & 255;
        return i === 2 && (e = ee[r.charCodeAt(
          c
        )] << 2 | ee[r.charCodeAt(c + 1)] >> 4, s[o++] = e & 255), i === 1 && (e = ee[r.charCodeAt(c)] << 10 | ee[r.charCodeAt(c + 1)] << 4 | ee[r.charCodeAt(c + 2)] >> 2, s[o++] = e >> 8 & 255, s[o++] = e & 255), s;
      }
      __name(qo, "qo");
      a(qo, "toByteArray");
      function No(r) {
        return le[r >> 18 & 63] + le[r >> 12 & 63] + le[r >> 6 & 63] + le[r & 63];
      }
      __name(No, "No");
      a(No, "tripletToBase64");
      function Wo(r, e, t) {
        for (var n, i = [], s = e; s < t; s += 3) n = (r[s] << 16 & 16711680) + (r[s + 1] << 8 & 65280) + (r[s + 2] & 255), i.push(No(n));
        return i.join("");
      }
      __name(Wo, "Wo");
      a(Wo, "encodeChunk");
      function Ho(r) {
        for (var e, t = r.length, n = t % 3, i = [], s = 16383, o = 0, u = t - n; o < u; o += s) i.push(Wo(
          r,
          o,
          o + s > u ? u : o + s
        ));
        return n === 1 ? (e = r[t - 1], i.push(le[e >> 2] + le[e << 4 & 63] + "==")) : n === 2 && (e = (r[t - 2] << 8) + r[t - 1], i.push(le[e >> 10] + le[e >> 4 & 63] + le[e << 2 & 63] + "=")), i.join("");
      }
      __name(Ho, "Ho");
      a(Ho, "fromByteArray");
    });
    var jn = T((Wt) => {
      h();
      Wt.read = function(r, e, t, n, i) {
        var s, o, u = i * 8 - n - 1, c = (1 << u) - 1, l = c >> 1, f = -7, m = t ? i - 1 : 0, g = t ? -1 : 1, w = r[e + m];
        for (m += g, s = w & (1 << -f) - 1, w >>= -f, f += u; f > 0; s = s * 256 + r[e + m], m += g, f -= 8) ;
        for (o = s & (1 << -f) - 1, s >>= -f, f += n; f > 0; o = o * 256 + r[e + m], m += g, f -= 8) ;
        if (s === 0) s = 1 - l;
        else {
          if (s === c) return o ? NaN : (w ? -1 : 1) * (1 / 0);
          o = o + Math.pow(2, n), s = s - l;
        }
        return (w ? -1 : 1) * o * Math.pow(2, s - n);
      };
      Wt.write = function(r, e, t, n, i, s) {
        var o, u, c, l = s * 8 - i - 1, f = (1 << l) - 1, m = f >> 1, g = i === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, w = n ? 0 : s - 1, S = n ? 1 : -1, k = e < 0 || e === 0 && 1 / e < 0 ? 1 : 0;
        for (e = Math.abs(e), isNaN(e) || e === 1 / 0 ? (u = isNaN(e) ? 1 : 0, o = f) : (o = Math.floor(Math.log(e) / Math.LN2), e * (c = Math.pow(2, -o)) < 1 && (o--, c *= 2), o + m >= 1 ? e += g / c : e += g * Math.pow(2, 1 - m), e * c >= 2 && (o++, c /= 2), o + m >= f ? (u = 0, o = f) : o + m >= 1 ? (u = (e * c - 1) * Math.pow(2, i), o = o + m) : (u = e * Math.pow(2, m - 1) * Math.pow(2, i), o = 0)); i >= 8; r[t + w] = u & 255, w += S, u /= 256, i -= 8) ;
        for (o = o << i | u, l += i; l > 0; r[t + w] = o & 255, w += S, o /= 256, l -= 8) ;
        r[t + w - S] |= k * 128;
      };
    });
    var ai = T((Fe) => {
      "use strict";
      h();
      var Ht = Hn(), Le = jn(), $n = typeof Symbol == "function" && typeof Symbol.for == "function" ? /* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom") : null;
      Fe.Buffer = p;
      Fe.SlowBuffer = zo;
      Fe.INSPECT_MAX_BYTES = 50;
      var ht = 2147483647;
      Fe.kMaxLength = ht;
      p.TYPED_ARRAY_SUPPORT = jo();
      !p.TYPED_ARRAY_SUPPORT && typeof console < "u" && typeof console.error == "function" && console.error("This browser lacks typed array (Uint8Array) support which is required by `buffer` v5.x. Use `buffer` v4.x if you require old browser support.");
      function jo() {
        try {
          let r = new Uint8Array(1), e = { foo: a(function() {
            return 42;
          }, "foo") };
          return Object.setPrototypeOf(e, Uint8Array.prototype), Object.setPrototypeOf(r, e), r.foo() === 42;
        } catch {
          return false;
        }
      }
      __name(jo, "jo");
      a(jo, "typedArraySupport");
      Object.defineProperty(p.prototype, "parent", { enumerable: true, get: a(function() {
        if (p.isBuffer(this)) return this.buffer;
      }, "get") });
      Object.defineProperty(p.prototype, "offset", { enumerable: true, get: a(function() {
        if (p.isBuffer(
          this
        )) return this.byteOffset;
      }, "get") });
      function ye(r) {
        if (r > ht) throw new RangeError('The value "' + r + '" is invalid for option "size"');
        let e = new Uint8Array(r);
        return Object.setPrototypeOf(e, p.prototype), e;
      }
      __name(ye, "ye");
      a(ye, "createBuffer");
      function p(r, e, t) {
        if (typeof r == "number") {
          if (typeof e == "string") throw new TypeError(
            'The "string" argument must be of type string. Received type number'
          );
          return Kt(r);
        }
        return zn(r, e, t);
      }
      __name(p, "p");
      a(p, "Buffer");
      p.poolSize = 8192;
      function zn(r, e, t) {
        if (typeof r == "string") return Go(r, e);
        if (ArrayBuffer.isView(r)) return Ko(r);
        if (r == null) throw new TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof r);
        if (fe(r, ArrayBuffer) || r && fe(r.buffer, ArrayBuffer) || typeof SharedArrayBuffer < "u" && (fe(r, SharedArrayBuffer) || r && fe(
          r.buffer,
          SharedArrayBuffer
        ))) return $t(r, e, t);
        if (typeof r == "number") throw new TypeError('The "value" argument must not be of type number. Received type number');
        let n = r.valueOf && r.valueOf();
        if (n != null && n !== r) return p.from(n, e, t);
        let i = Vo(r);
        if (i) return i;
        if (typeof Symbol < "u" && Symbol.toPrimitive != null && typeof r[Symbol.toPrimitive] == "function") return p.from(r[Symbol.toPrimitive]("string"), e, t);
        throw new TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof r);
      }
      __name(zn, "zn");
      a(zn, "from");
      p.from = function(r, e, t) {
        return zn(r, e, t);
      };
      Object.setPrototypeOf(
        p.prototype,
        Uint8Array.prototype
      );
      Object.setPrototypeOf(p, Uint8Array);
      function Yn(r) {
        if (typeof r != "number") throw new TypeError(
          '"size" argument must be of type number'
        );
        if (r < 0) throw new RangeError('The value "' + r + '" is invalid for option "size"');
      }
      __name(Yn, "Yn");
      a(Yn, "assertSize");
      function $o(r, e, t) {
        return Yn(r), r <= 0 ? ye(r) : e !== void 0 ? typeof t == "string" ? ye(r).fill(e, t) : ye(r).fill(e) : ye(r);
      }
      __name($o, "$o");
      a($o, "alloc");
      p.alloc = function(r, e, t) {
        return $o(r, e, t);
      };
      function Kt(r) {
        return Yn(r), ye(r < 0 ? 0 : Vt(r) | 0);
      }
      __name(Kt, "Kt");
      a(Kt, "allocUnsafe");
      p.allocUnsafe = function(r) {
        return Kt(
          r
        );
      };
      p.allocUnsafeSlow = function(r) {
        return Kt(r);
      };
      function Go(r, e) {
        if ((typeof e != "string" || e === "") && (e = "utf8"), !p.isEncoding(e)) throw new TypeError("Unknown encoding: " + e);
        let t = Zn(r, e) | 0, n = ye(t), i = n.write(
          r,
          e
        );
        return i !== t && (n = n.slice(0, i)), n;
      }
      __name(Go, "Go");
      a(Go, "fromString");
      function jt(r) {
        let e = r.length < 0 ? 0 : Vt(r.length) | 0, t = ye(e);
        for (let n = 0; n < e; n += 1) t[n] = r[n] & 255;
        return t;
      }
      __name(jt, "jt");
      a(jt, "fromArrayLike");
      function Ko(r) {
        if (fe(r, Uint8Array)) {
          let e = new Uint8Array(r);
          return $t(e.buffer, e.byteOffset, e.byteLength);
        }
        return jt(r);
      }
      __name(Ko, "Ko");
      a(Ko, "fromArrayView");
      function $t(r, e, t) {
        if (e < 0 || r.byteLength < e) throw new RangeError('"offset" is outside of buffer bounds');
        if (r.byteLength < e + (t || 0)) throw new RangeError('"length" is outside of buffer bounds');
        let n;
        return e === void 0 && t === void 0 ? n = new Uint8Array(r) : t === void 0 ? n = new Uint8Array(r, e) : n = new Uint8Array(
          r,
          e,
          t
        ), Object.setPrototypeOf(n, p.prototype), n;
      }
      __name($t, "$t");
      a($t, "fromArrayBuffer");
      function Vo(r) {
        if (p.isBuffer(r)) {
          let e = Vt(r.length) | 0, t = ye(e);
          return t.length === 0 || r.copy(t, 0, 0, e), t;
        }
        if (r.length !== void 0) return typeof r.length != "number" || Yt(r.length) ? ye(0) : jt(r);
        if (r.type === "Buffer" && Array.isArray(r.data)) return jt(r.data);
      }
      __name(Vo, "Vo");
      a(Vo, "fromObject");
      function Vt(r) {
        if (r >= ht) throw new RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + ht.toString(16) + " bytes");
        return r | 0;
      }
      __name(Vt, "Vt");
      a(Vt, "checked");
      function zo(r) {
        return +r != r && (r = 0), p.alloc(+r);
      }
      __name(zo, "zo");
      a(zo, "SlowBuffer");
      p.isBuffer = a(function(e) {
        return e != null && e._isBuffer === true && e !== p.prototype;
      }, "isBuffer");
      p.compare = a(function(e, t) {
        if (fe(e, Uint8Array) && (e = p.from(e, e.offset, e.byteLength)), fe(t, Uint8Array) && (t = p.from(t, t.offset, t.byteLength)), !p.isBuffer(e) || !p.isBuffer(t)) throw new TypeError(
          'The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array'
        );
        if (e === t) return 0;
        let n = e.length, i = t.length;
        for (let s = 0, o = Math.min(n, i); s < o; ++s) if (e[s] !== t[s]) {
          n = e[s], i = t[s];
          break;
        }
        return n < i ? -1 : i < n ? 1 : 0;
      }, "compare");
      p.isEncoding = a(function(e) {
        switch (String(e).toLowerCase()) {
          case "hex":
          case "utf8":
          case "utf-8":
          case "ascii":
          case "latin1":
          case "binary":
          case "base64":
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return true;
          default:
            return false;
        }
      }, "isEncoding");
      p.concat = a(function(e, t) {
        if (!Array.isArray(e)) throw new TypeError(
          '"list" argument must be an Array of Buffers'
        );
        if (e.length === 0) return p.alloc(0);
        let n;
        if (t === void 0)
          for (t = 0, n = 0; n < e.length; ++n) t += e[n].length;
        let i = p.allocUnsafe(t), s = 0;
        for (n = 0; n < e.length; ++n) {
          let o = e[n];
          if (fe(o, Uint8Array)) s + o.length > i.length ? (p.isBuffer(o) || (o = p.from(o)), o.copy(i, s)) : Uint8Array.prototype.set.call(i, o, s);
          else if (p.isBuffer(o)) o.copy(i, s);
          else throw new TypeError('"list" argument must be an Array of Buffers');
          s += o.length;
        }
        return i;
      }, "concat");
      function Zn(r, e) {
        if (p.isBuffer(r)) return r.length;
        if (ArrayBuffer.isView(r) || fe(r, ArrayBuffer)) return r.byteLength;
        if (typeof r != "string") throw new TypeError(
          'The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof r
        );
        let t = r.length, n = arguments.length > 2 && arguments[2] === true;
        if (!n && t === 0) return 0;
        let i = false;
        for (; ; ) switch (e) {
          case "ascii":
          case "latin1":
          case "binary":
            return t;
          case "utf8":
          case "utf-8":
            return Gt(r).length;
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return t * 2;
          case "hex":
            return t >>> 1;
          case "base64":
            return oi(r).length;
          default:
            if (i) return n ? -1 : Gt(r).length;
            e = ("" + e).toLowerCase(), i = true;
        }
      }
      __name(Zn, "Zn");
      a(Zn, "byteLength");
      p.byteLength = Zn;
      function Yo(r, e, t) {
        let n = false;
        if ((e === void 0 || e < 0) && (e = 0), e > this.length || ((t === void 0 || t > this.length) && (t = this.length), t <= 0) || (t >>>= 0, e >>>= 0, t <= e)) return "";
        for (r || (r = "utf8"); ; ) switch (r) {
          case "hex":
            return oa(this, e, t);
          case "utf8":
          case "utf-8":
            return Xn(this, e, t);
          case "ascii":
            return ia(this, e, t);
          case "latin1":
          case "binary":
            return sa(
              this,
              e,
              t
            );
          case "base64":
            return ra(this, e, t);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return aa(
              this,
              e,
              t
            );
          default:
            if (n) throw new TypeError("Unknown encoding: " + r);
            r = (r + "").toLowerCase(), n = true;
        }
      }
      __name(Yo, "Yo");
      a(
        Yo,
        "slowToString"
      );
      p.prototype._isBuffer = true;
      function _e(r, e, t) {
        let n = r[e];
        r[e] = r[t], r[t] = n;
      }
      __name(_e, "_e");
      a(_e, "swap");
      p.prototype.swap16 = a(function() {
        let e = this.length;
        if (e % 2 !== 0) throw new RangeError("Buffer size must be a multiple of 16-bits");
        for (let t = 0; t < e; t += 2) _e(this, t, t + 1);
        return this;
      }, "swap16");
      p.prototype.swap32 = a(function() {
        let e = this.length;
        if (e % 4 !== 0) throw new RangeError("Buffer size must be a multiple of 32-bits");
        for (let t = 0; t < e; t += 4) _e(this, t, t + 3), _e(this, t + 1, t + 2);
        return this;
      }, "swap32");
      p.prototype.swap64 = a(
        function() {
          let e = this.length;
          if (e % 8 !== 0) throw new RangeError("Buffer size must be a multiple of 64-bits");
          for (let t = 0; t < e; t += 8) _e(this, t, t + 7), _e(this, t + 1, t + 6), _e(this, t + 2, t + 5), _e(this, t + 3, t + 4);
          return this;
        },
        "swap64"
      );
      p.prototype.toString = a(function() {
        let e = this.length;
        return e === 0 ? "" : arguments.length === 0 ? Xn(
          this,
          0,
          e
        ) : Yo.apply(this, arguments);
      }, "toString");
      p.prototype.toLocaleString = p.prototype.toString;
      p.prototype.equals = a(function(e) {
        if (!p.isBuffer(e)) throw new TypeError("Argument must be a Buffer");
        return this === e ? true : p.compare(this, e) === 0;
      }, "equals");
      p.prototype.inspect = a(function() {
        let e = "", t = Fe.INSPECT_MAX_BYTES;
        return e = this.toString("hex", 0, t).replace(/(.{2})/g, "$1 ").trim(), this.length > t && (e += " ... "), "<Buffer " + e + ">";
      }, "inspect");
      $n && (p.prototype[$n] = p.prototype.inspect);
      p.prototype.compare = a(function(e, t, n, i, s) {
        if (fe(e, Uint8Array) && (e = p.from(e, e.offset, e.byteLength)), !p.isBuffer(e)) throw new TypeError('The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof e);
        if (t === void 0 && (t = 0), n === void 0 && (n = e ? e.length : 0), i === void 0 && (i = 0), s === void 0 && (s = this.length), t < 0 || n > e.length || i < 0 || s > this.length) throw new RangeError("out of range index");
        if (i >= s && t >= n) return 0;
        if (i >= s) return -1;
        if (t >= n) return 1;
        if (t >>>= 0, n >>>= 0, i >>>= 0, s >>>= 0, this === e) return 0;
        let o = s - i, u = n - t, c = Math.min(o, u), l = this.slice(
          i,
          s
        ), f = e.slice(t, n);
        for (let m = 0; m < c; ++m) if (l[m] !== f[m]) {
          o = l[m], u = f[m];
          break;
        }
        return o < u ? -1 : u < o ? 1 : 0;
      }, "compare");
      function Jn(r, e, t, n, i) {
        if (r.length === 0) return -1;
        if (typeof t == "string" ? (n = t, t = 0) : t > 2147483647 ? t = 2147483647 : t < -2147483648 && (t = -2147483648), t = +t, Yt(t) && (t = i ? 0 : r.length - 1), t < 0 && (t = r.length + t), t >= r.length) {
          if (i) return -1;
          t = r.length - 1;
        } else if (t < 0) if (i) t = 0;
        else return -1;
        if (typeof e == "string" && (e = p.from(
          e,
          n
        )), p.isBuffer(e)) return e.length === 0 ? -1 : Gn(r, e, t, n, i);
        if (typeof e == "number") return e = e & 255, typeof Uint8Array.prototype.indexOf == "function" ? i ? Uint8Array.prototype.indexOf.call(r, e, t) : Uint8Array.prototype.lastIndexOf.call(r, e, t) : Gn(r, [e], t, n, i);
        throw new TypeError("val must be string, number or Buffer");
      }
      __name(Jn, "Jn");
      a(Jn, "bidirectionalIndexOf");
      function Gn(r, e, t, n, i) {
        let s = 1, o = r.length, u = e.length;
        if (n !== void 0 && (n = String(n).toLowerCase(), n === "ucs2" || n === "ucs-2" || n === "utf16le" || n === "utf-16le")) {
          if (r.length < 2 || e.length < 2) return -1;
          s = 2, o /= 2, u /= 2, t /= 2;
        }
        function c(f, m) {
          return s === 1 ? f[m] : f.readUInt16BE(m * s);
        }
        __name(c, "c");
        a(c, "read");
        let l;
        if (i) {
          let f = -1;
          for (l = t; l < o; l++) if (c(r, l) === c(e, f === -1 ? 0 : l - f)) {
            if (f === -1 && (f = l), l - f + 1 === u) return f * s;
          } else f !== -1 && (l -= l - f), f = -1;
        } else for (t + u > o && (t = o - u), l = t; l >= 0; l--) {
          let f = true;
          for (let m = 0; m < u; m++) if (c(r, l + m) !== c(e, m)) {
            f = false;
            break;
          }
          if (f) return l;
        }
        return -1;
      }
      __name(Gn, "Gn");
      a(Gn, "arrayIndexOf");
      p.prototype.includes = a(function(e, t, n) {
        return this.indexOf(
          e,
          t,
          n
        ) !== -1;
      }, "includes");
      p.prototype.indexOf = a(function(e, t, n) {
        return Jn(this, e, t, n, true);
      }, "indexOf");
      p.prototype.lastIndexOf = a(function(e, t, n) {
        return Jn(this, e, t, n, false);
      }, "lastIndexOf");
      function Zo(r, e, t, n) {
        t = Number(t) || 0;
        let i = r.length - t;
        n ? (n = Number(n), n > i && (n = i)) : n = i;
        let s = e.length;
        n > s / 2 && (n = s / 2);
        let o;
        for (o = 0; o < n; ++o) {
          let u = parseInt(e.substr(o * 2, 2), 16);
          if (Yt(u)) return o;
          r[t + o] = u;
        }
        return o;
      }
      __name(Zo, "Zo");
      a(Zo, "hexWrite");
      function Jo(r, e, t, n) {
        return pt(Gt(e, r.length - t), r, t, n);
      }
      __name(Jo, "Jo");
      a(Jo, "utf8Write");
      function Xo(r, e, t, n) {
        return pt(fa(e), r, t, n);
      }
      __name(Xo, "Xo");
      a(
        Xo,
        "asciiWrite"
      );
      function ea(r, e, t, n) {
        return pt(oi(e), r, t, n);
      }
      __name(ea, "ea");
      a(ea, "base64Write");
      function ta(r, e, t, n) {
        return pt(
          ha(e, r.length - t),
          r,
          t,
          n
        );
      }
      __name(ta, "ta");
      a(ta, "ucs2Write");
      p.prototype.write = a(function(e, t, n, i) {
        if (t === void 0) i = "utf8", n = this.length, t = 0;
        else if (n === void 0 && typeof t == "string") i = t, n = this.length, t = 0;
        else if (isFinite(t))
          t = t >>> 0, isFinite(n) ? (n = n >>> 0, i === void 0 && (i = "utf8")) : (i = n, n = void 0);
        else throw new Error("Buffer.write(string, encoding, offset[, length]) is no longer supported");
        let s = this.length - t;
        if ((n === void 0 || n > s) && (n = s), e.length > 0 && (n < 0 || t < 0) || t > this.length) throw new RangeError("Attempt to write outside buffer bounds");
        i || (i = "utf8");
        let o = false;
        for (; ; ) switch (i) {
          case "hex":
            return Zo(this, e, t, n);
          case "utf8":
          case "utf-8":
            return Jo(this, e, t, n);
          case "ascii":
          case "latin1":
          case "binary":
            return Xo(this, e, t, n);
          case "base64":
            return ea(this, e, t, n);
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return ta(this, e, t, n);
          default:
            if (o) throw new TypeError("Unknown encoding: " + i);
            i = ("" + i).toLowerCase(), o = true;
        }
      }, "write");
      p.prototype.toJSON = a(function() {
        return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
      }, "toJSON");
      function ra(r, e, t) {
        return e === 0 && t === r.length ? Ht.fromByteArray(r) : Ht.fromByteArray(r.slice(e, t));
      }
      __name(ra, "ra");
      a(ra, "base64Slice");
      function Xn(r, e, t) {
        t = Math.min(r.length, t);
        let n = [], i = e;
        for (; i < t; ) {
          let s = r[i], o = null, u = s > 239 ? 4 : s > 223 ? 3 : s > 191 ? 2 : 1;
          if (i + u <= t) {
            let c, l, f, m;
            switch (u) {
              case 1:
                s < 128 && (o = s);
                break;
              case 2:
                c = r[i + 1], (c & 192) === 128 && (m = (s & 31) << 6 | c & 63, m > 127 && (o = m));
                break;
              case 3:
                c = r[i + 1], l = r[i + 2], (c & 192) === 128 && (l & 192) === 128 && (m = (s & 15) << 12 | (c & 63) << 6 | l & 63, m > 2047 && (m < 55296 || m > 57343) && (o = m));
                break;
              case 4:
                c = r[i + 1], l = r[i + 2], f = r[i + 3], (c & 192) === 128 && (l & 192) === 128 && (f & 192) === 128 && (m = (s & 15) << 18 | (c & 63) << 12 | (l & 63) << 6 | f & 63, m > 65535 && m < 1114112 && (o = m));
            }
          }
          o === null ? (o = 65533, u = 1) : o > 65535 && (o -= 65536, n.push(o >>> 10 & 1023 | 55296), o = 56320 | o & 1023), n.push(o), i += u;
        }
        return na(n);
      }
      __name(Xn, "Xn");
      a(Xn, "utf8Slice");
      var Kn = 4096;
      function na(r) {
        let e = r.length;
        if (e <= Kn) return String.fromCharCode.apply(String, r);
        let t = "", n = 0;
        for (; n < e; ) t += String.fromCharCode.apply(String, r.slice(n, n += Kn));
        return t;
      }
      __name(na, "na");
      a(na, "decodeCodePointsArray");
      function ia(r, e, t) {
        let n = "";
        t = Math.min(r.length, t);
        for (let i = e; i < t; ++i) n += String.fromCharCode(r[i] & 127);
        return n;
      }
      __name(ia, "ia");
      a(ia, "asciiSlice");
      function sa(r, e, t) {
        let n = "";
        t = Math.min(r.length, t);
        for (let i = e; i < t; ++i) n += String.fromCharCode(r[i]);
        return n;
      }
      __name(sa, "sa");
      a(sa, "latin1Slice");
      function oa(r, e, t) {
        let n = r.length;
        (!e || e < 0) && (e = 0), (!t || t < 0 || t > n) && (t = n);
        let i = "";
        for (let s = e; s < t; ++s) i += pa[r[s]];
        return i;
      }
      __name(oa, "oa");
      a(oa, "hexSlice");
      function aa(r, e, t) {
        let n = r.slice(e, t), i = "";
        for (let s = 0; s < n.length - 1; s += 2) i += String.fromCharCode(n[s] + n[s + 1] * 256);
        return i;
      }
      __name(aa, "aa");
      a(aa, "utf16leSlice");
      p.prototype.slice = a(function(e, t) {
        let n = this.length;
        e = ~~e, t = t === void 0 ? n : ~~t, e < 0 ? (e += n, e < 0 && (e = 0)) : e > n && (e = n), t < 0 ? (t += n, t < 0 && (t = 0)) : t > n && (t = n), t < e && (t = e);
        let i = this.subarray(e, t);
        return Object.setPrototypeOf(i, p.prototype), i;
      }, "slice");
      function U(r, e, t) {
        if (r % 1 !== 0 || r < 0) throw new RangeError("offset is not uint");
        if (r + e > t) throw new RangeError("Trying to access beyond buffer length");
      }
      __name(U, "U");
      a(U, "checkOffset");
      p.prototype.readUintLE = p.prototype.readUIntLE = a(
        function(e, t, n) {
          e = e >>> 0, t = t >>> 0, n || U(e, t, this.length);
          let i = this[e], s = 1, o = 0;
          for (; ++o < t && (s *= 256); ) i += this[e + o] * s;
          return i;
        },
        "readUIntLE"
      );
      p.prototype.readUintBE = p.prototype.readUIntBE = a(function(e, t, n) {
        e = e >>> 0, t = t >>> 0, n || U(
          e,
          t,
          this.length
        );
        let i = this[e + --t], s = 1;
        for (; t > 0 && (s *= 256); ) i += this[e + --t] * s;
        return i;
      }, "readUIntBE");
      p.prototype.readUint8 = p.prototype.readUInt8 = a(
        function(e, t) {
          return e = e >>> 0, t || U(e, 1, this.length), this[e];
        },
        "readUInt8"
      );
      p.prototype.readUint16LE = p.prototype.readUInt16LE = a(function(e, t) {
        return e = e >>> 0, t || U(
          e,
          2,
          this.length
        ), this[e] | this[e + 1] << 8;
      }, "readUInt16LE");
      p.prototype.readUint16BE = p.prototype.readUInt16BE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 2, this.length), this[e] << 8 | this[e + 1];
      }, "readUInt16BE");
      p.prototype.readUint32LE = p.prototype.readUInt32LE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), (this[e] | this[e + 1] << 8 | this[e + 2] << 16) + this[e + 3] * 16777216;
      }, "readUInt32LE");
      p.prototype.readUint32BE = p.prototype.readUInt32BE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), this[e] * 16777216 + (this[e + 1] << 16 | this[e + 2] << 8 | this[e + 3]);
      }, "readUInt32BE");
      p.prototype.readBigUInt64LE = ve(a(function(e) {
        e = e >>> 0, Be(e, "offset");
        let t = this[e], n = this[e + 7];
        (t === void 0 || n === void 0) && Ge(e, this.length - 8);
        let i = t + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + this[++e] * 2 ** 24, s = this[++e] + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + n * 2 ** 24;
        return BigInt(i) + (BigInt(s) << BigInt(32));
      }, "readBigUInt64LE"));
      p.prototype.readBigUInt64BE = ve(a(function(e) {
        e = e >>> 0, Be(e, "offset");
        let t = this[e], n = this[e + 7];
        (t === void 0 || n === void 0) && Ge(e, this.length - 8);
        let i = t * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + this[++e], s = this[++e] * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + n;
        return (BigInt(i) << BigInt(
          32
        )) + BigInt(s);
      }, "readBigUInt64BE"));
      p.prototype.readIntLE = a(function(e, t, n) {
        e = e >>> 0, t = t >>> 0, n || U(
          e,
          t,
          this.length
        );
        let i = this[e], s = 1, o = 0;
        for (; ++o < t && (s *= 256); ) i += this[e + o] * s;
        return s *= 128, i >= s && (i -= Math.pow(2, 8 * t)), i;
      }, "readIntLE");
      p.prototype.readIntBE = a(function(e, t, n) {
        e = e >>> 0, t = t >>> 0, n || U(e, t, this.length);
        let i = t, s = 1, o = this[e + --i];
        for (; i > 0 && (s *= 256); ) o += this[e + --i] * s;
        return s *= 128, o >= s && (o -= Math.pow(2, 8 * t)), o;
      }, "readIntBE");
      p.prototype.readInt8 = a(function(e, t) {
        return e = e >>> 0, t || U(e, 1, this.length), this[e] & 128 ? (255 - this[e] + 1) * -1 : this[e];
      }, "readInt8");
      p.prototype.readInt16LE = a(function(e, t) {
        e = e >>> 0, t || U(
          e,
          2,
          this.length
        );
        let n = this[e] | this[e + 1] << 8;
        return n & 32768 ? n | 4294901760 : n;
      }, "readInt16LE");
      p.prototype.readInt16BE = a(function(e, t) {
        e = e >>> 0, t || U(e, 2, this.length);
        let n = this[e + 1] | this[e] << 8;
        return n & 32768 ? n | 4294901760 : n;
      }, "readInt16BE");
      p.prototype.readInt32LE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), this[e] | this[e + 1] << 8 | this[e + 2] << 16 | this[e + 3] << 24;
      }, "readInt32LE");
      p.prototype.readInt32BE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), this[e] << 24 | this[e + 1] << 16 | this[e + 2] << 8 | this[e + 3];
      }, "readInt32BE");
      p.prototype.readBigInt64LE = ve(a(function(e) {
        e = e >>> 0, Be(e, "offset");
        let t = this[e], n = this[e + 7];
        (t === void 0 || n === void 0) && Ge(e, this.length - 8);
        let i = this[e + 4] + this[e + 5] * 2 ** 8 + this[e + 6] * 2 ** 16 + (n << 24);
        return (BigInt(i) << BigInt(
          32
        )) + BigInt(t + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + this[++e] * 2 ** 24);
      }, "readBigInt64LE"));
      p.prototype.readBigInt64BE = ve(a(function(e) {
        e = e >>> 0, Be(e, "offset");
        let t = this[e], n = this[e + 7];
        (t === void 0 || n === void 0) && Ge(e, this.length - 8);
        let i = (t << 24) + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + this[++e];
        return (BigInt(i) << BigInt(32)) + BigInt(
          this[++e] * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + n
        );
      }, "readBigInt64BE"));
      p.prototype.readFloatLE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), Le.read(this, e, true, 23, 4);
      }, "readFloatLE");
      p.prototype.readFloatBE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 4, this.length), Le.read(this, e, false, 23, 4);
      }, "readFloatBE");
      p.prototype.readDoubleLE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 8, this.length), Le.read(this, e, true, 52, 8);
      }, "readDoubleLE");
      p.prototype.readDoubleBE = a(function(e, t) {
        return e = e >>> 0, t || U(e, 8, this.length), Le.read(
          this,
          e,
          false,
          52,
          8
        );
      }, "readDoubleBE");
      function V(r, e, t, n, i, s) {
        if (!p.isBuffer(r)) throw new TypeError('"buffer" argument must be a Buffer instance');
        if (e > i || e < s) throw new RangeError('"value" argument is out of bounds');
        if (t + n > r.length) throw new RangeError("Index out of range");
      }
      __name(V, "V");
      a(V, "checkInt");
      p.prototype.writeUintLE = p.prototype.writeUIntLE = a(function(e, t, n, i) {
        if (e = +e, t = t >>> 0, n = n >>> 0, !i) {
          let u = Math.pow(2, 8 * n) - 1;
          V(
            this,
            e,
            t,
            n,
            u,
            0
          );
        }
        let s = 1, o = 0;
        for (this[t] = e & 255; ++o < n && (s *= 256); ) this[t + o] = e / s & 255;
        return t + n;
      }, "writeUIntLE");
      p.prototype.writeUintBE = p.prototype.writeUIntBE = a(function(e, t, n, i) {
        if (e = +e, t = t >>> 0, n = n >>> 0, !i) {
          let u = Math.pow(2, 8 * n) - 1;
          V(this, e, t, n, u, 0);
        }
        let s = n - 1, o = 1;
        for (this[t + s] = e & 255; --s >= 0 && (o *= 256); ) this[t + s] = e / o & 255;
        return t + n;
      }, "writeUIntBE");
      p.prototype.writeUint8 = p.prototype.writeUInt8 = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 1, 255, 0), this[t] = e & 255, t + 1;
      }, "writeUInt8");
      p.prototype.writeUint16LE = p.prototype.writeUInt16LE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 2, 65535, 0), this[t] = e & 255, this[t + 1] = e >>> 8, t + 2;
      }, "writeUInt16LE");
      p.prototype.writeUint16BE = p.prototype.writeUInt16BE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 2, 65535, 0), this[t] = e >>> 8, this[t + 1] = e & 255, t + 2;
      }, "writeUInt16BE");
      p.prototype.writeUint32LE = p.prototype.writeUInt32LE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(
          this,
          e,
          t,
          4,
          4294967295,
          0
        ), this[t + 3] = e >>> 24, this[t + 2] = e >>> 16, this[t + 1] = e >>> 8, this[t] = e & 255, t + 4;
      }, "writeUInt32LE");
      p.prototype.writeUint32BE = p.prototype.writeUInt32BE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(
          this,
          e,
          t,
          4,
          4294967295,
          0
        ), this[t] = e >>> 24, this[t + 1] = e >>> 16, this[t + 2] = e >>> 8, this[t + 3] = e & 255, t + 4;
      }, "writeUInt32BE");
      function ei(r, e, t, n, i) {
        si(e, n, i, r, t, 7);
        let s = Number(e & BigInt(4294967295));
        r[t++] = s, s = s >> 8, r[t++] = s, s = s >> 8, r[t++] = s, s = s >> 8, r[t++] = s;
        let o = Number(e >> BigInt(32) & BigInt(4294967295));
        return r[t++] = o, o = o >> 8, r[t++] = o, o = o >> 8, r[t++] = o, o = o >> 8, r[t++] = o, t;
      }
      __name(ei, "ei");
      a(ei, "wrtBigUInt64LE");
      function ti(r, e, t, n, i) {
        si(e, n, i, r, t, 7);
        let s = Number(e & BigInt(4294967295));
        r[t + 7] = s, s = s >> 8, r[t + 6] = s, s = s >> 8, r[t + 5] = s, s = s >> 8, r[t + 4] = s;
        let o = Number(e >> BigInt(32) & BigInt(4294967295));
        return r[t + 3] = o, o = o >> 8, r[t + 2] = o, o = o >> 8, r[t + 1] = o, o = o >> 8, r[t] = o, t + 8;
      }
      __name(ti, "ti");
      a(ti, "wrtBigUInt64BE");
      p.prototype.writeBigUInt64LE = ve(a(function(e, t = 0) {
        return ei(this, e, t, BigInt(0), BigInt("0xffffffffffffffff"));
      }, "writeBigUInt64LE"));
      p.prototype.writeBigUInt64BE = ve(a(function(e, t = 0) {
        return ti(this, e, t, BigInt(0), BigInt(
          "0xffffffffffffffff"
        ));
      }, "writeBigUInt64BE"));
      p.prototype.writeIntLE = a(function(e, t, n, i) {
        if (e = +e, t = t >>> 0, !i) {
          let c = Math.pow(2, 8 * n - 1);
          V(this, e, t, n, c - 1, -c);
        }
        let s = 0, o = 1, u = 0;
        for (this[t] = e & 255; ++s < n && (o *= 256); )
          e < 0 && u === 0 && this[t + s - 1] !== 0 && (u = 1), this[t + s] = (e / o >> 0) - u & 255;
        return t + n;
      }, "writeIntLE");
      p.prototype.writeIntBE = a(function(e, t, n, i) {
        if (e = +e, t = t >>> 0, !i) {
          let c = Math.pow(2, 8 * n - 1);
          V(this, e, t, n, c - 1, -c);
        }
        let s = n - 1, o = 1, u = 0;
        for (this[t + s] = e & 255; --s >= 0 && (o *= 256); ) e < 0 && u === 0 && this[t + s + 1] !== 0 && (u = 1), this[t + s] = (e / o >> 0) - u & 255;
        return t + n;
      }, "writeIntBE");
      p.prototype.writeInt8 = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 1, 127, -128), e < 0 && (e = 255 + e + 1), this[t] = e & 255, t + 1;
      }, "writeInt8");
      p.prototype.writeInt16LE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 2, 32767, -32768), this[t] = e & 255, this[t + 1] = e >>> 8, t + 2;
      }, "writeInt16LE");
      p.prototype.writeInt16BE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(this, e, t, 2, 32767, -32768), this[t] = e >>> 8, this[t + 1] = e & 255, t + 2;
      }, "writeInt16BE");
      p.prototype.writeInt32LE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(
          this,
          e,
          t,
          4,
          2147483647,
          -2147483648
        ), this[t] = e & 255, this[t + 1] = e >>> 8, this[t + 2] = e >>> 16, this[t + 3] = e >>> 24, t + 4;
      }, "writeInt32LE");
      p.prototype.writeInt32BE = a(function(e, t, n) {
        return e = +e, t = t >>> 0, n || V(
          this,
          e,
          t,
          4,
          2147483647,
          -2147483648
        ), e < 0 && (e = 4294967295 + e + 1), this[t] = e >>> 24, this[t + 1] = e >>> 16, this[t + 2] = e >>> 8, this[t + 3] = e & 255, t + 4;
      }, "writeInt32BE");
      p.prototype.writeBigInt64LE = ve(a(function(e, t = 0) {
        return ei(this, e, t, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
      }, "writeBigInt64LE"));
      p.prototype.writeBigInt64BE = ve(
        a(function(e, t = 0) {
          return ti(this, e, t, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
        }, "writeBigInt64BE")
      );
      function ri(r, e, t, n, i, s) {
        if (t + n > r.length) throw new RangeError("Index out of range");
        if (t < 0) throw new RangeError("Index out of range");
      }
      __name(ri, "ri");
      a(ri, "checkIEEE754");
      function ni(r, e, t, n, i) {
        return e = +e, t = t >>> 0, i || ri(r, e, t, 4, 34028234663852886e22, -34028234663852886e22), Le.write(r, e, t, n, 23, 4), t + 4;
      }
      __name(ni, "ni");
      a(
        ni,
        "writeFloat"
      );
      p.prototype.writeFloatLE = a(function(e, t, n) {
        return ni(this, e, t, true, n);
      }, "writeFloatLE");
      p.prototype.writeFloatBE = a(function(e, t, n) {
        return ni(this, e, t, false, n);
      }, "writeFloatBE");
      function ii(r, e, t, n, i) {
        return e = +e, t = t >>> 0, i || ri(r, e, t, 8, 17976931348623157e292, -17976931348623157e292), Le.write(
          r,
          e,
          t,
          n,
          52,
          8
        ), t + 8;
      }
      __name(ii, "ii");
      a(ii, "writeDouble");
      p.prototype.writeDoubleLE = a(function(e, t, n) {
        return ii(this, e, t, true, n);
      }, "writeDoubleLE");
      p.prototype.writeDoubleBE = a(function(e, t, n) {
        return ii(this, e, t, false, n);
      }, "writeDoubleBE");
      p.prototype.copy = a(function(e, t, n, i) {
        if (!p.isBuffer(e)) throw new TypeError("argument should be a Buffer");
        if (n || (n = 0), !i && i !== 0 && (i = this.length), t >= e.length && (t = e.length), t || (t = 0), i > 0 && i < n && (i = n), i === n || e.length === 0 || this.length === 0) return 0;
        if (t < 0) throw new RangeError("targetStart out of bounds");
        if (n < 0 || n >= this.length) throw new RangeError("Index out of range");
        if (i < 0) throw new RangeError("sourceEnd out of bounds");
        i > this.length && (i = this.length), e.length - t < i - n && (i = e.length - t + n);
        let s = i - n;
        return this === e && typeof Uint8Array.prototype.copyWithin == "function" ? this.copyWithin(t, n, i) : Uint8Array.prototype.set.call(e, this.subarray(n, i), t), s;
      }, "copy");
      p.prototype.fill = a(function(e, t, n, i) {
        if (typeof e == "string") {
          if (typeof t == "string" ? (i = t, t = 0, n = this.length) : typeof n == "string" && (i = n, n = this.length), i !== void 0 && typeof i != "string") throw new TypeError("encoding must be a string");
          if (typeof i == "string" && !p.isEncoding(i)) throw new TypeError(
            "Unknown encoding: " + i
          );
          if (e.length === 1) {
            let o = e.charCodeAt(0);
            (i === "utf8" && o < 128 || i === "latin1") && (e = o);
          }
        } else typeof e == "number" ? e = e & 255 : typeof e == "boolean" && (e = Number(e));
        if (t < 0 || this.length < t || this.length < n) throw new RangeError("Out of range index");
        if (n <= t) return this;
        t = t >>> 0, n = n === void 0 ? this.length : n >>> 0, e || (e = 0);
        let s;
        if (typeof e == "number") for (s = t; s < n; ++s) this[s] = e;
        else {
          let o = p.isBuffer(e) ? e : p.from(
            e,
            i
          ), u = o.length;
          if (u === 0) throw new TypeError('The value "' + e + '" is invalid for argument "value"');
          for (s = 0; s < n - t; ++s) this[s + t] = o[s % u];
        }
        return this;
      }, "fill");
      var Re = {};
      function zt(r, e, t) {
        var n;
        Re[r] = (n = class extends t {
          static {
            __name(this, "n");
          }
          constructor() {
            super(), Object.defineProperty(this, "message", { value: e.apply(this, arguments), writable: true, configurable: true }), this.name = `${this.name} [${r}]`, this.stack, delete this.name;
          }
          get code() {
            return r;
          }
          set code(s) {
            Object.defineProperty(
              this,
              "code",
              { configurable: true, enumerable: true, value: s, writable: true }
            );
          }
          toString() {
            return `${this.name} [${r}]: ${this.message}`;
          }
        }, a(n, "NodeError"), n);
      }
      __name(zt, "zt");
      a(zt, "E");
      zt("ERR_BUFFER_OUT_OF_BOUNDS", function(r) {
        return r ? `${r} is outside of buffer bounds` : "Attempt to access memory outside buffer bounds";
      }, RangeError);
      zt(
        "ERR_INVALID_ARG_TYPE",
        function(r, e) {
          return `The "${r}" argument must be of type number. Received type ${typeof e}`;
        },
        TypeError
      );
      zt("ERR_OUT_OF_RANGE", function(r, e, t) {
        let n = `The value of "${r}" is out of range.`, i = t;
        return Number.isInteger(t) && Math.abs(t) > 2 ** 32 ? i = Vn(String(t)) : typeof t == "bigint" && (i = String(
          t
        ), (t > BigInt(2) ** BigInt(32) || t < -(BigInt(2) ** BigInt(32))) && (i = Vn(i)), i += "n"), n += ` It must be ${e}. Received ${i}`, n;
      }, RangeError);
      function Vn(r) {
        let e = "", t = r.length, n = r[0] === "-" ? 1 : 0;
        for (; t >= n + 4; t -= 3) e = `_${r.slice(t - 3, t)}${e}`;
        return `${r.slice(0, t)}${e}`;
      }
      __name(Vn, "Vn");
      a(Vn, "addNumericalSeparator");
      function ua(r, e, t) {
        Be(e, "offset"), (r[e] === void 0 || r[e + t] === void 0) && Ge(e, r.length - (t + 1));
      }
      __name(ua, "ua");
      a(ua, "checkBounds");
      function si(r, e, t, n, i, s) {
        if (r > t || r < e) {
          let o = typeof e == "bigint" ? "n" : "", u;
          throw s > 3 ? e === 0 || e === BigInt(0) ? u = `>= 0${o} and < 2${o} ** ${(s + 1) * 8}${o}` : u = `>= -(2${o} ** ${(s + 1) * 8 - 1}${o}) and < 2 ** ${(s + 1) * 8 - 1}${o}` : u = `>= ${e}${o} and <= ${t}${o}`, new Re.ERR_OUT_OF_RANGE("value", u, r);
        }
        ua(n, i, s);
      }
      __name(si, "si");
      a(si, "checkIntBI");
      function Be(r, e) {
        if (typeof r != "number") throw new Re.ERR_INVALID_ARG_TYPE(e, "number", r);
      }
      __name(Be, "Be");
      a(Be, "validateNumber");
      function Ge(r, e, t) {
        throw Math.floor(r) !== r ? (Be(r, t), new Re.ERR_OUT_OF_RANGE(t || "offset", "an integer", r)) : e < 0 ? new Re.ERR_BUFFER_OUT_OF_BOUNDS() : new Re.ERR_OUT_OF_RANGE(t || "offset", `>= ${t ? 1 : 0} and <= ${e}`, r);
      }
      __name(Ge, "Ge");
      a(Ge, "boundsError");
      var ca = /[^+/0-9A-Za-z-_]/g;
      function la(r) {
        if (r = r.split("=")[0], r = r.trim().replace(ca, ""), r.length < 2) return "";
        for (; r.length % 4 !== 0; ) r = r + "=";
        return r;
      }
      __name(la, "la");
      a(la, "base64clean");
      function Gt(r, e) {
        e = e || 1 / 0;
        let t, n = r.length, i = null, s = [];
        for (let o = 0; o < n; ++o) {
          if (t = r.charCodeAt(o), t > 55295 && t < 57344) {
            if (!i) {
              if (t > 56319) {
                (e -= 3) > -1 && s.push(239, 191, 189);
                continue;
              } else if (o + 1 === n) {
                (e -= 3) > -1 && s.push(239, 191, 189);
                continue;
              }
              i = t;
              continue;
            }
            if (t < 56320) {
              (e -= 3) > -1 && s.push(239, 191, 189), i = t;
              continue;
            }
            t = (i - 55296 << 10 | t - 56320) + 65536;
          } else i && (e -= 3) > -1 && s.push(239, 191, 189);
          if (i = null, t < 128) {
            if ((e -= 1) < 0) break;
            s.push(t);
          } else if (t < 2048) {
            if ((e -= 2) < 0) break;
            s.push(t >> 6 | 192, t & 63 | 128);
          } else if (t < 65536) {
            if ((e -= 3) < 0) break;
            s.push(t >> 12 | 224, t >> 6 & 63 | 128, t & 63 | 128);
          } else if (t < 1114112) {
            if ((e -= 4) < 0) break;
            s.push(t >> 18 | 240, t >> 12 & 63 | 128, t >> 6 & 63 | 128, t & 63 | 128);
          } else throw new Error("Invalid code point");
        }
        return s;
      }
      __name(Gt, "Gt");
      a(Gt, "utf8ToBytes");
      function fa(r) {
        let e = [];
        for (let t = 0; t < r.length; ++t) e.push(r.charCodeAt(t) & 255);
        return e;
      }
      __name(fa, "fa");
      a(
        fa,
        "asciiToBytes"
      );
      function ha(r, e) {
        let t, n, i, s = [];
        for (let o = 0; o < r.length && !((e -= 2) < 0); ++o) t = r.charCodeAt(
          o
        ), n = t >> 8, i = t % 256, s.push(i), s.push(n);
        return s;
      }
      __name(ha, "ha");
      a(ha, "utf16leToBytes");
      function oi(r) {
        return Ht.toByteArray(
          la(r)
        );
      }
      __name(oi, "oi");
      a(oi, "base64ToBytes");
      function pt(r, e, t, n) {
        let i;
        for (i = 0; i < n && !(i + t >= e.length || i >= r.length); ++i)
          e[i + t] = r[i];
        return i;
      }
      __name(pt, "pt");
      a(pt, "blitBuffer");
      function fe(r, e) {
        return r instanceof e || r != null && r.constructor != null && r.constructor.name != null && r.constructor.name === e.name;
      }
      __name(fe, "fe");
      a(fe, "isInstance");
      function Yt(r) {
        return r !== r;
      }
      __name(Yt, "Yt");
      a(Yt, "numberIsNaN");
      var pa = (function() {
        let r = "0123456789abcdef", e = new Array(256);
        for (let t = 0; t < 16; ++t) {
          let n = t * 16;
          for (let i = 0; i < 16; ++i) e[n + i] = r[t] + r[i];
        }
        return e;
      })();
      function ve(r) {
        return typeof BigInt > "u" ? da : r;
      }
      __name(ve, "ve");
      a(ve, "defineBigIntMethod");
      function da() {
        throw new Error("BigInt not supported");
      }
      __name(da, "da");
      a(da, "BufferBigIntNotDefined");
    });
    var b;
    var x;
    var v;
    var d;
    var y;
    var h = K(() => {
      "use strict";
      b = globalThis, x = globalThis.setImmediate ?? ((r) => setTimeout(r, 0)), v = globalThis.clearImmediate ?? ((r) => clearTimeout(r)), d = typeof globalThis.Buffer == "function" && typeof globalThis.Buffer.allocUnsafe == "function" ? globalThis.Buffer : ai().Buffer, y = globalThis.process ?? {};
      y.env ?? (y.env = {});
      try {
        y.nextTick(() => {
        });
      } catch {
        let e = Promise.resolve();
        y.nextTick = e.then.bind(e);
      }
    });
    var Se = T((_f, tr) => {
      "use strict";
      h();
      var Oe = typeof Reflect == "object" ? Reflect : null, mi = Oe && typeof Oe.apply == "function" ? Oe.apply : a(function(e, t, n) {
        return Function.prototype.apply.call(e, t, n);
      }, "ReflectApply"), bt;
      Oe && typeof Oe.ownKeys == "function" ? bt = Oe.ownKeys : Object.getOwnPropertySymbols ? bt = a(function(e) {
        return Object.getOwnPropertyNames(e).concat(Object.getOwnPropertySymbols(e));
      }, "ReflectOwnKeys") : bt = a(function(e) {
        return Object.getOwnPropertyNames(e);
      }, "ReflectOwnKeys");
      function Ra(r) {
        console && console.warn && console.warn(r);
      }
      __name(Ra, "Ra");
      a(
        Ra,
        "ProcessEmitWarning"
      );
      var wi = Number.isNaN || a(function(e) {
        return e !== e;
      }, "NumberIsNaN");
      function P() {
        P.init.call(this);
      }
      __name(P, "P");
      a(P, "EventEmitter");
      tr.exports = P;
      tr.exports.once = Ma;
      P.EventEmitter = P;
      P.prototype._events = void 0;
      P.prototype._eventsCount = 0;
      P.prototype._maxListeners = void 0;
      var gi = 10;
      function xt(r) {
        if (typeof r != "function") throw new TypeError('The "listener" argument must be of type Function. Received type ' + typeof r);
      }
      __name(xt, "xt");
      a(xt, "checkListener");
      Object.defineProperty(P, "defaultMaxListeners", { enumerable: true, get: a(function() {
        return gi;
      }, "get"), set: a(
        function(r) {
          if (typeof r != "number" || r < 0 || wi(r)) throw new RangeError('The value of "defaultMaxListeners" is out of range. It must be a non-negative number. Received ' + r + ".");
          gi = r;
        },
        "set"
      ) });
      P.init = function() {
        (this._events === void 0 || this._events === Object.getPrototypeOf(this)._events) && (this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0), this._maxListeners = this._maxListeners || void 0;
      };
      P.prototype.setMaxListeners = a(function(e) {
        if (typeof e != "number" || e < 0 || wi(e)) throw new RangeError('The value of "n" is out of range. It must be a non-negative number. Received ' + e + ".");
        return this._maxListeners = e, this;
      }, "setMaxListeners");
      function bi(r) {
        return r._maxListeners === void 0 ? P.defaultMaxListeners : r._maxListeners;
      }
      __name(bi, "bi");
      a(bi, "_getMaxListeners");
      P.prototype.getMaxListeners = a(function() {
        return bi(this);
      }, "getMaxListeners");
      P.prototype.emit = a(function(e) {
        for (var t = [], n = 1; n < arguments.length; n++) t.push(arguments[n]);
        var i = e === "error", s = this._events;
        if (s !== void 0) i = i && s.error === void 0;
        else if (!i) return false;
        if (i) {
          var o;
          if (t.length > 0 && (o = t[0]), o instanceof Error) throw o;
          var u = new Error("Unhandled error." + (o ? " (" + o.message + ")" : ""));
          throw u.context = o, u;
        }
        var c = s[e];
        if (c === void 0) return false;
        if (typeof c == "function") mi(c, this, t);
        else for (var l = c.length, f = Ai(c, l), n = 0; n < l; ++n) mi(f[n], this, t);
        return true;
      }, "emit");
      function xi(r, e, t, n) {
        var i, s, o;
        if (xt(
          t
        ), s = r._events, s === void 0 ? (s = r._events = /* @__PURE__ */ Object.create(null), r._eventsCount = 0) : (s.newListener !== void 0 && (r.emit("newListener", e, t.listener ? t.listener : t), s = r._events), o = s[e]), o === void 0) o = s[e] = t, ++r._eventsCount;
        else if (typeof o == "function" ? o = s[e] = n ? [t, o] : [o, t] : n ? o.unshift(t) : o.push(t), i = bi(r), i > 0 && o.length > i && !o.warned) {
          o.warned = true;
          var u = new Error("Possible EventEmitter memory leak detected. " + o.length + " " + String(e) + " listeners added. Use emitter.setMaxListeners() to increase limit");
          u.name = "MaxListenersExceededWarning", u.emitter = r, u.type = e, u.count = o.length, Ra(u);
        }
        return r;
      }
      __name(xi, "xi");
      a(xi, "_addListener");
      P.prototype.addListener = a(function(e, t) {
        return xi(this, e, t, false);
      }, "addListener");
      P.prototype.on = P.prototype.addListener;
      P.prototype.prependListener = a(function(e, t) {
        return xi(this, e, t, true);
      }, "prependListener");
      function La() {
        if (!this.fired) return this.target.removeListener(this.type, this.wrapFn), this.fired = true, arguments.length === 0 ? this.listener.call(this.target) : this.listener.apply(this.target, arguments);
      }
      __name(La, "La");
      a(La, "onceWrapper");
      function vi(r, e, t) {
        var n = {
          fired: false,
          wrapFn: void 0,
          target: r,
          type: e,
          listener: t
        }, i = La.bind(n);
        return i.listener = t, n.wrapFn = i, i;
      }
      __name(vi, "vi");
      a(vi, "_onceWrap");
      P.prototype.once = a(function(e, t) {
        return xt(t), this.on(e, vi(this, e, t)), this;
      }, "once");
      P.prototype.prependOnceListener = a(function(e, t) {
        return xt(t), this.prependListener(e, vi(this, e, t)), this;
      }, "prependOnceListener");
      P.prototype.removeListener = a(function(e, t) {
        var n, i, s, o, u;
        if (xt(t), i = this._events, i === void 0) return this;
        if (n = i[e], n === void 0) return this;
        if (n === t || n.listener === t) --this._eventsCount === 0 ? this._events = /* @__PURE__ */ Object.create(null) : (delete i[e], i.removeListener && this.emit("removeListener", e, n.listener || t));
        else if (typeof n != "function") {
          for (s = -1, o = n.length - 1; o >= 0; o--) if (n[o] === t || n[o].listener === t) {
            u = n[o].listener, s = o;
            break;
          }
          if (s < 0) return this;
          s === 0 ? n.shift() : Ba(n, s), n.length === 1 && (i[e] = n[0]), i.removeListener !== void 0 && this.emit("removeListener", e, u || t);
        }
        return this;
      }, "removeListener");
      P.prototype.off = P.prototype.removeListener;
      P.prototype.removeAllListeners = a(function(e) {
        var t, n, i;
        if (n = this._events, n === void 0) return this;
        if (n.removeListener === void 0) return arguments.length === 0 ? (this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0) : n[e] !== void 0 && (--this._eventsCount === 0 ? this._events = /* @__PURE__ */ Object.create(null) : delete n[e]), this;
        if (arguments.length === 0) {
          var s = Object.keys(n), o;
          for (i = 0; i < s.length; ++i) o = s[i], o !== "removeListener" && this.removeAllListeners(
            o
          );
          return this.removeAllListeners("removeListener"), this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0, this;
        }
        if (t = n[e], typeof t == "function") this.removeListener(e, t);
        else if (t !== void 0) for (i = t.length - 1; i >= 0; i--) this.removeListener(e, t[i]);
        return this;
      }, "removeAllListeners");
      function Si(r, e, t) {
        var n = r._events;
        if (n === void 0) return [];
        var i = n[e];
        return i === void 0 ? [] : typeof i == "function" ? t ? [i.listener || i] : [i] : t ? Fa(i) : Ai(i, i.length);
      }
      __name(Si, "Si");
      a(Si, "_listeners");
      P.prototype.listeners = a(function(e) {
        return Si(this, e, true);
      }, "listeners");
      P.prototype.rawListeners = a(function(e) {
        return Si(this, e, false);
      }, "rawListeners");
      P.listenerCount = function(r, e) {
        return typeof r.listenerCount == "function" ? r.listenerCount(e) : Ei.call(r, e);
      };
      P.prototype.listenerCount = Ei;
      function Ei(r) {
        var e = this._events;
        if (e !== void 0) {
          var t = e[r];
          if (typeof t == "function")
            return 1;
          if (t !== void 0) return t.length;
        }
        return 0;
      }
      __name(Ei, "Ei");
      a(Ei, "listenerCount");
      P.prototype.eventNames = a(function() {
        return this._eventsCount > 0 ? bt(this._events) : [];
      }, "eventNames");
      function Ai(r, e) {
        for (var t = new Array(e), n = 0; n < e; ++n) t[n] = r[n];
        return t;
      }
      __name(Ai, "Ai");
      a(Ai, "arrayClone");
      function Ba(r, e) {
        for (; e + 1 < r.length; e++) r[e] = r[e + 1];
        r.pop();
      }
      __name(Ba, "Ba");
      a(Ba, "spliceOne");
      function Fa(r) {
        for (var e = new Array(r.length), t = 0; t < e.length; ++t) e[t] = r[t].listener || r[t];
        return e;
      }
      __name(Fa, "Fa");
      a(Fa, "unwrapListeners");
      function Ma(r, e) {
        return new Promise(function(t, n) {
          function i(o) {
            r.removeListener(e, s), n(o);
          }
          __name(i, "i");
          a(i, "errorListener");
          function s() {
            typeof r.removeListener == "function" && r.removeListener("error", i), t([].slice.call(arguments));
          }
          __name(s, "s");
          a(s, "resolver"), Ci(r, e, s, { once: true }), e !== "error" && ka(r, i, { once: true });
        });
      }
      __name(Ma, "Ma");
      a(Ma, "once");
      function ka(r, e, t) {
        typeof r.on == "function" && Ci(r, "error", e, t);
      }
      __name(ka, "ka");
      a(
        ka,
        "addErrorHandlerIfEventEmitter"
      );
      function Ci(r, e, t, n) {
        if (typeof r.on == "function") n.once ? r.once(e, t) : r.on(e, t);
        else if (typeof r.addEventListener == "function") r.addEventListener(e, a(/* @__PURE__ */ __name(function i(s) {
          n.once && r.removeEventListener(e, i), t(s);
        }, "i"), "wrapListener"));
        else throw new TypeError('The "emitter" argument must be of type EventEmitter. Received type ' + typeof r);
      }
      __name(Ci, "Ci");
      a(Ci, "eventTargetAgnosticAddListener");
    });
    var Ii = {};
    X(Ii, { Socket: /* @__PURE__ */ __name(() => he, "Socket"), isIP: /* @__PURE__ */ __name(() => Oa, "isIP") });
    function Oa(r) {
      return 0;
    }
    __name(Oa, "Oa");
    var Ti;
    var _i;
    var A;
    var he;
    var ze = K(() => {
      "use strict";
      h();
      Ti = xe(Se(), 1);
      a(Oa, "isIP");
      _i = /^[^.]+\./, A = class A2 extends Ti.EventEmitter {
        static {
          __name(this, "A");
        }
        constructor() {
          super(
            ...arguments
          );
          E(this, "opts", {});
          E(this, "connecting", false);
          E(this, "pending", true);
          E(this, "writable", true);
          E(
            this,
            "encrypted",
            false
          );
          E(this, "authorized", false);
          E(this, "destroyed", false);
          E(this, "ws", null);
          E(this, "writeBuffer");
          E(this, "tlsState", 0);
          E(this, "tlsRead");
          E(this, "tlsWrite");
        }
        static get poolQueryViaFetch() {
          return A2.opts.poolQueryViaFetch ?? A2.defaults.poolQueryViaFetch;
        }
        static set poolQueryViaFetch(t) {
          A2.opts.poolQueryViaFetch = t;
        }
        static get fetchEndpoint() {
          return A2.opts.fetchEndpoint ?? A2.defaults.fetchEndpoint;
        }
        static set fetchEndpoint(t) {
          A2.opts.fetchEndpoint = t;
        }
        static get fetchConnectionCache() {
          return true;
        }
        static set fetchConnectionCache(t) {
          console.warn("The `fetchConnectionCache` option is deprecated (now always `true`)");
        }
        static get fetchFunction() {
          return A2.opts.fetchFunction ?? A2.defaults.fetchFunction;
        }
        static set fetchFunction(t) {
          A2.opts.fetchFunction = t;
        }
        static get webSocketConstructor() {
          return A2.opts.webSocketConstructor ?? A2.defaults.webSocketConstructor;
        }
        static set webSocketConstructor(t) {
          A2.opts.webSocketConstructor = t;
        }
        get webSocketConstructor() {
          return this.opts.webSocketConstructor ?? A2.webSocketConstructor;
        }
        set webSocketConstructor(t) {
          this.opts.webSocketConstructor = t;
        }
        static get wsProxy() {
          return A2.opts.wsProxy ?? A2.defaults.wsProxy;
        }
        static set wsProxy(t) {
          A2.opts.wsProxy = t;
        }
        get wsProxy() {
          return this.opts.wsProxy ?? A2.wsProxy;
        }
        set wsProxy(t) {
          this.opts.wsProxy = t;
        }
        static get coalesceWrites() {
          return A2.opts.coalesceWrites ?? A2.defaults.coalesceWrites;
        }
        static set coalesceWrites(t) {
          A2.opts.coalesceWrites = t;
        }
        get coalesceWrites() {
          return this.opts.coalesceWrites ?? A2.coalesceWrites;
        }
        set coalesceWrites(t) {
          this.opts.coalesceWrites = t;
        }
        static get useSecureWebSocket() {
          return A2.opts.useSecureWebSocket ?? A2.defaults.useSecureWebSocket;
        }
        static set useSecureWebSocket(t) {
          A2.opts.useSecureWebSocket = t;
        }
        get useSecureWebSocket() {
          return this.opts.useSecureWebSocket ?? A2.useSecureWebSocket;
        }
        set useSecureWebSocket(t) {
          this.opts.useSecureWebSocket = t;
        }
        static get forceDisablePgSSL() {
          return A2.opts.forceDisablePgSSL ?? A2.defaults.forceDisablePgSSL;
        }
        static set forceDisablePgSSL(t) {
          A2.opts.forceDisablePgSSL = t;
        }
        get forceDisablePgSSL() {
          return this.opts.forceDisablePgSSL ?? A2.forceDisablePgSSL;
        }
        set forceDisablePgSSL(t) {
          this.opts.forceDisablePgSSL = t;
        }
        static get disableSNI() {
          return A2.opts.disableSNI ?? A2.defaults.disableSNI;
        }
        static set disableSNI(t) {
          A2.opts.disableSNI = t;
        }
        get disableSNI() {
          return this.opts.disableSNI ?? A2.disableSNI;
        }
        set disableSNI(t) {
          this.opts.disableSNI = t;
        }
        static get disableWarningInBrowsers() {
          return A2.opts.disableWarningInBrowsers ?? A2.defaults.disableWarningInBrowsers;
        }
        static set disableWarningInBrowsers(t) {
          A2.opts.disableWarningInBrowsers = t;
        }
        get disableWarningInBrowsers() {
          return this.opts.disableWarningInBrowsers ?? A2.disableWarningInBrowsers;
        }
        set disableWarningInBrowsers(t) {
          this.opts.disableWarningInBrowsers = t;
        }
        static get pipelineConnect() {
          return A2.opts.pipelineConnect ?? A2.defaults.pipelineConnect;
        }
        static set pipelineConnect(t) {
          A2.opts.pipelineConnect = t;
        }
        get pipelineConnect() {
          return this.opts.pipelineConnect ?? A2.pipelineConnect;
        }
        set pipelineConnect(t) {
          this.opts.pipelineConnect = t;
        }
        static get subtls() {
          return A2.opts.subtls ?? A2.defaults.subtls;
        }
        static set subtls(t) {
          A2.opts.subtls = t;
        }
        get subtls() {
          return this.opts.subtls ?? A2.subtls;
        }
        set subtls(t) {
          this.opts.subtls = t;
        }
        static get pipelineTLS() {
          return A2.opts.pipelineTLS ?? A2.defaults.pipelineTLS;
        }
        static set pipelineTLS(t) {
          A2.opts.pipelineTLS = t;
        }
        get pipelineTLS() {
          return this.opts.pipelineTLS ?? A2.pipelineTLS;
        }
        set pipelineTLS(t) {
          this.opts.pipelineTLS = t;
        }
        static get rootCerts() {
          return A2.opts.rootCerts ?? A2.defaults.rootCerts;
        }
        static set rootCerts(t) {
          A2.opts.rootCerts = t;
        }
        get rootCerts() {
          return this.opts.rootCerts ?? A2.rootCerts;
        }
        set rootCerts(t) {
          this.opts.rootCerts = t;
        }
        wsProxyAddrForHost(t, n) {
          let i = this.wsProxy;
          if (i === void 0) throw new Error("No WebSocket proxy is configured. Please see https://github.com/neondatabase/serverless/blob/main/CONFIG.md#wsproxy-string--host-string-port-number--string--string");
          return typeof i == "function" ? i(t, n) : `${i}?address=${t}:${n}`;
        }
        setNoDelay() {
          return this;
        }
        setKeepAlive() {
          return this;
        }
        ref() {
          return this;
        }
        unref() {
          return this;
        }
        connect(t, n, i) {
          this.connecting = true, i && this.once("connect", i);
          let s = a(() => {
            this.connecting = false, this.pending = false, this.emit("connect"), this.emit("ready");
          }, "handleWebSocketOpen"), o = a((c, l = false) => {
            c.binaryType = "arraybuffer", c.addEventListener("error", (f) => {
              this.emit("error", f), this.emit("close");
            }), c.addEventListener("message", (f) => {
              if (this.tlsState === 0) {
                let m = d.from(f.data);
                this.emit("data", m);
              }
            }), c.addEventListener("close", () => {
              this.destroyed = true, this.emit("close");
            }), l ? s() : c.addEventListener("open", s);
          }, "configureWebSocket"), u;
          try {
            u = this.wsProxyAddrForHost(n, typeof t == "string" ? parseInt(t, 10) : t);
          } catch (c) {
            this.emit("error", c), this.emit("close");
            return;
          }
          try {
            let l = (this.useSecureWebSocket ? "wss:" : "ws:") + "//" + u;
            if (this.webSocketConstructor !== void 0) this.ws = new this.webSocketConstructor(l), o(this.ws);
            else try {
              this.ws = new WebSocket(l), o(this.ws);
            } catch {
              this.ws = new __unstable_WebSocket(l), o(
                this.ws
              );
            }
          } catch (c) {
            let f = (this.useSecureWebSocket ? "https:" : "http:") + "//" + u;
            fetch(f, { headers: { Upgrade: "websocket" } }).then((m) => {
              if (this.ws = m.webSocket, this.ws == null) throw c;
              this.ws.accept(), o(this.ws, true);
            }).catch((m) => {
              this.emit("error", new Error(`All attempts to open a WebSocket to connect to the database failed. Please refer to https://github.com/neondatabase/serverless/blob/main/CONFIG.md#websocketconstructor-typeof-websocket--undefined. Details: ${m}`)), this.emit("close");
            });
          }
        }
        async startTls(t) {
          if (this.subtls === void 0) throw new Error("For Postgres SSL connections, you must set `neonConfig.subtls` to the subtls library. See https://github.com/neondatabase/serverless/blob/main/CONFIG.md for more information.");
          this.tlsState = 1;
          let n = await this.subtls.TrustedCert.databaseFromPEM(this.rootCerts), i = new this.subtls.WebSocketReadQueue(this.ws), s = i.read.bind(i), o = this.rawWrite.bind(this), { read: u, write: c } = await this.subtls.startTls(t, n, s, o, { useSNI: !this.disableSNI, expectPreData: this.pipelineTLS ? new Uint8Array([83]) : void 0 });
          this.tlsRead = u, this.tlsWrite = c, this.tlsState = 2, this.encrypted = true, this.authorized = true, this.emit(
            "secureConnection",
            this
          ), this.tlsReadLoop().catch((l) => {
            this.destroyed || (this.destroyed = true, this.emit("error", l), this.ws?.close());
          });
        }
        async tlsReadLoop() {
          for (; ; ) {
            let t = await this.tlsRead();
            if (t === void 0) break;
            {
              let n = d.from(t);
              this.emit("data", n);
            }
          }
        }
        rawWrite(t) {
          if (!this.coalesceWrites) {
            this.ws && this.ws.send(t);
            return;
          }
          if (this.writeBuffer === void 0) this.writeBuffer = t, setTimeout(() => {
            this.ws && this.ws.send(this.writeBuffer), this.writeBuffer = void 0;
          }, 0);
          else {
            let n = new Uint8Array(this.writeBuffer.length + t.length);
            n.set(this.writeBuffer), n.set(t, this.writeBuffer.length), this.writeBuffer = n;
          }
        }
        write(t, n = "utf8", i = (s) => {
        }) {
          return t.length === 0 ? (i(), true) : (typeof t == "string" && (t = d.from(t, n)), this.tlsState === 0 ? (this.rawWrite(t), i()) : this.tlsState === 1 ? this.once("secureConnection", () => {
            this.write(t, n, i);
          }) : (this.tlsWrite(t), i()), true);
        }
        end(t = d.alloc(0), n = "utf8", i = () => {
        }) {
          return this.write(t, n, () => {
            this.ws?.close(), i();
          }), this;
        }
        destroy() {
          return this.destroyed = true, this.end();
        }
      };
      a(A, "Socket"), E(A, "defaults", {
        poolQueryViaFetch: false,
        fetchEndpoint: a((t, n, i) => {
          let s;
          return i?.jwtAuth ? s = t.replace(_i, "apiauth.") : s = t.replace(_i, "api."), "https://" + s + "/sql";
        }, "fetchEndpoint"),
        fetchConnectionCache: true,
        fetchFunction: void 0,
        webSocketConstructor: void 0,
        wsProxy: a((t) => t + "/v2", "wsProxy"),
        useSecureWebSocket: true,
        forceDisablePgSSL: true,
        coalesceWrites: true,
        pipelineConnect: "password",
        subtls: void 0,
        rootCerts: "",
        pipelineTLS: false,
        disableSNI: false,
        disableWarningInBrowsers: false
      }), E(A, "opts", {});
      he = A;
    });
    var nr = T((Pi) => {
      "use strict";
      h();
      Pi.parse = function(r, e) {
        return new rr(r, e).parse();
      };
      var St = class St2 {
        static {
          __name(this, "St");
        }
        constructor(e, t) {
          this.source = e, this.transform = t || Ua, this.position = 0, this.entries = [], this.recorded = [], this.dimension = 0;
        }
        isEof() {
          return this.position >= this.source.length;
        }
        nextCharacter() {
          var e = this.source[this.position++];
          return e === "\\" ? { value: this.source[this.position++], escaped: true } : { value: e, escaped: false };
        }
        record(e) {
          this.recorded.push(
            e
          );
        }
        newEntry(e) {
          var t;
          (this.recorded.length > 0 || e) && (t = this.recorded.join(""), t === "NULL" && !e && (t = null), t !== null && (t = this.transform(t)), this.entries.push(t), this.recorded = []);
        }
        consumeDimensions() {
          if (this.source[0] === "[") for (; !this.isEof(); ) {
            var e = this.nextCharacter();
            if (e.value === "=") break;
          }
        }
        parse(e) {
          var t, n, i;
          for (this.consumeDimensions(); !this.isEof(); ) if (t = this.nextCharacter(), t.value === "{" && !i) this.dimension++, this.dimension > 1 && (n = new St2(this.source.substr(this.position - 1), this.transform), this.entries.push(n.parse(
            true
          )), this.position += n.position - 2);
          else if (t.value === "}" && !i) {
            if (this.dimension--, !this.dimension && (this.newEntry(), e)) return this.entries;
          } else t.value === '"' && !t.escaped ? (i && this.newEntry(true), i = !i) : t.value === "," && !i ? this.newEntry() : this.record(t.value);
          if (this.dimension !== 0) throw new Error("array dimension not balanced");
          return this.entries;
        }
      };
      a(St, "ArrayParser");
      var rr = St;
      function Ua(r) {
        return r;
      }
      __name(Ua, "Ua");
      a(Ua, "identity");
    });
    var ir = T((Of, Ri) => {
      h();
      var Da = nr();
      Ri.exports = { create: a(function(r, e) {
        return { parse: a(function() {
          return Da.parse(r, e);
        }, "parse") };
      }, "create") };
    });
    var Fi = T((Qf, Bi) => {
      "use strict";
      h();
      var Qa = /(\d{1,})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(\.\d{1,})?.*?( BC)?$/, qa = /^(\d{1,})-(\d{2})-(\d{2})( BC)?$/, Na = /([Z+-])(\d{2})?:?(\d{2})?:?(\d{2})?/, Wa = /^-?infinity$/;
      Bi.exports = a(function(e) {
        if (Wa.test(e)) return Number(e.replace("i", "I"));
        var t = Qa.exec(e);
        if (!t) return Ha(
          e
        ) || null;
        var n = !!t[8], i = parseInt(t[1], 10);
        n && (i = Li(i));
        var s = parseInt(t[2], 10) - 1, o = t[3], u = parseInt(
          t[4],
          10
        ), c = parseInt(t[5], 10), l = parseInt(t[6], 10), f = t[7];
        f = f ? 1e3 * parseFloat(f) : 0;
        var m, g = ja(e);
        return g != null ? (m = new Date(Date.UTC(i, s, o, u, c, l, f)), sr(i) && m.setUTCFullYear(i), g !== 0 && m.setTime(m.getTime() - g)) : (m = new Date(i, s, o, u, c, l, f), sr(i) && m.setFullYear(i)), m;
      }, "parseDate");
      function Ha(r) {
        var e = qa.exec(r);
        if (e) {
          var t = parseInt(e[1], 10), n = !!e[4];
          n && (t = Li(t));
          var i = parseInt(e[2], 10) - 1, s = e[3], o = new Date(t, i, s);
          return sr(
            t
          ) && o.setFullYear(t), o;
        }
      }
      __name(Ha, "Ha");
      a(Ha, "getDate");
      function ja(r) {
        if (r.endsWith("+00")) return 0;
        var e = Na.exec(r.split(" ")[1]);
        if (e) {
          var t = e[1];
          if (t === "Z") return 0;
          var n = t === "-" ? -1 : 1, i = parseInt(e[2], 10) * 3600 + parseInt(
            e[3] || 0,
            10
          ) * 60 + parseInt(e[4] || 0, 10);
          return i * n * 1e3;
        }
      }
      __name(ja, "ja");
      a(ja, "timeZoneOffset");
      function Li(r) {
        return -(r - 1);
      }
      __name(Li, "Li");
      a(Li, "bcYearToNegativeYear");
      function sr(r) {
        return r >= 0 && r < 100;
      }
      __name(sr, "sr");
      a(sr, "is0To99");
    });
    var ki = T((Wf, Mi) => {
      h();
      Mi.exports = Ga;
      var $a = Object.prototype.hasOwnProperty;
      function Ga(r) {
        for (var e = 1; e < arguments.length; e++) {
          var t = arguments[e];
          for (var n in t) $a.call(t, n) && (r[n] = t[n]);
        }
        return r;
      }
      __name(Ga, "Ga");
      a(Ga, "extend");
    });
    var Di = T(($f, Ui) => {
      "use strict";
      h();
      var Ka = ki();
      Ui.exports = Ue;
      function Ue(r) {
        if (!(this instanceof Ue))
          return new Ue(r);
        Ka(this, su(r));
      }
      __name(Ue, "Ue");
      a(Ue, "PostgresInterval");
      var Va = [
        "seconds",
        "minutes",
        "hours",
        "days",
        "months",
        "years"
      ];
      Ue.prototype.toPostgres = function() {
        var r = Va.filter(this.hasOwnProperty, this);
        return this.milliseconds && r.indexOf("seconds") < 0 && r.push("seconds"), r.length === 0 ? "0" : r.map(function(e) {
          var t = this[e] || 0;
          return e === "seconds" && this.milliseconds && (t = (t + this.milliseconds / 1e3).toFixed(6).replace(
            /\.?0+$/,
            ""
          )), t + " " + e;
        }, this).join(" ");
      };
      var za = { years: "Y", months: "M", days: "D", hours: "H", minutes: "M", seconds: "S" }, Ya = ["years", "months", "days"], Za = ["hours", "minutes", "seconds"];
      Ue.prototype.toISOString = Ue.prototype.toISO = function() {
        var r = Ya.map(t, this).join(""), e = Za.map(t, this).join("");
        return "P" + r + "T" + e;
        function t(n) {
          var i = this[n] || 0;
          return n === "seconds" && this.milliseconds && (i = (i + this.milliseconds / 1e3).toFixed(6).replace(
            /0+$/,
            ""
          )), i + za[n];
        }
        __name(t, "t");
      };
      var or = "([+-]?\\d+)", Ja = or + "\\s+years?", Xa = or + "\\s+mons?", eu = or + "\\s+days?", tu = "([+-])?([\\d]*):(\\d\\d):(\\d\\d)\\.?(\\d{1,6})?", ru = new RegExp([Ja, Xa, eu, tu].map(function(r) {
        return "(" + r + ")?";
      }).join("\\s*")), Oi = { years: 2, months: 4, days: 6, hours: 9, minutes: 10, seconds: 11, milliseconds: 12 }, nu = ["hours", "minutes", "seconds", "milliseconds"];
      function iu(r) {
        var e = r + "000000".slice(r.length);
        return parseInt(
          e,
          10
        ) / 1e3;
      }
      __name(iu, "iu");
      a(iu, "parseMilliseconds");
      function su(r) {
        if (!r) return {};
        var e = ru.exec(r), t = e[8] === "-";
        return Object.keys(Oi).reduce(function(n, i) {
          var s = Oi[i], o = e[s];
          return !o || (o = i === "milliseconds" ? iu(o) : parseInt(o, 10), !o) || (t && ~nu.indexOf(i) && (o *= -1), n[i] = o), n;
        }, {});
      }
      __name(su, "su");
      a(su, "parse");
    });
    var Ni = T((Vf, qi) => {
      "use strict";
      h();
      var Qi = d.from || d;
      qi.exports = a(function(e) {
        if (/^\\x/.test(e)) return Qi(
          e.substr(2),
          "hex"
        );
        for (var t = "", n = 0; n < e.length; ) if (e[n] !== "\\") t += e[n], ++n;
        else if (/[0-7]{3}/.test(e.substr(n + 1, 3))) t += String.fromCharCode(parseInt(e.substr(n + 1, 3), 8)), n += 4;
        else {
          for (var i = 1; n + i < e.length && e[n + i] === "\\"; ) i++;
          for (var s = 0; s < Math.floor(i / 2); ++s) t += "\\";
          n += Math.floor(i / 2) * 2;
        }
        return Qi(t, "binary");
      }, "parseBytea");
    });
    var Vi = T((Zf, Ki) => {
      h();
      var Ye = nr(), Ze = ir(), Et = Fi(), Hi = Di(), ji = Ni();
      function At(r) {
        return a(function(t) {
          return t === null ? t : r(t);
        }, "nullAllowed");
      }
      __name(At, "At");
      a(At, "allowNull");
      function $i(r) {
        return r === null ? r : r === "TRUE" || r === "t" || r === "true" || r === "y" || r === "yes" || r === "on" || r === "1";
      }
      __name($i, "$i");
      a($i, "parseBool");
      function ou(r) {
        return r ? Ye.parse(r, $i) : null;
      }
      __name(ou, "ou");
      a(ou, "parseBoolArray");
      function au(r) {
        return parseInt(r, 10);
      }
      __name(au, "au");
      a(au, "parseBaseTenInt");
      function ar(r) {
        return r ? Ye.parse(r, At(au)) : null;
      }
      __name(ar, "ar");
      a(ar, "parseIntegerArray");
      function uu(r) {
        return r ? Ye.parse(r, At(function(e) {
          return Gi(e).trim();
        })) : null;
      }
      __name(uu, "uu");
      a(uu, "parseBigIntegerArray");
      var cu = a(function(r) {
        if (!r) return null;
        var e = Ze.create(r, function(t) {
          return t !== null && (t = fr(t)), t;
        });
        return e.parse();
      }, "parsePointArray"), ur = a(function(r) {
        if (!r) return null;
        var e = Ze.create(r, function(t) {
          return t !== null && (t = parseFloat(t)), t;
        });
        return e.parse();
      }, "parseFloatArray"), te = a(function(r) {
        if (!r) return null;
        var e = Ze.create(r);
        return e.parse();
      }, "parseStringArray"), cr = a(function(r) {
        if (!r) return null;
        var e = Ze.create(
          r,
          function(t) {
            return t !== null && (t = Et(t)), t;
          }
        );
        return e.parse();
      }, "parseDateArray"), lu = a(function(r) {
        if (!r)
          return null;
        var e = Ze.create(r, function(t) {
          return t !== null && (t = Hi(t)), t;
        });
        return e.parse();
      }, "parseIntervalArray"), fu = a(function(r) {
        return r ? Ye.parse(r, At(ji)) : null;
      }, "parseByteAArray"), lr = a(function(r) {
        return parseInt(r, 10);
      }, "parseInteger"), Gi = a(function(r) {
        var e = String(r);
        return /^\d+$/.test(e) ? e : r;
      }, "parseBigInteger"), Wi = a(function(r) {
        return r ? Ye.parse(r, At(JSON.parse)) : null;
      }, "parseJsonArray"), fr = a(
        function(r) {
          return r[0] !== "(" ? null : (r = r.substring(1, r.length - 1).split(","), { x: parseFloat(r[0]), y: parseFloat(
            r[1]
          ) });
        },
        "parsePoint"
      ), hu = a(function(r) {
        if (r[0] !== "<" && r[1] !== "(") return null;
        for (var e = "(", t = "", n = false, i = 2; i < r.length - 1; i++) {
          if (n || (e += r[i]), r[i] === ")") {
            n = true;
            continue;
          } else if (!n) continue;
          r[i] !== "," && (t += r[i]);
        }
        var s = fr(e);
        return s.radius = parseFloat(t), s;
      }, "parseCircle"), pu = a(function(r) {
        r(20, Gi), r(21, lr), r(23, lr), r(26, lr), r(700, parseFloat), r(701, parseFloat), r(16, $i), r(1082, Et), r(1114, Et), r(1184, Et), r(
          600,
          fr
        ), r(651, te), r(718, hu), r(1e3, ou), r(1001, fu), r(1005, ar), r(1007, ar), r(1028, ar), r(1016, uu), r(1017, cu), r(1021, ur), r(1022, ur), r(1231, ur), r(1014, te), r(1015, te), r(1008, te), r(1009, te), r(1040, te), r(1041, te), r(
          1115,
          cr
        ), r(1182, cr), r(1185, cr), r(1186, Hi), r(1187, lu), r(17, ji), r(114, JSON.parse.bind(JSON)), r(3802, JSON.parse.bind(JSON)), r(199, Wi), r(3807, Wi), r(3907, te), r(2951, te), r(791, te), r(1183, te), r(1270, te);
      }, "init");
      Ki.exports = { init: pu };
    });
    var Yi = T((eh, zi) => {
      "use strict";
      h();
      var z = 1e6;
      function du(r) {
        var e = r.readInt32BE(0), t = r.readUInt32BE(
          4
        ), n = "";
        e < 0 && (e = ~e + (t === 0), t = ~t + 1 >>> 0, n = "-");
        var i = "", s, o, u, c, l, f;
        {
          if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
          for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
          i = c + u + i;
        }
        {
          if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
          for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
          i = c + u + i;
        }
        {
          if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
          for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
          i = c + u + i;
        }
        return s = e % z, o = 4294967296 * s + t, u = "" + o % z, n + u + i;
      }
      __name(du, "du");
      a(du, "readInt8");
      zi.exports = du;
    });
    var ts = T((nh, es) => {
      h();
      var yu = Yi(), B = a(function(r, e, t, n, i) {
        t = t || 0, n = n || false, i = i || function(w, S, k) {
          return w * Math.pow(2, k) + S;
        };
        var s = t >> 3, o = a(function(w) {
          return n ? ~w & 255 : w;
        }, "inv"), u = 255, c = 8 - t % 8;
        e < c && (u = 255 << 8 - e & 255, c = e), t && (u = u >> t % 8);
        var l = 0;
        t % 8 + e >= 8 && (l = i(0, o(r[s]) & u, c));
        for (var f = e + t >> 3, m = s + 1; m < f; m++) l = i(l, o(
          r[m]
        ), 8);
        var g = (e + t) % 8;
        return g > 0 && (l = i(l, o(r[f]) >> 8 - g, g)), l;
      }, "parseBits"), Xi = a(function(r, e, t) {
        var n = Math.pow(2, t - 1) - 1, i = B(r, 1), s = B(r, t, 1);
        if (s === 0) return 0;
        var o = 1, u = a(function(l, f, m) {
          l === 0 && (l = 1);
          for (var g = 1; g <= m; g++) o /= 2, (f & 1 << m - g) > 0 && (l += o);
          return l;
        }, "parsePrecisionBits"), c = B(r, e, t + 1, false, u);
        return s == Math.pow(
          2,
          t + 1
        ) - 1 ? c === 0 ? i === 0 ? 1 / 0 : -1 / 0 : NaN : (i === 0 ? 1 : -1) * Math.pow(2, s - n) * c;
      }, "parseFloatFromBits"), mu = a(function(r) {
        return B(r, 1) == 1 ? -1 * (B(r, 15, 1, true) + 1) : B(r, 15, 1);
      }, "parseInt16"), Zi = a(function(r) {
        return B(r, 1) == 1 ? -1 * (B(
          r,
          31,
          1,
          true
        ) + 1) : B(r, 31, 1);
      }, "parseInt32"), gu = a(function(r) {
        return Xi(r, 23, 8);
      }, "parseFloat32"), wu = a(function(r) {
        return Xi(r, 52, 11);
      }, "parseFloat64"), bu = a(function(r) {
        var e = B(r, 16, 32);
        if (e == 49152) return NaN;
        for (var t = Math.pow(1e4, B(r, 16, 16)), n = 0, i = [], s = B(r, 16), o = 0; o < s; o++) n += B(r, 16, 64 + 16 * o) * t, t /= 1e4;
        var u = Math.pow(10, B(
          r,
          16,
          48
        ));
        return (e === 0 ? 1 : -1) * Math.round(n * u) / u;
      }, "parseNumeric"), Ji = a(function(r, e) {
        var t = B(e, 1), n = B(
          e,
          63,
          1
        ), i = new Date((t === 0 ? 1 : -1) * n / 1e3 + 9466848e5);
        return r || i.setTime(i.getTime() + i.getTimezoneOffset() * 6e4), i.usec = n % 1e3, i.getMicroSeconds = function() {
          return this.usec;
        }, i.setMicroSeconds = function(s) {
          this.usec = s;
        }, i.getUTCMicroSeconds = function() {
          return this.usec;
        }, i;
      }, "parseDate"), Je = a(
        function(r) {
          for (var e = B(
            r,
            32
          ), t = B(r, 32, 32), n = B(r, 32, 64), i = 96, s = [], o = 0; o < e; o++) s[o] = B(r, 32, i), i += 32, i += 32;
          var u = a(function(l) {
            var f = B(r, 32, i);
            if (i += 32, f == 4294967295) return null;
            var m;
            if (l == 23 || l == 20) return m = B(r, f * 8, i), i += f * 8, m;
            if (l == 25) return m = r.toString(this.encoding, i >> 3, (i += f << 3) >> 3), m;
            console.log("ERROR: ElementType not implemented: " + l);
          }, "parseElement"), c = a(function(l, f) {
            var m = [], g;
            if (l.length > 1) {
              var w = l.shift();
              for (g = 0; g < w; g++) m[g] = c(l, f);
              l.unshift(w);
            } else for (g = 0; g < l[0]; g++) m[g] = u(f);
            return m;
          }, "parse");
          return c(s, n);
        },
        "parseArray"
      ), xu = a(function(r) {
        return r.toString("utf8");
      }, "parseText"), vu = a(function(r) {
        return r === null ? null : B(r, 8) > 0;
      }, "parseBool"), Su = a(function(r) {
        r(20, yu), r(21, mu), r(23, Zi), r(26, Zi), r(1700, bu), r(700, gu), r(701, wu), r(16, vu), r(1114, Ji.bind(null, false)), r(1184, Ji.bind(null, true)), r(1e3, Je), r(1007, Je), r(1016, Je), r(1008, Je), r(1009, Je), r(25, xu);
      }, "init");
      es.exports = { init: Su };
    });
    var ns = T((oh, rs) => {
      h();
      rs.exports = {
        BOOL: 16,
        BYTEA: 17,
        CHAR: 18,
        INT8: 20,
        INT2: 21,
        INT4: 23,
        REGPROC: 24,
        TEXT: 25,
        OID: 26,
        TID: 27,
        XID: 28,
        CID: 29,
        JSON: 114,
        XML: 142,
        PG_NODE_TREE: 194,
        SMGR: 210,
        PATH: 602,
        POLYGON: 604,
        CIDR: 650,
        FLOAT4: 700,
        FLOAT8: 701,
        ABSTIME: 702,
        RELTIME: 703,
        TINTERVAL: 704,
        CIRCLE: 718,
        MACADDR8: 774,
        MONEY: 790,
        MACADDR: 829,
        INET: 869,
        ACLITEM: 1033,
        BPCHAR: 1042,
        VARCHAR: 1043,
        DATE: 1082,
        TIME: 1083,
        TIMESTAMP: 1114,
        TIMESTAMPTZ: 1184,
        INTERVAL: 1186,
        TIMETZ: 1266,
        BIT: 1560,
        VARBIT: 1562,
        NUMERIC: 1700,
        REFCURSOR: 1790,
        REGPROCEDURE: 2202,
        REGOPER: 2203,
        REGOPERATOR: 2204,
        REGCLASS: 2205,
        REGTYPE: 2206,
        UUID: 2950,
        TXID_SNAPSHOT: 2970,
        PG_LSN: 3220,
        PG_NDISTINCT: 3361,
        PG_DEPENDENCIES: 3402,
        TSVECTOR: 3614,
        TSQUERY: 3615,
        GTSVECTOR: 3642,
        REGCONFIG: 3734,
        REGDICTIONARY: 3769,
        JSONB: 3802,
        REGNAMESPACE: 4089,
        REGROLE: 4096
      };
    });
    var tt = T((et) => {
      h();
      var Eu = Vi(), Au = ts(), Cu = ir(), _u = ns();
      et.getTypeParser = Tu;
      et.setTypeParser = Iu;
      et.arrayParser = Cu;
      et.builtins = _u;
      var Xe = { text: {}, binary: {} };
      function is(r) {
        return String(r);
      }
      __name(is, "is");
      a(is, "noParse");
      function Tu(r, e) {
        return e = e || "text", Xe[e] && Xe[e][r] || is;
      }
      __name(Tu, "Tu");
      a(Tu, "getTypeParser");
      function Iu(r, e, t) {
        typeof e == "function" && (t = e, e = "text"), Xe[e][r] = t;
      }
      __name(Iu, "Iu");
      a(Iu, "setTypeParser");
      Eu.init(function(r, e) {
        Xe.text[r] = e;
      });
      Au.init(function(r, e) {
        Xe.binary[r] = e;
      });
    });
    var _t = T((fh, ss) => {
      "use strict";
      h();
      var Pu = tt();
      function Ct(r) {
        this._types = r || Pu, this.text = {}, this.binary = {};
      }
      __name(Ct, "Ct");
      a(Ct, "TypeOverrides");
      Ct.prototype.getOverrides = function(r) {
        switch (r) {
          case "text":
            return this.text;
          case "binary":
            return this.binary;
          default:
            return {};
        }
      };
      Ct.prototype.setTypeParser = function(r, e, t) {
        typeof e == "function" && (t = e, e = "text"), this.getOverrides(e)[r] = t;
      };
      Ct.prototype.getTypeParser = function(r, e) {
        return e = e || "text", this.getOverrides(e)[r] || this._types.getTypeParser(r, e);
      };
      ss.exports = Ct;
    });
    function rt(r) {
      let e = 1779033703, t = 3144134277, n = 1013904242, i = 2773480762, s = 1359893119, o = 2600822924, u = 528734635, c = 1541459225, l = 0, f = 0, m = [
        1116352408,
        1899447441,
        3049323471,
        3921009573,
        961987163,
        1508970993,
        2453635748,
        2870763221,
        3624381080,
        310598401,
        607225278,
        1426881987,
        1925078388,
        2162078206,
        2614888103,
        3248222580,
        3835390401,
        4022224774,
        264347078,
        604807628,
        770255983,
        1249150122,
        1555081692,
        1996064986,
        2554220882,
        2821834349,
        2952996808,
        3210313671,
        3336571891,
        3584528711,
        113926993,
        338241895,
        666307205,
        773529912,
        1294757372,
        1396182291,
        1695183700,
        1986661051,
        2177026350,
        2456956037,
        2730485921,
        2820302411,
        3259730800,
        3345764771,
        3516065817,
        3600352804,
        4094571909,
        275423344,
        430227734,
        506948616,
        659060556,
        883997877,
        958139571,
        1322822218,
        1537002063,
        1747873779,
        1955562222,
        2024104815,
        2227730452,
        2361852424,
        2428436474,
        2756734187,
        3204031479,
        3329325298
      ], g = a((I, C) => I >>> C | I << 32 - C, "rrot"), w = new Uint32Array(64), S = new Uint8Array(64), k = a(() => {
        for (let R = 0, $ = 0; R < 16; R++, $ += 4) w[R] = S[$] << 24 | S[$ + 1] << 16 | S[$ + 2] << 8 | S[$ + 3];
        for (let R = 16; R < 64; R++) {
          let $ = g(w[R - 15], 7) ^ g(w[R - 15], 18) ^ w[R - 15] >>> 3, Ae = g(
            w[R - 2],
            17
          ) ^ g(w[R - 2], 19) ^ w[R - 2] >>> 10;
          w[R] = w[R - 16] + $ + w[R - 7] + Ae | 0;
        }
        let I = e, C = t, ne = n, ie = i, j = s, oe = o, ae = u, we = c;
        for (let R = 0; R < 64; R++) {
          let $ = g(j, 6) ^ g(j, 11) ^ g(j, 25), Ae = j & oe ^ ~j & ae, ue = we + $ + Ae + m[R] + w[R] | 0, Ie = g(I, 2) ^ g(
            I,
            13
          ) ^ g(I, 22), ce = I & C ^ I & ne ^ C & ne, G = Ie + ce | 0;
          we = ae, ae = oe, oe = j, j = ie + ue | 0, ie = ne, ne = C, C = I, I = ue + G | 0;
        }
        e = e + I | 0, t = t + C | 0, n = n + ne | 0, i = i + ie | 0, s = s + j | 0, o = o + oe | 0, u = u + ae | 0, c = c + we | 0, f = 0;
      }, "process"), Q = a(
        (I) => {
          typeof I == "string" && (I = new TextEncoder().encode(I));
          for (let C = 0; C < I.length; C++) S[f++] = I[C], f === 64 && k();
          l += I.length;
        },
        "add"
      ), de = a(() => {
        if (S[f++] = 128, f == 64 && k(), f + 8 > 64) {
          for (; f < 64; ) S[f++] = 0;
          k();
        }
        for (; f < 58; ) S[f++] = 0;
        let I = l * 8;
        S[f++] = I / 1099511627776 & 255, S[f++] = I / 4294967296 & 255, S[f++] = I >>> 24, S[f++] = I >>> 16 & 255, S[f++] = I >>> 8 & 255, S[f++] = I & 255, k();
        let C = new Uint8Array(32);
        return C[0] = e >>> 24, C[1] = e >>> 16 & 255, C[2] = e >>> 8 & 255, C[3] = e & 255, C[4] = t >>> 24, C[5] = t >>> 16 & 255, C[6] = t >>> 8 & 255, C[7] = t & 255, C[8] = n >>> 24, C[9] = n >>> 16 & 255, C[10] = n >>> 8 & 255, C[11] = n & 255, C[12] = i >>> 24, C[13] = i >>> 16 & 255, C[14] = i >>> 8 & 255, C[15] = i & 255, C[16] = s >>> 24, C[17] = s >>> 16 & 255, C[18] = s >>> 8 & 255, C[19] = s & 255, C[20] = o >>> 24, C[21] = o >>> 16 & 255, C[22] = o >>> 8 & 255, C[23] = o & 255, C[24] = u >>> 24, C[25] = u >>> 16 & 255, C[26] = u >>> 8 & 255, C[27] = u & 255, C[28] = c >>> 24, C[29] = c >>> 16 & 255, C[30] = c >>> 8 & 255, C[31] = c & 255, C;
      }, "digest");
      return r === void 0 ? { add: Q, digest: de } : (Q(r), de());
    }
    __name(rt, "rt");
    var os = K(() => {
      "use strict";
      h();
      a(rt, "sha256");
    });
    var M;
    var nt;
    var as = K(() => {
      "use strict";
      h();
      M = class M2 {
        static {
          __name(this, "M");
        }
        constructor() {
          E(this, "_dataLength", 0);
          E(this, "_bufferLength", 0);
          E(this, "_state", new Int32Array(4));
          E(this, "_buffer", new ArrayBuffer(68));
          E(this, "_buffer8");
          E(this, "_buffer32");
          this._buffer8 = new Uint8Array(this._buffer, 0, 68), this._buffer32 = new Uint32Array(this._buffer, 0, 17), this.start();
        }
        static hashByteArray(e, t = false) {
          return this.onePassHasher.start().appendByteArray(
            e
          ).end(t);
        }
        static hashStr(e, t = false) {
          return this.onePassHasher.start().appendStr(e).end(t);
        }
        static hashAsciiStr(e, t = false) {
          return this.onePassHasher.start().appendAsciiStr(e).end(t);
        }
        static _hex(e) {
          let t = M2.hexChars, n = M2.hexOut, i, s, o, u;
          for (u = 0; u < 4; u += 1) for (s = u * 8, i = e[u], o = 0; o < 8; o += 2) n[s + 1 + o] = t.charAt(i & 15), i >>>= 4, n[s + 0 + o] = t.charAt(
            i & 15
          ), i >>>= 4;
          return n.join("");
        }
        static _md5cycle(e, t) {
          let n = e[0], i = e[1], s = e[2], o = e[3];
          n += (i & s | ~i & o) + t[0] - 680876936 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[1] - 389564586 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[2] + 606105819 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[3] - 1044525330 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[4] - 176418897 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[5] + 1200080426 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[6] - 1473231341 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[7] - 45705983 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[8] + 1770035416 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[9] - 1958414417 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[10] - 42063 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[11] - 1990404162 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[12] + 1804603682 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[13] - 40341101 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[14] - 1502002290 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[15] + 1236535329 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & o | s & ~o) + t[1] - 165796510 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[6] - 1069501632 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[11] + 643717713 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[0] - 373897302 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[5] - 701558691 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[10] + 38016083 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[15] - 660478335 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[4] - 405537848 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[9] + 568446438 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[14] - 1019803690 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[3] - 187363961 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[8] + 1163531501 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[13] - 1444681467 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[2] - 51403784 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[7] + 1735328473 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[12] - 1926607734 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i ^ s ^ o) + t[5] - 378558 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[8] - 2022574463 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[11] + 1839030562 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[14] - 35309556 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[1] - 1530992060 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[4] + 1272893353 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[7] - 155497632 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[10] - 1094730640 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[13] + 681279174 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[0] - 358537222 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[3] - 722521979 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[6] + 76029189 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[9] - 640364487 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[12] - 421815835 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[15] + 530742520 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[2] - 995338651 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (s ^ (i | ~o)) + t[0] - 198630844 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[7] + 1126891415 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[14] - 1416354905 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[5] - 57434055 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[12] + 1700485571 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[3] - 1894986606 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[10] - 1051523 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[1] - 2054922799 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[8] + 1873313359 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[15] - 30611744 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[6] - 1560198380 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[13] + 1309151649 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[4] - 145523070 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[11] - 1120210379 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[2] + 718787259 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[9] - 343485551 | 0, i = (i << 21 | i >>> 11) + s | 0, e[0] = n + e[0] | 0, e[1] = i + e[1] | 0, e[2] = s + e[2] | 0, e[3] = o + e[3] | 0;
        }
        start() {
          return this._dataLength = 0, this._bufferLength = 0, this._state.set(M2.stateIdentity), this;
        }
        appendStr(e) {
          let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o;
          for (o = 0; o < e.length; o += 1) {
            if (s = e.charCodeAt(o), s < 128) t[i++] = s;
            else if (s < 2048) t[i++] = (s >>> 6) + 192, t[i++] = s & 63 | 128;
            else if (s < 55296 || s > 56319) t[i++] = (s >>> 12) + 224, t[i++] = s >>> 6 & 63 | 128, t[i++] = s & 63 | 128;
            else {
              if (s = (s - 55296) * 1024 + (e.charCodeAt(++o) - 56320) + 65536, s > 1114111) throw new Error(
                "Unicode standard supports code points up to U+10FFFF"
              );
              t[i++] = (s >>> 18) + 240, t[i++] = s >>> 12 & 63 | 128, t[i++] = s >>> 6 & 63 | 128, t[i++] = s & 63 | 128;
            }
            i >= 64 && (this._dataLength += 64, M2._md5cycle(this._state, n), i -= 64, n[0] = n[16]);
          }
          return this._bufferLength = i, this;
        }
        appendAsciiStr(e) {
          let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o = 0;
          for (; ; ) {
            for (s = Math.min(e.length - o, 64 - i); s--; ) t[i++] = e.charCodeAt(o++);
            if (i < 64) break;
            this._dataLength += 64, M2._md5cycle(this._state, n), i = 0;
          }
          return this._bufferLength = i, this;
        }
        appendByteArray(e) {
          let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o = 0;
          for (; ; ) {
            for (s = Math.min(e.length - o, 64 - i); s--; ) t[i++] = e[o++];
            if (i < 64) break;
            this._dataLength += 64, M2._md5cycle(this._state, n), i = 0;
          }
          return this._bufferLength = i, this;
        }
        getState() {
          let e = this._state;
          return { buffer: String.fromCharCode.apply(null, Array.from(this._buffer8)), buflen: this._bufferLength, length: this._dataLength, state: [e[0], e[1], e[2], e[3]] };
        }
        setState(e) {
          let t = e.buffer, n = e.state, i = this._state, s;
          for (this._dataLength = e.length, this._bufferLength = e.buflen, i[0] = n[0], i[1] = n[1], i[2] = n[2], i[3] = n[3], s = 0; s < t.length; s += 1) this._buffer8[s] = t.charCodeAt(s);
        }
        end(e = false) {
          let t = this._bufferLength, n = this._buffer8, i = this._buffer32, s = (t >> 2) + 1;
          this._dataLength += t;
          let o = this._dataLength * 8;
          if (n[t] = 128, n[t + 1] = n[t + 2] = n[t + 3] = 0, i.set(M2.buffer32Identity.subarray(s), s), t > 55 && (M2._md5cycle(this._state, i), i.set(M2.buffer32Identity)), o <= 4294967295) i[14] = o;
          else {
            let u = o.toString(16).match(/(.*?)(.{0,8})$/);
            if (u === null) return;
            let c = parseInt(
              u[2],
              16
            ), l = parseInt(u[1], 16) || 0;
            i[14] = c, i[15] = l;
          }
          return M2._md5cycle(this._state, i), e ? this._state : M2._hex(
            this._state
          );
        }
      };
      a(M, "Md5"), E(M, "stateIdentity", new Int32Array([1732584193, -271733879, -1732584194, 271733878])), E(M, "buffer32Identity", new Int32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), E(M, "hexChars", "0123456789abcdef"), E(M, "hexOut", []), E(M, "onePassHasher", new M());
      nt = M;
    });
    var hr = {};
    X(hr, { createHash: /* @__PURE__ */ __name(() => Lu, "createHash"), createHmac: /* @__PURE__ */ __name(() => Bu, "createHmac"), randomBytes: /* @__PURE__ */ __name(() => Ru, "randomBytes") });
    function Ru(r) {
      return crypto.getRandomValues(d.alloc(r));
    }
    __name(Ru, "Ru");
    function Lu(r) {
      if (r === "sha256") return { update: a(function(e) {
        return { digest: a(
          function() {
            return d.from(rt(e));
          },
          "digest"
        ) };
      }, "update") };
      if (r === "md5") return { update: a(function(e) {
        return {
          digest: a(function() {
            return typeof e == "string" ? nt.hashStr(e) : nt.hashByteArray(e);
          }, "digest")
        };
      }, "update") };
      throw new Error(`Hash type '${r}' not supported`);
    }
    __name(Lu, "Lu");
    function Bu(r, e) {
      if (r !== "sha256") throw new Error(`Only sha256 is supported (requested: '${r}')`);
      return { update: a(function(t) {
        return { digest: a(
          function() {
            typeof e == "string" && (e = new TextEncoder().encode(e)), typeof t == "string" && (t = new TextEncoder().encode(
              t
            ));
            let n = e.length;
            if (n > 64) e = rt(e);
            else if (n < 64) {
              let c = new Uint8Array(64);
              c.set(e), e = c;
            }
            let i = new Uint8Array(
              64
            ), s = new Uint8Array(64);
            for (let c = 0; c < 64; c++) i[c] = 54 ^ e[c], s[c] = 92 ^ e[c];
            let o = new Uint8Array(t.length + 64);
            o.set(i, 0), o.set(t, 64);
            let u = new Uint8Array(96);
            return u.set(s, 0), u.set(rt(o), 64), d.from(rt(u));
          },
          "digest"
        ) };
      }, "update") };
    }
    __name(Bu, "Bu");
    var pr = K(() => {
      "use strict";
      h();
      os();
      as();
      a(Ru, "randomBytes");
      a(Lu, "createHash");
      a(Bu, "createHmac");
    });
    var it = T((Ah, dr) => {
      "use strict";
      h();
      dr.exports = {
        host: "localhost",
        user: y.platform === "win32" ? y.env.USERNAME : y.env.USER,
        database: void 0,
        password: null,
        connectionString: void 0,
        port: 5432,
        rows: 0,
        binary: false,
        max: 10,
        idleTimeoutMillis: 3e4,
        client_encoding: "",
        ssl: false,
        application_name: void 0,
        fallback_application_name: void 0,
        options: void 0,
        parseInputDatesAsUTC: false,
        statement_timeout: false,
        lock_timeout: false,
        idle_in_transaction_session_timeout: false,
        query_timeout: false,
        connect_timeout: 0,
        keepalives: 1,
        keepalives_idle: 0
      };
      var De = tt(), Fu = De.getTypeParser(20, "text"), Mu = De.getTypeParser(
        1016,
        "text"
      );
      dr.exports.__defineSetter__("parseInt8", function(r) {
        De.setTypeParser(20, "text", r ? De.getTypeParser(
          23,
          "text"
        ) : Fu), De.setTypeParser(1016, "text", r ? De.getTypeParser(1007, "text") : Mu);
      });
    });
    var st = T((_h, cs) => {
      "use strict";
      h();
      var ku = (pr(), O(hr)), Ou = it();
      function Uu(r) {
        var e = r.replace(
          /\\/g,
          "\\\\"
        ).replace(/"/g, '\\"');
        return '"' + e + '"';
      }
      __name(Uu, "Uu");
      a(Uu, "escapeElement");
      function us(r) {
        for (var e = "{", t = 0; t < r.length; t++) t > 0 && (e = e + ","), r[t] === null || typeof r[t] > "u" ? e = e + "NULL" : Array.isArray(r[t]) ? e = e + us(r[t]) : r[t] instanceof d ? e += "\\\\x" + r[t].toString("hex") : e += Uu(Tt(r[t]));
        return e = e + "}", e;
      }
      __name(us, "us");
      a(us, "arrayString");
      var Tt = a(function(r, e) {
        if (r == null) return null;
        if (r instanceof d) return r;
        if (ArrayBuffer.isView(r)) {
          var t = d.from(r.buffer, r.byteOffset, r.byteLength);
          return t.length === r.byteLength ? t : t.slice(r.byteOffset, r.byteOffset + r.byteLength);
        }
        return r instanceof Date ? Ou.parseInputDatesAsUTC ? qu(r) : Qu(r) : Array.isArray(r) ? us(r) : typeof r == "object" ? Du(r, e) : r.toString();
      }, "prepareValue");
      function Du(r, e) {
        if (r && typeof r.toPostgres == "function") {
          if (e = e || [], e.indexOf(r) !== -1) throw new Error('circular reference detected while preparing "' + r + '" for query');
          return e.push(r), Tt(r.toPostgres(Tt), e);
        }
        return JSON.stringify(r);
      }
      __name(Du, "Du");
      a(Du, "prepareObject");
      function W(r, e) {
        for (r = "" + r; r.length < e; ) r = "0" + r;
        return r;
      }
      __name(W, "W");
      a(W, "pad");
      function Qu(r) {
        var e = -r.getTimezoneOffset(), t = r.getFullYear(), n = t < 1;
        n && (t = Math.abs(t) + 1);
        var i = W(t, 4) + "-" + W(r.getMonth() + 1, 2) + "-" + W(r.getDate(), 2) + "T" + W(
          r.getHours(),
          2
        ) + ":" + W(r.getMinutes(), 2) + ":" + W(r.getSeconds(), 2) + "." + W(r.getMilliseconds(), 3);
        return e < 0 ? (i += "-", e *= -1) : i += "+", i += W(Math.floor(e / 60), 2) + ":" + W(e % 60, 2), n && (i += " BC"), i;
      }
      __name(Qu, "Qu");
      a(Qu, "dateToString");
      function qu(r) {
        var e = r.getUTCFullYear(), t = e < 1;
        t && (e = Math.abs(e) + 1);
        var n = W(e, 4) + "-" + W(r.getUTCMonth() + 1, 2) + "-" + W(r.getUTCDate(), 2) + "T" + W(r.getUTCHours(), 2) + ":" + W(r.getUTCMinutes(), 2) + ":" + W(r.getUTCSeconds(), 2) + "." + W(
          r.getUTCMilliseconds(),
          3
        );
        return n += "+00:00", t && (n += " BC"), n;
      }
      __name(qu, "qu");
      a(qu, "dateToStringUTC");
      function Nu(r, e, t) {
        return r = typeof r == "string" ? { text: r } : r, e && (typeof e == "function" ? r.callback = e : r.values = e), t && (r.callback = t), r;
      }
      __name(Nu, "Nu");
      a(Nu, "normalizeQueryConfig");
      var yr = a(function(r) {
        return ku.createHash("md5").update(r, "utf-8").digest("hex");
      }, "md5"), Wu = a(
        function(r, e, t) {
          var n = yr(e + r), i = yr(d.concat([d.from(n), t]));
          return "md5" + i;
        },
        "postgresMd5PasswordHash"
      );
      cs.exports = {
        prepareValue: a(function(e) {
          return Tt(e);
        }, "prepareValueWrapper"),
        normalizeQueryConfig: Nu,
        postgresMd5PasswordHash: Wu,
        md5: yr
      };
    });
    var ot = {};
    X(ot, { default: /* @__PURE__ */ __name(() => $u, "default") });
    var $u;
    var at = K(() => {
      "use strict";
      h();
      $u = {};
    });
    var xs = T((Wh, bs) => {
      "use strict";
      h();
      var gr = (pr(), O(hr));
      function Gu(r) {
        if (r.indexOf("SCRAM-SHA-256") === -1) throw new Error("SASL: Only mechanism SCRAM-SHA-256 is currently supported");
        let e = gr.randomBytes(
          18
        ).toString("base64");
        return { mechanism: "SCRAM-SHA-256", clientNonce: e, response: "n,,n=*,r=" + e, message: "SASLInitialResponse" };
      }
      __name(Gu, "Gu");
      a(Gu, "startSession");
      function Ku(r, e, t) {
        if (r.message !== "SASLInitialResponse") throw new Error(
          "SASL: Last message was not SASLInitialResponse"
        );
        if (typeof e != "string") throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string");
        if (typeof t != "string") throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: serverData must be a string");
        let n = Yu(t);
        if (n.nonce.startsWith(r.clientNonce)) {
          if (n.nonce.length === r.clientNonce.length) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce is too short");
        } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce does not start with client nonce");
        var i = d.from(n.salt, "base64"), s = Xu(e, i, n.iteration), o = Qe(s, "Client Key"), u = Ju(
          o
        ), c = "n=*,r=" + r.clientNonce, l = "r=" + n.nonce + ",s=" + n.salt + ",i=" + n.iteration, f = "c=biws,r=" + n.nonce, m = c + "," + l + "," + f, g = Qe(u, m), w = ws(o, g), S = w.toString("base64"), k = Qe(s, "Server Key"), Q = Qe(k, m);
        r.message = "SASLResponse", r.serverSignature = Q.toString("base64"), r.response = f + ",p=" + S;
      }
      __name(Ku, "Ku");
      a(Ku, "continueSession");
      function Vu(r, e) {
        if (r.message !== "SASLResponse") throw new Error("SASL: Last message was not SASLResponse");
        if (typeof e != "string") throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: serverData must be a string");
        let { serverSignature: t } = Zu(
          e
        );
        if (t !== r.serverSignature) throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature does not match");
      }
      __name(Vu, "Vu");
      a(Vu, "finalizeSession");
      function zu(r) {
        if (typeof r != "string") throw new TypeError("SASL: text must be a string");
        return r.split("").map((e, t) => r.charCodeAt(t)).every((e) => e >= 33 && e <= 43 || e >= 45 && e <= 126);
      }
      __name(zu, "zu");
      a(zu, "isPrintableChars");
      function ms(r) {
        return /^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(r);
      }
      __name(ms, "ms");
      a(ms, "isBase64");
      function gs(r) {
        if (typeof r != "string") throw new TypeError("SASL: attribute pairs text must be a string");
        return new Map(r.split(",").map((e) => {
          if (!/^.=/.test(e)) throw new Error("SASL: Invalid attribute pair entry");
          let t = e[0], n = e.substring(2);
          return [t, n];
        }));
      }
      __name(gs, "gs");
      a(gs, "parseAttributePairs");
      function Yu(r) {
        let e = gs(r), t = e.get("r");
        if (t) {
          if (!zu(t)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce must only contain printable characters");
        } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce missing");
        let n = e.get("s");
        if (n) {
          if (!ms(n)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt must be base64");
        } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt missing");
        let i = e.get("i");
        if (i) {
          if (!/^[1-9][0-9]*$/.test(i)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: invalid iteration count");
        } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: iteration missing");
        let s = parseInt(i, 10);
        return { nonce: t, salt: n, iteration: s };
      }
      __name(Yu, "Yu");
      a(Yu, "parseServerFirstMessage");
      function Zu(r) {
        let t = gs(r).get("v");
        if (t) {
          if (!ms(t)) throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature must be base64");
        } else throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature is missing");
        return { serverSignature: t };
      }
      __name(Zu, "Zu");
      a(Zu, "parseServerFinalMessage");
      function ws(r, e) {
        if (!d.isBuffer(r)) throw new TypeError("first argument must be a Buffer");
        if (!d.isBuffer(e)) throw new TypeError(
          "second argument must be a Buffer"
        );
        if (r.length !== e.length) throw new Error("Buffer lengths must match");
        if (r.length === 0) throw new Error("Buffers cannot be empty");
        return d.from(r.map((t, n) => r[n] ^ e[n]));
      }
      __name(ws, "ws");
      a(ws, "xorBuffers");
      function Ju(r) {
        return gr.createHash("sha256").update(r).digest();
      }
      __name(Ju, "Ju");
      a(Ju, "sha256");
      function Qe(r, e) {
        return gr.createHmac("sha256", r).update(e).digest();
      }
      __name(Qe, "Qe");
      a(Qe, "hmacSha256");
      function Xu(r, e, t) {
        for (var n = Qe(
          r,
          d.concat([e, d.from([0, 0, 0, 1])])
        ), i = n, s = 0; s < t - 1; s++) n = Qe(r, n), i = ws(i, n);
        return i;
      }
      __name(Xu, "Xu");
      a(Xu, "Hi");
      bs.exports = { startSession: Gu, continueSession: Ku, finalizeSession: Vu };
    });
    var wr = {};
    X(wr, { join: /* @__PURE__ */ __name(() => ec, "join") });
    function ec(...r) {
      return r.join("/");
    }
    __name(ec, "ec");
    var br = K(() => {
      "use strict";
      h();
      a(
        ec,
        "join"
      );
    });
    var xr = {};
    X(xr, { stat: /* @__PURE__ */ __name(() => tc, "stat") });
    function tc(r, e) {
      e(new Error("No filesystem"));
    }
    __name(tc, "tc");
    var vr = K(() => {
      "use strict";
      h();
      a(tc, "stat");
    });
    var Sr = {};
    X(Sr, { default: /* @__PURE__ */ __name(() => rc, "default") });
    var rc;
    var Er = K(() => {
      "use strict";
      h();
      rc = {};
    });
    var vs = {};
    X(vs, { StringDecoder: /* @__PURE__ */ __name(() => Ar, "StringDecoder") });
    var Cr;
    var Ar;
    var Ss = K(() => {
      "use strict";
      h();
      Cr = class Cr {
        static {
          __name(this, "Cr");
        }
        constructor(e) {
          E(this, "td");
          this.td = new TextDecoder(e);
        }
        write(e) {
          return this.td.decode(e, { stream: true });
        }
        end(e) {
          return this.td.decode(e);
        }
      };
      a(Cr, "StringDecoder");
      Ar = Cr;
    });
    var _s = T((Jh, Cs) => {
      "use strict";
      h();
      var { Transform: nc } = (Er(), O(Sr)), { StringDecoder: ic } = (Ss(), O(vs)), Ee = /* @__PURE__ */ Symbol(
        "last"
      ), It = /* @__PURE__ */ Symbol("decoder");
      function sc(r, e, t) {
        let n;
        if (this.overflow) {
          if (n = this[It].write(r).split(
            this.matcher
          ), n.length === 1) return t();
          n.shift(), this.overflow = false;
        } else this[Ee] += this[It].write(r), n = this[Ee].split(this.matcher);
        this[Ee] = n.pop();
        for (let i = 0; i < n.length; i++) try {
          As(this, this.mapper(n[i]));
        } catch (s) {
          return t(s);
        }
        if (this.overflow = this[Ee].length > this.maxLength, this.overflow && !this.skipOverflow) {
          t(new Error(
            "maximum buffer reached"
          ));
          return;
        }
        t();
      }
      __name(sc, "sc");
      a(sc, "transform");
      function oc(r) {
        if (this[Ee] += this[It].end(), this[Ee])
          try {
            As(this, this.mapper(this[Ee]));
          } catch (e) {
            return r(e);
          }
        r();
      }
      __name(oc, "oc");
      a(oc, "flush");
      function As(r, e) {
        e !== void 0 && r.push(e);
      }
      __name(As, "As");
      a(As, "push");
      function Es(r) {
        return r;
      }
      __name(Es, "Es");
      a(Es, "noop");
      function ac(r, e, t) {
        switch (r = r || /\r?\n/, e = e || Es, t = t || {}, arguments.length) {
          case 1:
            typeof r == "function" ? (e = r, r = /\r?\n/) : typeof r == "object" && !(r instanceof RegExp) && !r[Symbol.split] && (t = r, r = /\r?\n/);
            break;
          case 2:
            typeof r == "function" ? (t = e, e = r, r = /\r?\n/) : typeof e == "object" && (t = e, e = Es);
        }
        t = Object.assign({}, t), t.autoDestroy = true, t.transform = sc, t.flush = oc, t.readableObjectMode = true;
        let n = new nc(t);
        return n[Ee] = "", n[It] = new ic("utf8"), n.matcher = r, n.mapper = e, n.maxLength = t.maxLength, n.skipOverflow = t.skipOverflow || false, n.overflow = false, n._destroy = function(i, s) {
          this._writableState.errorEmitted = false, s(i);
        }, n;
      }
      __name(ac, "ac");
      a(ac, "split");
      Cs.exports = ac;
    });
    var Ps = T((tp, ge) => {
      "use strict";
      h();
      var Ts = (br(), O(wr)), uc = (Er(), O(Sr)).Stream, cc = _s(), Is = (at(), O(ot)), lc = 5432, Pt = y.platform === "win32", ut = y.stderr, fc = 56, hc = 7, pc = 61440, dc = 32768;
      function yc(r) {
        return (r & pc) == dc;
      }
      __name(yc, "yc");
      a(yc, "isRegFile");
      var qe = ["host", "port", "database", "user", "password"], _r = qe.length, mc = qe[_r - 1];
      function Tr() {
        var r = ut instanceof uc && ut.writable === true;
        if (r) {
          var e = Array.prototype.slice.call(arguments).concat(`
`);
          ut.write(Is.format.apply(Is, e));
        }
      }
      __name(Tr, "Tr");
      a(Tr, "warn");
      Object.defineProperty(ge.exports, "isWin", { get: a(function() {
        return Pt;
      }, "get"), set: a(function(r) {
        Pt = r;
      }, "set") });
      ge.exports.warnTo = function(r) {
        var e = ut;
        return ut = r, e;
      };
      ge.exports.getFileName = function(r) {
        var e = r || y.env, t = e.PGPASSFILE || (Pt ? Ts.join(e.APPDATA || "./", "postgresql", "pgpass.conf") : Ts.join(e.HOME || "./", ".pgpass"));
        return t;
      };
      ge.exports.usePgPass = function(r, e) {
        return Object.prototype.hasOwnProperty.call(y.env, "PGPASSWORD") ? false : Pt ? true : (e = e || "<unkn>", yc(r.mode) ? r.mode & (fc | hc) ? (Tr('WARNING: password file "%s" has group or world access; permissions should be u=rw (0600) or less', e), false) : true : (Tr('WARNING: password file "%s" is not a plain file', e), false));
      };
      var gc = ge.exports.match = function(r, e) {
        return qe.slice(0, -1).reduce(function(t, n, i) {
          return i == 1 && Number(r[n] || lc) === Number(
            e[n]
          ) ? t && true : t && (e[n] === "*" || e[n] === r[n]);
        }, true);
      };
      ge.exports.getPassword = function(r, e, t) {
        var n, i = e.pipe(
          cc()
        );
        function s(c) {
          var l = wc(c);
          l && bc(l) && gc(r, l) && (n = l[mc], i.end());
        }
        __name(s, "s");
        a(s, "onLine");
        var o = a(function() {
          e.destroy(), t(n);
        }, "onEnd"), u = a(function(c) {
          e.destroy(), Tr("WARNING: error on reading file: %s", c), t(
            void 0
          );
        }, "onErr");
        e.on("error", u), i.on("data", s).on("end", o).on("error", u);
      };
      var wc = ge.exports.parseLine = function(r) {
        if (r.length < 11 || r.match(/^\s+#/)) return null;
        for (var e = "", t = "", n = 0, i = 0, s = 0, o = {}, u = false, c = a(
          function(f, m, g) {
            var w = r.substring(m, g);
            Object.hasOwnProperty.call(y.env, "PGPASS_NO_DEESCAPE") || (w = w.replace(/\\([:\\])/g, "$1")), o[qe[f]] = w;
          },
          "addToObj"
        ), l = 0; l < r.length - 1; l += 1) {
          if (e = r.charAt(l + 1), t = r.charAt(
            l
          ), u = n == _r - 1, u) {
            c(n, i);
            break;
          }
          l >= 0 && e == ":" && t !== "\\" && (c(n, i, l + 1), i = l + 2, n += 1);
        }
        return o = Object.keys(o).length === _r ? o : null, o;
      }, bc = ge.exports.isValidEntry = function(r) {
        for (var e = { 0: function(o) {
          return o.length > 0;
        }, 1: function(o) {
          return o === "*" ? true : (o = Number(o), isFinite(o) && o > 0 && o < 9007199254740992 && Math.floor(o) === o);
        }, 2: function(o) {
          return o.length > 0;
        }, 3: function(o) {
          return o.length > 0;
        }, 4: function(o) {
          return o.length > 0;
        } }, t = 0; t < qe.length; t += 1) {
          var n = e[t], i = r[qe[t]] || "", s = n(i);
          if (!s) return false;
        }
        return true;
      };
    });
    var Ls = T((sp, Ir) => {
      "use strict";
      h();
      var ip = (br(), O(wr)), Rs = (vr(), O(xr)), Rt = Ps();
      Ir.exports = function(r, e) {
        var t = Rt.getFileName();
        Rs.stat(t, function(n, i) {
          if (n || !Rt.usePgPass(i, t)) return e(void 0);
          var s = Rs.createReadStream(
            t
          );
          Rt.getPassword(r, s, e);
        });
      };
      Ir.exports.warnTo = Rt.warnTo;
    });
    var Bs = {};
    X(Bs, { default: /* @__PURE__ */ __name(() => xc, "default") });
    var xc;
    var Fs = K(() => {
      "use strict";
      h();
      xc = {};
    });
    var Ms = {};
    X(Ms, { parse: /* @__PURE__ */ __name(() => vc, "parse") });
    function vc(r, e = false) {
      let { protocol: t } = new URL(r), n = "http:" + r.substring(
        t.length
      ), { username: i, password: s, host: o, hostname: u, port: c, pathname: l, search: f, searchParams: m, hash: g } = new URL(
        n
      );
      s = decodeURIComponent(s), i = decodeURIComponent(i), l = decodeURIComponent(l);
      let w = i + ":" + s, S = e ? Object.fromEntries(m.entries()) : f;
      return {
        href: r,
        protocol: t,
        auth: w,
        username: i,
        password: s,
        host: o,
        hostname: u,
        port: c,
        pathname: l,
        search: f,
        query: S,
        hash: g
      };
    }
    __name(vc, "vc");
    var ks = K(() => {
      "use strict";
      h();
      a(vc, "parse");
    });
    var Lr = T((lp, Os) => {
      "use strict";
      h();
      var Sc = (ks(), O(Ms)), Pr = (vr(), O(xr));
      function Rr(r) {
        if (r.charAt(0) === "/") {
          var t = r.split(" ");
          return { host: t[0], database: t[1] };
        }
        var e = Sc.parse(/ |%[^a-f0-9]|%[a-f0-9][^a-f0-9]/i.test(r) ? encodeURI(r).replace(/\%25(\d\d)/g, "%$1") : r, true), t = e.query;
        for (var n in t) Array.isArray(t[n]) && (t[n] = t[n][t[n].length - 1]);
        var i = (e.auth || ":").split(":");
        if (t.user = i[0], t.password = i.splice(1).join(
          ":"
        ), t.port = e.port, e.protocol == "socket:") return t.host = decodeURI(e.pathname), t.database = e.query.db, t.client_encoding = e.query.encoding, t;
        t.host || (t.host = e.hostname);
        var s = e.pathname;
        if (!t.host && s && /^%2f/i.test(s)) {
          var o = s.split("/");
          t.host = decodeURIComponent(o[0]), s = o.splice(1).join("/");
        }
        switch (s && s.charAt(
          0
        ) === "/" && (s = s.slice(1) || null), t.database = s && decodeURI(s), (t.ssl === "true" || t.ssl === "1") && (t.ssl = true), t.ssl === "0" && (t.ssl = false), (t.sslcert || t.sslkey || t.sslrootcert || t.sslmode) && (t.ssl = {}), t.sslcert && (t.ssl.cert = Pr.readFileSync(t.sslcert).toString()), t.sslkey && (t.ssl.key = Pr.readFileSync(t.sslkey).toString()), t.sslrootcert && (t.ssl.ca = Pr.readFileSync(t.sslrootcert).toString()), t.sslmode) {
          case "disable": {
            t.ssl = false;
            break;
          }
          case "prefer":
          case "require":
          case "verify-ca":
          case "verify-full":
            break;
          case "no-verify": {
            t.ssl.rejectUnauthorized = false;
            break;
          }
        }
        return t;
      }
      __name(Rr, "Rr");
      a(Rr, "parse");
      Os.exports = Rr;
      Rr.parse = Rr;
    });
    var Lt = T((pp, Qs) => {
      "use strict";
      h();
      var Ec = (Fs(), O(Bs)), Ds = it(), Us = Lr().parse, H = a(function(r, e, t) {
        return t === void 0 ? t = y.env["PG" + r.toUpperCase()] : t === false || (t = y.env[t]), e[r] || t || Ds[r];
      }, "val"), Ac = a(function() {
        switch (y.env.PGSSLMODE) {
          case "disable":
            return false;
          case "prefer":
          case "require":
          case "verify-ca":
          case "verify-full":
            return true;
          case "no-verify":
            return { rejectUnauthorized: false };
        }
        return Ds.ssl;
      }, "readSSLConfigFromEnvironment"), Ne = a(function(r) {
        return "'" + ("" + r).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
      }, "quoteParamValue"), re = a(function(r, e, t) {
        var n = e[t];
        n != null && r.push(t + "=" + Ne(n));
      }, "add"), Fr = class Fr {
        static {
          __name(this, "Fr");
        }
        constructor(e) {
          e = typeof e == "string" ? Us(e) : e || {}, e.connectionString && (e = Object.assign({}, e, Us(e.connectionString))), this.user = H("user", e), this.database = H("database", e), this.database === void 0 && (this.database = this.user), this.port = parseInt(H("port", e), 10), this.host = H("host", e), Object.defineProperty(this, "password", {
            configurable: true,
            enumerable: false,
            writable: true,
            value: H("password", e)
          }), this.binary = H("binary", e), this.options = H("options", e), this.ssl = typeof e.ssl > "u" ? Ac() : e.ssl, typeof this.ssl == "string" && this.ssl === "true" && (this.ssl = true), this.ssl === "no-verify" && (this.ssl = { rejectUnauthorized: false }), this.ssl && this.ssl.key && Object.defineProperty(this.ssl, "key", { enumerable: false }), this.client_encoding = H("client_encoding", e), this.replication = H("replication", e), this.isDomainSocket = !(this.host || "").indexOf("/"), this.application_name = H("application_name", e, "PGAPPNAME"), this.fallback_application_name = H("fallback_application_name", e, false), this.statement_timeout = H("statement_timeout", e, false), this.lock_timeout = H("lock_timeout", e, false), this.idle_in_transaction_session_timeout = H("idle_in_transaction_session_timeout", e, false), this.query_timeout = H("query_timeout", e, false), e.connectionTimeoutMillis === void 0 ? this.connect_timeout = y.env.PGCONNECT_TIMEOUT || 0 : this.connect_timeout = Math.floor(e.connectionTimeoutMillis / 1e3), e.keepAlive === false ? this.keepalives = 0 : e.keepAlive === true && (this.keepalives = 1), typeof e.keepAliveInitialDelayMillis == "number" && (this.keepalives_idle = Math.floor(e.keepAliveInitialDelayMillis / 1e3));
        }
        getLibpqConnectionString(e) {
          var t = [];
          re(t, this, "user"), re(t, this, "password"), re(t, this, "port"), re(t, this, "application_name"), re(
            t,
            this,
            "fallback_application_name"
          ), re(t, this, "connect_timeout"), re(t, this, "options");
          var n = typeof this.ssl == "object" ? this.ssl : this.ssl ? { sslmode: this.ssl } : {};
          if (re(t, n, "sslmode"), re(t, n, "sslca"), re(t, n, "sslkey"), re(t, n, "sslcert"), re(t, n, "sslrootcert"), this.database && t.push("dbname=" + Ne(this.database)), this.replication && t.push("replication=" + Ne(this.replication)), this.host && t.push("host=" + Ne(this.host)), this.isDomainSocket) return e(null, t.join(" "));
          this.client_encoding && t.push("client_encoding=" + Ne(this.client_encoding)), Ec.lookup(this.host, function(i, s) {
            return i ? e(i, null) : (t.push("hostaddr=" + Ne(s)), e(null, t.join(" ")));
          });
        }
      };
      a(Fr, "ConnectionParameters");
      var Br = Fr;
      Qs.exports = Br;
    });
    var Ws = T((mp, Ns) => {
      "use strict";
      h();
      var Cc = tt(), qs = /^([A-Za-z]+)(?: (\d+))?(?: (\d+))?/, kr = class kr {
        static {
          __name(this, "kr");
        }
        constructor(e, t) {
          this.command = null, this.rowCount = null, this.oid = null, this.rows = [], this.fields = [], this._parsers = void 0, this._types = t, this.RowCtor = null, this.rowAsArray = e === "array", this.rowAsArray && (this.parseRow = this._parseRowAsArray);
        }
        addCommandComplete(e) {
          var t;
          e.text ? t = qs.exec(e.text) : t = qs.exec(e.command), t && (this.command = t[1], t[3] ? (this.oid = parseInt(
            t[2],
            10
          ), this.rowCount = parseInt(t[3], 10)) : t[2] && (this.rowCount = parseInt(t[2], 10)));
        }
        _parseRowAsArray(e) {
          for (var t = new Array(
            e.length
          ), n = 0, i = e.length; n < i; n++) {
            var s = e[n];
            s !== null ? t[n] = this._parsers[n](s) : t[n] = null;
          }
          return t;
        }
        parseRow(e) {
          for (var t = {}, n = 0, i = e.length; n < i; n++) {
            var s = e[n], o = this.fields[n].name;
            s !== null ? t[o] = this._parsers[n](
              s
            ) : t[o] = null;
          }
          return t;
        }
        addRow(e) {
          this.rows.push(e);
        }
        addFields(e) {
          this.fields = e, this.fields.length && (this._parsers = new Array(e.length));
          for (var t = 0; t < e.length; t++) {
            var n = e[t];
            this._types ? this._parsers[t] = this._types.getTypeParser(n.dataTypeID, n.format || "text") : this._parsers[t] = Cc.getTypeParser(n.dataTypeID, n.format || "text");
          }
        }
      };
      a(kr, "Result");
      var Mr = kr;
      Ns.exports = Mr;
    });
    var Gs = T((bp, $s) => {
      "use strict";
      h();
      var { EventEmitter: _c } = Se(), Hs = Ws(), js = st(), Ur = class Ur extends _c {
        static {
          __name(this, "Ur");
        }
        constructor(e, t, n) {
          super(), e = js.normalizeQueryConfig(e, t, n), this.text = e.text, this.values = e.values, this.rows = e.rows, this.types = e.types, this.name = e.name, this.binary = e.binary, this.portal = e.portal || "", this.callback = e.callback, this._rowMode = e.rowMode, y.domain && e.callback && (this.callback = y.domain.bind(e.callback)), this._result = new Hs(this._rowMode, this.types), this._results = this._result, this.isPreparedStatement = false, this._canceledDueToError = false, this._promise = null;
        }
        requiresPreparation() {
          return this.name || this.rows ? true : !this.text || !this.values ? false : this.values.length > 0;
        }
        _checkForMultirow() {
          this._result.command && (Array.isArray(this._results) || (this._results = [this._result]), this._result = new Hs(this._rowMode, this.types), this._results.push(this._result));
        }
        handleRowDescription(e) {
          this._checkForMultirow(), this._result.addFields(e.fields), this._accumulateRows = this.callback || !this.listeners("row").length;
        }
        handleDataRow(e) {
          let t;
          if (!this._canceledDueToError) {
            try {
              t = this._result.parseRow(
                e.fields
              );
            } catch (n) {
              this._canceledDueToError = n;
              return;
            }
            this.emit("row", t, this._result), this._accumulateRows && this._result.addRow(t);
          }
        }
        handleCommandComplete(e, t) {
          this._checkForMultirow(), this._result.addCommandComplete(
            e
          ), this.rows && t.sync();
        }
        handleEmptyQuery(e) {
          this.rows && e.sync();
        }
        handleError(e, t) {
          if (this._canceledDueToError && (e = this._canceledDueToError, this._canceledDueToError = false), this.callback) return this.callback(e);
          this.emit("error", e);
        }
        handleReadyForQuery(e) {
          if (this._canceledDueToError) return this.handleError(
            this._canceledDueToError,
            e
          );
          if (this.callback) try {
            this.callback(null, this._results);
          } catch (t) {
            y.nextTick(() => {
              throw t;
            });
          }
          this.emit(
            "end",
            this._results
          );
        }
        submit(e) {
          if (typeof this.text != "string" && typeof this.name != "string") return new Error(
            "A query must have either text or a name. Supplying neither is unsupported."
          );
          let t = e.parsedStatements[this.name];
          return this.text && t && this.text !== t ? new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`) : this.values && !Array.isArray(this.values) ? new Error("Query values must be an array") : (this.requiresPreparation() ? this.prepare(e) : e.query(this.text), null);
        }
        hasBeenParsed(e) {
          return this.name && e.parsedStatements[this.name];
        }
        handlePortalSuspended(e) {
          this._getRows(e, this.rows);
        }
        _getRows(e, t) {
          e.execute({ portal: this.portal, rows: t }), t ? e.flush() : e.sync();
        }
        prepare(e) {
          this.isPreparedStatement = true, this.hasBeenParsed(e) || e.parse({ text: this.text, name: this.name, types: this.types });
          try {
            e.bind({ portal: this.portal, statement: this.name, values: this.values, binary: this.binary, valueMapper: js.prepareValue });
          } catch (t) {
            this.handleError(t, e);
            return;
          }
          e.describe({ type: "P", name: this.portal || "" }), this._getRows(e, this.rows);
        }
        handleCopyInResponse(e) {
          e.sendCopyFail("No source stream defined");
        }
        handleCopyData(e, t) {
        }
      };
      a(Ur, "Query");
      var Or = Ur;
      $s.exports = Or;
    });
    var pn = T((_) => {
      "use strict";
      h();
      Object.defineProperty(_, "__esModule", { value: true });
      _.NoticeMessage = _.DataRowMessage = _.CommandCompleteMessage = _.ReadyForQueryMessage = _.NotificationResponseMessage = _.BackendKeyDataMessage = _.AuthenticationMD5Password = _.ParameterStatusMessage = _.ParameterDescriptionMessage = _.RowDescriptionMessage = _.Field = _.CopyResponse = _.CopyDataMessage = _.DatabaseError = _.copyDone = _.emptyQuery = _.replicationStart = _.portalSuspended = _.noData = _.closeComplete = _.bindComplete = _.parseComplete = void 0;
      _.parseComplete = { name: "parseComplete", length: 5 };
      _.bindComplete = { name: "bindComplete", length: 5 };
      _.closeComplete = { name: "closeComplete", length: 5 };
      _.noData = { name: "noData", length: 5 };
      _.portalSuspended = { name: "portalSuspended", length: 5 };
      _.replicationStart = { name: "replicationStart", length: 4 };
      _.emptyQuery = { name: "emptyQuery", length: 4 };
      _.copyDone = { name: "copyDone", length: 4 };
      var Jr = class Jr extends Error {
        static {
          __name(this, "Jr");
        }
        constructor(e, t, n) {
          super(e), this.length = t, this.name = n;
        }
      };
      a(Jr, "DatabaseError");
      var Dr = Jr;
      _.DatabaseError = Dr;
      var Xr = class Xr {
        static {
          __name(this, "Xr");
        }
        constructor(e, t) {
          this.length = e, this.chunk = t, this.name = "copyData";
        }
      };
      a(Xr, "CopyDataMessage");
      var Qr = Xr;
      _.CopyDataMessage = Qr;
      var en = class en {
        static {
          __name(this, "en");
        }
        constructor(e, t, n, i) {
          this.length = e, this.name = t, this.binary = n, this.columnTypes = new Array(i);
        }
      };
      a(en, "CopyResponse");
      var qr = en;
      _.CopyResponse = qr;
      var tn = class tn {
        static {
          __name(this, "tn");
        }
        constructor(e, t, n, i, s, o, u) {
          this.name = e, this.tableID = t, this.columnID = n, this.dataTypeID = i, this.dataTypeSize = s, this.dataTypeModifier = o, this.format = u;
        }
      };
      a(tn, "Field");
      var Nr = tn;
      _.Field = Nr;
      var rn = class rn {
        static {
          __name(this, "rn");
        }
        constructor(e, t) {
          this.length = e, this.fieldCount = t, this.name = "rowDescription", this.fields = new Array(this.fieldCount);
        }
      };
      a(rn, "RowDescriptionMessage");
      var Wr = rn;
      _.RowDescriptionMessage = Wr;
      var nn = class nn {
        static {
          __name(this, "nn");
        }
        constructor(e, t) {
          this.length = e, this.parameterCount = t, this.name = "parameterDescription", this.dataTypeIDs = new Array(this.parameterCount);
        }
      };
      a(nn, "ParameterDescriptionMessage");
      var Hr = nn;
      _.ParameterDescriptionMessage = Hr;
      var sn = class sn {
        static {
          __name(this, "sn");
        }
        constructor(e, t, n) {
          this.length = e, this.parameterName = t, this.parameterValue = n, this.name = "parameterStatus";
        }
      };
      a(sn, "ParameterStatusMessage");
      var jr = sn;
      _.ParameterStatusMessage = jr;
      var on = class on {
        static {
          __name(this, "on");
        }
        constructor(e, t) {
          this.length = e, this.salt = t, this.name = "authenticationMD5Password";
        }
      };
      a(on, "AuthenticationMD5Password");
      var $r = on;
      _.AuthenticationMD5Password = $r;
      var an = class an {
        static {
          __name(this, "an");
        }
        constructor(e, t, n) {
          this.length = e, this.processID = t, this.secretKey = n, this.name = "backendKeyData";
        }
      };
      a(an, "BackendKeyDataMessage");
      var Gr = an;
      _.BackendKeyDataMessage = Gr;
      var un = class un {
        static {
          __name(this, "un");
        }
        constructor(e, t, n, i) {
          this.length = e, this.processId = t, this.channel = n, this.payload = i, this.name = "notification";
        }
      };
      a(un, "NotificationResponseMessage");
      var Kr = un;
      _.NotificationResponseMessage = Kr;
      var cn = class cn {
        static {
          __name(this, "cn");
        }
        constructor(e, t) {
          this.length = e, this.status = t, this.name = "readyForQuery";
        }
      };
      a(cn, "ReadyForQueryMessage");
      var Vr = cn;
      _.ReadyForQueryMessage = Vr;
      var ln = class ln {
        static {
          __name(this, "ln");
        }
        constructor(e, t) {
          this.length = e, this.text = t, this.name = "commandComplete";
        }
      };
      a(ln, "CommandCompleteMessage");
      var zr = ln;
      _.CommandCompleteMessage = zr;
      var fn = class fn {
        static {
          __name(this, "fn");
        }
        constructor(e, t) {
          this.length = e, this.fields = t, this.name = "dataRow", this.fieldCount = t.length;
        }
      };
      a(fn, "DataRowMessage");
      var Yr = fn;
      _.DataRowMessage = Yr;
      var hn = class hn {
        static {
          __name(this, "hn");
        }
        constructor(e, t) {
          this.length = e, this.message = t, this.name = "notice";
        }
      };
      a(hn, "NoticeMessage");
      var Zr = hn;
      _.NoticeMessage = Zr;
    });
    var Ks = T((Bt) => {
      "use strict";
      h();
      Object.defineProperty(Bt, "__esModule", { value: true });
      Bt.Writer = void 0;
      var yn = class yn {
        static {
          __name(this, "yn");
        }
        constructor(e = 256) {
          this.size = e, this.offset = 5, this.headerPosition = 0, this.buffer = d.allocUnsafe(e);
        }
        ensure(e) {
          if (this.buffer.length - this.offset < e) {
            let n = this.buffer, i = n.length + (n.length >> 1) + e;
            this.buffer = d.allocUnsafe(i), n.copy(
              this.buffer
            );
          }
        }
        addInt32(e) {
          return this.ensure(4), this.buffer[this.offset++] = e >>> 24 & 255, this.buffer[this.offset++] = e >>> 16 & 255, this.buffer[this.offset++] = e >>> 8 & 255, this.buffer[this.offset++] = e >>> 0 & 255, this;
        }
        addInt16(e) {
          return this.ensure(2), this.buffer[this.offset++] = e >>> 8 & 255, this.buffer[this.offset++] = e >>> 0 & 255, this;
        }
        addCString(e) {
          if (!e) this.ensure(1);
          else {
            let t = d.byteLength(e);
            this.ensure(t + 1), this.buffer.write(e, this.offset, "utf-8"), this.offset += t;
          }
          return this.buffer[this.offset++] = 0, this;
        }
        addString(e = "") {
          let t = d.byteLength(e);
          return this.ensure(t), this.buffer.write(e, this.offset), this.offset += t, this;
        }
        addInt32PrefixedString(e) {
          let t = d.byteLength(e);
          this.ensure(4 + t);
          let n = this.buffer, i = this.offset;
          return n[i++] = t >>> 24 & 255, n[i++] = t >>> 16 & 255, n[i++] = t >>> 8 & 255, n[i++] = t >>> 0 & 255, n.write(e, i, "utf-8"), this.offset = i + t, this;
        }
        add(e) {
          return this.ensure(e.length), e.copy(this.buffer, this.offset), this.offset += e.length, this;
        }
        join(e) {
          if (e) {
            this.buffer[this.headerPosition] = e;
            let t = this.offset - (this.headerPosition + 1);
            this.buffer.writeInt32BE(t, this.headerPosition + 1);
          }
          return this.buffer.slice(e ? 0 : 5, this.offset);
        }
        flush(e) {
          let t = this.join(e);
          return this.offset = 5, this.headerPosition = 0, this.buffer = d.allocUnsafe(this.size), t;
        }
        clear() {
          this.offset = 5, this.headerPosition = 0;
        }
      };
      a(yn, "Writer");
      var dn = yn;
      Bt.Writer = dn;
    });
    var zs = T((Mt) => {
      "use strict";
      h();
      Object.defineProperty(Mt, "__esModule", { value: true });
      Mt.serialize = void 0;
      var mn = Ks(), L = new mn.Writer(), Tc = a((r) => {
        L.addInt16(3).addInt16(0);
        for (let n of Object.keys(r)) L.addCString(
          n
        ).addCString(r[n]);
        L.addCString("client_encoding").addCString("UTF8");
        let e = L.addCString("").flush(), t = e.length + 4;
        return new mn.Writer().addInt32(t).add(e).flush();
      }, "startup"), Ic = a(() => {
        let r = d.allocUnsafe(
          8
        );
        return r.writeInt32BE(8, 0), r.writeInt32BE(80877103, 4), r;
      }, "requestSsl"), Pc = a((r) => L.addCString(r).flush(
        112
      ), "password"), Rc = a(function(r, e) {
        return L.addCString(r).addInt32PrefixedString(e), L.flush(112);
      }, "sendSASLInitialResponseMessage"), Lc = a(function(r) {
        return L.addString(r).flush(112);
      }, "sendSCRAMClientFinalMessage"), Bc = a((r) => L.addCString(r).flush(81), "query"), Vs = [], Fc = a((r) => {
        let e = r.name || "";
        e.length > 63 && (console.error("Warning! Postgres only supports 63 characters for query names."), console.error("You supplied %s (%s)", e, e.length), console.error("This can cause conflicts and silent errors executing queries"));
        let t = r.types || Vs, n = t.length, i = L.addCString(e).addCString(r.text).addInt16(n);
        for (let s = 0; s < n; s++) i.addInt32(t[s]);
        return L.flush(80);
      }, "parse"), We = new mn.Writer(), Mc = a(function(r, e) {
        for (let t = 0; t < r.length; t++) {
          let n = e ? e(r[t], t) : r[t];
          n == null ? (L.addInt16(0), We.addInt32(-1)) : n instanceof d ? (L.addInt16(
            1
          ), We.addInt32(n.length), We.add(n)) : (L.addInt16(0), We.addInt32PrefixedString(n));
        }
      }, "writeValues"), kc = a(
        (r = {}) => {
          let e = r.portal || "", t = r.statement || "", n = r.binary || false, i = r.values || Vs, s = i.length;
          L.addCString(
            e
          ).addCString(t), L.addInt16(s);
          try {
            Mc(i, r.valueMapper);
          } catch (o) {
            throw L.clear(), We.clear(), o;
          }
          return L.addInt16(s), L.add(We.flush()), L.addInt16(1), L.addInt16(n ? 1 : 0), L.flush(66);
        },
        "bind"
      ), Oc = d.from([
        69,
        0,
        0,
        0,
        9,
        0,
        0,
        0,
        0,
        0
      ]), Uc = a((r) => {
        if (!r || !r.portal && !r.rows) return Oc;
        let e = r.portal || "", t = r.rows || 0, n = d.byteLength(
          e
        ), i = 4 + n + 1 + 4, s = d.allocUnsafe(1 + i);
        return s[0] = 69, s.writeInt32BE(i, 1), s.write(e, 5, "utf-8"), s[n + 5] = 0, s.writeUInt32BE(t, s.length - 4), s;
      }, "execute"), Dc = a((r, e) => {
        let t = d.allocUnsafe(16);
        return t.writeInt32BE(
          16,
          0
        ), t.writeInt16BE(1234, 4), t.writeInt16BE(5678, 6), t.writeInt32BE(r, 8), t.writeInt32BE(e, 12), t;
      }, "cancel"), gn = a((r, e) => {
        let n = 4 + d.byteLength(e) + 1, i = d.allocUnsafe(1 + n);
        return i[0] = r, i.writeInt32BE(n, 1), i.write(e, 5, "utf-8"), i[n] = 0, i;
      }, "cstringMessage"), Qc = L.addCString("P").flush(68), qc = L.addCString("S").flush(68), Nc = a((r) => r.name ? gn(68, `${r.type}${r.name || ""}`) : r.type === "P" ? Qc : qc, "describe"), Wc = a((r) => {
        let e = `${r.type}${r.name || ""}`;
        return gn(67, e);
      }, "close"), Hc = a((r) => L.add(r).flush(100), "copyData"), jc = a((r) => gn(
        102,
        r
      ), "copyFail"), Ft = a((r) => d.from([r, 0, 0, 0, 4]), "codeOnlyBuffer"), $c = Ft(72), Gc = Ft(83), Kc = Ft(88), Vc = Ft(99), zc = {
        startup: Tc,
        password: Pc,
        requestSsl: Ic,
        sendSASLInitialResponseMessage: Rc,
        sendSCRAMClientFinalMessage: Lc,
        query: Bc,
        parse: Fc,
        bind: kc,
        execute: Uc,
        describe: Nc,
        close: Wc,
        flush: a(() => $c, "flush"),
        sync: a(() => Gc, "sync"),
        end: a(() => Kc, "end"),
        copyData: Hc,
        copyDone: a(() => Vc, "copyDone"),
        copyFail: jc,
        cancel: Dc
      };
      Mt.serialize = zc;
    });
    var Ys = T((kt) => {
      "use strict";
      h();
      Object.defineProperty(kt, "__esModule", { value: true });
      kt.BufferReader = void 0;
      var bn = class bn {
        static {
          __name(this, "bn");
        }
        constructor(e = 0) {
          this.offset = e, this.buffer = d.allocUnsafe(0), this.encoding = "utf-8";
        }
        setBuffer(e, t) {
          this.offset = e, this.buffer = t;
        }
        int16() {
          let e = this.buffer.readInt16BE(this.offset);
          return this.offset += 2, e;
        }
        byte() {
          let e = this.buffer[this.offset];
          return this.offset++, e;
        }
        int32() {
          let e = this.buffer.readInt32BE(
            this.offset
          );
          return this.offset += 4, e;
        }
        uint32() {
          let e = this.buffer.readUInt32BE(this.offset);
          return this.offset += 4, e;
        }
        string(e) {
          let t = this.buffer.toString(this.encoding, this.offset, this.offset + e);
          return this.offset += e, t;
        }
        cstring() {
          let e = this.offset, t = e;
          for (; this.buffer[t++]; ) ;
          return this.offset = t, this.buffer.toString(this.encoding, e, t - 1);
        }
        bytes(e) {
          let t = this.buffer.slice(this.offset, this.offset + e);
          return this.offset += e, t;
        }
      };
      a(bn, "BufferReader");
      var wn = bn;
      kt.BufferReader = wn;
    });
    var eo = T((Ot) => {
      "use strict";
      h();
      Object.defineProperty(Ot, "__esModule", { value: true });
      Ot.Parser = void 0;
      var F = pn(), Yc = Ys(), vn = 1, Zc = 4, Zs = vn + Zc, Z = -1, xn = d.allocUnsafe(0), En = class En {
        static {
          __name(this, "En");
        }
        constructor(e) {
          if (this.buffer = xn, this.bufferLength = 0, this.bufferOffset = 0, this.reader = new Yc.BufferReader(), e?.mode === "binary") throw new Error(
            "Binary mode not supported yet"
          );
          this.mode = e?.mode || "text";
        }
        parse(e, t) {
          this.mergeBuffer(e);
          let n = this.bufferOffset + this.bufferLength, i = this.bufferOffset;
          for (; i + Zs <= n; ) {
            let s = this.buffer[i], o = this.buffer.readUInt32BE(i + vn), u = vn + o;
            if (u + i <= n) {
              let c = this.handlePacket(i + Zs, s, o, this.buffer);
              t(c), i += u;
            } else break;
          }
          i === n ? (this.buffer = xn, this.bufferLength = 0, this.bufferOffset = 0) : (this.bufferLength = n - i, this.bufferOffset = i);
        }
        mergeBuffer(e) {
          if (this.bufferLength > 0) {
            let t = this.bufferLength + e.byteLength;
            if (t + this.bufferOffset > this.buffer.byteLength) {
              let i;
              if (t <= this.buffer.byteLength && this.bufferOffset >= this.bufferLength) i = this.buffer;
              else {
                let s = this.buffer.byteLength * 2;
                for (; t >= s; ) s *= 2;
                i = d.allocUnsafe(s);
              }
              this.buffer.copy(i, 0, this.bufferOffset, this.bufferOffset + this.bufferLength), this.buffer = i, this.bufferOffset = 0;
            }
            e.copy(
              this.buffer,
              this.bufferOffset + this.bufferLength
            ), this.bufferLength = t;
          } else this.buffer = e, this.bufferOffset = 0, this.bufferLength = e.byteLength;
        }
        handlePacket(e, t, n, i) {
          let { reader: s } = this;
          s.setBuffer(e, i);
          let o;
          switch (t) {
            case 50:
              o = F.bindComplete;
              break;
            case 49:
              o = F.parseComplete;
              break;
            case 51:
              o = F.closeComplete;
              break;
            case 110:
              o = F.noData;
              break;
            case 115:
              o = F.portalSuspended;
              break;
            case 99:
              o = F.copyDone;
              break;
            case 87:
              o = F.replicationStart;
              break;
            case 73:
              o = F.emptyQuery;
              break;
            case 68:
              o = al(s);
              break;
            case 67:
              o = Xc(s);
              break;
            case 90:
              o = Jc(s);
              break;
            case 65:
              o = nl(s);
              break;
            case 82:
              o = ll(s, n);
              break;
            case 83:
              o = ul(s);
              break;
            case 75:
              o = cl(s);
              break;
            case 69:
              o = Js(s, "error");
              break;
            case 78:
              o = Js(s, "notice");
              break;
            case 84:
              o = il(s);
              break;
            case 116:
              o = ol(s);
              break;
            case 71:
              o = tl(
                s
              );
              break;
            case 72:
              o = rl(s);
              break;
            case 100:
              o = el(s, n);
              break;
            default:
              return new F.DatabaseError("received invalid response: " + t.toString(16), n, "error");
          }
          return s.setBuffer(0, xn), o.length = n, o;
        }
      };
      a(En, "Parser");
      var Sn = En;
      Ot.Parser = Sn;
      var Jc = a((r) => {
        let e = r.string(1);
        return new F.ReadyForQueryMessage(Z, e);
      }, "parseReadyForQueryMessage"), Xc = a((r) => {
        let e = r.cstring();
        return new F.CommandCompleteMessage(Z, e);
      }, "parseCommandCompleteMessage"), el = a((r, e) => {
        let t = r.bytes(e - 4);
        return new F.CopyDataMessage(Z, t);
      }, "parseCopyData"), tl = a((r) => Xs(r, "copyInResponse"), "parseCopyInMessage"), rl = a((r) => Xs(r, "copyOutResponse"), "parseCopyOutMessage"), Xs = a((r, e) => {
        let t = r.byte() !== 0, n = r.int16(), i = new F.CopyResponse(Z, e, t, n);
        for (let s = 0; s < n; s++) i.columnTypes[s] = r.int16();
        return i;
      }, "parseCopyMessage"), nl = a((r) => {
        let e = r.int32(), t = r.cstring(), n = r.cstring();
        return new F.NotificationResponseMessage(Z, e, t, n);
      }, "parseNotificationMessage"), il = a((r) => {
        let e = r.int16(), t = new F.RowDescriptionMessage(Z, e);
        for (let n = 0; n < e; n++) t.fields[n] = sl(r);
        return t;
      }, "parseRowDescriptionMessage"), sl = a((r) => {
        let e = r.cstring(), t = r.uint32(), n = r.int16(), i = r.uint32(), s = r.int16(), o = r.int32(), u = r.int16() === 0 ? "text" : "binary";
        return new F.Field(e, t, n, i, s, o, u);
      }, "parseField"), ol = a((r) => {
        let e = r.int16(), t = new F.ParameterDescriptionMessage(Z, e);
        for (let n = 0; n < e; n++) t.dataTypeIDs[n] = r.uint32();
        return t;
      }, "parseParameterDescriptionMessage"), al = a((r) => {
        let e = r.int16(), t = new Array(e);
        for (let n = 0; n < e; n++) {
          let i = r.int32();
          t[n] = i === -1 ? null : r.string(i);
        }
        return new F.DataRowMessage(Z, t);
      }, "parseDataRowMessage"), ul = a((r) => {
        let e = r.cstring(), t = r.cstring();
        return new F.ParameterStatusMessage(Z, e, t);
      }, "parseParameterStatusMessage"), cl = a((r) => {
        let e = r.int32(), t = r.int32();
        return new F.BackendKeyDataMessage(
          Z,
          e,
          t
        );
      }, "parseBackendKeyData"), ll = a((r, e) => {
        let t = r.int32(), n = { name: "authenticationOk", length: e };
        switch (t) {
          case 0:
            break;
          case 3:
            n.length === 8 && (n.name = "authenticationCleartextPassword");
            break;
          case 5:
            if (n.length === 12) {
              n.name = "authenticationMD5Password";
              let i = r.bytes(4);
              return new F.AuthenticationMD5Password(Z, i);
            }
            break;
          case 10:
            {
              n.name = "authenticationSASL", n.mechanisms = [];
              let i;
              do
                i = r.cstring(), i && n.mechanisms.push(i);
              while (i);
            }
            break;
          case 11:
            n.name = "authenticationSASLContinue", n.data = r.string(e - 8);
            break;
          case 12:
            n.name = "authenticationSASLFinal", n.data = r.string(e - 8);
            break;
          default:
            throw new Error("Unknown authenticationOk message type " + t);
        }
        return n;
      }, "parseAuthenticationResponse"), Js = a((r, e) => {
        let t = {}, n = r.string(1);
        for (; n !== "\0"; ) t[n] = r.cstring(), n = r.string(1);
        let i = t.M, s = e === "notice" ? new F.NoticeMessage(Z, i) : new F.DatabaseError(
          i,
          Z,
          e
        );
        return s.severity = t.S, s.code = t.C, s.detail = t.D, s.hint = t.H, s.position = t.P, s.internalPosition = t.p, s.internalQuery = t.q, s.where = t.W, s.schema = t.s, s.table = t.t, s.column = t.c, s.dataType = t.d, s.constraint = t.n, s.file = t.F, s.line = t.L, s.routine = t.R, s;
      }, "parseErrorMessage");
    });
    var An = T((Te) => {
      "use strict";
      h();
      Object.defineProperty(Te, "__esModule", { value: true });
      Te.DatabaseError = Te.serialize = void 0;
      Te.parse = dl;
      var fl = pn();
      Object.defineProperty(Te, "DatabaseError", { enumerable: true, get: a(
        function() {
          return fl.DatabaseError;
        },
        "get"
      ) });
      var hl = zs();
      Object.defineProperty(Te, "serialize", {
        enumerable: true,
        get: a(function() {
          return hl.serialize;
        }, "get")
      });
      var pl = eo();
      function dl(r, e) {
        let t = new pl.Parser();
        return r.on("data", (n) => t.parse(n, e)), new Promise((n) => r.on("end", () => n()));
      }
      __name(dl, "dl");
      a(dl, "parse");
    });
    var to = {};
    X(to, { connect: /* @__PURE__ */ __name(() => yl, "connect") });
    function yl({ socket: r, servername: e }) {
      return r.startTls(e), r;
    }
    __name(yl, "yl");
    var ro = K(
      () => {
        "use strict";
        h();
        a(yl, "connect");
      }
    );
    var Tn = T((Wp, so) => {
      "use strict";
      h();
      var no = (ze(), O(Ii)), ml = Se().EventEmitter, { parse: gl, serialize: D } = An(), io = D.flush(), wl = D.sync(), bl = D.end(), _n = class _n extends ml {
        static {
          __name(this, "_n");
        }
        constructor(e) {
          super(), e = e || {}, this.stream = e.stream || new no.Socket(), this._keepAlive = e.keepAlive, this._keepAliveInitialDelayMillis = e.keepAliveInitialDelayMillis, this.lastBuffer = false, this.parsedStatements = {}, this.ssl = e.ssl || false, this._ending = false, this._emitMessage = false;
          var t = this;
          this.on("newListener", function(n) {
            n === "message" && (t._emitMessage = true);
          });
        }
        connect(e, t) {
          var n = this;
          this._connecting = true, this.stream.setNoDelay(true), this.stream.connect(e, t), this.stream.once("connect", function() {
            n._keepAlive && n.stream.setKeepAlive(true, n._keepAliveInitialDelayMillis), n.emit("connect");
          });
          let i = a(function(s) {
            n._ending && (s.code === "ECONNRESET" || s.code === "EPIPE") || n.emit("error", s);
          }, "reportStreamError");
          if (this.stream.on("error", i), this.stream.on("close", function() {
            n.emit("end");
          }), !this.ssl) return this.attachListeners(
            this.stream
          );
          this.stream.once("data", function(s) {
            var o = s.toString("utf8");
            switch (o) {
              case "S":
                break;
              case "N":
                return n.stream.end(), n.emit("error", new Error("The server does not support SSL connections"));
              default:
                return n.stream.end(), n.emit("error", new Error("There was an error establishing an SSL connection"));
            }
            var u = (ro(), O(to));
            let c = { socket: n.stream };
            n.ssl !== true && (Object.assign(c, n.ssl), "key" in n.ssl && (c.key = n.ssl.key)), no.isIP(t) === 0 && (c.servername = t);
            try {
              n.stream = u.connect(c);
            } catch (l) {
              return n.emit(
                "error",
                l
              );
            }
            n.attachListeners(n.stream), n.stream.on("error", i), n.emit("sslconnect");
          });
        }
        attachListeners(e) {
          e.on(
            "end",
            () => {
              this.emit("end");
            }
          ), gl(e, (t) => {
            var n = t.name === "error" ? "errorMessage" : t.name;
            this._emitMessage && this.emit("message", t), this.emit(n, t);
          });
        }
        requestSsl() {
          this.stream.write(D.requestSsl());
        }
        startup(e) {
          this.stream.write(D.startup(e));
        }
        cancel(e, t) {
          this._send(D.cancel(e, t));
        }
        password(e) {
          this._send(D.password(e));
        }
        sendSASLInitialResponseMessage(e, t) {
          this._send(D.sendSASLInitialResponseMessage(e, t));
        }
        sendSCRAMClientFinalMessage(e) {
          this._send(D.sendSCRAMClientFinalMessage(
            e
          ));
        }
        _send(e) {
          return this.stream.writable ? this.stream.write(e) : false;
        }
        query(e) {
          this._send(D.query(e));
        }
        parse(e) {
          this._send(D.parse(e));
        }
        bind(e) {
          this._send(D.bind(e));
        }
        execute(e) {
          this._send(D.execute(e));
        }
        flush() {
          this.stream.writable && this.stream.write(io);
        }
        sync() {
          this._ending = true, this._send(io), this._send(wl);
        }
        ref() {
          this.stream.ref();
        }
        unref() {
          this.stream.unref();
        }
        end() {
          if (this._ending = true, !this._connecting || !this.stream.writable) {
            this.stream.end();
            return;
          }
          return this.stream.write(bl, () => {
            this.stream.end();
          });
        }
        close(e) {
          this._send(D.close(e));
        }
        describe(e) {
          this._send(D.describe(e));
        }
        sendCopyFromChunk(e) {
          this._send(D.copyData(e));
        }
        endCopyFrom() {
          this._send(D.copyDone());
        }
        sendCopyFail(e) {
          this._send(D.copyFail(e));
        }
      };
      a(_n, "Connection");
      var Cn = _n;
      so.exports = Cn;
    });
    var uo = T((Gp, ao) => {
      "use strict";
      h();
      var xl = Se().EventEmitter, $p = (at(), O(ot)), vl = st(), In = xs(), Sl = Ls(), El = _t(), Al = Lt(), oo = Gs(), Cl = it(), _l = Tn(), Pn = class Pn extends xl {
        static {
          __name(this, "Pn");
        }
        constructor(e) {
          super(), this.connectionParameters = new Al(e), this.user = this.connectionParameters.user, this.database = this.connectionParameters.database, this.port = this.connectionParameters.port, this.host = this.connectionParameters.host, Object.defineProperty(
            this,
            "password",
            { configurable: true, enumerable: false, writable: true, value: this.connectionParameters.password }
          ), this.replication = this.connectionParameters.replication;
          var t = e || {};
          this._Promise = t.Promise || b.Promise, this._types = new El(t.types), this._ending = false, this._connecting = false, this._connected = false, this._connectionError = false, this._queryable = true, this.connection = t.connection || new _l({ stream: t.stream, ssl: this.connectionParameters.ssl, keepAlive: t.keepAlive || false, keepAliveInitialDelayMillis: t.keepAliveInitialDelayMillis || 0, encoding: this.connectionParameters.client_encoding || "utf8" }), this.queryQueue = [], this.binary = t.binary || Cl.binary, this.processID = null, this.secretKey = null, this.ssl = this.connectionParameters.ssl || false, this.ssl && this.ssl.key && Object.defineProperty(this.ssl, "key", { enumerable: false }), this._connectionTimeoutMillis = t.connectionTimeoutMillis || 0;
        }
        _errorAllQueries(e) {
          let t = a((n) => {
            y.nextTick(() => {
              n.handleError(e, this.connection);
            });
          }, "enqueueError");
          this.activeQuery && (t(this.activeQuery), this.activeQuery = null), this.queryQueue.forEach(t), this.queryQueue.length = 0;
        }
        _connect(e) {
          var t = this, n = this.connection;
          if (this._connectionCallback = e, this._connecting || this._connected) {
            let i = new Error("Client has already been connected. You cannot reuse a client.");
            y.nextTick(
              () => {
                e(i);
              }
            );
            return;
          }
          this._connecting = true, this.connectionTimeoutHandle, this._connectionTimeoutMillis > 0 && (this.connectionTimeoutHandle = setTimeout(() => {
            n._ending = true, n.stream.destroy(new Error("timeout expired"));
          }, this._connectionTimeoutMillis)), this.host && this.host.indexOf("/") === 0 ? n.connect(this.host + "/.s.PGSQL." + this.port) : n.connect(this.port, this.host), n.on("connect", function() {
            t.ssl ? n.requestSsl() : n.startup(t.getStartupConf());
          }), n.on("sslconnect", function() {
            n.startup(t.getStartupConf());
          }), this._attachListeners(
            n
          ), n.once("end", () => {
            let i = this._ending ? new Error("Connection terminated") : new Error("Connection terminated unexpectedly");
            clearTimeout(this.connectionTimeoutHandle), this._errorAllQueries(i), this._ending || (this._connecting && !this._connectionError ? this._connectionCallback ? this._connectionCallback(i) : this._handleErrorEvent(i) : this._connectionError || this._handleErrorEvent(i)), y.nextTick(() => {
              this.emit("end");
            });
          });
        }
        connect(e) {
          if (e) {
            this._connect(e);
            return;
          }
          return new this._Promise((t, n) => {
            this._connect((i) => {
              i ? n(i) : t();
            });
          });
        }
        _attachListeners(e) {
          e.on("authenticationCleartextPassword", this._handleAuthCleartextPassword.bind(this)), e.on("authenticationMD5Password", this._handleAuthMD5Password.bind(this)), e.on("authenticationSASL", this._handleAuthSASL.bind(this)), e.on("authenticationSASLContinue", this._handleAuthSASLContinue.bind(this)), e.on("authenticationSASLFinal", this._handleAuthSASLFinal.bind(this)), e.on("backendKeyData", this._handleBackendKeyData.bind(this)), e.on("error", this._handleErrorEvent.bind(this)), e.on("errorMessage", this._handleErrorMessage.bind(this)), e.on("readyForQuery", this._handleReadyForQuery.bind(this)), e.on("notice", this._handleNotice.bind(this)), e.on("rowDescription", this._handleRowDescription.bind(this)), e.on("dataRow", this._handleDataRow.bind(this)), e.on("portalSuspended", this._handlePortalSuspended.bind(
            this
          )), e.on("emptyQuery", this._handleEmptyQuery.bind(this)), e.on("commandComplete", this._handleCommandComplete.bind(this)), e.on("parseComplete", this._handleParseComplete.bind(this)), e.on("copyInResponse", this._handleCopyInResponse.bind(this)), e.on("copyData", this._handleCopyData.bind(this)), e.on("notification", this._handleNotification.bind(this));
        }
        _checkPgPass(e) {
          let t = this.connection;
          typeof this.password == "function" ? this._Promise.resolve().then(() => this.password()).then((n) => {
            if (n !== void 0) {
              if (typeof n != "string") {
                t.emit("error", new TypeError(
                  "Password must be a string"
                ));
                return;
              }
              this.connectionParameters.password = this.password = n;
            } else this.connectionParameters.password = this.password = null;
            e();
          }).catch((n) => {
            t.emit("error", n);
          }) : this.password !== null ? e() : Sl(
            this.connectionParameters,
            (n) => {
              n !== void 0 && (this.connectionParameters.password = this.password = n), e();
            }
          );
        }
        _handleAuthCleartextPassword(e) {
          this._checkPgPass(() => {
            this.connection.password(this.password);
          });
        }
        _handleAuthMD5Password(e) {
          this._checkPgPass(
            () => {
              let t = vl.postgresMd5PasswordHash(this.user, this.password, e.salt);
              this.connection.password(t);
            }
          );
        }
        _handleAuthSASL(e) {
          this._checkPgPass(() => {
            this.saslSession = In.startSession(e.mechanisms), this.connection.sendSASLInitialResponseMessage(
              this.saslSession.mechanism,
              this.saslSession.response
            );
          });
        }
        _handleAuthSASLContinue(e) {
          In.continueSession(
            this.saslSession,
            this.password,
            e.data
          ), this.connection.sendSCRAMClientFinalMessage(this.saslSession.response);
        }
        _handleAuthSASLFinal(e) {
          In.finalizeSession(this.saslSession, e.data), this.saslSession = null;
        }
        _handleBackendKeyData(e) {
          this.processID = e.processID, this.secretKey = e.secretKey;
        }
        _handleReadyForQuery(e) {
          this._connecting && (this._connecting = false, this._connected = true, clearTimeout(this.connectionTimeoutHandle), this._connectionCallback && (this._connectionCallback(null, this), this._connectionCallback = null), this.emit("connect"));
          let { activeQuery: t } = this;
          this.activeQuery = null, this.readyForQuery = true, t && t.handleReadyForQuery(this.connection), this._pulseQueryQueue();
        }
        _handleErrorWhileConnecting(e) {
          if (!this._connectionError) {
            if (this._connectionError = true, clearTimeout(this.connectionTimeoutHandle), this._connectionCallback) return this._connectionCallback(e);
            this.emit("error", e);
          }
        }
        _handleErrorEvent(e) {
          if (this._connecting) return this._handleErrorWhileConnecting(e);
          this._queryable = false, this._errorAllQueries(e), this.emit("error", e);
        }
        _handleErrorMessage(e) {
          if (this._connecting) return this._handleErrorWhileConnecting(e);
          let t = this.activeQuery;
          if (!t) {
            this._handleErrorEvent(e);
            return;
          }
          this.activeQuery = null, t.handleError(
            e,
            this.connection
          );
        }
        _handleRowDescription(e) {
          this.activeQuery.handleRowDescription(e);
        }
        _handleDataRow(e) {
          this.activeQuery.handleDataRow(e);
        }
        _handlePortalSuspended(e) {
          this.activeQuery.handlePortalSuspended(this.connection);
        }
        _handleEmptyQuery(e) {
          this.activeQuery.handleEmptyQuery(this.connection);
        }
        _handleCommandComplete(e) {
          this.activeQuery.handleCommandComplete(e, this.connection);
        }
        _handleParseComplete(e) {
          this.activeQuery.name && (this.connection.parsedStatements[this.activeQuery.name] = this.activeQuery.text);
        }
        _handleCopyInResponse(e) {
          this.activeQuery.handleCopyInResponse(this.connection);
        }
        _handleCopyData(e) {
          this.activeQuery.handleCopyData(
            e,
            this.connection
          );
        }
        _handleNotification(e) {
          this.emit("notification", e);
        }
        _handleNotice(e) {
          this.emit("notice", e);
        }
        getStartupConf() {
          var e = this.connectionParameters, t = { user: e.user, database: e.database }, n = e.application_name || e.fallback_application_name;
          return n && (t.application_name = n), e.replication && (t.replication = "" + e.replication), e.statement_timeout && (t.statement_timeout = String(parseInt(e.statement_timeout, 10))), e.lock_timeout && (t.lock_timeout = String(parseInt(e.lock_timeout, 10))), e.idle_in_transaction_session_timeout && (t.idle_in_transaction_session_timeout = String(parseInt(e.idle_in_transaction_session_timeout, 10))), e.options && (t.options = e.options), t;
        }
        cancel(e, t) {
          if (e.activeQuery === t) {
            var n = this.connection;
            this.host && this.host.indexOf("/") === 0 ? n.connect(this.host + "/.s.PGSQL." + this.port) : n.connect(this.port, this.host), n.on("connect", function() {
              n.cancel(
                e.processID,
                e.secretKey
              );
            });
          } else e.queryQueue.indexOf(t) !== -1 && e.queryQueue.splice(e.queryQueue.indexOf(t), 1);
        }
        setTypeParser(e, t, n) {
          return this._types.setTypeParser(e, t, n);
        }
        getTypeParser(e, t) {
          return this._types.getTypeParser(e, t);
        }
        escapeIdentifier(e) {
          return '"' + e.replace(/"/g, '""') + '"';
        }
        escapeLiteral(e) {
          for (var t = false, n = "'", i = 0; i < e.length; i++) {
            var s = e[i];
            s === "'" ? n += s + s : s === "\\" ? (n += s + s, t = true) : n += s;
          }
          return n += "'", t === true && (n = " E" + n), n;
        }
        _pulseQueryQueue() {
          if (this.readyForQuery === true) if (this.activeQuery = this.queryQueue.shift(), this.activeQuery) {
            this.readyForQuery = false, this.hasExecuted = true;
            let e = this.activeQuery.submit(this.connection);
            e && y.nextTick(() => {
              this.activeQuery.handleError(e, this.connection), this.readyForQuery = true, this._pulseQueryQueue();
            });
          } else this.hasExecuted && (this.activeQuery = null, this.emit("drain"));
        }
        query(e, t, n) {
          var i, s, o, u, c;
          if (e == null) throw new TypeError(
            "Client was passed a null or undefined query"
          );
          return typeof e.submit == "function" ? (o = e.query_timeout || this.connectionParameters.query_timeout, s = i = e, typeof t == "function" && (i.callback = i.callback || t)) : (o = this.connectionParameters.query_timeout, i = new oo(e, t, n), i.callback || (s = new this._Promise((l, f) => {
            i.callback = (m, g) => m ? f(m) : l(g);
          }))), o && (c = i.callback, u = setTimeout(() => {
            var l = new Error("Query read timeout");
            y.nextTick(
              () => {
                i.handleError(l, this.connection);
              }
            ), c(l), i.callback = () => {
            };
            var f = this.queryQueue.indexOf(i);
            f > -1 && this.queryQueue.splice(f, 1), this._pulseQueryQueue();
          }, o), i.callback = (l, f) => {
            clearTimeout(u), c(l, f);
          }), this.binary && !i.binary && (i.binary = true), i._result && !i._result._types && (i._result._types = this._types), this._queryable ? this._ending ? (y.nextTick(() => {
            i.handleError(new Error("Client was closed and is not queryable"), this.connection);
          }), s) : (this.queryQueue.push(i), this._pulseQueryQueue(), s) : (y.nextTick(() => {
            i.handleError(new Error("Client has encountered a connection error and is not queryable"), this.connection);
          }), s);
        }
        ref() {
          this.connection.ref();
        }
        unref() {
          this.connection.unref();
        }
        end(e) {
          if (this._ending = true, !this.connection._connecting) if (e) e();
          else return this._Promise.resolve();
          if (this.activeQuery || !this._queryable ? this.connection.stream.destroy() : this.connection.end(), e) this.connection.once("end", e);
          else return new this._Promise((t) => {
            this.connection.once("end", t);
          });
        }
      };
      a(Pn, "Client");
      var Ut = Pn;
      Ut.Query = oo;
      ao.exports = Ut;
    });
    var ho = T((zp, fo) => {
      "use strict";
      h();
      var Tl = Se().EventEmitter, co = a(function() {
      }, "NOOP"), lo = a((r, e) => {
        let t = r.findIndex(e);
        return t === -1 ? void 0 : r.splice(t, 1)[0];
      }, "removeWhere"), Bn = class Bn {
        static {
          __name(this, "Bn");
        }
        constructor(e, t, n) {
          this.client = e, this.idleListener = t, this.timeoutId = n;
        }
      };
      a(Bn, "IdleItem");
      var Rn = Bn, Fn = class Fn {
        static {
          __name(this, "Fn");
        }
        constructor(e) {
          this.callback = e;
        }
      };
      a(Fn, "PendingItem");
      var He = Fn;
      function Il() {
        throw new Error("Release called on client which has already been released to the pool.");
      }
      __name(Il, "Il");
      a(Il, "throwOnDoubleRelease");
      function Dt(r, e) {
        if (e)
          return { callback: e, result: void 0 };
        let t, n, i = a(function(o, u) {
          o ? t(o) : n(u);
        }, "cb"), s = new r(function(o, u) {
          n = o, t = u;
        }).catch((o) => {
          throw Error.captureStackTrace(o), o;
        });
        return { callback: i, result: s };
      }
      __name(Dt, "Dt");
      a(Dt, "promisify");
      function Pl(r, e) {
        return a(/* @__PURE__ */ __name(function t(n) {
          n.client = e, e.removeListener("error", t), e.on("error", () => {
            r.log(
              "additional client error after disconnection due to error",
              n
            );
          }), r._remove(e), r.emit("error", n, e);
        }, "t"), "idleListener");
      }
      __name(Pl, "Pl");
      a(Pl, "makeIdleListener");
      var Mn = class Mn extends Tl {
        static {
          __name(this, "Mn");
        }
        constructor(e, t) {
          super(), this.options = Object.assign({}, e), e != null && "password" in e && Object.defineProperty(this.options, "password", {
            configurable: true,
            enumerable: false,
            writable: true,
            value: e.password
          }), e != null && e.ssl && e.ssl.key && Object.defineProperty(this.options.ssl, "key", { enumerable: false }), this.options.max = this.options.max || this.options.poolSize || 10, this.options.min = this.options.min || 0, this.options.maxUses = this.options.maxUses || 1 / 0, this.options.allowExitOnIdle = this.options.allowExitOnIdle || false, this.options.maxLifetimeSeconds = this.options.maxLifetimeSeconds || 0, this.log = this.options.log || function() {
          }, this.Client = this.options.Client || t || ct().Client, this.Promise = this.options.Promise || b.Promise, typeof this.options.idleTimeoutMillis > "u" && (this.options.idleTimeoutMillis = 1e4), this._clients = [], this._idle = [], this._expired = /* @__PURE__ */ new WeakSet(), this._pendingQueue = [], this._endCallback = void 0, this.ending = false, this.ended = false;
        }
        _isFull() {
          return this._clients.length >= this.options.max;
        }
        _isAboveMin() {
          return this._clients.length > this.options.min;
        }
        _pulseQueue() {
          if (this.log("pulse queue"), this.ended) {
            this.log("pulse queue ended");
            return;
          }
          if (this.ending) {
            this.log("pulse queue on ending"), this._idle.length && this._idle.slice().map((t) => {
              this._remove(t.client);
            }), this._clients.length || (this.ended = true, this._endCallback());
            return;
          }
          if (!this._pendingQueue.length) {
            this.log("no queued requests");
            return;
          }
          if (!this._idle.length && this._isFull()) return;
          let e = this._pendingQueue.shift();
          if (this._idle.length) {
            let t = this._idle.pop();
            clearTimeout(
              t.timeoutId
            );
            let n = t.client;
            n.ref && n.ref();
            let i = t.idleListener;
            return this._acquireClient(n, e, i, false);
          }
          if (!this._isFull()) return this.newClient(e);
          throw new Error("unexpected condition");
        }
        _remove(e) {
          let t = lo(
            this._idle,
            (n) => n.client === e
          );
          t !== void 0 && clearTimeout(t.timeoutId), this._clients = this._clients.filter(
            (n) => n !== e
          ), e.end(), this.emit("remove", e);
        }
        connect(e) {
          if (this.ending) {
            let i = new Error("Cannot use a pool after calling end on the pool");
            return e ? e(i) : this.Promise.reject(i);
          }
          let t = Dt(this.Promise, e), n = t.result;
          if (this._isFull() || this._idle.length) {
            if (this._idle.length && y.nextTick(() => this._pulseQueue()), !this.options.connectionTimeoutMillis) return this._pendingQueue.push(new He(t.callback)), n;
            let i = a((u, c, l) => {
              clearTimeout(o), t.callback(u, c, l);
            }, "queueCallback"), s = new He(i), o = setTimeout(() => {
              lo(
                this._pendingQueue,
                (u) => u.callback === i
              ), s.timedOut = true, t.callback(new Error("timeout exceeded when trying to connect"));
            }, this.options.connectionTimeoutMillis);
            return o.unref && o.unref(), this._pendingQueue.push(s), n;
          }
          return this.newClient(new He(t.callback)), n;
        }
        newClient(e) {
          let t = new this.Client(this.options);
          this._clients.push(
            t
          );
          let n = Pl(this, t);
          this.log("checking client timeout");
          let i, s = false;
          this.options.connectionTimeoutMillis && (i = setTimeout(() => {
            this.log("ending client due to timeout"), s = true, t.connection ? t.connection.stream.destroy() : t.end();
          }, this.options.connectionTimeoutMillis)), this.log("connecting new client"), t.connect((o) => {
            if (i && clearTimeout(i), t.on("error", n), o) this.log("client failed to connect", o), this._clients = this._clients.filter((u) => u !== t), s && (o = new Error("Connection terminated due to connection timeout", { cause: o })), this._pulseQueue(), e.timedOut || e.callback(o, void 0, co);
            else {
              if (this.log("new client connected"), this.options.maxLifetimeSeconds !== 0) {
                let u = setTimeout(() => {
                  this.log("ending client due to expired lifetime"), this._expired.add(t), this._idle.findIndex((l) => l.client === t) !== -1 && this._acquireClient(
                    t,
                    new He((l, f, m) => m()),
                    n,
                    false
                  );
                }, this.options.maxLifetimeSeconds * 1e3);
                u.unref(), t.once("end", () => clearTimeout(u));
              }
              return this._acquireClient(t, e, n, true);
            }
          });
        }
        _acquireClient(e, t, n, i) {
          i && this.emit("connect", e), this.emit("acquire", e), e.release = this._releaseOnce(e, n), e.removeListener("error", n), t.timedOut ? i && this.options.verify ? this.options.verify(e, e.release) : e.release() : i && this.options.verify ? this.options.verify(e, (s) => {
            if (s) return e.release(s), t.callback(s, void 0, co);
            t.callback(void 0, e, e.release);
          }) : t.callback(void 0, e, e.release);
        }
        _releaseOnce(e, t) {
          let n = false;
          return (i) => {
            n && Il(), n = true, this._release(e, t, i);
          };
        }
        _release(e, t, n) {
          if (e.on("error", t), e._poolUseCount = (e._poolUseCount || 0) + 1, this.emit("release", n, e), n || this.ending || !e._queryable || e._ending || e._poolUseCount >= this.options.maxUses) {
            e._poolUseCount >= this.options.maxUses && this.log("remove expended client"), this._remove(e), this._pulseQueue();
            return;
          }
          if (this._expired.has(e)) {
            this.log("remove expired client"), this._expired.delete(e), this._remove(e), this._pulseQueue();
            return;
          }
          let s;
          this.options.idleTimeoutMillis && this._isAboveMin() && (s = setTimeout(() => {
            this.log("remove idle client"), this._remove(e);
          }, this.options.idleTimeoutMillis), this.options.allowExitOnIdle && s.unref()), this.options.allowExitOnIdle && e.unref(), this._idle.push(new Rn(
            e,
            t,
            s
          )), this._pulseQueue();
        }
        query(e, t, n) {
          if (typeof e == "function") {
            let s = Dt(this.Promise, e);
            return x(function() {
              return s.callback(new Error("Passing a function as the first parameter to pool.query is not supported"));
            }), s.result;
          }
          typeof t == "function" && (n = t, t = void 0);
          let i = Dt(this.Promise, n);
          return n = i.callback, this.connect((s, o) => {
            if (s) return n(s);
            let u = false, c = a((l) => {
              u || (u = true, o.release(l), n(l));
            }, "onError");
            o.once("error", c), this.log("dispatching query");
            try {
              o.query(e, t, (l, f) => {
                if (this.log("query dispatched"), o.removeListener(
                  "error",
                  c
                ), !u) return u = true, o.release(l), l ? n(l) : n(void 0, f);
              });
            } catch (l) {
              return o.release(l), n(l);
            }
          }), i.result;
        }
        end(e) {
          if (this.log("ending"), this.ending) {
            let n = new Error("Called end on pool more than once");
            return e ? e(n) : this.Promise.reject(n);
          }
          this.ending = true;
          let t = Dt(this.Promise, e);
          return this._endCallback = t.callback, this._pulseQueue(), t.result;
        }
        get waitingCount() {
          return this._pendingQueue.length;
        }
        get idleCount() {
          return this._idle.length;
        }
        get expiredCount() {
          return this._clients.reduce((e, t) => e + (this._expired.has(t) ? 1 : 0), 0);
        }
        get totalCount() {
          return this._clients.length;
        }
      };
      a(Mn, "Pool");
      var Ln = Mn;
      fo.exports = Ln;
    });
    var po = {};
    X(po, { default: /* @__PURE__ */ __name(() => Rl, "default") });
    var Rl;
    var yo = K(() => {
      "use strict";
      h();
      Rl = {};
    });
    var mo = T((Xp, Ll) => {
      Ll.exports = { name: "pg", version: "8.8.0", description: "PostgreSQL client - pure javascript & libpq with the same API", keywords: [
        "database",
        "libpq",
        "pg",
        "postgre",
        "postgres",
        "postgresql",
        "rdbms"
      ], homepage: "https://github.com/brianc/node-postgres", repository: { type: "git", url: "git://github.com/brianc/node-postgres.git", directory: "packages/pg" }, author: "Brian Carlson <brian.m.carlson@gmail.com>", main: "./lib", dependencies: { "buffer-writer": "2.0.0", "packet-reader": "1.0.0", "pg-connection-string": "^2.5.0", "pg-pool": "^3.5.2", "pg-protocol": "^1.5.0", "pg-types": "^2.1.0", pgpass: "1.x" }, devDependencies: {
        async: "2.6.4",
        bluebird: "3.5.2",
        co: "4.6.0",
        "pg-copy-streams": "0.3.0"
      }, peerDependencies: { "pg-native": ">=3.0.1" }, peerDependenciesMeta: { "pg-native": { optional: true } }, scripts: { test: "make test-all" }, files: ["lib", "SPONSORS.md"], license: "MIT", engines: { node: ">= 8.0.0" }, gitHead: "c99fb2c127ddf8d712500db2c7b9a5491a178655" };
    });
    var bo = T((ed, wo) => {
      "use strict";
      h();
      var go = Se().EventEmitter, Bl = (at(), O(ot)), kn = st(), je = wo.exports = function(r, e, t) {
        go.call(this), r = kn.normalizeQueryConfig(r, e, t), this.text = r.text, this.values = r.values, this.name = r.name, this.callback = r.callback, this.state = "new", this._arrayMode = r.rowMode === "array", this._emitRowEvents = false, this.on("newListener", function(n) {
          n === "row" && (this._emitRowEvents = true);
        }.bind(this));
      };
      Bl.inherits(je, go);
      var Fl = { sqlState: "code", statementPosition: "position", messagePrimary: "message", context: "where", schemaName: "schema", tableName: "table", columnName: "column", dataTypeName: "dataType", constraintName: "constraint", sourceFile: "file", sourceLine: "line", sourceFunction: "routine" };
      je.prototype.handleError = function(r) {
        var e = this.native.pq.resultErrorFields();
        if (e) for (var t in e) {
          var n = Fl[t] || t;
          r[n] = e[t];
        }
        this.callback ? this.callback(r) : this.emit("error", r), this.state = "error";
      };
      je.prototype.then = function(r, e) {
        return this._getPromise().then(
          r,
          e
        );
      };
      je.prototype.catch = function(r) {
        return this._getPromise().catch(r);
      };
      je.prototype._getPromise = function() {
        return this._promise ? this._promise : (this._promise = new Promise(function(r, e) {
          this._once("end", r), this._once("error", e);
        }.bind(this)), this._promise);
      };
      je.prototype.submit = function(r) {
        this.state = "running";
        var e = this;
        this.native = r.native, r.native.arrayMode = this._arrayMode;
        var t = a(function(s, o, u) {
          if (r.native.arrayMode = false, x(function() {
            e.emit("_done");
          }), s) return e.handleError(s);
          e._emitRowEvents && (u.length > 1 ? o.forEach(
            (c, l) => {
              c.forEach((f) => {
                e.emit("row", f, u[l]);
              });
            }
          ) : o.forEach(function(c) {
            e.emit("row", c, u);
          })), e.state = "end", e.emit("end", u), e.callback && e.callback(null, u);
        }, "after");
        if (y.domain && (t = y.domain.bind(t)), this.name) {
          this.name.length > 63 && (console.error("Warning! Postgres only supports 63 characters for query names."), console.error("You supplied %s (%s)", this.name, this.name.length), console.error("This can cause conflicts and silent errors executing queries"));
          var n = (this.values || []).map(kn.prepareValue);
          if (r.namedQueries[this.name]) {
            if (this.text && r.namedQueries[this.name] !== this.text) {
              let s = new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`);
              return t(s);
            }
            return r.native.execute(this.name, n, t);
          }
          return r.native.prepare(this.name, this.text, n.length, function(s) {
            return s ? t(s) : (r.namedQueries[e.name] = e.text, e.native.execute(e.name, n, t));
          });
        } else if (this.values) {
          if (!Array.isArray(
            this.values
          )) {
            let s = new Error("Query values must be an array");
            return t(s);
          }
          var i = this.values.map(kn.prepareValue);
          r.native.query(this.text, i, t);
        } else r.native.query(this.text, t);
      };
    });
    var Eo = T((id, So) => {
      "use strict";
      h();
      var Ml = (yo(), O(po)), kl = _t(), nd = mo(), xo = Se().EventEmitter, Ol = (at(), O(ot)), Ul = Lt(), vo = bo(), Y = So.exports = function(r) {
        xo.call(this), r = r || {}, this._Promise = r.Promise || b.Promise, this._types = new kl(r.types), this.native = new Ml({ types: this._types }), this._queryQueue = [], this._ending = false, this._connecting = false, this._connected = false, this._queryable = true;
        var e = this.connectionParameters = new Ul(r);
        this.user = e.user, Object.defineProperty(this, "password", { configurable: true, enumerable: false, writable: true, value: e.password }), this.database = e.database, this.host = e.host, this.port = e.port, this.namedQueries = {};
      };
      Y.Query = vo;
      Ol.inherits(Y, xo);
      Y.prototype._errorAllQueries = function(r) {
        let e = a((t) => {
          y.nextTick(() => {
            t.native = this.native, t.handleError(r);
          });
        }, "enqueueError");
        this._hasActiveQuery() && (e(this._activeQuery), this._activeQuery = null), this._queryQueue.forEach(e), this._queryQueue.length = 0;
      };
      Y.prototype._connect = function(r) {
        var e = this;
        if (this._connecting) {
          y.nextTick(() => r(new Error("Client has already been connected. You cannot reuse a client.")));
          return;
        }
        this._connecting = true, this.connectionParameters.getLibpqConnectionString(function(t, n) {
          if (t) return r(t);
          e.native.connect(n, function(i) {
            if (i) return e.native.end(), r(i);
            e._connected = true, e.native.on("error", function(s) {
              e._queryable = false, e._errorAllQueries(s), e.emit("error", s);
            }), e.native.on("notification", function(s) {
              e.emit("notification", { channel: s.relname, payload: s.extra });
            }), e.emit("connect"), e._pulseQueryQueue(true), r();
          });
        });
      };
      Y.prototype.connect = function(r) {
        if (r) {
          this._connect(r);
          return;
        }
        return new this._Promise((e, t) => {
          this._connect((n) => {
            n ? t(n) : e();
          });
        });
      };
      Y.prototype.query = function(r, e, t) {
        var n, i, s, o, u;
        if (r == null) throw new TypeError("Client was passed a null or undefined query");
        if (typeof r.submit == "function") s = r.query_timeout || this.connectionParameters.query_timeout, i = n = r, typeof e == "function" && (r.callback = e);
        else if (s = this.connectionParameters.query_timeout, n = new vo(r, e, t), !n.callback) {
          let c, l;
          i = new this._Promise((f, m) => {
            c = f, l = m;
          }), n.callback = (f, m) => f ? l(f) : c(m);
        }
        return s && (u = n.callback, o = setTimeout(() => {
          var c = new Error(
            "Query read timeout"
          );
          y.nextTick(() => {
            n.handleError(c, this.connection);
          }), u(c), n.callback = () => {
          };
          var l = this._queryQueue.indexOf(n);
          l > -1 && this._queryQueue.splice(l, 1), this._pulseQueryQueue();
        }, s), n.callback = (c, l) => {
          clearTimeout(o), u(c, l);
        }), this._queryable ? this._ending ? (n.native = this.native, y.nextTick(() => {
          n.handleError(
            new Error("Client was closed and is not queryable")
          );
        }), i) : (this._queryQueue.push(n), this._pulseQueryQueue(), i) : (n.native = this.native, y.nextTick(() => {
          n.handleError(new Error("Client has encountered a connection error and is not queryable"));
        }), i);
      };
      Y.prototype.end = function(r) {
        var e = this;
        this._ending = true, this._connected || this.once("connect", this.end.bind(this, r));
        var t;
        return r || (t = new this._Promise(function(n, i) {
          r = a((s) => s ? i(s) : n(), "cb");
        })), this.native.end(function() {
          e._errorAllQueries(new Error("Connection terminated")), y.nextTick(() => {
            e.emit("end"), r && r();
          });
        }), t;
      };
      Y.prototype._hasActiveQuery = function() {
        return this._activeQuery && this._activeQuery.state !== "error" && this._activeQuery.state !== "end";
      };
      Y.prototype._pulseQueryQueue = function(r) {
        if (this._connected && !this._hasActiveQuery()) {
          var e = this._queryQueue.shift();
          if (!e) {
            r || this.emit("drain");
            return;
          }
          this._activeQuery = e, e.submit(this);
          var t = this;
          e.once("_done", function() {
            t._pulseQueryQueue();
          });
        }
      };
      Y.prototype.cancel = function(r) {
        this._activeQuery === r ? this.native.cancel(function() {
        }) : this._queryQueue.indexOf(r) !== -1 && this._queryQueue.splice(this._queryQueue.indexOf(r), 1);
      };
      Y.prototype.ref = function() {
      };
      Y.prototype.unref = function() {
      };
      Y.prototype.setTypeParser = function(r, e, t) {
        return this._types.setTypeParser(
          r,
          e,
          t
        );
      };
      Y.prototype.getTypeParser = function(r, e) {
        return this._types.getTypeParser(r, e);
      };
    });
    var On = T((ad, Ao) => {
      "use strict";
      h();
      Ao.exports = Eo();
    });
    var ct = T((cd, lt) => {
      "use strict";
      h();
      var Dl = uo(), Ql = it(), ql = Tn(), Nl = ho(), { DatabaseError: Wl } = An(), Hl = a(
        (r) => {
          var e;
          return e = class extends Nl {
            static {
              __name(this, "e");
            }
            constructor(n) {
              super(n, r);
            }
          }, a(e, "BoundPool"), e;
        },
        "poolFactory"
      ), Un = a(
        function(r) {
          this.defaults = Ql, this.Client = r, this.Query = this.Client.Query, this.Pool = Hl(this.Client), this._pools = [], this.Connection = ql, this.types = tt(), this.DatabaseError = Wl;
        },
        "PG"
      );
      typeof y.env.NODE_PG_FORCE_NATIVE < "u" ? lt.exports = new Un(On()) : (lt.exports = new Un(Dl), Object.defineProperty(lt.exports, "native", {
        configurable: true,
        enumerable: false,
        get() {
          var r = null;
          try {
            r = new Un(On());
          } catch (e) {
            if (e.code !== "MODULE_NOT_FOUND") throw e;
          }
          return Object.defineProperty(lt.exports, "native", { value: r }), r;
        }
      }));
    });
    var Vl = {};
    X(Vl, {
      Client: /* @__PURE__ */ __name(() => $e, "Client"),
      DatabaseError: /* @__PURE__ */ __name(() => pe.DatabaseError, "DatabaseError"),
      NeonDbError: /* @__PURE__ */ __name(() => q, "NeonDbError"),
      NeonQueryPromise: /* @__PURE__ */ __name(() => me, "NeonQueryPromise"),
      Pool: /* @__PURE__ */ __name(() => Qt, "Pool"),
      SqlTemplate: /* @__PURE__ */ __name(() => Me, "SqlTemplate"),
      UnsafeRawSql: /* @__PURE__ */ __name(() => ke, "UnsafeRawSql"),
      _bundleExt: /* @__PURE__ */ __name(() => Kl, "_bundleExt"),
      defaults: /* @__PURE__ */ __name(() => pe.defaults, "defaults"),
      errorFields: /* @__PURE__ */ __name(() => er, "errorFields"),
      escapeIdentifier: /* @__PURE__ */ __name(() => pe.escapeIdentifier, "escapeIdentifier"),
      escapeLiteral: /* @__PURE__ */ __name(() => pe.escapeLiteral, "escapeLiteral"),
      neon: /* @__PURE__ */ __name(() => mr, "neon"),
      neonConfig: /* @__PURE__ */ __name(() => he, "neonConfig"),
      parseIntoClientConfig: /* @__PURE__ */ __name(() => Po, "parseIntoClientConfig"),
      types: /* @__PURE__ */ __name(() => pe.types, "types"),
      warnIfBrowser: /* @__PURE__ */ __name(() => Ve, "warnIfBrowser")
    });
    module.exports = O(Vl);
    h();
    h();
    h();
    var ya = Object.defineProperty;
    var ma = Object.defineProperties;
    var ga = Object.getOwnPropertyDescriptors;
    var ui = Object.getOwnPropertySymbols;
    var wa = Object.prototype.hasOwnProperty;
    var ba = Object.prototype.propertyIsEnumerable;
    var ci = a(
      (r, e, t) => e in r ? ya(r, e, { enumerable: true, configurable: true, writable: true, value: t }) : r[e] = t,
      "__defNormalProp"
    );
    var xa = a((r, e) => {
      for (var t in e || (e = {})) wa.call(e, t) && ci(r, t, e[t]);
      if (ui) for (var t of ui(e)) ba.call(e, t) && ci(r, t, e[t]);
      return r;
    }, "__spreadValues");
    var va = a((r, e) => ma(r, ga(e)), "__spreadProps");
    var Sa = 1008e3;
    var li = new Uint8Array(
      new Uint16Array([258]).buffer
    )[0] === 2;
    var Ea = new TextDecoder();
    var Zt = new TextEncoder();
    var dt = Zt.encode("0123456789abcdef");
    var yt = Zt.encode("0123456789ABCDEF");
    var Aa = Zt.encode("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
    var fi = Aa.slice();
    fi[62] = 45;
    fi[63] = 95;
    var Ke;
    var mt;
    function Ca(r, { alphabet: e, scratchArr: t } = {}) {
      if (!Ke) if (Ke = new Uint16Array(256), mt = new Uint16Array(256), li) for (let S = 0; S < 256; S++) Ke[S] = dt[S & 15] << 8 | dt[S >>> 4], mt[S] = yt[S & 15] << 8 | yt[S >>> 4];
      else for (let S = 0; S < 256; S++) Ke[S] = dt[S & 15] | dt[S >>> 4] << 8, mt[S] = yt[S & 15] | yt[S >>> 4] << 8;
      r.byteOffset % 4 !== 0 && (r = new Uint8Array(r));
      let n = r.length, i = n >>> 1, s = n >>> 2, o = t || new Uint16Array(n), u = new Uint32Array(
        r.buffer,
        r.byteOffset,
        s
      ), c = new Uint32Array(o.buffer, o.byteOffset, i), l = e === "upper" ? mt : Ke, f = 0, m = 0, g;
      if (li)
        for (; f < s; ) g = u[f++], c[m++] = l[g >>> 8 & 255] << 16 | l[g & 255], c[m++] = l[g >>> 24] << 16 | l[g >>> 16 & 255];
      else for (; f < s; )
        g = u[f++], c[m++] = l[g >>> 24] << 16 | l[g >>> 16 & 255], c[m++] = l[g >>> 8 & 255] << 16 | l[g & 255];
      for (f <<= 2; f < n; ) o[f] = l[r[f++]];
      return Ea.decode(o.subarray(0, n));
    }
    __name(Ca, "Ca");
    a(Ca, "_toHex");
    function _a(r, e = {}) {
      let t = "", n = r.length, i = Sa >>> 1, s = Math.ceil(n / i), o = new Uint16Array(s > 1 ? i : n), u = va(xa({}, e), { scratchArr: o });
      for (let c = 0; c < s; c++) {
        let l = c * i, f = l + i;
        t += Ca(r.subarray(l, f), u);
      }
      return t;
    }
    __name(_a, "_a");
    a(_a, "_toHexChunked");
    function hi(r, e = {}) {
      return e.alphabet !== "upper" && typeof r.toHex == "function" ? r.toHex() : _a(r, e);
    }
    __name(hi, "hi");
    a(hi, "toHex");
    h();
    h();
    var Jt = class Jt {
      static {
        __name(this, "Jt");
      }
      constructor(e, t, n) {
        E(this, "execute", e);
        E(this, "queryData", t);
        E(this, "opts", n);
      }
      then(e, t) {
        return this.execute(this.queryData, this.opts).then(e, t);
      }
      catch(e) {
        return this.execute(
          this.queryData,
          this.opts
        ).catch(e);
      }
      finally(e) {
        return this.execute(this.queryData, this.opts).finally(e);
      }
    };
    a(Jt, "NeonQueryPromise");
    var me = Jt;
    var gt = class gt2 {
      static {
        __name(this, "gt");
      }
      constructor(e, t) {
        E(this, "strings", e);
        E(this, "values", t);
      }
      toParameterizedQuery(e = {
        query: "",
        params: []
      }) {
        let { strings: t, values: n } = this;
        for (let i = 0, s = t.length; i < s; i++) if (e.query += t[i], i < n.length) {
          let o = n[i];
          if (o instanceof ke) e.query += o.sql;
          else if (o instanceof me) if (o.queryData instanceof gt2) o.queryData.toParameterizedQuery(e);
          else {
            if (o.queryData.params?.length) throw new Error("This query is not composable");
            e.query += o.queryData.query;
          }
          else {
            let { params: u } = e;
            u.push(o), e.query += "$" + u.length, (o instanceof d || ArrayBuffer.isView(o)) && (e.query += "::bytea");
          }
        }
        return e;
      }
    };
    a(gt, "SqlTemplate");
    var Me = gt;
    var Xt = class Xt {
      static {
        __name(this, "Xt");
      }
      constructor(e) {
        E(this, "sql", e);
      }
    };
    a(Xt, "UnsafeRawSql");
    var ke = Xt;
    h();
    function Ve() {
      typeof window < "u" && typeof document < "u" && typeof console < "u" && typeof console.warn == "function" && console.warn(`          
        ************************************************************
        *                                                          *
        *  WARNING: Running SQL directly from the browser can have *
        *  security implications. Even if your database is         *
        *  protected by Row-Level Security (RLS), use it at your   *
        *  own risk. This approach is great for fast prototyping,  *
        *  but ensure proper safeguards are in place to prevent    *
        *  misuse or execution of expensive SQL queries by your    *
        *  end users.                                              *
        *                                                          *
        *  If you've assessed the risks, suppress this message     *
        *  using the disableWarningInBrowsers configuration        *
        *  parameter.                                              *
        *                                                          *
        ************************************************************`);
    }
    __name(Ve, "Ve");
    a(Ve, "warnIfBrowser");
    h();
    h();
    var wt = class wt2 extends Error {
      static {
        __name(this, "wt");
      }
      constructor(t) {
        super(t);
        E(this, "name", "NeonDbError");
        E(this, "severity");
        E(this, "code");
        E(this, "detail");
        E(this, "hint");
        E(this, "position");
        E(this, "internalPosition");
        E(
          this,
          "internalQuery"
        );
        E(this, "where");
        E(this, "schema");
        E(this, "table");
        E(this, "column");
        E(this, "dataType");
        E(this, "constraint");
        E(this, "file");
        E(this, "line");
        E(this, "routine");
        E(this, "sourceError");
        "captureStackTrace" in Error && typeof Error.captureStackTrace == "function" && Error.captureStackTrace(this, wt2);
      }
    };
    a(
      wt,
      "NeonDbError"
    );
    var q = wt;
    var er = ["severity", "code", "detail", "hint", "position", "internalPosition", "internalQuery", "where", "schema", "table", "column", "dataType", "constraint", "file", "line", "routine"];
    function pi(r, e) {
      let t, n;
      try {
        t = new URL(r).protocol, n = new URL("http:" + r.slice(t.length));
      } catch {
        throw new q(
          `Database connection string provided to neon() is not a valid URL (connection string: ${r})`
        );
      }
      let {
        username: i,
        hostname: s,
        pathname: o
      } = n;
      if (t !== "postgres:" && t !== "postgresql:" || e && (!i || !s || s === "-" || !o || o === "/")) throw new q(
        "Wrong URL scheme or missing user, host or database in connection parameters"
      );
      return n;
    }
    __name(pi, "pi");
    a(pi, "URLFromPgConnectionString");
    function Ta(r) {
      return "postgresql:" + r.href.slice(r.protocol.length);
    }
    __name(Ta, "Ta");
    a(Ta, "pgConnectionStringFromURL");
    var Ia = ["connectionString", "user", "username", "password", "host", "hostname", "port", "database"];
    var Pa = { database: "pathname", user: "username", host: "hostname" };
    function di(...r) {
      let e = {};
      for (let t of r) e = t.connectionString !== void 0 ? t : { ...e, ...t };
      return e;
    }
    __name(di, "di");
    a(di, "mergeConnectionParams");
    async function yi(r = "postgresql://-", e = {}, t = {}) {
      if (e.connectionString !== void 0 && (r = e.connectionString), typeof r == "function" && (r = await r()), typeof r != "string") throw new q("Connection string must be a string or a function resolving to one");
      if (e.user !== void 0 && e.username !== void 0) throw new q("Please specify one only of user and username");
      if (e.host !== void 0 && e.hostname !== void 0) throw new q("Please specify one only of host and hostname");
      let n = pi(r, false);
      await Promise.all(Ia.map(async (u) => {
        if (u === "connectionString") return;
        let c = e[u];
        if (typeof c == "function" && (c = await c()), c === void 0) return;
        if (typeof c != "string" && !(u === "port" && typeof c == "number")) {
          let f = u === "port" ? " or a number" : "";
          throw new q(`Connection parameter "${u}" must be a string${f} or a function resolving to one`);
        }
        let l = Pa[u] ?? u;
        n[l] = c;
      }));
      let { searchParams: i } = n;
      for (let u in t) i.has(u) || i.append(u, t[u]);
      let s = Ta(n), o = pi(s, true);
      return { resolvedConnectionString: s, resolvedURL: o };
    }
    __name(yi, "yi");
    a(yi, "resolveConnectionParams");
    ze();
    h();
    var vt = "pkg:npm/%40neondatabase/serverless@1.2.2";
    var ds = xe(_t());
    var ys = xe(st());
    var ls = "transaction() expects an array of queries, or a function returning an array of queries";
    function Hu(r) {
      return r instanceof d ? "\\x" + hi(r) : r;
    }
    __name(Hu, "Hu");
    a(Hu, "encodeBuffersAsBytea");
    function fs(r) {
      return typeof r != "string" ? r : String.prototype.toWellFormed ? r.toWellFormed() : r.replace(
        /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF]|[\uDC00-\uDFFF]/g,
        (e) => e.length === 2 ? e : "\uFFFD"
      );
    }
    __name(fs, "fs");
    a(fs, "stringToWellFormed");
    function hs(r) {
      let { query: e, params: t } = r instanceof Me ? r.toParameterizedQuery() : r;
      return { query: fs(e), params: t.map((n) => Hu(fs((0, ys.prepareValue)(n)))) };
    }
    __name(hs, "hs");
    a(
      hs,
      "prepareQuery"
    );
    function mr(r, e = {}) {
      typeof r != "string" && (e = r ?? {}, r = void 0);
      let {
        arrayMode: t,
        fullResults: n,
        fetchOptions: i,
        isolationLevel: s,
        readOnly: o,
        deferrable: u,
        authToken: c,
        disableWarningInBrowsers: l
      } = e;
      function f(g, ...w) {
        if (!(Array.isArray(g) && Array.isArray(g.raw) && Array.isArray(w))) throw new Error('This function can now be called only as a tagged-template function: sql`SELECT ${value}`, not sql("SELECT $1", [value], options). For a conventional function call with value placeholders ($1, $2, etc.), use sql.query("SELECT $1", [value], options).');
        return new me(m, new Me(g, w));
      }
      __name(f, "f");
      a(f, "templateFn"), f.query = (g, w, S) => new me(
        m,
        { query: g, params: w ?? [] },
        S
      ), f.unsafe = (g) => new ke(g), f.transaction = async (g, w) => {
        if (typeof g == "function" && (g = g(f)), !Array.isArray(g)) throw new Error(ls);
        g.forEach((Q) => {
          if (!(Q instanceof me)) throw new Error(ls);
        });
        let S = g.map((Q) => Q.queryData), k = g.map((Q) => Q.opts ?? {});
        return m(S, k, w);
      };
      async function m(g, w, S) {
        let {
          fetchEndpoint: k,
          fetchFunction: Q
        } = he, de = Array.isArray(g) ? { queries: g.map((G) => hs(G)) } : hs(g), I = i ?? {}, C = t ?? false, ne = n ?? false, ie = s, j = o, oe = u;
        S !== void 0 && (S.fetchOptions !== void 0 && (I = { ...I, ...S.fetchOptions }), S.arrayMode !== void 0 && (C = S.arrayMode), S.fullResults !== void 0 && (ne = S.fullResults), S.isolationLevel !== void 0 && (ie = S.isolationLevel), S.readOnly !== void 0 && (j = S.readOnly), S.deferrable !== void 0 && (oe = S.deferrable)), w !== void 0 && !Array.isArray(
          w
        ) && w.fetchOptions !== void 0 && (I = { ...I, ...w.fetchOptions });
        let ae = c;
        !Array.isArray(w) && w?.authToken !== void 0 && (ae = w.authToken);
        let we = di(e, S ?? {}, Array.isArray(w) || !w ? {} : w), { resolvedConnectionString: R, resolvedURL: $ } = await yi(
          r,
          we,
          { application_name: vt }
        ), Ae = typeof k == "function" ? k($.hostname, $.port, { jwtAuth: ae !== void 0 }) : k, ue = {
          "Neon-Connection-String": R,
          "Neon-Raw-Text-Output": "true",
          "Neon-Array-Mode": "true"
        }, Ie = await ju(ae);
        Ie && (ue.Authorization = `Bearer ${Ie}`), Array.isArray(g) && (ie !== void 0 && (ue["Neon-Batch-Isolation-Level"] = ie), j !== void 0 && (ue["Neon-Batch-Read-Only"] = String(j)), oe !== void 0 && (ue["Neon-Batch-Deferrable"] = String(
          oe
        ))), l || he.disableWarningInBrowsers || Ve();
        let ce;
        try {
          ce = await (Q ?? fetch)(Ae, { method: "POST", body: JSON.stringify(de), headers: ue, ...I });
        } catch (G) {
          let N = new q(`Error connecting to database: ${G}`);
          throw N.sourceError = G, N;
        }
        if (ce.ok) {
          let G = await ce.json();
          if (Array.isArray(g)) {
            let N = G.results;
            if (!Array.isArray(N)) throw new q(
              "Neon internal error: unexpected result format"
            );
            return N.map((be, J) => {
              let se = w[J] ?? {}, qt = se.arrayMode ?? C, Ro = se.fullResults ?? ne;
              return ps(be, { arrayMode: qt, fullResults: Ro, types: se.types });
            });
          } else {
            let N = w ?? {}, be = N.arrayMode ?? C, J = N.fullResults ?? ne;
            return ps(G, { arrayMode: be, fullResults: J, types: N.types });
          }
        } else {
          let { status: G } = ce;
          if (G === 400) {
            let N = await ce.json(), be = new q(N.message);
            for (let J of er) be[J] = N[J] ?? void 0;
            throw be;
          } else {
            let N = await ce.text();
            throw new q(`Server error (HTTP status ${G}): ${N}`);
          }
        }
      }
      __name(m, "m");
      return a(
        m,
        "execute"
      ), f;
    }
    __name(mr, "mr");
    a(mr, "neon");
    function ps(r, { arrayMode: e, fullResults: t, types: n }) {
      let i = new ds.default(
        n
      ), s = r.fields.map((c) => c.name), o = r.fields.map((c) => i.getTypeParser(c.dataTypeID)), u = e === true ? r.rows.map((c) => c.map((l, f) => l === null ? null : o[f](l))) : r.rows.map((c) => Object.fromEntries(c.map((l, f) => [s[f], l === null ? null : o[f](l)])));
      return t ? (r.viaNeonFetch = true, r.rowAsArray = e, r.rows = u, r._parsers = o, r._types = i, r) : u;
    }
    __name(ps, "ps");
    a(ps, "processQueryResult");
    async function ju(r) {
      if (typeof r == "string") return r;
      if (typeof r == "function") try {
        return await Promise.resolve(r());
      } catch (e) {
        let t = new q("Error getting auth token.");
        throw e instanceof Error && (t = new q(`Error getting auth token: ${e.message}`)), t;
      }
    }
    __name(ju, "ju");
    a(ju, "getAuthToken");
    h();
    h();
    var _o = xe(ct());
    h();
    var Co = xe(ct());
    var Dn = class Dn extends Co.Client {
      static {
        __name(this, "Dn");
      }
      constructor(t) {
        let n = typeof t == "string" ? { connectionString: t } : {
          ...t,
          ...t && "password" in t ? { password: t.password } : {}
        };
        super({ fallback_application_name: vt, ...n });
        E(this, "config", t);
      }
      get neonConfig() {
        return this.connection.stream;
      }
      connect(t) {
        let { neonConfig: n } = this;
        n.forceDisablePgSSL && (this.ssl = this.connection.ssl = false), this.ssl && n.useSecureWebSocket && console.warn("SSL is enabled for both Postgres (e.g. ?sslmode=require in the connection string + forceDisablePgSSL = false) and the WebSocket tunnel (useSecureWebSocket = true). Double encryption will increase latency and CPU usage. It may be appropriate to disable SSL in the Postgres connection parameters or set forceDisablePgSSL = true.");
        let i = typeof this.config != "string" && this.config?.host !== void 0 || typeof this.config != "string" && this.config?.connectionString !== void 0 || y.env.PGHOST !== void 0, s = y.env.USER ?? y.env.USERNAME;
        if (!i && this.host === "localhost" && this.user === s && this.database === s && this.password === null) throw new Error(`No database host or connection string was set, and key parameters have default values (host: localhost, user: ${s}, db: ${s}, password: null). Is an environment variable missing? Alternatively, if you intended to connect with these parameters, please set the host to 'localhost' explicitly.`);
        let o = super.connect(
          t
        ), u = n.pipelineTLS && this.ssl, c = n.pipelineConnect === "password";
        if (!u && !n.pipelineConnect) return o;
        let l = this.connection;
        if (u && l.on("connect", () => l.stream.emit("data", "S")), c) {
          l.removeAllListeners("authenticationCleartextPassword"), l.removeAllListeners("readyForQuery"), l.once("readyForQuery", () => l.on("readyForQuery", this._handleReadyForQuery.bind(this)));
          let f = this.password, m = Promise.resolve(typeof f == "function" ? f() : f), g = this.ssl ? "sslconnect" : "connect";
          l.on(g, () => {
            this.neonConfig.disableWarningInBrowsers || Ve(), m.then((w) => {
              this.password = w, this._handleAuthCleartextPassword(), this._handleReadyForQuery();
            }).catch(
              (w) => l.emit("error", w)
            );
          });
        }
        return o;
      }
      async _handleAuthSASLContinue(t) {
        if (typeof crypto > "u" || crypto.subtle === void 0 || crypto.subtle.importKey === void 0) throw new Error("Cannot use SASL auth when `crypto.subtle` is not defined");
        let n = crypto.subtle, i = this.saslSession, s = this.password, o = t.data;
        if (i.message !== "SASLInitialResponse" || typeof s != "string" || typeof o != "string") throw new Error("SASL: protocol error");
        let u = Object.fromEntries(o.split(",").map((J) => {
          if (!/^.=/.test(J)) throw new Error("SASL: Invalid attribute pair entry");
          let se = J[0], qt = J.substring(2);
          return [se, qt];
        })), c = u.r, l = u.s, f = u.i;
        if (!c || !/^[!-+--~]+$/.test(c))
          throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce missing/unprintable");
        if (!l || !/^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(l)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt missing/not base64");
        if (!f || !/^[1-9][0-9]*$/.test(f)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: missing/invalid iteration count");
        if (!c.startsWith(
          i.clientNonce
        )) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce does not start with client nonce");
        if (c.length === i.clientNonce.length) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce is too short");
        let m = parseInt(f, 10), g = d.from(l, "base64"), w = new TextEncoder(), S = w.encode(s), k = await n.importKey("raw", S, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), Q = new Uint8Array(await n.sign("HMAC", k, d.concat([g, d.from([0, 0, 0, 1])]))), de = Q;
        for (var I = 0; I < m - 1; I++) Q = new Uint8Array(await n.sign("HMAC", k, Q)), de = d.from(de.map((J, se) => de[se] ^ Q[se]));
        let C = de, ne = await n.importKey("raw", C, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), ie = new Uint8Array(await n.sign("HMAC", ne, w.encode("Client Key"))), j = await n.digest("SHA-256", ie), oe = "n=*,r=" + i.clientNonce, ae = "r=" + c + ",s=" + l + ",i=" + m, we = "c=biws,r=" + c, R = oe + "," + ae + "," + we, $ = await n.importKey("raw", j, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]);
        var Ae = new Uint8Array(await n.sign("HMAC", $, w.encode(R))), ue = d.from(ie.map((J, se) => ie[se] ^ Ae[se])), Ie = ue.toString("base64");
        let ce = await n.importKey("raw", C, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), G = await n.sign("HMAC", ce, w.encode("Server Key")), N = await n.importKey("raw", G, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]);
        var be = d.from(await n.sign("HMAC", N, w.encode(R)));
        i.message = "SASLResponse", i.serverSignature = be.toString("base64"), i.response = we + ",p=" + Ie, this.connection.sendSCRAMClientFinalMessage(
          this.saslSession.response
        );
      }
    };
    a(Dn, "NeonClient");
    var $e = Dn;
    ze();
    var To = xe(Lt());
    var jl = ["options", "application_name", "fallback_application_name", "replication", "statement_timeout", "lock_timeout", "idle_in_transaction_session_timeout", "query_timeout"];
    var Qn = class Qn extends _o.Pool {
      static {
        __name(this, "Qn");
      }
      constructor() {
        super(...arguments);
        E(this, "Client", $e);
        E(this, "hasFetchUnsupportedListeners", false);
        E(this, "addListener", this.on);
      }
      on(t, n) {
        return t !== "error" && (this.hasFetchUnsupportedListeners = true), super.on(t, n);
      }
      query(t, n, i) {
        if (!he.poolQueryViaFetch || this.hasFetchUnsupportedListeners || typeof t == "function") return super.query(
          t,
          n,
          i
        );
        let s;
        try {
          s = new To.default(this.options);
        } catch {
          return super.query(t, n, i);
        }
        if (jl.some((c) => s[c]))
          return super.query(t, n, i);
        typeof n == "function" && (i = n, n = void 0);
        let o = a(async () => {
          let c = encodeURIComponent, l = encodeURI, f = `postgresql://${c(s.user)}@${c(s.host)}/${l(s.database)}`;
          return mr(f, { password: s.password ?? void 0, fullResults: true, arrayMode: t.rowMode === "array" }).query(typeof t == "string" ? t : t.text, n ?? t.values ?? [], { types: t.types ?? this.options?.types });
        }, "queryViaFetch"), u = new this.Promise((c) => c(o()));
        if (i) {
          u.then(
            (c) => i(void 0, c),
            (c) => i(c)
          );
          return;
        }
        return u;
      }
    };
    a(Qn, "NeonPool");
    var Qt = Qn;
    ze();
    var pe = xe(ct());
    h();
    var Io = xe(Lr());
    function $l(r) {
      return Object.entries(r).reduce((t, [n, i]) => (i != null && (t[n] = i), t), /* @__PURE__ */ Object.create(null));
    }
    __name($l, "$l");
    a($l, "toConnectionOptions");
    function Gl(r) {
      return Object.entries(r).reduce((t, [n, i]) => {
        if (n === "ssl") {
          let s = i;
          typeof s == "boolean" && (t[n] = s), typeof s == "object" && (t[n] = $l(s));
        } else if (i != null) if (n === "port") {
          if (i !== "") {
            let s = parseInt(i, 10);
            if (isNaN(s)) throw new Error(`Invalid ${n}: ${i}`);
            t[n] = s;
          }
        } else t[n] = i;
        return t;
      }, /* @__PURE__ */ Object.create(null));
    }
    __name(Gl, "Gl");
    a(Gl, "toClientConfig");
    function Po(r) {
      return Gl((0, Io.parse)(r));
    }
    __name(Po, "Po");
    a(
      Po,
      "parseIntoClientConfig"
    );
    var Kl = "js";
  }
});

// server/src/db-neon.js
var require_db_neon = __commonJS({
  "server/src/db-neon.js"(exports, module) {
    "use strict";
    var { Pool } = require_serverless();
    function createNeonPool2(databaseUrl) {
      const pool = new Pool({ connectionString: databaseUrl, max: 10 });
      pool.isNeon = true;
      pool.on("error", (err) => {
        console.error("[pedidoflow] erro no pool do Neon:", err && err.message ? err.message : err);
      });
      return pool;
    }
    __name(createNeonPool2, "createNeonPool");
    module.exports = { createNeonPool: createNeonPool2 };
  }
});

// server/worker.mjs
var import_app = __toESM(require_app(), 1);
var import_db_neon = __toESM(require_db_neon(), 1);
var worker_default = {
  async fetch(request, env, ctx) {
    if (!env.DATABASE_URL) {
      return new Response(
        JSON.stringify({ erro: "DATABASE_URL n\xE3o configurada no Worker", codigo: "configuracao" }),
        { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }
    const pool = (0, import_db_neon.createNeonPool)(env.DATABASE_URL);
    try {
      const handle = (0, import_app.createFetchHandler)(pool, {
        waAppSecret: env.WA_APP_SECRET || "",
        waVerifyToken: env.WA_VERIFY_TOKEN || "",
        waAccessToken: env.WA_ACCESS_TOKEN || "",
        cookieSecure: true,
        allowedOrigins: ["https://pedidoflow-web.pages.dev"]
      });
      return await handle(request);
    } finally {
      await pool.end().catch(() => {
      });
    }
  }
};
export {
  worker_default as default
};
/*! Bundled license information:

@neondatabase/serverless/index.js:
  (*! Bundled license information:
  
  ieee754/index.js:
    (*! ieee754. BSD-3-Clause License. Feross Aboukhadijeh <https://feross.org/opensource> *)
  
  buffer/index.js:
    (*!
     * The buffer module from node.js, for the browser.
     *
     * @author   Feross Aboukhadijeh <https://feross.org>
     * @license  MIT
     *)
  *)
*/
//# sourceMappingURL=worker.js.map
