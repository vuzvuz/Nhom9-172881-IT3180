import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoAuth, demoAccounts, demoAuthEnabled, authApi } from '../src/services/authApi.js';
import { assertPermission, can, financeView, homeFor, loginDestination, routeAccess, routePermissions } from '../src/services/permissions.js';
import { householdApi, residentApi, billingHouseholdApi } from '../src/services/mockApi.js';
import { residencyApi } from '../src/services/residencyApi.js';
import { feeApi } from '../src/services/feeApi.js';
import { reportApi } from '../src/services/reportApi.js';
import { loadFinanceDashboard, loadPopulationDashboard } from '../src/services/dashboardApi.js';

function memoryStorage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key), entries: () => [...data.entries()] };
}
const create = (options = {}) => createDemoAuth({ enabled: true, delay: async () => {}, ...options });

test('Ma trận mọi route: ADMIN toàn quyền; MANAGER dân cư; TREASURER tài chính', () => {
  for (const account of demoAccounts) {
    for (const [route, permission] of Object.entries(routePermissions)) {
      const allowed = account.role === 'ADMIN' || ['dashboard', 'account'].includes(permission)
        || (account.role === 'MANAGER' && permission === 'population')
        || (account.role === 'TREASURER' && permission === 'finance');
      assert.equal(routeAccess(account, route), allowed ? 'allowed' : 'forbidden', `${account.role} ${route}`);
      assert.equal(routeAccess(null, route), 'login');
    }
  }
});

test('Thiếu/sai role fail closed, không mặc định ADMIN; từ chối route/permission lạ', () => {
  for (const role of [undefined, '', 'admin', 'ROOT', '__proto__', 'toString']) {
    for (const path of Object.keys(routePermissions)) assert.equal(routeAccess({ role }, path), 'forbidden');
    assert.equal(homeFor({ role }), '/403');
  }
  assert.equal(can({ role: 'ADMIN' }, 'invented'), false);
  assert.equal(routeAccess({ role: 'ADMIN' }, '/unknown'), 'forbidden');
  assert.throws(() => assertPermission(null, 'finance'), { status: 401 });
  assert.throws(() => assertPermission({ role: 'MANAGER' }, 'finance'), { status: 403 });
});

test('Redirect theo role, chỉ phục hồi route nội bộ được phép, giữ query hợp lệ', () => {
  const admin = { role: 'ADMIN' }, manager = { role: 'MANAGER' }, treasurer = { role: 'TREASURER' };
  assert.equal(homeFor(admin), '/'); assert.equal(homeFor(manager), '/'); assert.equal(homeFor(treasurer), '/bao-cao');
  assert.equal(loginDestination(treasurer, '/thu-phi?ky=2026-10&canHo=1002'), '/thu-phi?ky=2026-10&canHo=1002');
  assert.equal(loginDestination(manager, '/bao-cao'), '/');
  assert.equal(loginDestination(treasurer, '/nhan-khau'), '/bao-cao');
  for (const from of ['//evil.test', 'https://evil.test', '/\\evil.test', '/dang-nhap', '/unknown']) {
    assert.equal(loginDestination(admin, from), '/');
  }
});

for (const account of demoAccounts) {
  test(`${account.role}: đăng nhập, reload, đổi mật khẩu độc lập, logout và xóa phiên`, async () => {
    const store = memoryStorage(); const api = create({ storage: () => store });
    let updates = 0; const unsubscribe = api.subscribe(() => updates++);
    const user = await api.login({ ...account, role: 'ADMIN' });
    assert.equal(user.role, account.role); assert.equal(user.password, undefined);
    assert.equal(api.session(), api.session(), 'snapshot ổn định cho useSyncExternalStore');
    assert.equal(create({ storage: () => store }).session().role, account.role);
    const saved = JSON.stringify(store.entries());
    assert.ok(!saved.includes(account.password)); assert.ok(!saved.includes('role'));
    await api.changePassword({ currentPassword: account.password, newPassword: 'NewDemoPass123!', confirmPassword: 'NewDemoPass123!' });
    const ensure = api.capture('account'); api.logout();
    assert.throws(ensure, { status: 401 }); assert.equal(api.session(), null); assert.equal(store.entries().length, 0);
    await assert.rejects(() => api.login(account), /không đúng/);
    await api.login({ username: account.username, password: 'NewDemoPass123!' });
    api.logout(); unsubscribe(); assert.ok(updates >= 3);
  });
}

test('Demo mặc định tắt ngoài Vite development/demo; không đăng nhập bằng adapter bị tắt', async () => {
  assert.equal(demoAuthEnabled, false);
  const store = memoryStorage(); const api = createDemoAuth({ storage: () => store });
  assert.equal(api.session(), null);
  await assert.rejects(() => api.login(demoAccounts[0]), /demo đang tắt/);
  assert.equal(store.entries().length, 0);
});

test('Session legacy/corrupt/không nhận diện không cấp quyền; role nhét vào storage bị bỏ qua', () => {
  const store = memoryStorage(); const api = create({ storage: () => store });
  store.setItem('bluemoon-sprint1-session', 'admin'); assert.equal(api.session(), null);
  for (const value of ['{broken', 'null', JSON.stringify({ username: 'unknown', sessionId: 'x', role: 'ADMIN' }), JSON.stringify({ username: 'admin' })]) {
    store.setItem('bluemoon-demo-session-v2', value); assert.equal(api.session(), null);
  }
  store.setItem('bluemoon-demo-session-v2', JSON.stringify({ username: 'manager', sessionId: 'x', role: 'ADMIN' }));
  assert.equal(api.session().role, 'MANAGER');
});

test('Login sai/không tồn tại không tạo phiên; đổi tài khoản vô hiệu hóa guard phiên cũ', async () => {
  const store = memoryStorage(); const api = create({ storage: () => store });
  await assert.rejects(() => api.login({ username: 'admin', password: 'bad' }), /không đúng/);
  await assert.rejects(() => api.login({ username: 'root', password: 'BlueMoon123!' }), /không đúng/);
  assert.equal(api.session(), null);
  await api.login(demoAccounts[0]); const ensure = api.capture('finance');
  await api.login(demoAccounts[2]); assert.throws(ensure, { status: 401 });
});

test('Logout trong khi login chờ không phục hồi lại phiên cũ', async () => {
  let release;
  const api = create({ storage: () => memoryStorage(), delay: () => new Promise((resolve) => { release = resolve; }) });
  const pending = api.login(demoAccounts[0]); api.logout(); release();
  await assert.rejects(() => pending, /Phiên đăng nhập đã thay đổi/);
  assert.equal(api.session(), null);
});

test('Logout khi storage hỏng vẫn hủy phiên và guard trong bộ nhớ', async () => {
  const store = memoryStorage(); const api = create({ storage: () => store });
  await api.login(demoAccounts[0]); const ensure = api.capture('population');
  store.removeItem = () => { throw new Error('storage blocked'); };
  api.logout(); assert.equal(api.session(), null); assert.throws(ensure, { status: 401 });
});

test('Chiếu dữ liệu tài chính: Thủ quỹ không có tên chủ hộ, không làm mất snapshot gốc', () => {
  const data = { sheets: { '2026-10': { rows: [{ householdId: 'h1', apartmentNumber: 'A101', area: 80,
    headName: 'Tên không cần thiết', lines: [{ amount: 10, receipt: null }] }] } } };
  const redacted = financeView(data, { role: 'TREASURER' });
  assert.equal(redacted.sheets['2026-10'].rows[0].headName, undefined);
  assert.equal(data.sheets['2026-10'].rows[0].headName, 'Tên không cần thiết');
  assert.equal(financeView(data, { role: 'ADMIN' }), data);
});

async function installAccount(username) {
  globalThis.sessionStorage = memoryStorage();
  Object.assign(authApi, create({ storage: () => globalThis.sessionStorage }));
  await authApi.login(demoAccounts.find((account) => account.username === username));
}

test('Service chặn trái quyền trước đọc storage/IndexedDB: mọi API dân cư và thu phí', async () => {
  let dataReads = 0, indexedReads = 0;
  globalThis.localStorage = { getItem() { dataReads++; throw new Error('Không được đọc'); } };
  globalThis.indexedDB = { open() { indexedReads++; throw new Error('Không được mở'); } };
  await installAccount('manager');
  for (const action of [() => feeApi.list(), () => feeApi.saveFee({}), () => feeApi.preview('2026-10'),
    () => feeApi.generate('2026-10'), () => feeApi.collect('2026-10', 'h1', 'f1'),
    () => reportApi.load({ period: '2026-10' }), () => billingHouseholdApi.list(), () => loadFinanceDashboard()]) {
    await assert.rejects(action, { status: 403 });
  }
  await installAccount('treasurer');
  for (const action of [() => householdApi.list(), () => householdApi.create({}), () => residentApi.list(),
    () => residentApi.save({}), () => residencyApi.list(), () => residencyApi.get('x'),
    () => residencyApi.create({}), () => loadPopulationDashboard()]) {
    await assert.rejects(action, { status: 403 });
  }
  assert.equal(dataReads, 0); assert.equal(indexedReads, 0);
  authApi.logout();
  await assert.rejects(() => householdApi.list(), { status: 401 });
  await assert.rejects(() => feeApi.list(), { status: 401 });
});

test('API căn hộ tối thiểu không trả nhân khẩu, tên, CCCD; dashboard Manager không đọc tài chính', async () => {
  const data = { households: [{ id: 'h1', apartmentNumber: '1002', area: 80, headName: 'Hộ Demo' }],
    residents: [{ id: 'r1', householdId: 'h1', fullName: 'Người Demo', nationalId: '099000000001' }] };
  globalThis.localStorage = { getItem: () => JSON.stringify(data) };
  globalThis.indexedDB = { open() { throw new Error('Manager không được gọi tài chính'); } };
  await installAccount('treasurer');
  assert.deepEqual(await billingHouseholdApi.list(), [{ id: 'h1', apartmentNumber: '1002', area: 80 }]);
  await installAccount('manager');
  const result = await loadPopulationDashboard(); assert.equal(result.residents.length, 1);
  assert.equal(result.residents[0].residencyStatus, 'Thường trú');
});

test('Logout/đổi user trong khi ghi chờ không ghi và không trả dữ liệu phiên cũ', async () => {
  let reads = 0, writes = 0;
  globalThis.localStorage = { getItem() { reads++; return null; }, setItem() { writes++; } };
  await installAccount('manager');
  const pending = householdApi.create({ apartmentNumber: 'TEST', area: 80, headName: 'Demo' });
  authApi.logout(); await assert.rejects(() => pending, { status: 401 });
  assert.equal(reads, 0); assert.equal(writes, 0);
  await installAccount('manager');
  const pendingRead = residentApi.list();
  await authApi.login(demoAccounts[2]); await assert.rejects(() => pendingRead, { status: 403 });
  assert.equal(reads, 0);
});

test('Đổi mật khẩu Manager không đổi mật khẩu Admin hay Thủ quỹ', async () => {
  const store = memoryStorage(); const api = create({ storage: () => store });
  await api.login(demoAccounts[1]);
  await api.changePassword({ currentPassword: 'Manager123!', newPassword: 'SeparatePass123!', confirmPassword: 'SeparatePass123!' });
  api.logout(); await api.login(demoAccounts[0]); assert.equal(api.session().role, 'ADMIN');
  api.logout(); await api.login(demoAccounts[2]); assert.equal(api.session().role, 'TREASURER');
});

test('Logout trong khi đợi Web Lock không ghi dữ liệu của phiên cũ', async () => {
  let writes = 0; let release; let started;
  const waiting = new Promise((resolve) => { started = resolve; });
  globalThis.localStorage = { getItem: () => null, setItem() { writes++; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: {
    request: (_key, run) => new Promise((resolve, reject) => {
      release = () => { try { resolve(run()); } catch (error) { reject(error); } }; started();
    }),
  } } });
  await installAccount('manager');
  const pending = householdApi.create({ apartmentNumber: 'LOCK', area: 80, headName: 'Demo' });
  await waiting; authApi.logout(); release();
  await assert.rejects(() => pending, { status: 401 }); assert.equal(writes, 0);
});
