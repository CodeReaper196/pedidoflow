'use strict';
// PedidoFlow — produção — validação de entrada no servidor.
// Toda entrada de cliente é validada aqui; nada do corpo da requisição
// é confiado (preços, totais e tenant sempre vêm do banco/servidor).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CNPJ_DIGITS_RE = /^\d{14}$/;

function isEmail(v) { return typeof v === 'string' && EMAIL_RE.test(v.trim()); }
function isUuid(v) { return typeof v === 'string' && UUID_RE.test(v); }
function isNonEmptyString(v, max = 200) {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max;
}
function isOptionalString(v, max = 500) {
  return v === undefined || v === null || (typeof v === 'string' && v.length <= max);
}
function isInt(v, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isInteger(v) && v >= min && v <= max;
}
function isCnpj(v) {
  if (v === undefined || v === null || v === '') return true; // opcional
  if (typeof v !== 'string') return false;
  return CNPJ_DIGITS_RE.test(v.replace(/\D/g, ''));
}

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'erro';
  }
}

function badRequest(msg, code = 'entrada_invalida') { return new ApiError(400, msg, code); }
function unauthorized(msg = 'não autenticado', code = 'nao_autenticado') { return new ApiError(401, msg, code); }
function forbidden(msg = 'acesso negado', code = 'acesso_negado') { return new ApiError(403, msg, code); }
function notFound(msg = 'não encontrado', code = 'nao_encontrado') { return new ApiError(404, msg, code); }
function conflict(msg, code = 'conflito') { return new ApiError(409, msg, code); }

module.exports = {
  isEmail, isUuid, isNonEmptyString, isOptionalString, isInt, isCnpj,
  ApiError, badRequest, unauthorized, forbidden, notFound, conflict,
};
