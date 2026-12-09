# PedidoFlow — API de produção

API real do SaaS (Node.js 24 + PostgreSQL 16 com Row Level Security).
Sem contas fixas, sem credenciais no código, sem dados em
localStorage: autenticação e dados vivem no servidor e no banco.

## Arquitetura

```
server/
├── index.js            # entrypoint: lê env, conecta no banco, sobe o HTTP
├── .env.example        # variáveis necessárias (copiar para .env; NUNCA commitar)
└── src/
    ├── app.js          # rotas HTTP (auth, restaurantes, menu, pedidos,
    │                   #   clientes, pagamentos, cozinha, WhatsApp, auditoria)
    ├── auth.js         # registro/login/logout/recuperação/reset de senha
    ├── crypto.js       # scrypt (senhas) + tokens opacos (sha256 no banco)
    ├── db.js           # pool + contexto de tenant por transação (SET LOCAL)
    ├── audit.js        # trilha de auditoria
    └── validation.js   # validação de entrada + erros seguros
db/migrations/
├── 001_init.sql        # schema multi-tenant + RLS (FORCE) em todas as tabelas
├── 002_auth.sql        # sessões, recuperação de senha, auditoria, funções
│                       #   SECURITY DEFINER de lookup de auth
└── 003_order_items_created_at.sql  # correção (coluna created_at)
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
npm test            # testes antigos (27) + testes do servidor (32)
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
registro/login/logout, recuperação/reset de senha, isolamento entre
dois donos em todas as rotas sensíveis + RLS direto em SQL,
cardápio, pedido com total calculado no servidor, PIX bloqueando a
produção, aprovação manual liberando, ciclo completo do pedido,
cancelamento com motivo, dashboard/KDS, clientes, webhook do
WhatsApp (hub.challenge, HMAC inválida rejeitada, pedido criado a
partir de mensagem real) e migrations.

## Endpoints (resumo)

| Grupo | Rotas |
|---|---|
| Auth | `POST /api/auth/setup-super-admin`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/recover`, `POST /api/auth/reset`, `GET /api/auth/me` |
| Restaurantes | `GET/POST /api/restaurants`, `GET/PATCH/DELETE /api/restaurants/:id`, `POST /api/restaurants/:id/activate|deactivate`, `POST /api/restaurants/:id/users` |
| Menu | `GET/POST/PATCH/DELETE /api/menu/categories`, `GET/POST/PATCH/DELETE /api/menu/products` |
| Pedidos | `GET/POST /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/advance`, `POST /api/orders/:id/cancel` |
| Clientes | `GET/POST /api/customers` |
| Pagamentos | `GET /api/payments`, `POST /api/payments/:id/approve`, `POST /api/payments/:id/reject` |
| Cozinha | `GET /api/kitchen` (Kanban), `GET /api/dashboard` (KPIs) |
| WhatsApp | `GET/PUT /api/whatsapp/config`, `GET/POST /api/whatsapp/webhook` |
| Auditoria | `GET /api/audit` |

Papéis: `super_admin` (plataforma), `owner` (dono), `manager`
(gerente), `kitchen` (cozinha). Cada rota verifica papel + tenant.

## WhatsApp Cloud API — status e bloqueios

Implementado: configuração por tenant (sem token no banco),
verificação `hub.challenge`, validação HMAC `X-Hub-Signature-256`,
parsing de mensagem em linguagem natural contra o cardápio real e
criação do pedido no tenant certo; notificações registradas como
`pendente` quando não há token para envio.

**Bloqueio externo (não resolvível com código):** o envio real e a
conexão de produção exigem do dono: conta Meta Developer, Business
Portfolio com verificação empresarial, número comercial por
restaurante e token permanente do System User (`WA_ACCESS_TOKEN`).
Sem `WA_APP_SECRET`/`WA_VERIFY_TOKEN`, o webhook responde 503
(`webhook_nao_configurado`). Sem token, nenhuma mensagem é enviada —
o pedido via webhook ainda é criado e a notificação fica pendente.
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

Nada aqui está provisionado ou hospedado — o que existe é o código,
as migrations e os testes contra um PostgreSQL local. Para colocar
em produção com R$ 0,00, o dono precisa criar (contas gratuitas,
sem cartão, com termos que permitam uso comercial — verificado em
`research_notes/pedidoflow-free-tiers.md`):

1. **Banco PostgreSQL gerenciado** com uso comercial permitido
   (ex.: Neon Free ou Supabase Free — atenção: Supabase Free pausa
   após 1 semana sem uso e não tem backup automático; Neon Free
   escala para zero após 5 min sem uso). Aplicar as migrations com
   `psql "$DATABASE_URL" -f db/migrations/*.sql` e criar o papel da
   aplicação com os GRANTs acima.
2. **Hospedagem da API** com uso comercial permitido (ex.: Netlify
   Free ou Cloudflare Pages/Workers Free; o Vercel Hobby **proíbe**
   uso comercial e por isso não serve). Configurar `DATABASE_URL`,
   `COOKIE_SECURE=true` e os segredos do WhatsApp como variáveis de
   ambiente do provedor — nunca no repositório.
3. **Conta Meta** (ver seção WhatsApp acima).
4. **Frontend web de produção:** a API está completa, mas ainda não
   há uma interface web de produção conectada a ela (a pasta
   `public/` é a demonstração estática antiga, com dados no
   navegador — não usar como produção).

## Segurança — resumo

- HTTPS: obrigação do provedor de hospedagem (a API escuta HTTP
  local; em produção, terminar TLS no provedor/reverse proxy).
- Segredos só em variáveis de ambiente (`.env.example` documenta
  todas); `.gitignore` cobre `.env` e `node_modules/`.
- Erros: respostas genéricas ao cliente (`erro interno do servidor`),
  detalhes só no log do servidor.
- Auditoria: `audit_logs` registra login, registro, CRUD de
  restaurante, aprovação/recusa de PIX, cancelamento e alterações
  de cardápio, com ator e tenant.
