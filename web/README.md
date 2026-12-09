# PedidoFlow — cliente web de produção

Cliente web do SaaS (pasta `web/`), sem dependências externas e sem
CDN: `index.html` + `app.js` + `styles.css`, com a base da API em
`config.js` (`window.PEDIDOFLOW_API_BASE`, padrão relativo `/api`).

O cliente fala **somente** com a API de produção. Autenticação por
token de sessão (Bearer e cookie HttpOnly da API); o token fica em
`sessionStorage` apenas enquanto a aba está aberta — o
`sessionStorage` **não** é um banco: nenhum dado de restaurante,
pedido ou cliente é guardado no navegador. Sem dados fixos de
demonstração e sem credenciais exibidas na tela de login.

## Telas

- Login genérico (e-mail + senha), registro de dono (cria o
  restaurante + a conta), primeiro acesso do Super Admin (só uma
  vez), recuperação e redefinição de senha, logout (revoga a sessão
  no servidor).
- Painel (KPIs do dia), Cardápio (categorias e produtos com tamanhos,
  sabores e adicionais), Pedidos (criar, listar com filtro, avançar,
  cancelar com motivo), Clientes, Pagamentos (PIX pendente com
  aprovação/recusa manual — o PIX nunca é confirmado
  automaticamente), Cozinha (Kanban), Configurações do restaurante,
  WhatsApp (configuração da Cloud API, sem token na tela) e Super
  Admin (CRUD de restaurantes e donos) e Auditoria.
- Banner fixo: "VERSÃO DE PRODUÇÃO — requer API e PostgreSQL".

## Como rodar localmente com a API

Pré-requisitos: Node.js 24+ e PostgreSQL 16+ (ver `server/README.md`).

```bash
# 1. Banco de desenvolvimento (como superusuário do Postgres)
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
export DATABASE_URL='postgres://pedidoflow_app:SENHA_FORTE@localhost:5432/pedidoflow'

# 3. Subir API + cliente web (mesma origem, sem CORS)
npm start   # http://localhost:3000 — abre o cliente web; a API fica em /api

# 4. Primeiro uso (nenhuma conta fixa existe)
# Na tela inicial, use "Primeiro acesso do Super Admin" para criar a
# conta da plataforma; depois, donos se cadastram em "Criar conta do
# meu restaurante" ou são criados pelo Super Admin.
```

Para apontar o cliente para outra origem da API, edite
`web/config.js` (`API_BASE_URL`); nesse caso o servidor da API
precisa aceitar a origem (CORS), o que hoje **não** está
configurado — prefira servir o cliente pela própria API, como no
passo 3.

## Testes

```bash
npm test            # 27 testes antigos + testes do servidor (inclui o e2e)
npm run test:server # só o servidor
```

O teste de ponta a ponta (`server/tests/e2e-two-owners.test.js`)
sobe a API de verdade contra o PostgreSQL local e executa via HTTP:
setup do Super Admin, registro e login de dois donos, pedidos,
isolamento entre tenants, PIX bloqueando o preparo, aprovação
liberando, ciclo até concluído e logout revogando a sessão.

## O que falta para implantar

Nada aqui está provisionado ou hospedado — o pacote é código +
migrations + testes. Para produção com R$ 0,00, o dono precisa
criar (contas gratuitas, sem cartão, com termos que permitam uso
comercial — ver `server/README.md` e
`research_notes/pedidoflow-free-tiers.md`):

1. **Banco PostgreSQL gerenciado** com uso comercial permitido
   (ex.: Neon Free ou Supabase Free, com as ressalvas de pausa e
   backup documentadas em `server/README.md`); aplicar as
   migrations e criar o papel da aplicação.
2. **Hospedagem** com uso comercial permitido (ex.: Netlify Free
   ou Cloudflare Pages/Workers Free; o Vercel Hobby **proíbe** uso
   comercial); subir `server/` + `web/` no mesmo processo
   (`npm start`) e configurar `DATABASE_URL`, `COOKIE_SECURE=true`
   e os segredos do WhatsApp como variáveis de ambiente.
3. **Conta Meta** para o WhatsApp ao vivo (verificação
   empresarial, número comercial, token permanente).
4. **SMTP** para o envio do token de recuperação de senha.
