# PedidoFlow — API de produção

API real do SaaS (Node.js 24 + PostgreSQL 16 com Row Level Security).
Sem contas fixas, sem credenciais no código, sem dados em
localStorage: autenticação e dados vivem no servidor e no banco.

## Arquitetura

```
server/
├── index.js            # entrypoint Node: lê env, conecta no banco, sobe o HTTP
├── worker.mjs          # entrypoint fetch do Cloudflare Worker (mesma API)
├── wrangler.toml       # (na raiz do repo) Worker pedidoflow-api, nodejs_compat
├── .env.example        # variáveis necessárias (copiar para .env; NUNCA commitar)
├── scripts/
│   ├── apply-migrations.cjs    # aplica db/migrations no Neon via driver HTTP
│   ├── setup-app-role-sql.cjs  # cria o papel pf_app (sem BYPASSRLS) + GRANTs + verifica RLS
│   └── prepare-pages-dir.cjs   # prepara o diretório do Cloudflare Pages
└── src/
    ├── app.js          # rotas HTTP (auth, restaurantes, menu, pedidos,
    │                   #   clientes, pagamentos, cozinha, WhatsApp, auditoria)
    │                   #   + createFetchHandler (mesmas rotas, para o Worker)
    ├── auth.js         # login/logout/recuperação/reset de senha
    ├── crypto.js       # scrypt (senhas) + tokens opacos (sha256 no banco)
    ├── db.js           # createPool: `pg` local ou Neon por URL
    ├── db-neon.js      # pool do Neon (@neondatabase/serverless, WebSocket)
    ├── session.js      # withSession (SET LOCAL por transação) + ADMIN_CTX
    ├── audit.js        # trilha de auditoria
    └── validation.js   # validação de entrada + erros seguros
db/migrations/
├── 001_init.sql        # schema multi-tenant + RLS (FORCE) em todas as tabelas
├── 002_auth.sql        # sessões, recuperação de senha, auditoria, funções
│                       #   SECURITY DEFINER de lookup de auth
└── 003_order_items_created_at.sql  # correção (coluna created_at)
web/                    # cliente web de produção (servido pela API em Node;
                        #   no Cloudflare, vai para o Pages apontando para o Worker)
```

**Modelo de segurança (duas camadas):**
1. **Aplicação:** cada requisição autenticada roda numa transação com
   `SET LOCAL app.restaurant_id` / `app.is_super_admin`; nenhuma rota
   confia em `restaurant_id` vindo do cliente.
2. **Banco (RLS):** todas as tabelas de tenant têm `ENABLE + FORCE ROW
   LEVEL SECURITY` com política `tenant_isolation` (tenant OU Super
   Admin). Mesmo que a aplicação tenha um bug, o banco bloqueia o
   acesso cruzado — verificado em `server/tests/isolation.test.js`
   (SQL direto, sem contexto de tenant: 0 linhas visíveis).

**Sessões:** token opaco de 256 bits, cookie `HttpOnly` (`pf_session`)
ou `Authorization: Bearer`; no banco fica só o sha256, com expiração
de 12h e revogação no logout e no reset de senha.

**Senhas:** scrypt (N=16384, r=8, p=1, 64 bytes), salt aleatório.
Formato `scrypt$<salt>$<hash>`. Nunca em claro.

**PIX:** nunca é confirmado automaticamente. O pedido PIX nasce com
pagamento `pendente` e só entra em preparo após aprovação manual
auditada (`POST /api/payments/:id/approve`) ou confirmação por
webhook de provedor verificado (não implementado — ver bloqueios).

## Banco Neon (produção) — como foi provisionado

O banco de produção é o **Neon Free** (projeto `pedidoflow`,
`jolly-sun-73953490`, região `aws-sa-east-1`, PostgreSQL 18, banco
`neondb`). A máquina de desenvolvimento só sai para a internet por
um proxy de egresso que só permite HTTPS, então `psql` NÃO conecta
no Neon daqui (TCP 5432 é bloqueado); tudo passa pelo driver HTTP
do Neon (`@neondatabase/serverless`).

**Detalhe que quase passou:** o papel dono do Neon (`neondb_owner`)
tem `BYPASSRLS`, o que torna o RLS inerte mesmo com `FORCE` — e os
papéis criados pela API do Neon também nascem com `BYPASSRLS`
(sem revogação possível: `ALTER ROLE ... NOBYPASSRLS` dá
"permission denied"). Por isso a API de produção conecta com o
papel **`pf_app`**, criado **via SQL** (que nasce sem `BYPASSRLS`),
com os GRANTs das migrations e `ALTER DEFAULT PRIVILEGES` para
tabelas futuras. Verificado no banco real: com `pf_app`, outro
tenant vê 0 linhas, o próprio tenant vê 1 e sem contexto vê 0.

```bash
# 1. URI do dono (via API do Neon, sem imprimir a senha):
python3 ~/workspace/custom-connectors/custom.neon/bin/neon_migrate.py uri-file /tmp/neon-owner-uri.txt
# 2. Criar o papel pf_app + GRANTs + verificação do RLS (escreve a URI do papel em /tmp/neon-app-uri.txt):
node server/scripts/setup-app-role-sql.cjs --owner-uri-file /tmp/neon-owner-uri.txt --app-uri-file /tmp/neon-app-uri.txt
# 3. Aplicar as migrations no Neon (a URI é apagada ao final):
python3 ~/workspace/custom-connectors/custom.neon/bin/neon_migrate.py uri-file /tmp/neon-uri.txt
node server/scripts/apply-migrations.cjs --uri-file /tmp/neon-uri.txt
```

## Deploy na Cloudflare (plano gratuito)

Pré-requisito: **autenticação do wrangler**. O conector Cloudflare
do Muse é somente leitura (`account:read`, `user:read`) e NÃO pode
implantar (o deploy via API retorna 403 pedindo
`workers-scripts:write`). É preciso autorizar o wrangler:

```bash
cd ~/workspace/pedidoflow/code
npx wrangler login   # abre a URL de autorização no navegador do dono
```

Depois, com o token do wrangler gravado em `~/.wrangler/`:

```bash
# 1. Segredo do Worker (a URI do papel pf_app; nunca no repositório):
npx wrangler secret put DATABASE_URL < /tmp/neon-app-uri.txt
# 2. Worker (API):
npx wrangler deploy   # https://pedidoflow-api.<subdominio>.workers.dev
# 3. Pages (frontend): gera o diretório com config.js apontando para o Worker
node server/scripts/prepare-pages-dir.cjs --api-base-url https://pedidoflow-api.<subdominio>.workers.dev/api --out-dir /tmp/pedidoflow-web
npx wrangler pages deploy /tmp/pedidoflow-web --project-name pedidoflow-web
#    -> https://pedidoflow-web.pages.dev
```

O Worker serve a mesma API do Node (`server/worker.mjs` reutiliza
`createFetchHandler`); o Pages serve `web/` com CORS liberado só
para `https://pedidoflow-web.pages.dev` e autenticação por Bearer
token (o cookie `HttpOnly` não atravessa origens com SameSite=Lax,
mas o frontend sempre envia o Bearer). Apague `/tmp/neon-app-uri.txt`
após o `secret put`.

## Como rodar localmente

Pré-requisitos: Node.js 24+ e PostgreSQL 16+.

```bash
# 1. Banco e papel da aplicação (como superusuário do Postgres)
sudo -u postgres psql -c "CREATE ROLE pedidoflow_app LOGIN PASSWORD 'SENHA_FORTE';"
sudo -u postgres psql -c "CREATE DATABASE pedidoflow OWNER postgres;"
sudo -u postgres psql -d pedidoflow -f db/migrations/001_init.sql
sudo -u postgres psql -d pedidoflow -f db/migrations/002_auth.sql
sudo -u postgres psql -d pedidoflow -f db/migrations/003_order_items_created_at.sql
sudo -u postgres psql -d pedidoflow -c "GRANT USAGE ON SCHEMA public TO pedidoflow_app;"
sudo -u postgres psql -d pedidoflow -c "GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public TO pedidoflow_app;"
sudo -u postgres psql -d pedidoflow -c "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pedidoflow_app;"
sudo -u postgres psql -d pedidoflow -c "GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO pedidoflow_app;"

# 2. Dependências e ambiente
npm install
cp server/.env.example server/.env   # preencha DATABASE_URL e demais
# (o servidor lê as variáveis do ambiente; server/.env não é carregado
#  automaticamente — exporte-as ou use um gerenciador de env.)

# 3. Subir a API
npm start   # http://localhost:3000

# 4. Primeiro uso (não há nenhuma conta fixa)
curl -X POST localhost:3000/api/auth/setup-super-admin \
  -H 'Content-Type: application/json' \
  -d '{"nome":"Admin","email":"admin@seu-dominio.com","senha":"SenhaForte123"}'
# Depois disso, o setup é bloqueado (403). Donos se cadastram em
# POST /api/auth/register ou são criados pelo Super Admin em
# POST /api/restaurants (com conta do dono).
```

## Testes

```bash
npm test            # testes antigos (27) + testes do servidor (41) = 68
npm run test:server # só o servidor
```

Os testes do servidor sobem a API de verdade (HTTP) contra um
PostgreSQL. Banco de teste usado nesta máquina: PostgreSQL 16 local
(`pedidoflow_test`, papel `pedidoflow_app`), instalado via apt, sem
custo — ver `server/tests/helpers.js` (`TEST_DATABASE_URL`). Se o
Postgres real não estiver acessível, o harness cai para `pg-mem`
(emulador em memória) e os testes de RLS passam a ser só estáticos
(o arquivo `migrations.test.js` avisa isso no log).

Cobertura (`server/tests/`): setup do Super Admin (só uma vez),
criação de restaurante + conta do dono pelo Super Admin, login/logout,
dois donos em todas as rotas sensíveis + RLS direto em SQL,
cardápio, pedido com total calculado no servidor, PIX bloqueando a
produção, aprovação manual liberando, ciclo completo do pedido,
cancelamento com motivo, dashboard/KDS, clientes, chatbot do
WhatsApp (fluxo de conversa completo até a confirmação, pedido criado
só após o "sim", com total do cardápio), Embedded Signup (troca do
code com Graph API mockada, token cifrado) e migrations.

## Endpoints (resumo)

| Grupo | Rotas |
|---|---|
| Auth | `POST /api/auth/setup-super-admin`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/recover`, `POST /api/auth/reset`, `GET /api/auth/me` |
| Restaurantes | `GET/POST /api/restaurants`, `GET/PATCH/DELETE /api/restaurants/:id`, `POST /api/restaurants/:id/activate|deactivate`, `POST /api/restaurants/:id/users` |
| Menu | `GET/POST/PATCH/DELETE /api/menu/categories`, `GET/POST/PATCH/DELETE /api/menu/products` |
| Pedidos | `GET/POST /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/advance`, `POST /api/orders/:id/cancel` |
| Clientes | `GET/POST /api/customers` |
| Pagamentos | `GET /api/payments`, `POST /api/payments/:id/approve`, `POST /api/payments/:id/reject` |
| Cozinha | `GET /api/kitchen` (Kanban), `GET /api/dashboard` (KPIs) |
| WhatsApp | `GET/PUT /api/whatsapp/config`, `POST /api/whatsapp/embedded-signup/exchange`, `GET/POST /api/whatsapp/webhook` |
| Auditoria | `GET /api/audit` |

Papéis: `super_admin` (plataforma), `owner` (dono), `manager`
(gerente), `kitchen` (cozinha). Cada rota verifica papel + tenant.

## WhatsApp Cloud API — status e bloqueios

Implementado: configuração por tenant, verificação `hub.challenge`,
validação HMAC `X-Hub-Signature-256`, chatbot de conversa
(`server/src/chatbot.js`: saudação, cardápio, carrinho, entrega ou
retirada, endereço, confirmação — o pedido só é criado depois do
"sim" do cliente, com totais recalculados no servidor a partir do
cardápio real), envio de respostas pela Graph API (dentro da janela
de 24 h aberta pela mensagem do cliente) e Embedded Signup
(`POST /api/whatsapp/embedded-signup/exchange`: troca o code, busca
empresa/WABA/números e salva os IDs; o token fica cifrado com
AES-256-GCM e nunca é devolvido pela API). O estado da conversa
fica em `wa_conversations` (RLS de tenant). O token de envio
preferido é o do próprio restaurante (cifrado); sem ele, vale o
`WA_ACCESS_TOKEN` global do servidor.

**Teste gratuito (sem verificação empresarial):** o número de teste
da Meta (WhatsApp Cloud API) é gratuito, vem com 1.000 mensagens de
serviço/mês por número e aceita até 5 destinatários verificados. Para
ele, o dono precisa: criar o app Meta, pegar o número de teste,
adicionar o próprio WhatsApp como destinatário, assinar o webhook
(`https://pedidoflow-api.silvioteed.workers.dev/api/whatsapp/webhook`)
com o `WA_VERIFY_TOKEN` e configurar `WA_APP_SECRET` e
`WA_ACCESS_TOKEN` como segredos do Worker. Sem
`WA_APP_SECRET`/`WA_VERIFY_TOKEN`, o webhook responde 503
(`webhook_nao_configurado`). Sem token, nenhuma mensagem é enviada —
o pedido via webhook ainda é criado e a notificação fica pendente.

**Produção (número comercial):** exige conta Meta Developer,
Business Portfolio com verificação empresarial (2 a 7 dias úteis),
número comercial por restaurante e token permanente do System User.
Custos Meta no Brasil: utility/service US$ 0,0068 e marketing
US$ 0,0625 por mensagem entregue (após 1.000 mensagens de serviço
gratuitas/mês/número). Ver
`~/workspace/research_notes/pedidoflow-free-tiers.md`.

## Recuperação de senha por e-mail — status

O fluxo (token com expiração de 1h, uso único, revogação de sessões)
está implementado e testado. **O envio do e-mail não está
implementado:** sem um provedor SMTP configurado pelo dono, o token
é apenas armazenado (hash). Em `NODE_ENV=test` o token é devolvido
na resposta para viabilizar o teste; em produção ele nunca é
devolvido nem registrado no log. Para ativar o envio, configurar
`EMAIL_SMTP_URL` e plugar um envio no `recoverPassword`
(`server/src/auth.js`).

## Bloqueios externos para o deploy de produção

Atualizado em 2026-12-09. O que já está provisionado:

1. **Banco Neon Free criado** (projeto `pedidoflow`, São Paulo,
   PostgreSQL 18): migrations aplicadas (18 tabelas, 18 políticas
   RLS, 3 funções `auth_*`) e papel da aplicação `pf_app` com RLS
   verificado no banco real.
2. **Cloudflare conectada** à conta do dono (silvioteed@gmail.com),
   mas **somente leitura** — ver "Deploy na Cloudflare" acima.
3. **Frontend web de produção** em `web/` (cliente da API real) e
   **Worker** (`server/worker.mjs`, bundle testado) prontos.

Falta só a autorização do wrangler (`npx wrangler login`, no
navegador do dono) para o deploy do Worker + Pages e o `secret put`
da `DATABASE_URL`. Depois disso, restam os bloqueios de sempre:
**conta Meta** (ver seção WhatsApp acima) e **SMTP** (ver seção de
recuperação de senha) — nenhum dos dois impede o deploy nem o uso
da plataforma sem WhatsApp ao vivo.

## Segurança — resumo

- HTTPS: obrigação do provedor de hospedagem (a API escuta HTTP
  local; em produção, terminar TLS no provedor/reverse proxy).
- Segredos só em variáveis de ambiente (`.env.example` documenta
  todas); `.gitignore` cobre `.env` e `node_modules/`.
- Erros: respostas genéricas ao cliente (`erro interno do servidor`),
  detalhes só no log do servidor.
- Auditoria: `audit_logs` registra login, CRUD de
  restaurante, aprovação/recusa de PIX, cancelamento e alterações
  de cardápio, com ator e tenant.
