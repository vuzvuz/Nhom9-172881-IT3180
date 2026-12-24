import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi, householdApi, feeApi, residencyApi } from '../src/services/backendApi.js';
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
  const data = await residencyApi.list();
  assert.deepEqual(data.records, [{ id: 'rec' }]);
  assert.equal(data.households[0].id, '/api/households');
  assert.equal(data.residents[0].id, '/api/residents');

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
