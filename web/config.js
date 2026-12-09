// PedidoFlow — produção — configuração do cliente web.
//
// API_BASE_URL: base da API de produção.
//
// CONTRATO: a base é a ORIGEM da API, SEM o sufixo '/api' — todas as
// chamadas do cliente (web/app.js) já incluem o prefixo '/api' no
// caminho (ex.: '/api/auth/login'). Se a base terminasse em '/api',
// as URLs ficariam '/api/api/...' e a API responderia 404
// 'rota não encontrada'.
// Padrão vazio (''): mesma origem — o servidor Node (server/index.js)
// serve este cliente junto com a API, então as chamadas usam o mesmo
// host/porta e o cookie de sessão (HttpOnly) funciona.
// Para apontar para outra origem, use a URL completa da API SEM '/api'
// (ex.: 'https://pedidoflow-api.exemplo.workers.dev') — nesse caso o
// servidor da API precisa aceitar a origem (CORS); o Worker de
// produção já aceita https://pedidoflow-web.pages.dev.
// O script server/scripts/prepare-pages-dir.cjs gera este arquivo
// para o deploy no Cloudflare Pages e normaliza a base.
window.PEDIDOFLOW_API_BASE = '';
