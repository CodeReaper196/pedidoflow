# PedidoFlow — SaaS de pedidos para restaurantes via WhatsApp

SaaS multi-tenant em PT-BR e BRL. Custo até aqui: **R$ 0,00** — nenhuma
conta criada, nenhum serviço pago ativado.

> Este repositório é o **código de domínio + integração WhatsApp + schema**.
> O aplicativo navegável (dashboard, cardápio, pedidos, KDS, Super Admin e
> simulador de WhatsApp) foi entregue como artefato hospedado dentro do Muse
> (`pedidoflow`). Repositório: https://github.com/CodeReaper196/pedidoflow.

## Mapa do pacote de produção

```
pedidoflow/code/
├── package.json          # Node 24, scripts test/build/start
├── README.md             # este arquivo
├── .gitignore
├── server/               # API DE PRODUÇÃO (Node stdlib + pg, sem framework)
│   ├── index.js          # entrypoint: API + cliente web na mesma origem
│   ├── .env.example      # variáveis necessárias (nunca commitar .env)
│   ├── README.md         # como rodar, endpoints, segurança, bloqueios
│   ├── src/              # app.js (rotas), auth.js, crypto.js, db.js,
│   │                     #   audit.js, validation.js
│   └── tests/            # auth, isolation, orders, whatsapp, migrations
│                         #   + e2e-two-owners (ponta a ponta, dois donos)
├── web/                  # CLIENTE WEB DE PRODUÇÃO (sem dependências, sem CDN)
│   ├── index.html        # login genérico, painel, cardápio,
│   ├── app.js            #   pedidos, clientes, pagamentos, KDS, config,
│   ├── styles.css        #   WhatsApp, Super Admin, auditoria
│   ├── config.js         # API_BASE_URL (padrão relativo '/api')
│   └── README.md         # como rodar localmente com a API
├── db/migrations/        # 001 schema + RLS, 002 auth/sessões/auditoria,
│                         #   003 correção (order_items.created_at)
├── src/                  # domínio: total, validação, regra PIX, tenant isolation
│                         #   + parser/montagem da WhatsApp Cloud API
├── migrations/001_init.sql  # histórico (espelho do schema original)
├── public/               # DEMONSTRAÇÃO ESTÁTICA ANTIGA — não é produção
│   └── index.html        #   (dados no navegador; ver limitação abaixo)
└── tests/                # domínio, WhatsApp, admin-crud, security-privacy
```

**Produção = `server/` + `web/` + `db/migrations/`.** O servidor
(`npm start`) sobe a API e serve o cliente web na mesma origem
(`http://localhost:3000`), sem CORS e sem dependências externas.
`public/` é só a demonstração antiga e **não** faz parte da produção.

## Como rodar a versão de produção localmente

Pré-requisitos: Node.js 24+ e PostgreSQL 16+ (ver `server/README.md`).

```bash
cd ~/workspace/pedidoflow/code
npm install
# Banco local: criar papel/banco, aplicar db/migrations/001, 002 e 003
export DATABASE_URL='postgres://pedidoflow_app:SENHA_FORTE@localhost:5432/pedidoflow'
npm start   # http://localhost:3000 — cliente web de produção + API em /api
# Primeiro uso: na tela inicial, "Primeiro acesso do Super Admin"
# (só funciona uma vez); depois, o Super Admin cria os restaurantes
# e as contas dos donos.
npm test    # testes antigos + testes do servidor (inclui o e2e de dois donos)
npm run build
```

### Acesso — sem contas de demonstração (correção de privacidade, 09/12/2026)

A tela pública de login é genérica: só campos de e-mail e senha e botão
“Entrar”. **Não há nenhuma conta fixa, nenhuma lista de contas, nenhum
botão de acesso rápido, nenhum auto-registro e nenhuma senha exibida na
interface pública.** As antigas contas de demonstração foram removidas
do código e do README.

- **Primeiro uso**: uma tela de configuração inicial pede que o dono
  defina o acesso do Super Admin (e-mail + senha escolhidos por ele).
  Depois disso essa tela some e as credenciais nunca são exibidas.
- **Super Admin**: acesso separado e discreto (“Acesso do Super Admin”),
  só com e-mail e senha — sem credenciais exibidas em nenhuma tela.
- **Dono de restaurante**: a conta é criada pelo Super Admin (cadastro
  do restaurante + e-mail único + senha). O dono entra com essa conta e
  configura o restaurante. Cada restaurante nasce como tenant isolado,
  com dados próprios e vazios.
- **Logout** limpa a sessão por completo; um novo navegador/perfil começa
  na tela de login genérica, sem sessão nem dados de outro dono.
- **Isolamento**: cada dono só vê/edita/exclui os dados do seu restaurante
  (checagem por `restaurant_id` em todas as operações, inclusive nas de
  escrita — preço, ativar/desativar produto, avançar/cancelar pedido,
  aprovar/recusar PIX). Bancos antigos, da versão com contas fixas, são
  descartados automaticamente na abertura (`load()`).

Dados iniciais: nenhum restaurante pré-criado. O dono cria o seu pelo
cadastro e depois monta o cardápio no painel.

### Super Admin — CRUD de restaurantes

No painel do Super Admin há o botão **“＋ Adicionar restaurante”**, que abre
o formulário com nome (obrigatório), CNPJ (opcional), nome do dono,
telefone, e-mail, endereço e a **conta do dono** (e-mail de login + senha,
obrigatórios; e-mail único em toda a plataforma). Todo restaurante novo
nasce com seu próprio tenant isolado e vazio (cardápio, pedidos, clientes
e pagamentos próprios).

- **Editar**: altera nome, CNPJ, dono, telefone, e-mail e endereço (e o
  e-mail/senha de login do dono, se preenchidos) sem perder nenhum dado.
- **Ativar/Desativar**: não apaga os dados; o restaurante desativado não
  consegue fazer login (`tryLogin` bloqueia com “restaurante desativado”)
  e aparece como Inativo; reativar restaura o acesso com tudo intacto.
- **Excluir**: só após confirmação em duas etapas — é preciso digitar o
  nome exato do restaurante e clicar em “Excluir definitivamente”. A
  exclusão remove o restaurante, a conta do dono e todos os dados daquele
  tenant, sem tocar nos outros restaurantes.

Fluxo testado automaticamente em `tests/admin-crud.test.js`: criar →
login do dono → isolamento → editar → desativar (login bloqueado) →
reativar → excluir com nome errado (recusado) → excluir com nome exato.

### Limitação honesta desta versão estática

**VERSÃO DEMONSTRAÇÃO — sem autenticação central e sem banco de dados
no servidor; os dados ficam no navegador de quem acessa. Não é um SaaS
pronto para produção.**

Os dados ficam no navegador do visitante (localStorage). O armazenamento
no navegador **não** oferece segurança multi-tenant de servidor: o
isolamento aqui é feito no código da página e qualquer pessoa com acesso
ao navegador pode ler o que está gravado nele. Não há login real com
senha criptografada nesta versão. O schema PostgreSQL em
`migrations/001_init.sql` é o banco da versão com servidor (Next.js +
Supabase), onde o isolamento seria imposto pelo banco (RLS). O WhatsApp
ao vivo está BLOQUEADO por requisito externo (conta Meta, verificação
empresarial, número comercial e token do dono); o que existe aqui é o
simulador, que vende só o cardápio real e cria pedidos de verdade.

## Como rodar os testes

Pré-requisito: Node.js 24+ (sem `npm install` — não há dependências).

```bash
cd ~/workspace/pedidoflow/code
npm test        # testes antigos (27) + testes do servidor (inclui o e2e)
npm run build   # node --check em src/, web/ e server/
```

## Estrutura

```
pedidoflow/code/
├── package.json          # Node 24, sem dependências, scripts test/build
├── README.md
├── .gitignore
├── public/
│   └── index.html        # aplicativo navegável completo (SPA estática, sem CDN)
├── src/
│   ├── domain.js         # total, validação contra cardápio, regra PIX, tenant isolation
│   ├── whatsapp.js       # parser de linguagem natural, payload Cloud API, HMAC do webhook
│   └── schema.sql        # schema PostgreSQL multi-tenant (espelho de migrations/001)
├── migrations/
│   └── 001_init.sql      # migration 001 — schema + políticas RLS por tenant
└── tests/
    ├── domain.test.js    # total, desconto, inativo, tamanho inválido, PIX, tenant
    ├── whatsapp.test.js  # parser, meio a meio, payload, HMAC, verificação webhook
    ├── admin-crud.test.js # CRUD de restaurantes: criar, login, isolamento, editar, desativar/reativar, excluir com confirmação (carrega o script real de public/index.html num contexto vm)
    └── security-privacy.test.js # privacidade: login genérico sem credenciais, dois donos em sessões separadas, logout, dono desativado, Super Admin separado (dois armazenamentos independentes)
```

## Regras de domínio implementadas (e testadas)

- **Total em centavos**: itens + adicionais + taxa de entrega − desconto, nunca negativo.
- **Preço nunca inventado**: o total é calculado a partir do cardápio real
  (preço por tamanho); preço vindo do cliente é ignorado.
- **Validação**: produto ativo, tamanho/sabor/adicional existentes, quantidade ≥ 1.
- **PIX**: pedido PIX só entra em produção após pagamento `confirmado` ou
  `aprovado_manualmente`. Dinheiro e cartão na entrega entram conforme a
  configuração do restaurante. Comprovante enviado pelo cliente **não** é
  prova de pagamento.
- **Tenant isolation**: toda função recebe `restaurantId` e rejeita dados de
  outro restaurante; no banco, RLS por `restaurant_id` (ver `migrations/001_init.sql`).
- **WhatsApp**: parser determinístico (ex.: “quero uma pizza grande de
  calabresa e uma coca” → itens estruturados, validados contra o cardápio),
  suporte a meio a meio, montagem do payload
  `POST graph.facebook.com/<phone_number_id>/messages` **sem enviar nada**,
  e validação HMAC (`X-Hub-Signature-256`) do webhook.
  **Nenhum token é versionado**: token real vive só em variável de ambiente.

## Arquitetura implementada (produção)

- **API**: Node.js 24 (stdlib + `pg`), sem framework — `server/`; e
  entrada fetch para Cloudflare Workers — `server/worker.mjs`
  (mesmas rotas, mesmo RLS, driver do Neon via WebSocket).
- **Banco**: PostgreSQL 16 com Row Level Security forçado em todas as
  tabelas de tenant — `db/migrations/`; em produção, **Neon Free**
  (PostgreSQL 18, projeto `pedidoflow`, São Paulo) com o papel da
  aplicação `pf_app` (sem `BYPASSRLS` — ver `server/README.md`).
- **Cliente web**: HTML/CSS/JS sem dependências, servido pela própria
  API na mesma origem — `web/`; em produção, no Cloudflare Pages
  apontando para o Worker.
- **WhatsApp**: Meta WhatsApp Cloud API oficial (nunca automação não oficial).

### Ressalvas verificadas (09/12/2026, ver `../research_notes/pedidoflow-free-tiers.md`)

- **Vercel Hobby proíbe uso comercial** (receber pagamentos, anunciar
  produto/serviço). Para um SaaS cobrando restaurantes, o correto seria o
  Pro (US$ 20/mês) ou alternativa comercialmente permitida (Netlify Free ou
  Cloudflare Pages/Workers). O Hobby serve para MVP de demonstração/teste, não para
  produção comercial.
- **Supabase Free pausa após 1 semana de inatividade** e não tem backup
  automático (500 MB de banco, 50 mil MAU de Auth, 1 GB de storage).
  Neon Free escala para zero após 5 min sem uso.
- **WhatsApp em produção cobra por mensagem** no Brasil (utility/service
  US$ 0,0068; marketing US$ 0,0625, desde 01/10/2026), após 1.000 mensagens
  de serviço gratuitas/mês/número. Número de teste: até 5 destinatários.

## Implantação em produção (2026-12-09)

**IMPLANTADO e TESTADO no ar** — R$ 0,00, nenhum serviço pago ativado,
nenhum dado de pagamento informado.

- **Site (frontend):** https://pedidoflow-web.pages.dev
- **API (Worker):** https://pedidoflow-api.silvioteed.workers.dev
- Worker `pedidoflow-api` (bundle `server/worker.bundle.js`, gerado por
  wrangler 4.172.1) + Pages `pedidoflow-web`, na conta Cloudflare do dono
  (silvioteed@gmail.com), com `DATABASE_URL` guardada como segredo do
  Worker (papel `pf_app`, sem BYPASSRLS). Deploy feito com o token de API
  `PedidoFlow-Production-Deploy` (Edit Cloudflare Workers + Pages: Edit),
  usado uma única vez e não guardado em arquivo nem no repositório.
- **Banco:** Neon Free, projeto `pedidoflow`, São Paulo, PostgreSQL 18,
  migrations 001–003 aplicadas (17 tabelas, 17 políticas RLS).
- **Teste em produção (2026-12-09):** 20/20 verificações — dois donos em
  restaurantes diferentes, pedidos PIX (R$ 58,99) e dinheiro (R$ 45,00)
  com total calculado no servidor, isolamento de leitura e escrita
  (404 entre tenants), PIX pendente bloqueando o preparo com 409
  `pagamento_pendente`, aprovação manual liberando o ciclo até
  concluído, logout revogando a sessão (401). Dados de teste removidos
  depois (`server/scripts/cleanup-prod-test.cjs`); banco entregue com
  **0 restaurantes e 0 usuários**.
- **Correção do site (2026-12-09, após o deploy):** o site abria, mas
  ficava em "Carregando…" e mostrava "Rota não encontrada". Causa: a
  base da API terminava em '/api' e cada chamada do cliente já inclui
  '/api' — as URLs viravam '/api/api/...' (404). Corrigido em
  `web/config.js` (base é a origem, sem '/api'),
  `server/scripts/prepare-pages-dir.cjs` (normaliza a base) e `web/app.js`
  (proteção que remove um '/api' final). Segundo problema, no mesmo
  dia: após criar o Super Admin, a sessão se perdia — o cookie é
  SameSite=Lax e não atravessa Pages -> Workers; o setup passou a
  devolver o token no corpo e o cliente o guarda como Bearer, igual ao
  login. Teste de ponta a ponta no navegador (15:15–15:17 -03): tela de
  login, criação do Super Admin (permanece logado), criação de conta de
  dono, login do dono e login do Super Admin — 5/5 passos, sem erros.
  Contas de teste removidas depois; banco novamente com 0 restaurantes
  e 0 usuários. Código no GitHub (commit ebe170a9).
- **Primeiro acesso do dono:** abrir o site e criar o Super Admin com
  o e-mail e a senha da sua escolha (o setup só existe enquanto não há
  Super Admin). Nenhuma conta foi pré-criada.

## O que ainda falta (bloqueios externos exatos)

1. **Conta Meta** para o WhatsApp ao vivo: conta Developer, Business
   Portfolio, verificação empresarial (2–7 dias úteis), número
   comercial por restaurante e token permanente (System User).
2. **SMTP** para o envio do token de recuperação de senha (o fluxo
   existe; o envio depende de um provedor configurado pelo dono).
3. **Super Admin inicial:** a criar pelo dono no primeiro acesso ao site.

## Status

- Cliente web de produção (`web/`): **implementado** — login genérico,
  conta de dono criada pelo Super Admin, primeiro acesso do Super Admin,
  recuperação de senha, painel, cardápio, pedidos, clientes, pagamentos
  com aprovação manual do PIX, KDS, configurações, WhatsApp, Super Admin
  e auditoria; fala somente com a API de produção (token em
  `sessionStorage` apenas como sessão — nenhum dado fica no navegador).
- Servidor de produção (`server/` + `db/migrations/`): **implementado e
  testado** — auth real (scrypt, sessões, RBAC), PostgreSQL com RLS,
  webhook do WhatsApp com HMAC e trilha de auditoria. Teste de ponta a
  ponta com dois donos em `server/tests/e2e-two-owners.test.js`.
- Aplicativo navegável (`public/index.html`): **demonstração antiga** —
  landing, login, dashboard, cardápio, pedidos, clientes, pagamentos,
  configurações, KDS e simulador de WhatsApp; dados em localStorage por
  restaurante. **Não é produção.**
- CRUD de restaurantes no Super Admin: **implementado e testado** — botão
  “Adicionar restaurante”, edição, ativar/desativar sem apagar dados,
  exclusão com confirmação digitando o nome exato e criação da conta do
  dono com e-mail único; restaurante desativado não faz login.
  Teste: `tests/admin-crud.test.js` (fluxo completo, 27/27 testes no total).
- Privacidade do login (correção de 09/12/2026): **implementado e testado**
  — tela de login genérica sem credenciais, sem auto-registro (só o
  Super Admin cria contas), Super Admin definido na configuração
  inicial e separado, logout total,
  migração que descarta bancos antigos com contas fixas, e banner
  “VERSÃO DEMONSTRAÇÃO” em todas as telas. Teste:
  `tests/security-privacy.test.js` (dois armazenamentos independentes
  simulando dois navegadores). O aplicativo **não** é produção: sem
  autenticação central e sem banco no servidor.
- Código de domínio, integração WhatsApp, schema e testes: **implementado e testado localmente**.
- Banco provisionado: **não** (nenhuma conta criada).
- Deploy público: **não** (nenhuma URL inventada).
- GitHub: https://github.com/CodeReaper196/pedidoflow (código enviado em 09/12/2026; o push é feito pelo agente principal).


---

## Versão PRODUÇÃO (API + PostgreSQL) — nova

A pasta `server/` é a API de produção: Node.js + PostgreSQL 16 com
Row Level Security, autenticação real (scrypt + sessões opacas
HttpOnly + recuperação de senha), RBAC (`super_admin`, `owner`,
`manager`, `kitchen`), isolamento multi-tenant no servidor e no
banco, webhook da WhatsApp Cloud API e trilha de auditoria.
Documentação completa em [`server/README.md`](server/README.md).

```bash
npm install
npm test    # 27 testes antigos + 41 testes do servidor, incluindo o e2e de dois donos (PostgreSQL real) — 68 no total
npm run build
npm start   # requer DATABASE_URL (ver server/.env.example)
```

**Status honesto:** o código, as migrations (`db/migrations/`) e os
testes estão prontos e verdes contra um PostgreSQL 16 real instalado
nesta máquina (sem custo). **Nada está provisionado nem hospedado:**
não há URL de produção, banco gerenciado, conta Meta nem envio de
e-mail configurados — esses são bloqueios externos listados em
`server/README.md` (contas gratuitas do dono, sem cartão). A pasta
`public/` continua sendo apenas a demonstração estática antiga
(dados no navegador) e NÃO é a versão de produção.
