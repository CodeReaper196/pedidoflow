'use strict';
// Limpeza dos restaurantes de teste criados pelo teste de produção.
// Usa a URI do dono (neondb_owner) lida do arquivo temporário 0600.
// Não imprime a URI nem nenhuma credencial.
const fs = require('node:fs');
const { neon } = require('@neondatabase/serverless');
const IDS = [
  '4fab14a6-73f8-4f96-b130-80518b5f3cc0', // prod-a
  '98329d45-96d9-40f1-a00e-70ff34f03c1d', // prod-c
  '43db372e-9c47-4745-a97e-1b4a832dba5b', // prod-d
  'dc1b85a6-3f2b-4502-b3c1-8369a01ef980', // bundle-probe (smoke test do Worker)
];
(async () => {
  const uri = fs.readFileSync('/tmp/neon-owner-uri.txt', 'utf8').trim();
  const sql = neon(uri);
  const filhos = ['order_items', 'payment_events', 'payments', 'orders', 'customers',
    'product_flavors', 'product_sizes', 'product_toppings', 'products', 'categories',
    'notifications', 'wa_configs', 'audit_logs'];
  for (const t of filhos) {
    const r = await sql.query(`DELETE FROM ${t} WHERE restaurant_id = ANY($1::uuid[])`, [IDS]);
    console.log(t, 'removidos:', r.count ?? r.length ?? '?');
  }
  // users/sessions/password_resets ligam ao restaurante ou ao usuário do tenant
  const users = await sql.query(`SELECT id FROM users WHERE restaurant_id = ANY($1::uuid[])`, [IDS]);
  const userIds = users.map((u) => u.id);
  if (userIds.length) {
    await sql.query(`DELETE FROM sessions WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await sql.query(`DELETE FROM password_resets WHERE user_id = ANY($1::uuid[])`, [userIds]);
    const ru = await sql.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
    console.log('users removidos:', ru.count ?? userIds.length);
  }
  const rr = await sql.query(`DELETE FROM restaurants WHERE id = ANY($1::uuid[])`, [IDS]);
  console.log('restaurants removidos:', rr.count ?? IDS.length);
  const rest = await sql.query(`SELECT count(*)::int AS n FROM restaurants`);
  const usr = await sql.query(`SELECT count(*)::int AS n FROM users`);
  console.log('restaurantes restantes:', rest[0].n, '| usuários restantes:', usr[0].n);
})().catch((e) => { console.error('ERRO:', e.message); process.exitCode = 1; });
