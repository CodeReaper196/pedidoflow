# PedidoFlow — repositório local (MVP)

SaaS multi-tenant de pedidos para restaurantes via WhatsApp, em PT-BR e BRL.
Custo até aqui: **R$ 0,00** — nenhuma conta criada, nenhum serviço pago ativado,
nenhum pacote instalado (zero dependências externas).

> Este repositório é o **código de domínio + integração WhatsApp + schema**.
> O aplicativo navegável (dashboard, cardápio, pedidos, KDS, Super Admin e
> simulador de WhatsApp) foi entregue como artefato hospedado dentro do Muse
> (`pedidoflow`). Repositório: https://github.com/CodeReaper196/pedidoflow.

## Como abrir o aplicativo (navegável, sem instalar nada)

Basta abrir `public/index.html` no navegador, ou servir a pasta `public`
com qualquer servidor estático, por exemplo:

```bash
cd ~/workspace/pedidoflow/code
python3 -m http.server 8000 --directory public
# abrir http://localhost:8000/ no navegador
```

O aplicativo é uma página única (`public/index.html`), sem dependências
externas e sem CDN: landing, login, dashboard com KPIs, cardápio (CRUD),
pedidos (busca, filtro, cancelamento com motivo, avanço de status),
clientes, pagamentos (PIX com aprovação manual e auditoria), configurações,
KDS Kanban em 6 colunas com som de novo pedido, Super Admin (com CRUD
completo de restaurantes) e simulador de WhatsApp.

### Acesso — sem contas de demonstração (correção de privacidade, 09/12/2026)

A tela pública de login é genérica: só campos de e-mail e senha, botão
“Entrar” e botão “Criar conta do meu restaurante”. **Não há nenhuma conta
fixa, nenhuma lista de contas, nenhum botão de acesso rápido e nenhuma
senha exibida na interface pública.** As antigas contas de demonstração
foram removidas do código e do README.

- **Primeiro uso**: uma tela de configuração inicial pede que o dono
  defina o acesso do Super Admin (e-mail + senha escolhidos por ele).
  Depois disso essa tela some e as credenciais nunca são exibidas.
- **Super Admin**: acesso separado e discreto (“Acesso do Super Admin”),
  só com e-mail e senha — sem credenciais exibidas em nenhuma tela.
- **Dono de restaurante**: cria sua conta pelo auto-registro (cadastro do
  restaurante + e-mail único + senha escolhida por ele). Cada restaurante
  nasce como tenant isolado, com dados próprios e vazios.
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
npm test        # node --test "tests/*.test.js" (testes de domínio e WhatsApp)
npm run build   # node --check src/domain.js && node --check src/whatsapp.js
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

## Arquitetura escolhida (produção futura)

- **Front + API**: Next.js (TypeScript) — deploy em Vercel.
- **Banco + Auth + Storage**: Supabase Free (Postgres, RLS, Auth).
- **WhatsApp**: Meta WhatsApp Cloud API oficial (nunca automação não oficial).

### Ressalvas verificadas (09/12/2026, ver `../research_notes/pedidoflow-free-tiers.md`)

- **Vercel Hobby proíbe uso comercial** (receber pagamentos, anunciar
  produto/serviço). Para um SaaS cobrando restaurantes, o correto seria o
  Pro (US$ 20/mês) ou alternativa comercialmente permitida (Netlify Free ou
  Cloudflare Pages). O Hobby serve para MVP de demonstração/teste, não para
  produção comercial.
- **Supabase Free pausa após 1 semana de inatividade** e não tem backup
  automático (500 MB de banco, 50 mil MAU de Auth, 1 GB de storage).
- **WhatsApp em produção cobra por mensagem** no Brasil (utility/service
  US$ 0,0068; marketing US$ 0,0625, desde 01/10/2026), após 1.000 mensagens
  de serviço gratuitas/mês/número. Número de teste: até 5 destinatários.

## O que falta para produção (depende do dono)

1. **Contas do dono** (o agente não cria contas com dados do dono):
   GitHub, Vercel e Supabase (todas gratuitas, sem cartão, para o MVP).
2. **WhatsApp ao vivo**: conta Meta Developer, Business Portfolio,
   verificação empresarial (2–7 dias úteis), número comercial por
   restaurante e forma de pagamento na Meta; depois configurar
   `phone_number_id` + token permanente (System User) por restaurante.
3. Aplicar `migrations/001_init.sql` no banco Supabase/Neon, ligar o
   front Next.js a esse schema e apontar o webhook HTTPS para a API.
4. Decisão comercial: manter o MVP como demonstração gratuita ou migrar
   a hospedagem para plano comercialmente permitido / pago (ver ressalvas).

## Status

- Aplicativo navegável (`public/index.html`): **implementado** — landing,
  login, dashboard, cardápio, pedidos, clientes, pagamentos, configurações,
  KDS e simulador de WhatsApp; dados em localStorage por restaurante.
- CRUD de restaurantes no Super Admin: **implementado e testado** — botão
  “Adicionar restaurante”, edição, ativar/desativar sem apagar dados,
  exclusão com confirmação digitando o nome exato e criação da conta do
  dono com e-mail único; restaurante desativado não faz login.
  Teste: `tests/admin-crud.test.js` (fluxo completo, 27/27 testes no total).
- Privacidade do login (correção de 09/12/2026): **implementado e testado**
  — tela de login genérica sem credenciais, auto-registro do dono,
  Super Admin definido na configuração inicial e separado, logout total,
  migração que descarta bancos antigos com contas fixas, e banner
  “VERSÃO DEMONSTRAÇÃO” em todas as telas. Teste:
  `tests/security-privacy.test.js` (dois armazenamentos independentes
  simulando dois navegadores). O aplicativo **não** é produção: sem
  autenticação central e sem banco no servidor.
- Código de domínio, integração WhatsApp, schema e testes: **implementado e testado localmente**.
- Banco provisionado: **não** (nenhuma conta criada).
- Deploy público: **não** (nenhuma URL inventada).
- GitHub: https://github.com/CodeReaper196/pedidoflow (código enviado em 09/12/2026; o push de `public/index.html` é feito pelo agente principal).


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
npm test    # 27 testes antigos + 32 testes do servidor (PostgreSQL real)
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
