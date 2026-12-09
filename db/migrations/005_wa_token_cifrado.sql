-- PedidoFlow — migration 005 (token do WhatsApp por restaurante, cifrado).
-- O Embedded Signup da Meta devolve um token de acesso por restaurante.
-- Ele NÃO pode ficar em texto claro no banco: é guardado cifrado
-- (AES-256-GCM) com uma chave que vive só como segredo no servidor
-- (WHATSAPP_TOKEN_KEY). Sem a chave, o valor é inútil. O token nunca é
-- devolvido pela API, nunca aparece em log e nunca vai para o frontend.
-- embedded_config_id é o ID da configuração do Embedded Signup criada
-- no painel da Meta (não é segredo).
-- Como aplicar: node server/scripts/apply-migrations.cjs
-- (idempotente: pode rodar de novo).

ALTER TABLE wa_configs ADD COLUMN IF NOT EXISTS token_cifrado text;
ALTER TABLE wa_configs ADD COLUMN IF NOT EXISTS embedded_config_id text;
