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

/**
 * Cifra um texto com AES-256-GCM. A chave mestra vem do ambiente
 * (nunca versionada). Devolve "iv:tag:cifrado" em base64. Sem a chave,
 * o valor é inútil — é assim que o token do WhatsApp por restaurante
 * fica guardado no banco.
 */
function cifrarTexto(texto, chaveMestra) {
  if (!chaveMestra) throw new Error('chave de cifra não configurada');
  const chave = crypto.createHash('sha256').update(String(chaveMestra)).digest();
  const iv = crypto.randomBytes(12);
  const cifra = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const cifrado = Buffer.concat([cifra.update(String(texto), 'utf8'), cifra.final()]);
  const tag = cifra.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${cifrado.toString('base64')}`;
}

/** Decifra um valor produzido por cifrarTexto. */
function decifrarTexto(cifrado, chaveMestra) {
  if (!chaveMestra) throw new Error('chave de cifra não configurada');
  const [ivB64, tagB64, dadosB64] = String(cifrado).split(':');
  if (!ivB64 || !tagB64 || !dadosB64) throw new Error('valor cifrado inválido');
  const chave = crypto.createHash('sha256').update(String(chaveMestra)).digest();
  const decifra = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(ivB64, 'base64'));
  decifra.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decifra.update(Buffer.from(dadosB64, 'base64')), decifra.final()]).toString('utf8');
}

module.exports = { hashPassword, verifyPassword, randomToken, sha256, cifrarTexto, decifrarTexto };
