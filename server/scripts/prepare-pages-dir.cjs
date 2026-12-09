'use strict';
// PedidoFlow — produção — prepara o diretório do Cloudflare Pages.
// Uso:
//   node server/scripts/prepare-pages-dir.cjs --api-base-url https://pedidoflow-api.<subdominio>.workers.dev --out-dir /tmp/pedidoflow-web
// A base é a ORIGEM da API, sem o sufixo '/api' (o cliente já inclui
// '/api' em todos os caminhos). Por segurança, um '/api' final é
// removido aqui também: sem isso as chamadas viram '/api/api/...'
// e a API responde 404 'rota não encontrada'.
// Copia web/ para o diretório de saída e gera config.js apontando
// para a API implantada (Worker). Nada de segredo vai para o Pages:
// o cliente só guarda o token de sessão em sessionStorage.
// Depois: npx wrangler pages deploy <out-dir> --project-name pedidoflow-web

const fs = require('fs');
const path = require('path');

function main() {
  const args = process.argv.slice(2);
  let apiBase = '';
  let outDir = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--api-base-url') apiBase = args[++i];
    if (args[i] === '--out-dir') outDir = args[++i];
  }
  if (!apiBase || !outDir) throw new Error('informe --api-base-url e --out-dir');
  if (!/^https:\/\//.test(apiBase)) throw new Error('API_BASE_URL deve ser https');
  // Normaliza a base: sem barra final e sem sufixo '/api' (o cliente
  // já inclui '/api' em cada caminho).
  apiBase = apiBase.replace(/\/$/, '').replace(/\/api$/, '');
  const webDir = path.join(__dirname, '..', '..', 'web');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(webDir)) {
    if (f === 'config.js') continue;
    fs.copyFileSync(path.join(webDir, f), path.join(outDir, f));
  }
  fs.writeFileSync(
    path.join(outDir, 'config.js'),
    `// Gerado por server/scripts/prepare-pages-dir.cjs — não editar à mão.\nwindow.PEDIDOFLOW_API_BASE = ${JSON.stringify(apiBase.replace(/\/$/, ''))};\n`,
  );
  console.log(JSON.stringify({ outDir, apiBase, files: fs.readdirSync(outDir).sort() }, null, 2));
}

main();
