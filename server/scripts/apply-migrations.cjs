'use strict';
// PedidoFlow — produção — aplica as migrations no Neon via driver HTTP.
// Uso:
//   node server/scripts/apply-migrations.mjs --uri-file /tmp/neon-uri.txt
//   (ou DATABASE_URL no ambiente; a URI nunca é impressa nem gravada
//   no repositório. O arquivo de URI em /tmp é apagado ao final.)
// O driver HTTP não aceita vários comandos numa só query ("cannot
// insert multiple commands into a prepared statement"), por isso cada
// arquivo é dividido em comandos individuais — respeitando strings,
// comentários e blocos $$ ... $$ — e aplicado como uma transação
// (um arquivo = uma transação; idempotente: pode rodar de novo).

const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'db', 'migrations');

/** Divide SQL em comandos, sem cortar dentro de strings, comentários
 *  ou blocos dollar-quoted ($$ ... $$ ou $tag$ ... $tag$). */
function splitStatements(sql) {
  const out = [];
  let buf = '';
  let i = 0;
  const n = sql.length;
  let state = 'normal'; // normal | squote | dquote | linecomment | blockcomment | dollar
  let dollarTag = '';
  let blockDepth = 0;

  while (i < n) {
    const c = sql[i];
    const next = i + 1 < n ? sql[i + 1] : '';
    if (state === 'normal') {
      if (c === '-' && next === '-') { state = 'linecomment'; buf += c + next; i += 2; continue; }
      if (c === '/' && next === '*') { state = 'blockcomment'; blockDepth = 1; buf += c + next; i += 2; continue; }
      if (c === "'") { state = 'squote'; buf += c; i++; continue; }
      if (c === '"') { state = 'dquote'; buf += c; i++; continue; }
      if (c === '$') {
        const m = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
        if (m) { state = 'dollar'; dollarTag = m[0]; buf += dollarTag; i += dollarTag.length; continue; }
        buf += c; i++; continue;
      }
      if (c === ';') {
        buf += c;
        const stmt = buf.trim();
        if (stmt) out.push(stmt);
        buf = '';
        i++;
        continue;
      }
      buf += c; i++; continue;
    }
    if (state === 'linecomment') {
      buf += c; i++;
      if (c === '\n') state = 'normal';
      continue;
    }
    if (state === 'blockcomment') {
      buf += c;
      if (c === '/' && next === '*') { blockDepth++; buf += next; i += 2; continue; }
      if (c === '*' && next === '/') { buf += next; i += 2; blockDepth--; if (blockDepth === 0) state = 'normal'; continue; }
      i++;
      continue;
    }
    if (state === 'squote') {
      buf += c;
      if (c === "'") {
        if (next === "'") { buf += next; i += 2; continue; }
        state = 'normal';
      }
      i++;
      continue;
    }
    if (state === 'dquote') {
      buf += c;
      if (c === '"') {
        if (next === '"') { buf += next; i += 2; continue; }
        state = 'normal';
      }
      i++;
      continue;
    }
    if (state === 'dollar') {
      if (sql.startsWith(dollarTag, i)) { buf += dollarTag; i += dollarTag.length; state = 'normal'; continue; }
      buf += c; i++;
      continue;
    }
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  if (state !== 'normal') throw new Error(`SQL malformado: estado final ${state}`);
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  let uriFile = null;
  let uri = process.env.DATABASE_URL || '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--uri-file') uriFile = args[++i];
  }
  if (uriFile) uri = fs.readFileSync(uriFile, 'utf8').trim();
  if (!uri) throw new Error('informe --uri-file ou DATABASE_URL');
  if (!uri.includes('neon.tech')) throw new Error('esta ferramenta só aplica migrations no Neon');

  const sql = neon(uri);
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  if (files.length === 0) throw new Error('nenhuma migration encontrada');
  const applied = [];
  try {
    for (const file of files) {
      const text = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const statements = splitStatements(text);
      // Uma transação por arquivo (o driver aceita o array estático).
      await sql.transaction(statements.map((s) => sql.query(s)));
      applied.push({ file, statements: statements.length });
    }
    const tables = await sql.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
    );
    const policies = await sql.query(
      "SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'public'",
    );
    const functions = await sql.query(
      "SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname LIKE 'auth_%' ORDER BY proname",
    );
    const version = await sql.query('SELECT version() AS v');
    console.log(JSON.stringify({
      applied,
      public_tables: tables.map((t) => t.table_name),
      rls_policies: policies[0].n,
      auth_functions: functions.map((f) => f.proname),
      pg_version: String(version[0].v).slice(0, 60),
    }, null, 2));
  } finally {
    if (uriFile) { try { fs.unlinkSync(uriFile); } catch {} }
  }
}

main().catch((err) => {
  console.error('FALHA:', err.message.slice(0, 500));
  process.exit(1);
});
