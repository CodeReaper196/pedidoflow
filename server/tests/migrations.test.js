'use strict';
// PedidoFlow — produção — testes das migrations.
// Verificam que o SQL enviado contém as proteções de verdade (RLS em
// todas as tabelas de tenant, FORCE ROW LEVEL SECURITY, políticas por
// tenant + Super Admin e funções SECURITY DEFINER) e, quando o banco
// é PostgreSQL real, que as políticas existem de fato no catálogo.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startTestServer, stopTestServer } = require('./helpers');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'db', 'migrations');
const TENANT_TABLES = ['categories', 'products', 'product_sizes', 'product_flavors', 'product_toppings', 'customers', 'orders', 'order_items', 'payments', 'payment_events', 'notifications', 'wa_configs', 'wa_conversations'];

let ctx;
test.before(async () => {
  ctx = await startTestServer();
  console.log(`[migrations] banco dos testes: ${ctx.mode} — ${ctx.version}`);
});
test.after(async () => { await stopTestServer(ctx); });

test('migrations contêm RLS + FORCE em todas as tabelas de tenant', () => {
  const sql001 = fs.readFileSync(path.join(MIGRATIONS_DIR, '001_init.sql'), 'utf8');
  for (const t of TENANT_TABLES.filter((t) => t !== 'wa_conversations')) {
    assert.match(sql001, new RegExp(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`), `001 sem RLS em ${t}`);
    assert.match(sql001, new RegExp(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`), `001 sem FORCE RLS em ${t}`);
  }
  assert.match(sql001, /CREATE POLICY tenant_isolation/);
  assert.match(sql001, /app\.is_super_admin/);
  assert.match(sql001, /app\.restaurant_id/);
  const sql004 = fs.readFileSync(path.join(MIGRATIONS_DIR, '004_wa_conversations.sql'), 'utf8');
  assert.match(sql004, /CREATE TABLE IF NOT EXISTS wa_conversations/);
  assert.match(sql004, /ALTER TABLE wa_conversations ENABLE ROW LEVEL SECURITY/);
  assert.match(sql004, /ALTER TABLE wa_conversations FORCE ROW LEVEL SECURITY/);
  assert.match(sql004, /CREATE POLICY tenant_isolation ON wa_conversations/);
});

test('migration 002 contém sessões, recuperação, auditoria e funções SECURITY DEFINER', () => {
  const sql002 = fs.readFileSync(path.join(MIGRATIONS_DIR, '002_auth.sql'), 'utf8');
  assert.match(sql002, /CREATE TABLE IF NOT EXISTS sessions/);
  assert.match(sql002, /CREATE TABLE IF NOT EXISTS password_resets/);
  assert.match(sql002, /CREATE TABLE IF NOT EXISTS audit_logs/);
  assert.match(sql002, /SECURITY DEFINER/);
  assert.match(sql002, /auth_get_user_by_email/);
  assert.match(sql002, /auth_get_password_reset/);
  assert.doesNotMatch(sql002, /senha[^_]*em claro|password.*plain/i);
});

test('nenhuma migration guarda token da Meta ou senha fixa', () => {
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql'));
  for (const f of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8');
    assert.doesNotMatch(sql, /INSERT INTO users.*super_admin/i, `${f} não pode criar Super Admin fixo`);
    assert.doesNotMatch(sql, /wa_token|access_token/i, `${f} não pode ter coluna de token`);
  }
});

test('no PostgreSQL real, as políticas de RLS existem no catálogo', async () => {
  if (ctx.mode !== 'postgres-real') {
    console.log('[migrations] verificação de catálogo pulada: banco é pg-mem (o SQL foi verificado estaticamente acima)');
    return;
  }
  const r = await ctx.pool.query(
    `SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = ANY($1)`,
    [TENANT_TABLES],
  );
  const porTabela = {};
  for (const row of r.rows) porTabela[row.tablename] = (porTabela[row.tablename] || 0) + 1;
  for (const t of TENANT_TABLES) {
    assert.ok(porTabela[t] >= 1, `sem política RLS no catálogo para ${t}`);
  }
  const rls = await ctx.pool.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ANY($1)`,
    [[...TENANT_TABLES, 'users', 'restaurants', 'sessions', 'audit_logs']],
  );
  for (const row of rls.rows) {
    assert.equal(row.relrowsecurity, true, `RLS não ativado em ${row.relname}`);
    assert.equal(row.relforcerowsecurity, true, `FORCE RLS não ativado em ${row.relname}`);
  }
});
