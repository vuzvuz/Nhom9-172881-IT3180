import test from 'node:test';
import assert from 'node:assert/strict';
import { authApi, householdApi, feeApi } from '../src/services/backendApi.js';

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
