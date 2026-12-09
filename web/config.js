// PedidoFlow — produção — configuração do cliente web.
//
// API_BASE_URL: base da API de produção.
// Padrão relativo '/api': o servidor Node (server/index.js) serve
// este cliente na mesma origem, então as chamadas usam o mesmo
// host/porta da API e o cookie de sessão (HttpOnly) funciona.
// Para apontar para outra origem, altere aqui para a URL completa
// da API (ex.: 'https://api.seu-dominio.com/api') — nesse caso o
// servidor da API precisa aceitar a origem (CORS), o que hoje NÃO
// está configurado; prefira servir o cliente pela própria API.
window.PEDIDOFLOW_API_BASE = '/api';
