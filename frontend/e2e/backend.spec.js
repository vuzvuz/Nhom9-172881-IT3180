import { test, expect } from '@playwright/test';

test('Backend thật: restore role, giữ login thật và không tự cấp ADMIN cho account legacy', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({ json: { username: 'legacy', name: 'Legacy' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nhân khẩu', exact: true })).toHaveCount(0);
  await page.route('**/api/auth/session', (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto('/dang-nhap');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeEnabled();
  await expect(page.locator('.demo-note')).toHaveCount(0);
});

test('Backend Treasurer: báo cáo đọc API phí, không gọi hồ sơ dân cư, ẩn tên chủ hộ', async ({ page }) => {
  const calls = [], errors = [];
  const now = new Date();
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname; calls.push(path);
    let json = [];
    if (path === '/api/auth/session') json = { username: 'cashier', name: 'Cashier', role: 'TREASURER' };
    if (path === '/api/charges') json = [{ period }];
    if (path === `/api/fee-sheets/${period}`) json = {
      period, fees: [{ id: 'fee', name: 'Service', rate: 10000 }],
      rows: [{ householdId: 'h1', apartmentNumber: '1002', headName: 'PRIVATE HEAD', area: 80, lines: [{ feeId: 'fee', amount: 800000, receipt: null }] }],
    };
    await route.fulfill({ json });
  });
  await page.goto('/bao-cao');
  await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('800.000');
  await expect(page.locator('main')).not.toContainText('PRIVATE HEAD');
  await page.goto('/nhan-khau'); await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  expect(calls.some((path) => /households|residents/.test(path))).toBe(false);
  expect(errors).toEqual([]);
});
