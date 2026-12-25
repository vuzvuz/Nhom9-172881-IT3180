import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi, chargeApi, householdApi, feeApi, reportApi, residentApi, residencyApi } from '../src/services/backendApi.js';
import { accountApi, validateAccountReset, validateNewAccount } from '../src/services/accountApi.js';
import { routeAccess } from '../src/services/permissions.js';
import { validateHousehold } from '../src/services/validation.js';
import { validateResidency } from '../src/services/residencyLogic.js';
import { currentPeriod, previousPeriod } from '../src/utils/format.js';

function server(user, handler = () => []) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push([options.method, url]);
    const data = url.startsWith('/api/auth/') ? user : await handler(url, options);
    return data instanceof Response ? data : new Response(JSON.stringify(data), { status: 200 });
  };
  return calls;
}
test('Backend restore giữ role từ server, không suy ra ADMIN khi thiếu role', async () => {
  authApi.invalidate();
  const calls = server({ username: 'legacy', name: 'Legacy account' });
  await authApi.restore();
  assert.equal(authApi.session().role, undefined);
  await assert.rejects(() => householdApi.list(), { status: 403 });
  assert.deepEqual(calls, [['GET', '/api/auth/session']]);
});
test('Backend Manager gọi dân cư được, không gọi tài chính; Treasurer ngược lại', async () => {
  for (const role of ['MANAGER', 'TREASURER']) {
    authApi.invalidate(); const calls = server({ username: role, name: role, role });
    await authApi.login({ username: role, password: 'not-persisted' });
    if (role === 'MANAGER') {
      await householdApi.list(); await assert.rejects(() => feeApi.list(), { status: 403 });
      assert.ok(calls.some(([, path]) => path === '/api/households'));
      assert.ok(!calls.some(([, path]) => path === '/api/fees'));
    } else {
      await feeApi.list(); await assert.rejects(() => householdApi.list(), { status: 403 });
      assert.ok(calls.some(([, path]) => path === '/api/fees'));
      assert.ok(!calls.some(([, path]) => path === '/api/households'));
    }
  }
});
test('Backend 401 hủy phiên; phản hồi chậm sau logout không trả dữ liệu cũ', async () => {
  authApi.invalidate(); server({ username: 'admin', name: 'Admin', role: 'ADMIN' }, () => new Response('{}', { status: 401 }));
  await authApi.restore(); await assert.rejects(() => householdApi.list(), { status: 401 });
  assert.equal(authApi.session(), null);
  let release;
  server({ username: 'admin', name: 'Admin', role: 'ADMIN' }, () => new Promise((resolve) => { release = () => resolve([]); }));
  await authApi.restore(); const pending = householdApi.list();
  await authApi.logout(); release();
  await assert.rejects(() => pending, { status: 401 });
});
test('Backend cư trú: Manager đọc và đăng ký qua /residency-records, Treasurer bị chặn', async () => {
  let sent;
  authApi.invalidate();
  server({ username: 'm', name: 'M', role: 'MANAGER' }, (url, options) => {
    if (options.method === 'POST') { sent = JSON.parse(options.body); return { record: { id: 'rec' }, resident: {} }; }
    return url === '/api/residency-records' ? { items: [{ id: 'rec' }] } : [{ id: url }];
  });
  await authApi.restore();
  assert.deepEqual(await residencyApi.list(), [{ id: 'rec' }]);

  const form = { type: 'absent', householdId: 'h1', residentId: 'r1', fullName: '', birthDate: '', nationalId: '',
    relationship: '', startDate: '2026-12-01', endDate: '2026-12-20', reason: ' Công tác ', requestId: 'req' };
  assert.deepEqual(await residencyApi.create(form), { id: 'rec' });
  assert.deepEqual(sent, { type: 'absent', householdId: 'h1', residentId: 'r1', startDate: '2026-12-01', endDate: '2026-12-20', reason: 'Công tác', requestId: 'req' });
  await residencyApi.create({ ...form, type: 'temporary', residentId: '', fullName: ' An ', birthDate: '2020-01-01', relationship: 'Con' });
  assert.equal(sent.fullName, 'An');
  assert.equal('residentId' in sent, false);

  authApi.invalidate();
  const denied = server({ username: 't', name: 'T', role: 'TREASURER' });
  await authApi.restore();
  await assert.rejects(() => residencyApi.list(), { status: 403 });
  assert.ok(!denied.some(([, path]) => path.includes('residency-records')));
});
test('Không đăng ký tạm vắng cho nhân khẩu đã chuyển đi', () => {
  const values = { type: 'absent', householdId: 'h1', residentId: 'r1', startDate: '2026-12-01', endDate: '2026-12-20', reason: 'Công tác' };
  const check = (isResiding) => validateResidency(values, [{ id: 'h1' }], [{ id: 'r1', householdId: 'h1', isResiding }]);
  assert.deepEqual(check(true), {});
  assert.ok(check(false).residentId);
});
test('Kỳ mặc định lấy tháng hiện tại, lùi đúng qua năm', () => {
  assert.equal(currentPeriod(new Date(2026, 11, 24)), '2026-12');
  assert.equal(previousPeriod('2026-12'), '2026-11');
  assert.equal(previousPeriod('2027-01'), '2026-12');
});

test('Account validation kiểm tra độ dài, vai trò và mật khẩu xác nhận', () => {
  assert.deepEqual(validateNewAccount({ username: ' newuser ', name: ' User ', role: 'MANAGER', password: 'test-pass' }), {});
  assert.deepEqual(Object.keys(validateNewAccount({ username: 'x'.repeat(51), name: ' ', role: 'INVALID', password: 'short' })),
    ['username', 'name', 'role', 'password']);
  assert.deepEqual(Object.keys(validateAccountReset({ newPassword: 'short', confirmPassword: '' })), ['newPassword', 'confirmPassword']);
  assert.deepEqual(validateAccountReset({ newPassword: 'test-pass', confirmPassword: 'test-pass' }), {});
});

test('Accounts: Admin gọi đúng endpoint và payload, Manager và Treasurer bị chặn trước fetch', async () => {
  for (const role of ['MANAGER', 'TREASURER']) {
    const user = { username: role, name: role, role };
    const calls = server(user);
    await authApi.restore();
    assert.equal(routeAccess(user, '/quan-ly-tai-khoan'), 'forbidden');
    await assert.rejects(() => accountApi.list(), { status: 403 });
    assert.deepEqual(calls, [['GET', '/api/auth/session']]);
  }
  const payloads = [];
  const calls = server({ id: 'admin', username: 'admin', role: 'ADMIN' }, (url, options) => {
    if (options.body) payloads.push(JSON.parse(options.body));
    if (url.endsWith('/password')) return new Response(null, { status: 204 });
    if (options.method === 'POST' && payloads.at(-1).username === 'taken') {
      return new Response(JSON.stringify({ message: 'Tên đã tồn tại', fields: { username: 'Trùng tên' } }), { status: 409 });
    }
    return [];
  });
  await authApi.restore();
  assert.equal(authApi.session().id, 'admin');
  assert.equal(routeAccess(authApi.session(), '/quan-ly-tai-khoan'), 'allowed');
  await accountApi.list({ q: 'a & b', role: 'MANAGER', status: 'inactive' });
  await accountApi.create({ username: ' new ', name: ' User ', role: 'MANAGER', password: 'test-pass' });
  await accountApi.setActive('account/id', false);
  assert.equal(await accountApi.resetPassword('account/id', { newPassword: 'test-pass', confirmPassword: 'test-pass' }), null);
  await assert.rejects(() => accountApi.create({ username: 'taken', name: 'User', role: 'ADMIN', password: 'test-pass' }),
    { status: 409, message: 'Tên đã tồn tại', fields: { username: 'Trùng tên' } });
  assert.deepEqual(calls.slice(1), [
    ['GET', '/api/accounts?q=a+%26+b&role=manager&status=inactive'], ['POST', '/api/accounts'],
    ['PATCH', '/api/accounts/account%2Fid/status'], ['PATCH', '/api/accounts/account%2Fid/password'], ['POST', '/api/accounts'],
  ]);
  assert.deepEqual(payloads.slice(0, 3), [
    { username: 'new', name: 'User', role: 'manager', password: 'test-pass' },
    { isActive: false }, { newPassword: 'test-pass', confirmPassword: 'test-pass' },
  ]);
});

test('Dân cư: lọc theo contract, sửa hộ, đổi trạng thái, tải chi tiết riêng và nhận 404', async () => {
  const payloads = [];
  const calls = server({ username: 'm', name: 'M', role: 'MANAGER' }, (url, options) => {
    if (options.body) payloads.push(JSON.parse(options.body));
    if (url.endsWith('/missing')) return new Response(JSON.stringify({ message: 'Không tìm thấy' }), { status: 404 });
    return url.includes('/residency-records?') ? { items: [] } : {};
  });
  await authApi.restore();
  const home = { apartmentNumber: ' A-101 ', area: '72.5', headName: ' Chủ hộ ' };
  assert.deepEqual(validateHousehold(home, [{ id: 'h1', apartmentNumber: 'A-101' }], 'h1'), {});
  assert.ok(validateHousehold({ ...home, area: '72.555' }, []).area);
  await householdApi.list({ q: 'A-101', includeInactive: true });
  await householdApi.update('h1', home);
  await householdApi.setActive('h1', false);
  await householdApi.setActive('h1', true);
  await residentApi.list({ householdId: 'h1', includeMovedOut: false, q: 'unsupported' });
  await residentApi.moveOut('r1');
  await residentApi.returnToResidence('r1');
  await residencyApi.list({ q: 'An', type: 'absent', term: 'active', from: '2026-12-01', to: '2026-12-31' });
  await assert.rejects(() => residencyApi.get('missing'), { status: 404 });
  assert.deepEqual(calls.slice(1), [
    ['GET', '/api/households?q=A-101&includeInactive=true'], ['PUT', '/api/households/h1'], ['PATCH', '/api/households/h1/status'],
    ['PATCH', '/api/households/h1/status'], ['GET', '/api/residents?householdId=h1&includeMovedOut=false'],
    ['PATCH', '/api/residents/r1/move-out'], ['PATCH', '/api/residents/r1/residing'],
    ['GET', '/api/residency-records?q=An&type=absent&term=active&from=2026-12-01&to=2026-12-31'], ['GET', '/api/residency-records/missing'],
  ]);
  assert.deepEqual(payloads, [{ apartmentNumber: 'A-101', area: 72.5, headName: 'Chủ hộ' }, { isActive: false }, { isActive: true }, { isResiding: true }]);
});

test('Tài chính: lấy danh mục, charge và báo cáo theo query thật; ghi biên nhận theo ID charge', async () => {
  const payloads = [];
  const report = { total: 400, paid: 150, debt: 250, householdCount: 1, rows: [] };
  const calls = server({ username: 't', name: 'T', role: 'TREASURER' }, (url, options) => {
    if (options.body) payloads.push(JSON.parse(options.body));
    if (url.includes('/reports/')) return report;
    if (url.includes('/fee-sheets/')) return new Response(JSON.stringify({ message: 'Chưa lập bảng phí' }), { status: 404 });
    return [];
  });
  await authApi.restore();
  await feeApi.listCatalog({ q: 'Phí', type: 'required' });
  assert.equal(await feeApi.getSheet('2027-01'), null);
  await chargeApi.list({ period: '2026-12', q: 'A-101', status: 'unpaid' });
  await chargeApi.collect({ id: 'charge/id', feeId: 'fee' });
  assert.deepEqual(await reportApi.load({ mode: 'month', period: '2026-12', q: 'A-101', status: 'paid' }), report);
  assert.deepEqual(await reportApi.load({ mode: 'range', from: '2026-11', to: '2026-12', feeId: 'fee', q: 'A-101', status: 'debt' }), report);
  assert.deepEqual(calls.slice(1), [
    ['GET', '/api/fees?q=Ph%C3%AD&type=required'], ['GET', '/api/fee-sheets/2027-01'],
    ['GET', '/api/charges?period=2026-12&q=A-101&status=unpaid'], ['POST', '/api/charges/charge%2Fid/receipt'],
    ['GET', '/api/reports/fees?mode=month&period=2026-12&q=A-101&status=paid'],
    ['GET', '/api/reports/debts?mode=range&from=2026-11&to=2026-12&feeId=fee&q=A-101'],
  ]);
  assert.deepEqual(payloads, [{ method: 'Tiền mặt' }]);
});

test('Phân biệt mất kết nối, HTTP 403 và lỗi báo cáo; không trả dữ liệu thay thế', async () => {
  server({ username: 'a', name: 'A', role: 'ADMIN' }, (url) => {
    if (url.includes('/reports/')) return new Response('{}', { status: 500 });
    if (url.includes('/accounts')) return new Response('{}', { status: 403 });
    throw new TypeError('offline');
  });
  await authApi.restore();
  await assert.rejects(() => reportApi.load({ period: '2026-12' }), { status: 500 });
  await assert.rejects(() => accountApi.list(), { status: 403 });
  await assert.rejects(() => chargeApi.list({ period: '2026-12' }), { status: 0 });
  assert.equal(authApi.session().username, 'a');
});
