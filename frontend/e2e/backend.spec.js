import { test, expect } from '@playwright/test';

test('API mock: restore role và chế độ đăng nhập Backend', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { username: 'legacy', name: 'Legacy' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nhân khẩu', exact: true })).toHaveCount(0);
  await page.route('**/api/auth/session', (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto('/dang-nhap');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeEnabled();
  await expect(page.locator('.demo-note')).toHaveCount(0);
});

test('API mock: báo cáo lấy tổng từ API và ẩn tên chủ hộ với Thủ quỹ', async ({ page }) => {
  const calls = [], errors = [];
  const now = new Date();
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname; calls.push(path);
    let json = [];
    if (path === '/api/auth/session') json = { username: 'cashier', name: 'Cashier', role: 'TREASURER' };
    if (path.startsWith('/api/reports/')) json = {
      periods: [period], fees: [{ id: 'fee', name: 'Service', rate: 10000 }],
      total: 900000, paid: 50000, debt: 850000, rate: 5.55, householdCount: 2, paidCount: 0, debtCount: 2, unpaidCount: 2,
      rows: [{ period, householdId: 'h1', apartmentNumber: '1002', headName: 'PRIVATE HEAD', area: 80, total: 800000,
        paid: 0, debt: 800000, status: 'unpaid', lines: [{ feeId: 'fee', name: 'Service', amount: 800000, paid: false, receipt: null }] }],
    };
    await route.fulfill({ json });
  });
  await page.goto('/bao-cao');
  await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('800.000');
  await expect(page.getByRole('region', { name: 'Tổng hợp thu phí' })).toContainText('900.000');
  await page.getByLabel('Thanh toán', { exact: true }).selectOption('unpaid');
  await expect.poll(() => calls.includes('/api/reports/fees')).toBe(true);
  await expect(page.locator('main')).not.toContainText('PRIVATE HEAD');
  await page.goto('/nhan-khau'); await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  expect(calls).toContain('/api/reports/debts');
  expect(calls.some((path) => /households|residents|fee-sheets|charges/.test(path))).toBe(false);
  expect(errors).toEqual([]);
});

test('API mock: kết quả tìm hộ cũ đến muộn không thay thế kết quả mới', async ({ page }) => {
  const calls = [];
  let release;
  const hold = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { username: 'm', name: 'M', role: 'MANAGER' } }));
  await page.route('**/api/households?*', async (route) => {
    const q = new URL(route.request().url()).searchParams.get('q');
    calls.push(q);
    if (q === 'old') await hold;
    await route.fulfill({ json: q ? [{ id: q, apartmentNumber: q === 'old' ? 'OLD-101' : 'NEW-101', area: 70, headName: 'Test' }] : [] });
  });
  await page.goto('/ho-gia-dinh');
  const search = page.getByRole('searchbox');
  await search.fill('old');
  await expect.poll(() => calls.includes('old')).toBe(true);
  await search.fill('n');
  await search.fill('ne');
  await search.fill('new');
  await expect(page.getByRole('row', { name: /NEW-101/ })).toBeVisible();
  const oldResponse = page.waitForResponse((response) => new URL(response.url()).searchParams.get('q') === 'old');
  release();
  await oldResponse;
  expect(calls.filter(Boolean)).toEqual(['old', 'new']);
  await expect(page.getByRole('row', { name: /NEW-101/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /OLD-101/ })).toHaveCount(0);
});

test('API mock: chi tiết cư trú xử lý mất kết nối, tải lại và 404', async ({ page }) => {
  let attempts = 0;
  const record = { id: 'r1', fullName: 'Người thử', apartmentNumber: 'A-101', type: 'absent',
    startDate: '2026-12-01', endDate: '2026-12-31', reason: 'Lý do danh sách', term: 'active', createdAt: '2026-12-01' };
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { username: 'm', name: 'M', role: 'MANAGER' } }));
  await page.route('**/api/households', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/residency-records', (route) => route.fulfill({ json: { items: [record] } }));
  await page.route('**/api/residency-records/r1', (route) => {
    attempts++;
    if (attempts === 1) return route.abort('failed');
    if (attempts === 3) return route.fulfill({ status: 404, json: { message: 'Không tìm thấy' } });
    return route.fulfill({ json: { ...record, reason: 'Lý do từ chi tiết', createdBy: 'm' } });
  });
  await page.goto('/tam-tru-tam-vang');
  await page.getByRole('button', { name: 'Xem hồ sơ Người thử' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Không kết nối được máy chủ');
  await dialog.getByRole('button', { name: 'Thử lại' }).click();
  await expect(dialog.getByText('Lý do từ chi tiết')).toBeVisible();
  await dialog.getByText('Đóng', { exact: true }).click();
  await page.getByRole('button', { name: 'Xem hồ sơ Người thử' }).click();
  await expect(dialog.getByText('Không tìm thấy hồ sơ cư trú')).toBeVisible();
  expect(attempts).toBe(3);
});
