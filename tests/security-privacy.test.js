'use strict';
/* PedidoFlow — teste de segurança e privacidade da tela de login.
   Carrega o script REAL de public/index.html num contexto vm, com DOIS
   armazenamentos independentes (simulando dois navegadores/sessões), e
   verifica: (a) a tela de login não expõe e-mails nem senhas de donos;
   (b) dois donos em sessões separadas só veem os próprios dados;
   (c) logout limpa a sessão e um segundo navegador não enxerga nada do
   primeiro; (d) dono desativado não entra; (e) o Super Admin não aparece
   na tela de login comum. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = path.join(__dirname, '..', 'public', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scriptSrc = html.match(/<script>([\s\S]*)<\/script>/)[1];

const FORBIDDEN = [
  'labella123', 'demo123', 'admin123', 'cozinha123', 'central123',
  'super@pedidoflow.com', 'labella@pedidoflow.com',
  'cozinha@labella.com', 'central@pedidoflow.com',
  'Contas de demonstração', 'fillLogin', 'Usar Super Admin',
  'Usar Burgueria Central',
];

function boot() {
  const elements = {};
  const el = () => ({ innerHTML: '', value: '', focus() {}, setSelectionRange() {}, scrollTop: 0, style: {} });
  const store = {};
  const sandbox = {
    console,
    setTimeout, clearTimeout,
    alert(msg) { sandbox.__alerts.push(String(msg)); },
    confirm() { return true; },
    prompt() { return 'motivo de teste'; },
    __alerts: [],
    localStorage: {
      getItem(k) { return k in store ? store[k] : null; },
      setItem(k, v) { store[k] = String(v); },
      removeItem(k) { delete store[k]; },
    },
    document: {
      querySelector(sel) { if (!elements[sel]) elements[sel] = el(); return elements[sel]; },
    },
    window: {},
    __elements: elements,
  };
  vm.createContext(sandbox);
  new vm.Script(scriptSrc).runInContext(sandbox);
  return sandbox;
}

function appHtml(ctx) { return ctx.__elements['#app'] ? ctx.__elements['#app'].innerHTML : ''; }
function loginAs(ctx, email, senha) {
  ctx.document.querySelector('#loginEmail').value = email;
  ctx.document.querySelector('#loginSenha').value = senha;
  ctx.doLogin({ preventDefault() {} });
  return ctx.window.PF.getSession();
}
function registerOwner(ctx, n) {
  const res = ctx.registerRestaurant({
    name: 'Restaurante ' + n, cnpj: '', ownerName: 'Dono ' + n,
    phone: '(11) 90000-000' + n, email: 'contato' + n + '@exemplo.com.br',
    address: 'Rua ' + n + ', 100',
    loginEmail: 'dono' + n + '@exemplo.com.br', senha: 'senha-' + n + '-forte',
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  return res.restaurant;
}

test('(a) a tela pública de login não expõe credenciais nem e-mails de donos', () => {
  for (const bad of FORBIDDEN) {
    assert.ok(!html.includes(bad), 'o arquivo HTML contém dado proibido: ' + bad);
  }
  const ctx = boot();
  // Tela de configuração inicial (primeiro uso): também sem credenciais
  for (const bad of FORBIDDEN) {
    assert.ok(!appHtml(ctx).includes(bad), 'a tela inicial contém dado proibido: ' + bad);
  }
  ctx.setupSuperAdmin('admin@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  ctx.render();
  const login = appHtml(ctx);
  for (const bad of FORBIDDEN) {
    assert.ok(!login.includes(bad), 'a tela de login renderizada contém dado proibido: ' + bad);
  }
  assert.ok(login.includes('Entrar'), 'tela de login deve ter o botão Entrar');
  assert.ok(login.includes('Criar conta do meu restaurante'), 'tela de login deve ter o auto-registro');
  assert.ok(login.includes('Acesso do Super Admin'), 'deve haver o acesso discreto do Super Admin');
  assert.ok(!login.includes('value="'), 'nenhum campo da tela de login pode vir pré-preenchido');
});

test('(b) dois donos em sessões separadas só veem os próprios dados', () => {
  const a = boot();
  a.setupSuperAdmin('admin-a@exemplo.com', 'senha-forte-a', 'senha-forte-a');
  const restA = registerOwner(a, 'A');
  const dbA = a.window.PF.getDB();
  dbA.products.push({ id: 'prod-a', restaurantId: restA.id, categoryId: '', name: 'Prato A', description: '', price: 1000, promoPrice: 0, active: true, isPizza: false, sizes: [], flavors: [], crusts: [], toppings: [] });
  dbA.customers.push({ id: 'cli-a', restaurantId: restA.id, name: 'Cliente A', phone: '(11) 91111-0001', address: 'Rua A', total: 1000, orders: 1 });
  a.save();

  const b = boot(); // segundo navegador: armazenamento independente
  b.setupSuperAdmin('admin-b@exemplo.com', 'senha-forte-b', 'senha-forte-b');
  const restB = registerOwner(b, 'B');
  const dbB = b.window.PF.getDB();

  // O segundo navegador não tem nada do primeiro
  assert.equal(dbB.restaurants.find((r) => r.id === restA.id), undefined);
  assert.equal(dbB.products.find((p) => p.id === 'prod-a'), undefined);
  assert.equal(dbB.customers.find((c) => c.id === 'cli-a'), undefined);
  assert.equal(dbB.users.find((u) => u.email === 'donoA@exemplo.com.br'), undefined);
  assert.equal(b.tryLogin('donoA@exemplo.com.br', 'senha-A-forte').ok, false, 'a conta do dono A não existe na sessão B');

  // Cada dono só vê o próprio tenant
  assert.equal(a.prods(restA.id).length, 1);
  assert.equal(b.prods(restA.id).length, 0, 'o dono B não pode listar produtos do tenant A');
  assert.equal(b.prods(restB.id).length, 0);
  assert.equal(a.prods(restB.id).length, 0, 'o dono A não pode listar produtos do tenant B');

  // Guarda de escrita entre tenants no MESMO navegador: dono A não altera produto do tenant B
  const ctx = boot();
  ctx.setupSuperAdmin('admin@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  const rA = registerOwner(ctx, 'A');
  const rB = registerOwner(ctx, 'B');
  const db = ctx.window.PF.getDB();
  db.products.push({ id: 'prod-b', restaurantId: rB.id, categoryId: '', name: 'Prato B', description: '', price: 2000, promoPrice: 0, active: true, isPizza: false, sizes: [], flavors: [], crusts: [], toppings: [] });
  ctx.save();
  loginAs(ctx, 'donoA@exemplo.com.br', 'senha-A-forte');
  ctx.setPrice('prod-b', '99.99', 'price');
  ctx.toggleProduct('prod-b');
  ctx.delProduct('prod-b');
  const prodB = db.products.find((p) => p.id === 'prod-b');
  assert.ok(prodB, 'o produto do tenant B não pode ser apagado pelo dono A');
  assert.equal(prodB.price, 2000, 'o preço do tenant B não pode ser alterado pelo dono A');
  assert.equal(prodB.active, true, 'o status do tenant B não pode ser alterado pelo dono A');
});

test('(c) logout limpa a sessão; outro navegador começa do zero', () => {
  const a = boot();
  a.setupSuperAdmin('admin@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  registerOwner(a, 'A');
  const s = loginAs(a, 'donoA@exemplo.com.br', 'senha-A-forte');
  assert.ok(s, 'login deve funcionar');
  assert.equal(a.window.PF.getSession().restaurantId, s.restaurantId);
  a.logout();
  assert.equal(a.window.PF.getSession(), null, 'logout deve limpar a sessão');
  const after = appHtml(a);
  assert.ok(after.includes('Entrar'), 'após logout volta a tela de login genérica');
  for (const bad of FORBIDDEN) assert.ok(!after.includes(bad), 'após logout a tela não pode expor: ' + bad);

  const b = boot(); // outro navegador/perfil: armazenamento vazio
  assert.equal(b.window.PF.getDB().restaurants.length, 0, 'novo navegador não tem restaurantes');
  assert.equal(b.window.PF.getDB().users.length, 0, 'novo navegador não tem contas');
  assert.equal(b.window.PF.getSession(), null);
  assert.ok(appHtml(b).includes('Configuração inicial'), 'novo navegador começa na configuração inicial, sem dados de outro dono');
});

test('(d) dono desativado não consegue entrar', () => {
  const ctx = boot();
  ctx.setupSuperAdmin('admin@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  const rest = registerOwner(ctx, 'A');
  assert.equal(ctx.tryLogin('donoA@exemplo.com.br', 'senha-A-forte').ok, true);
  assert.equal(ctx.setRestaurantActive(rest.id, false).ok, true);
  const blocked = ctx.tryLogin('donoA@exemplo.com.br', 'senha-A-forte');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /desativado/);
  assert.equal(ctx.setRestaurantActive(rest.id, true).ok, true);
  assert.equal(ctx.tryLogin('donoA@exemplo.com.br', 'senha-A-forte').ok, true);
});

test('(e) Super Admin não aparece na tela de login comum', () => {
  const ctx = boot();
  ctx.setupSuperAdmin('admin-secreto@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  ctx.render();
  const login = appHtml(ctx);
  assert.ok(!login.includes('admin-secreto@exemplo.com'), 'o e-mail do Super Admin não pode aparecer na tela de login');
  assert.ok(!login.includes('senha-forte-1'), 'a senha do Super Admin nunca pode ser exibida');
  // O acesso discreto existe, mas só mostra os campos — sem credenciais
  ctx.setAuthView('superadmin');
  const superLogin = appHtml(ctx);
  assert.ok(superLogin.includes('Acesso do Super Admin'));
  assert.ok(!superLogin.includes('admin-secreto@exemplo.com'));
  assert.ok(!superLogin.includes('senha-forte-1'));
  // ... e o login do Super Admin funciona com as credenciais definidas na configuração inicial
  const s = loginAs(ctx, 'admin-secreto@exemplo.com', 'senha-forte-1');
  assert.ok(s, 'Super Admin deve conseguir entrar com as credenciais que definiu');
  assert.equal(s.role, 'superadmin');
});
