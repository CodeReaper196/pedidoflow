'use strict';
// PedidoFlow — produção — criptografia de senhas e tokens.
// Senhas: scrypt (Node crypto) com salt aleatório; NUNCA texto claro.
// Tokens (sessão/recuperação): aleatórios, guardados só como sha256.

const crypto = require('crypto');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

/** Gera o hash de uma senha: "scrypt$<salt hex>$<hash hex>". */
function hashPassword(senha) {
  if (typeof senha !== 'string' || senha.length < 8) {
    throw new Error('a senha precisa ter ao menos 8 caracteres');
  }
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(senha, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

/** Verifica a senha contra o hash, em tempo constante. */
function verifyPassword(senha, senhaHash) {
  try {
    if (typeof senha !== 'string' || typeof senhaHash !== 'string') return false;
    const [alg, saltHex, hashHex] = senhaHash.split('$');
    if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
    const hash = crypto.scryptSync(senha, Buffer.from(saltHex, 'hex'), KEY_LEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
    const esperado = Buffer.from(hashHex, 'hex');
    return hash.length === esperado.length && crypto.timingSafeEqual(hash, esperado);
  } catch {
    return false;
  }
}

/** Token opaco aleatório (256 bits) para sessão/recuperação. */
function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

/** sha256 hex de um token (é isto que vai ao banco). */
function sha256(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

module.exports = { hashPassword, verifyPassword, randomToken, sha256 };
