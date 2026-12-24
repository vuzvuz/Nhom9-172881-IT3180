import test from 'node:test';
import assert from 'node:assert/strict';
import { households, residents } from '../src/data/mockData.js';
import { createRegistration, filterResidency, residencyRows, residencyText, residentStatus, termStatus, validateDateRange, validateResidency } from '../src/services/residencyLogic.js';
import { aggregateReport, filterReportRows, validReceipt, validateReportFilters } from '../src/services/reportApi.js';
import { buildSheet } from '../src/services/feeApi.js';
import { authApi, householdApi, readDatabase, residentApi } from '../src/services/mockApi.js';
import { residencyApi } from '../src/services/residencyApi.js';
import { createDemoAuth } from '../src/services/authApi.js';

Object.assign(authApi, createDemoAuth({ enabled: true }));
async function loginAdmin() {
  const session = new Map();
  globalThis.sessionStorage = { getItem: (key) => session.get(key) ?? null,
    setItem: (key, value) => session.set(key, value), removeItem: (key) => session.delete(key) };
  await authApi.login({ username: 'admin', password: 'BlueMoon123!' });
}

const db = () => structuredClone({ households, residents });
const values = (extra = {}) => ({ type: 'temporary', householdId: 'h1', fullName: 'Cư Dân Demo', birthDate: '2020-01-01',
  nationalId: '', relationship: 'Con', startDate: '2026-10-01', endDate: '2026-10-30', reason: 'Học tập demo', ...extra });
const user = { username: 'admin' };
const create = (data, input, id = 'registration-1') => createRegistration(data, input, user, id, '2026-10-01T00:00:00Z');

test('Khoảng ngày: hợp lệ, bằng nhau, đảo chiều, thiếu và ngày không tồn tại', () => {
  assert.deepEqual(validateDateRange(values()), {});
  for (const endDate of ['2026-10-01', '2026-09-30', '', '2026-02-30']) assert.ok(validateDateRange(values({ endDate })).endDate);
  assert.ok(validateDateRange(values({ startDate: '2026-02-29' })).startDate);
  assert.deepEqual(validateDateRange({ startDate: '2028-02-29', endDate: '2028-03-01' }), {});
});

test('Validation: bắt buộc, CCCD, ngày sinh, dưới 14 tuổi, FK hộ và nhân khẩu', () => {
  assert.deepEqual(validateResidency(values(), households, residents), {});
  for (const [key, value] of Object.entries({ fullName: '', birthDate: '2999-01-01', nationalId: '123', relationship: '', householdId: 'missing', reason: '' })) {
    assert.ok(validateResidency(values({ [key]: value }), households, residents)[key], key);
  }
  assert.ok(validateResidency(values({ birthDate: '1990-01-01' }), households, residents).nationalId);
  assert.ok(validateResidency(values({ type: 'absent', residentId: 'r3' }), households, residents).residentId);
  assert.deepEqual(validateResidency(values({ type: 'absent', residentId: 'r1' }), households, residents), {});
});

test('Tạm trú tạo đúng một nhân khẩu và bản ghi, không sửa dữ liệu đầu vào', () => {
  const data = db(); const next = create(data, values());
  assert.equal(next.data.residents.length, data.residents.length + 1);
  assert.equal(next.data.residencyRecords[0].residentId, next.data.residents[0].id);
  assert.equal(residentStatus(next.data.residents[0], next.data.residencyRecords), 'Tạm trú');
  assert.equal(data.residencyRecords, undefined);
});

test('Tạm vắng cập nhật trạng thái suy ra, dữ liệu cũ mặc định thường trú', () => {
  const next = create(db(), values({ type: 'absent', residentId: 'r1' }));
  assert.equal(residentStatus(residents[0], next.data.residencyRecords), 'Tạm vắng');
  assert.equal(residentStatus(residents[0]), 'Thường trú');
  assert.equal(next.data.residents.length, residents.length);
});

test('Tái sử dụng người cùng CCCD hoặc trẻ cùng tên/ngày sinh/căn hộ', () => {
  const existing = residents[0];
  const next = create(db(), values({ ...existing, type: 'temporary' }));
  assert.equal(next.data.residents.length, residents.length);
  assert.equal(next.result.residentId, existing.id);
  const child = residents[1];
  assert.equal(create(db(), values({ ...child })).data.residents.length, residents.length);
  assert.throws(() => create(db(), values({ nationalId: existing.nationalId })), /CCCD/);
});

test('Chặn chồng lấn cả hai loại; token lặp không tạo trùng', () => {
  const input = values({ type: 'absent', residentId: 'r1', requestId: 'same-request' });
  const first = create(db(), input);
  const repeated = create(first.data, input, 'registration-2');
  assert.equal(repeated.result.id, first.result.id);
  assert.equal(repeated.data.residencyRecords.length, 1);
  assert.throws(() => create(first.data, { ...input, requestId: 'new' }), /khoảng thời gian/);
  const second = create(first.data, { ...input, requestId: 'next', startDate: '2026-11-01', endDate: '2026-11-30' }, 'registration-2');
  assert.equal(second.data.residencyRecords.length, 2);
});

test('Thời hạn độc lập trạng thái nhân khẩu; hai biên ngày tính trong hạn', () => {
  const record = values();
  assert.equal(termStatus(record, '2026-09-30'), 'upcoming');
  assert.equal(termStatus(record, '2026-10-01'), 'active');
  assert.equal(termStatus(record, '2026-10-30'), 'active');
  assert.equal(termStatus(record, '2026-10-31'), 'expired');
});

test('Tìm kiếm không dấu, lọc loại/khoảng giao và xuất text UTF-8 đủ cột', () => {
  const next = create(db(), values()); const rows = residencyRows(next.data);
  assert.equal(filterResidency(rows, { q: 'cu dan', type: 'temporary', from: '2026-10-15', to: '2026-11-01' }).length, 1);
  assert.equal(filterResidency(rows, { from: '2027-01-01' }).length, 0);
  assert.equal(filterResidency(rows, { type: 'absent' }).length, 0);
  const text = residencyText(rows);
  assert.ok(text.startsWith('\uFEFFHọ và tên'));
  assert.ok(text.includes('Cư Dân Demo\t\tA-101\tTạm trú'));
  assert.equal(text.split('\r\n').length, 2);
});

const fees = [
  { id: 'service', name: 'Dịch vụ', type: 'required', rate: 10000 },
  { id: 'management', name: 'Quản lý', type: 'required', rate: 7000 },
  { id: 'fund', name: 'Tự nguyện', type: 'voluntary', rate: null },
];
const receipt = { date: '2026-10-15T02:00:00Z', username: 'admin', collector: 'Demo', method: 'Tiền mặt' };
const reportDb = () => ({ catalog: structuredClone(fees), sheets: { '2026-10': buildSheet('2026-10', fees, [households[0]]) } });
const scope = { mode: 'month', period: '2026-10', feeId: '' };

test('Báo cáo 1002: chưa nộp → một phần → nộp đủ, không tính quỹ tự nguyện', () => {
  const data = reportDb();
  let report = aggregateReport(data, scope);
  assert.deepEqual([report.total, report.paid, report.debt, report.rows[0].status], [1360000, 0, 1360000, 'unpaid']);
  data.sheets['2026-10'].rows[0].lines[0].receipt = receipt;
  report = aggregateReport(data, scope);
  assert.deepEqual([report.total, report.paid, report.debt, report.rows[0].status], [1360000, 800000, 560000, 'partial']);
  assert.equal(filterReportRows(report.rows, { status: 'debt' }).length, 1);
  data.sheets['2026-10'].rows[0].lines[1].receipt = receipt;
  report = aggregateReport(data, scope);
  assert.deepEqual([report.paid, report.debt, report.rate, report.rows[0].status], [1360000, 0, 100, 'paid']);
  assert.equal(report.paidCount, 1);
});

test('Kỳ chưa có dữ liệu và tổng bằng 0 không chia cho 0', () => {
  const report = aggregateReport(reportDb(), { ...scope, period: '2027-01' });
  assert.deepEqual([report.total, report.paid, report.debt, report.rate], [0, 0, 0, 0]);
  assert.deepEqual(report.periods, []);
});

test('Snapshot không thay đổi khi sửa đơn giá danh mục hoặc hộ hiện tại', () => {
  const data = reportDb(); data.catalog[0].rate = 99000;
  assert.equal(aggregateReport(data, scope).total, 1360000);
  assert.equal(data.sheets['2026-10'].rows[0].area, 80);
});

test('Lọc kỳ, khoản thu, nhiều kỳ và đếm căn hộ duy nhất', () => {
  const data = reportDb(); data.sheets['2026-11'] = buildSheet('2026-11', fees, [households[0]]);
  assert.equal(aggregateReport(data, scope).total, 1360000);
  const report = aggregateReport(data, { mode: 'range', from: '2026-10', to: '2026-11' });
  assert.equal(report.total, 2720000); assert.equal(report.rows.length, 2); assert.equal(report.householdCount, 1);
  assert.equal(aggregateReport(data, { ...scope, feeId: 'service' }).total, 800000);
  assert.equal(filterReportRows(report.rows, { q: 'nguyen thu ha', status: 'unpaid' }).length, 2);
  assert.throws(() => validateReportFilters({ mode: 'range', from: '2026-12', to: '2026-10' }));
  assert.throws(() => validateReportFilters({ period: '2026-13' }));
});

test('Chống tính trùng dòng phí; biên nhận không hợp lệ vẫn là chưa nộp', () => {
  const data = reportDb(); const row = data.sheets['2026-10'].rows[0];
  row.lines.push(structuredClone(row.lines[0]));
  row.lines[0].receipt = {};
  assert.equal(validReceipt({}), false); assert.equal(validReceipt(receipt), true);
  assert.equal(aggregateReport(data, scope).total, 1360000);
  assert.equal(aggregateReport(data, scope).paid, 0);
});

test('API cư trú lưu bền, nguyên tử khi lỗi ghi; sửa hồ sơ Sprint 1 giữ đăng ký', { timeout: 5000 }, async () => {
  // Môi trường trình duyệt giả lập; không dùng Web Locks hệ điều hành của Node 26.
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  const saved = new Map(); let failWrite = false;
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => {
    if (failWrite) throw new Error('QuotaExceededError'); saved.set(key, value);
  } };
  await loginAdmin();
  const first = await residencyApi.create(values({ requestId: 'persist' }));
  assert.equal((await residencyApi.get(first.id)).fullName, 'Cư Dân Demo');
  assert.equal((await residentApi.list()).find((item) => item.id === first.residentId).residencyStatus, 'Tạm trú');
  const before = saved.get('bluemoon-sprint1-data-v1');
  failWrite = true;
  await assert.rejects(() => residencyApi.create(values({ fullName: 'Demo mới', requestId: 'fail' })), /Quota/);
  assert.equal(saved.get('bluemoon-sprint1-data-v1'), before);
  failWrite = false;
  const resident = readDatabase().residents.find((item) => item.id === first.residentId);
  await residentApi.save({ ...resident, relationship: 'Khác' }, resident.id);
  await householdApi.create({ apartmentNumber: 'DEMO-NEW', headName: 'Hộ Demo', area: 50 });
  assert.equal((await residencyApi.list()).records.length, 1);
  assert.equal((await residentApi.list()).find((item) => item.id === first.residentId).residencyStatus, 'Tạm trú');
  globalThis.sessionStorage = { getItem: () => null };
  await assert.rejects(() => residencyApi.create(values()), /đăng nhập/);
  assert.equal(authApi.session(), null);
});

test('Web Locks dùng chung khi hai đăng ký và một cập nhật hộ đến đồng thời', async () => {
  const storage = new Map(); let queue = Promise.resolve(); let lockCalls = 0;
  globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  await loginAdmin();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: {
    request: (key, run) => {
      assert.equal(key, 'bluemoon-sprint1-data-v1'); lockCalls++;
      const result = queue.then(run); queue = result.catch(() => {}); return result;
    },
  } } });
  await Promise.all([
    residencyApi.create(values({ fullName: 'Demo A', requestId: 'a' })),
    residencyApi.create(values({ fullName: 'Demo B', requestId: 'b' })),
    householdApi.create({ apartmentNumber: 'DEMO-LOCK', headName: 'Hộ Demo', area: 40 }),
  ]);
  assert.equal(lockCalls, 3);
  assert.equal(readDatabase().residencyRecords.length, 2);
  assert.equal(readDatabase().residents.length, residents.length + 2);
  assert.equal(readDatabase().households.length, households.length + 1);
});

test('Hồi quy auth mock: đăng nhập, sai mật khẩu, đổi mật khẩu, đăng xuất', async () => {
  const session = new Map();
  globalThis.sessionStorage = { getItem: (key) => session.get(key) ?? null,
    setItem: (key, value) => session.set(key, value), removeItem: (key) => session.delete(key) };
  await assert.rejects(() => authApi.login({ username: 'admin', password: 'wrong' }), /không đúng/);
  await authApi.login({ username: 'admin', password: 'BlueMoon123!' });
  assert.equal(authApi.session().username, 'admin');
  await authApi.changePassword({ currentPassword: 'BlueMoon123!', newPassword: 'DemoPassword123!', confirmPassword: 'DemoPassword123!' });
  authApi.logout(); assert.equal(authApi.session(), null);
  await authApi.login({ username: 'admin', password: 'DemoPassword123!' });
  await authApi.changePassword({ currentPassword: 'DemoPassword123!', newPassword: 'BlueMoon123!', confirmPassword: 'BlueMoon123!' });
  authApi.logout();
});
