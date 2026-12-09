'use strict';
/* PedidoFlow — teste do CRUD de restaurantes do Super Admin.
   Carrega o script REAL de public/index.html num contexto vm com stubs de
   navegador (document/localStorage) e executa o fluxo completo:
   configuração inicial do Super Admin → criar → login do dono → isolamento
   → editar → desativar (login bloqueado) → reativar → excluir com
   confirmação. Nenhuma conta de demonstração existe mais: o banco nasce
   vazio e cada conta é criada pelo cadastro. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = path.join(__dirname, '..', 'public', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scriptSrc = html.match(/<script>([\s\S]*)<\/script>/)[1];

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

function setupAdmin(ctx) {
  const res = ctx.setupSuperAdmin('admin@exemplo.com', 'senha-forte-1', 'senha-forte-1');
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(ctx.setupSuperAdmin('outro@exemplo.com', 'senha-forte-2', 'senha-forte-2').ok, false, 'configuração inicial só pode acontecer uma vez');
}

test('HTML do Super Admin contém o CRUD completo', () => {
  for (const needle of [
    'Adicionar restaurante', 'btnAddRestaurant', 'showAdminForm',
    'admName', 'admCnpj', 'admOwner', 'admPhone', 'admEmail', 'admAddress',
    'admLoginEmail', 'admLoginSenha', 'Salvar restaurante',
    'Excluir definitivamente', 'admDeleteName', 'digite o nome exato',
    'requestDeleteRestaurant', 'confirmDeleteRestaurant', 'toggleRestaurant',
    'Voltar ao Super Admin',
  ]) assert.ok(html.includes(needle), 'faltando no HTML: ' + needle);
  assert.ok(!/https?:\/\//.test(scriptSrc), 'o script não deve referenciar URLs externas');
});

test('script de public/index.html tem sintaxe válida', () => {
  assert.doesNotThrow(() => new vm.Script(scriptSrc));
});

test('login + dashboard funcionam com conta criada pelo cadastro', () => {
  const ctx = boot();
  setupAdmin(ctx);
  // Banco nasce vazio: nenhum restaurante, nenhuma conta
  assert.equal(ctx.window.PF.getDB().restaurants.length, 0);
  assert.equal(ctx.window.PF.getDB().users.length, 1, 'só o Super Admin definido na configuração inicial');
  const created = ctx.createRestaurant({
    name: 'Cantina Teste', cnpj: '', ownerName: 'Maria Teste',
    phone: '(11) 97777-0003', email: 'contato@cantinateste.com.br', address: 'Rua Teste, 100',
    loginEmail: 'dono@cantinateste.com.br', senha: 'teste123',
  });
  assert.equal(created.ok, true);
  const rid = created.restaurant.id;
  ctx.document.querySelector('#loginEmail').value = 'dono@cantinateste.com.br';
  ctx.document.querySelector('#loginSenha').value = 'teste123';
  ctx.doLogin({ preventDefault() {} });
  const s = ctx.window.PF.getSession();
  assert.equal(s.email, 'dono@cantinateste.com.br');
  assert.equal(s.restaurantId, rid);
  const dash = ctx.renderDashboard();
  assert.ok(dash.includes('Pedidos hoje'), 'dashboard sem KPIs');
  assert.ok(dash.includes('0,00'), 'dashboard de tenant novo deve começar zerado');
  // upsertCustomer: cria e acumula sem duplicar
  ctx.upsertCustomer(rid, 'Novo Cliente', '(11) 95555-0000', 'Rua X', 1000);
  ctx.upsertCustomer(rid, 'Novo Cliente', '(11) 95555-0000', 'Rua X', 1000);
  const db = ctx.window.PF.getDB();
  const found = db.customers.filter((c) => c.phone === '(11) 95555-0000');
  assert.equal(found.length, 1);
  assert.equal(found[0].total, 2000);
  assert.equal(found[0].orders, 2);
});

test('fluxo completo do CRUD de restaurantes', () => {
  const ctx = boot();
  setupAdmin(ctx);
  const db = () => ctx.window.PF.getDB();

  // Estado inicial: banco vazio
  assert.equal(db().restaurants.length, 0);

  // Validações de criação
  assert.equal(ctx.createRestaurant({ name: '', loginEmail: 'a@b.com', senha: '1234' }).ok, false);
  assert.equal(ctx.createRestaurant({ name: 'X', loginEmail: 'email-invalido', senha: '1234' }).ok, false);
  assert.equal(ctx.createRestaurant({ name: 'X', loginEmail: 'novo@x.com', senha: '12' }).ok, false);
  assert.equal(ctx.createRestaurant({ name: 'X', loginEmail: 'novo@x.com', senha: '1234', cnpj: '123' }).ok, false);
  assert.equal(ctx.createRestaurant({ name: 'X', loginEmail: 'admin@exemplo.com', senha: '1234' }).ok, false, 'e-mail duplicado deve ser rejeitado');

  // 1. Criar restaurante + conta do dono
  const created = ctx.createRestaurant({
    name: 'Cantina Teste', cnpj: '12.345.678/0001-90', ownerName: 'Maria Teste',
    phone: '(11) 97777-0003', email: 'contato@cantinateste.com.br', address: 'Rua Teste, 100',
    loginEmail: 'dono@cantinateste.com.br', senha: 'teste123',
  });
  assert.equal(created.ok, true, JSON.stringify(created));
  const rid = created.restaurant.id;
  assert.equal(created.restaurant.active, true);
  assert.equal(created.restaurant.cnpj, '12.345.678/0001-90');
  const owner = db().users.find((u) => u.email === 'dono@cantinateste.com.br');
  assert.ok(owner, 'conta do dono deve existir');
  assert.equal(owner.role, 'owner');
  assert.equal(owner.restaurantId, rid);

  // 2. Tenant novo nasce isolado e vazio; um segundo tenant não o vê
  assert.equal(ctx.ordersOf(rid).length, 0);
  assert.equal(ctx.prods(rid).length, 0);
  assert.equal(ctx.cats(rid).length, 0);
  assert.equal(db().customers.filter((c) => c.restaurantId === rid).length, 0);
  const other = ctx.createRestaurant({
    name: 'Lanchonete Vizina', cnpj: '', ownerName: 'João',
    phone: '(11) 96666-0004', email: 'contato@vizina.com.br', address: 'Rua B, 2',
    loginEmail: 'dono@vizina.com.br', senha: 'teste456',
  });
  assert.equal(other.ok, true);
  const rid2 = other.restaurant.id;
  ctx.upsertCustomer(rid, 'Cliente A', '(11) 91111-0001', 'Rua A', 5000);
  assert.equal(db().customers.filter((c) => c.restaurantId === rid2).length, 0, 'tenant vizinho não vê os clientes do primeiro');
  assert.equal(db().customers.filter((c) => c.restaurantId === rid).length, 1);

  // 3. Login do dono novo funciona e cai no tenant certo
  const login = ctx.tryLogin('dono@cantinateste.com.br', 'teste123');
  assert.equal(login.ok, true);
  assert.equal(login.user.restaurantId, rid);
  assert.equal(ctx.tryLogin('dono@cantinateste.com.br', 'senha-errada').ok, false);

  // 4. Editar sem perder os dados
  const edited = ctx.updateRestaurant(rid, {
    name: 'Cantina Teste Editada', cnpj: '12.345.678/0001-90', ownerName: 'Maria Teste',
    phone: '(11) 97777-0003', email: 'contato@cantinateste.com.br', address: 'Rua Nova, 200',
    loginEmail: 'dono@cantinateste.com.br', senha: '',
  });
  assert.equal(edited.ok, true);
  assert.equal(db().restaurants.find((r) => r.id === rid).address, 'Rua Nova, 200');
  assert.equal(db().restaurants.find((r) => r.id === rid).name, 'Cantina Teste Editada');
  assert.ok(db().users.find((u) => u.email === 'dono@cantinateste.com.br'), 'conta do dono sobrevive à edição');
  assert.equal(ctx.tryLogin('dono@cantinateste.com.br', 'teste123').ok, true, 'senha mantida após edição sem nova senha');

  // 5. Desativar bloqueia o login; os dados ficam intactos
  assert.equal(ctx.setRestaurantActive(rid, false).ok, true);
  const blocked = ctx.tryLogin('dono@cantinateste.com.br', 'teste123');
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /desativado/);
  assert.ok(db().restaurants.find((r) => r.id === rid), 'restaurante desativado não é apagado');
  // ... e o vizinho continua logando normalmente
  assert.equal(ctx.tryLogin('dono@vizina.com.br', 'teste456').ok, true);

  // 6. Reativar restaura o acesso
  assert.equal(ctx.setRestaurantActive(rid, true).ok, true);
  assert.equal(ctx.tryLogin('dono@cantinateste.com.br', 'teste123').ok, true);

  // 7. Excluir exige o nome exato; nome errado não exclui
  assert.equal(ctx.deleteRestaurant(rid, 'Nome Errado').ok, false);
  assert.ok(db().restaurants.find((r) => r.id === rid), 'nome errado não pode excluir');
  assert.equal(ctx.deleteRestaurant(rid, 'Cantina Teste Editada').ok, true);
  assert.equal(db().restaurants.find((r) => r.id === rid), undefined);
  assert.equal(db().users.find((u) => u.email === 'dono@cantinateste.com.br'), undefined, 'conta do dono é removida junto');
  assert.equal(db().orders.filter((o) => o.restaurantId === rid).length, 0);

  // 8. Os outros restaurantes não foram tocados
  assert.equal(db().restaurants.length, 1);
  assert.equal(db().restaurants[0].id, rid2);
  assert.ok(db().users.find((u) => u.email === 'dono@vizina.com.br'));
});
