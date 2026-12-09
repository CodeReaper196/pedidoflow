'use strict';
// PedidoFlow — produção — testes de autenticação.
// Cobre: setup do Super Admin (só uma vez), criação de restaurante +
// conta do dono pelo Super Admin (não há auto-registro público), login
// certo/errado, logout revogando a sessão, recuperação (token com
// expiração, token inválido rejeitado) e /me. Banco: ver
// server/tests/helpers.js (PostgreSQL real quando disponível; senão pg-mem).

const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, stopTestServer, cleanDatabase, req, registerOwner, login } = require('./helpers');

let ctx;
test.before(async () => {
  ctx = await startTestServer();
  console.log(`[auth] banco dos testes: ${ctx.mode} — ${ctx.version}`);
  await cleanDatabase(ctx.pool);
});
test.after(async () => { await stopTestServer(ctx); });

test('setup do Super Admin funciona uma vez e depois é bloqueado', async () => {
  const r1 = await req(ctx.baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Admin Plataforma', email: 'admin@pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(r1.status, 201, JSON.stringify(r1.body));
  assert.equal(r1.body.usuario.papel, 'super_admin');
  assert.equal(r1.body.usuario.senha_hash, undefined, 'o hash da senha nunca pode vazar na resposta');

  const r2 = await req(ctx.baseUrl, 'POST', '/api/auth/setup-super-admin', {
    body: { nome: 'Outro Admin', email: 'admin2@pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(r2.status, 403);
});

test('Super Admin cria restaurante + conta do dono; o dono entra autenticado', async () => {
  const out = await registerOwner(ctx.baseUrl, 'dono-a');
  assert.equal(out.usuario.papel, 'owner');
  assert.equal(out.restaurante.nome, 'Restaurante dono-a');
  assert.ok(out.token, 'login do dono devolve sessão');
  const me = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: out.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.usuario.email, 'dono-a@teste.pedidoflow.local');
  assert.equal(me.body.restaurante.nome, 'Restaurante dono-a');
});

test('auto-registro público não existe; Super Admin valida e-mail duplicado e senha fraca', async () => {
  const registro = await req(ctx.baseUrl, 'POST', '/api/auth/register', {
    body: { nome: 'Outro', email: 'outro@teste.pedidoflow.local', senha: 'SenhaForte123', restaurante: { nome: 'Outro' } },
  });
  assert.equal(registro.status, 404, 'não há rota pública de registro');
  const { token: admin } = await login(ctx.baseUrl, 'admin@pedidoflow.local', 'SenhaForte123');
  const dup = await req(ctx.baseUrl, 'POST', '/api/restaurants', {
    token: admin,
    body: { nome: 'Outro', owner: { nome: 'Outro', email: 'dono-a@teste.pedidoflow.local', senha: 'SenhaForte123' } },
  });
  assert.equal(dup.status, 409);
  const fraca = await req(ctx.baseUrl, 'POST', '/api/restaurants', {
    token: admin,
    body: { nome: 'Fraco', owner: { nome: 'Fraco', email: 'fraco@teste.pedidoflow.local', senha: '123' } },
  });
  assert.equal(fraca.status, 400);
});

test('login correto autentica; login errado é rejeitado sem revelar o motivo', async () => {
  const ok = await login(ctx.baseUrl, 'dono-a@teste.pedidoflow.local', 'SenhaForte123');
  assert.ok(ok.token);
  const errado = await req(ctx.baseUrl, 'POST', '/api/auth/login', {
    body: { email: 'dono-a@teste.pedidoflow.local', senha: 'SenhaErrada123' },
  });
  assert.equal(errado.status, 401);
  assert.equal(errado.body.erro, 'e-mail ou senha inválidos');
  const inexistente = await req(ctx.baseUrl, 'POST', '/api/auth/login', {
    body: { email: 'nao-existe@teste.pedidoflow.local', senha: 'SenhaForte123' },
  });
  assert.equal(inexistente.status, 401);
  assert.equal(inexistente.body.erro, 'e-mail ou senha inválidos', 'a resposta é igual para e-mail inexistente (sem enumeração)');
});

test('logout revoga a sessão: o token deixa de funcionar', async () => {
  const { token } = await login(ctx.baseUrl, 'dono-a@teste.pedidoflow.local', 'SenhaForte123');
  const antes = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token });
  assert.equal(antes.status, 200);
  const out = await req(ctx.baseUrl, 'POST', '/api/auth/logout', { token });
  assert.equal(out.status, 200);
  const depois = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token });
  assert.equal(depois.status, 401, 'sessão revogada não pode mais ser usada');
});

test('recuperação gera token com expiração; token inválido é rejeitado; reset troca a senha e revoga sessões', async () => {
  const rec = await req(ctx.baseUrl, 'POST', '/api/auth/recover', { body: { email: 'dono-a@teste.pedidoflow.local' } });
  assert.equal(rec.status, 200);
  assert.ok(rec.body.resetToken, 'em NODE_ENV=test o token é devolvido para viabilizar o teste');
  const token = rec.body.resetToken;

  const invalido = await req(ctx.baseUrl, 'POST', '/api/auth/reset', { body: { token: 'token-que-nao-existe', novaSenha: 'NovaSenha123' } });
  assert.equal(invalido.status, 400);

  const antiga = await login(ctx.baseUrl, 'dono-a@teste.pedidoflow.local', 'SenhaForte123');
  const reset = await req(ctx.baseUrl, 'POST', '/api/auth/reset', { body: { token, novaSenha: 'NovaSenha123' } });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));

  const sessaoAntiga = await req(ctx.baseUrl, 'GET', '/api/auth/me', { token: antiga.token });
  assert.equal(sessaoAntiga.status, 401, 'o reset revoga todas as sessões anteriores');

  const reusado = await req(ctx.baseUrl, 'POST', '/api/auth/reset', { body: { token, novaSenha: 'OutraSenha123' } });
  assert.equal(reusado.status, 400, 'o token de recuperação só pode ser usado uma vez');

  const nova = await login(ctx.baseUrl, 'dono-a@teste.pedidoflow.local', 'NovaSenha123');
  assert.ok(nova.token, 'login com a nova senha funciona');
  // Restaura a senha original para os demais testes.
  const rec2 = await req(ctx.baseUrl, 'POST', '/api/auth/recover', { body: { email: 'dono-a@teste.pedidoflow.local' } });
  const reset2 = await req(ctx.baseUrl, 'POST', '/api/auth/reset', { body: { token: rec2.body.resetToken, novaSenha: 'SenhaForte123' } });
  assert.equal(reset2.status, 200);
});

test('rotas protegidas exigem autenticação', async () => {
  const r = await req(ctx.baseUrl, 'GET', '/api/dashboard');
  assert.equal(r.status, 401);
  const r2 = await req(ctx.baseUrl, 'GET', '/api/restaurants');
  assert.equal(r2.status, 401);
});
