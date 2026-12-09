'use strict';
// PedidoFlow — produção — trilha de auditoria.
// Toda ação sensível (login, criação de restaurante, aprovação de PIX,
// cancelamento, alteração de papel) gera um registro em audit_logs,
// com ator, tenant, entidade e detalhe. O token de recuperação de senha
// NUNCA é registrado aqui.

async function auditLog(client, { restaurantId, actorId, acao, entidade, entidadeId, detalhe }) {
  await client.query(
    `INSERT INTO audit_logs (restaurant_id, actor_id, acao, entidade, entidade_id, detalhe)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [restaurantId || null, actorId || null, acao, entidade, entidadeId || null, JSON.stringify(detalhe || {})],
  );
}

module.exports = { auditLog };
