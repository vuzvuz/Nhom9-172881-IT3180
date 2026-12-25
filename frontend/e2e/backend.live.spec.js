import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const usernamePrefix = 'frontend-sync-';
const formatMoney = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';

async function signIn(page, username, password, destination) {
  await page.goto(destination);
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill(username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${destination}$`));
}

function dialogAction(page, label) {
  return page.getByRole('dialog').getByRole('button', { name: label, exact: true });
}

test('API thật: Admin tạo, lọc, vô hiệu hóa, kích hoạt và đặt lại mật khẩu', async ({ page }) => {
  const username = usernamePrefix + randomUUID().slice(0, 8);
  const initialPassword = randomUUID();
  const newPassword = randomUUID();
  await signIn(page, 'admin', process.env.BLUEMOON_ADMIN_PASSWORD, '/quan-ly-tai-khoan');
  await expect(page.getByRole('link', { name: 'Quản lý tài khoản' })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  const dialog = page.getByRole('dialog');
  await dialogAction(page, 'Tạo tài khoản').click();
  await expect(dialog.getByText('Vui lòng nhập tên đăng nhập.')).toBeVisible();
  await dialog.getByLabel('Tên đăng nhập').fill('admin');
  await dialog.getByLabel('Họ và tên').fill('Kiểm thử Frontend');
  await dialog.getByLabel('Vai trò').selectOption('MANAGER');
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill(initialPassword);
  await dialogAction(page, 'Tạo tài khoản').click();
  await expect(dialog.getByRole('alert')).toContainText('Tên đăng nhập đã tồn tại');
  await dialog.getByLabel('Tên đăng nhập').fill(username);
  await dialogAction(page, 'Tạo tài khoản').click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('searchbox').fill(username);
  await page.getByLabel('Vai trò', { exact: true }).selectOption('MANAGER');
  const row = page.getByRole('row', { name: new RegExp(username) });
  await expect(row).toContainText('Ban quản trị');
  await row.getByRole('button', { name: 'Vô hiệu hóa', exact: true }).click();
  await dialogAction(page, 'Vô hiệu hóa tài khoản').click();
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('inactive');
  await expect(row).toContainText('Đã vô hiệu hóa');
  await row.getByRole('button', { name: 'Kích hoạt', exact: true }).click();
  await dialogAction(page, 'Kích hoạt tài khoản').click();
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('active');
  await expect(row).toContainText('Đang hoạt động');
  await row.getByRole('button', { name: 'Đặt lại mật khẩu', exact: true }).click();
  await dialog.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
  await dialog.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill(newPassword);
  await dialogAction(page, 'Đặt lại mật khẩu').click();
  await expect(page.getByText(`Đã đặt lại mật khẩu cho ${username}.`)).toBeVisible();
  await page.locator('.sidebar').getByRole('button', { name: 'Đăng xuất' }).click();
  await signIn(page, username, newPassword, '/ho-gia-dinh');
  await expect(page.getByRole('link', { name: 'Quản lý tài khoản' })).toHaveCount(0);
  await page.goto('/quan-ly-tai-khoan');
  await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  expect((await page.request.get('/api/accounts')).status()).toBe(403);
});

test('API thật: Ban quản trị sửa hộ, lọc trạng thái, quản lý chuyển đi và mở hồ sơ tạm vắng', async ({ page }) => {
  await signIn(page, 'manager', process.env.BLUEMOON_MANAGER_PASSWORD, '/ho-gia-dinh');
  const homes = await (await page.request.get('/api/households?q=A-101')).json();
  const home = homes.find((item) => item.apartmentNumber === 'A-101');
  await page.getByRole('searchbox').fill(home.apartmentNumber);
  const row = page.getByRole('row', { name: /A-101/ });
  await row.getByRole('button', { name: 'Sửa hộ A-101' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Diện tích (m²)').fill('73.25');
  await dialogAction(page, 'Lưu thay đổi').click();
  await expect(row).toContainText('73,25');
  await row.getByRole('button', { name: 'Vô hiệu hóa', exact: true }).click();
  await dialogAction(page, 'Vô hiệu hóa hộ gia đình').click();
  await expect(row).toHaveCount(0);
  await page.getByLabel('Trạng thái').selectOption('inactive');
  await expect(row).toContainText('Đã vô hiệu hóa');
  await row.getByRole('button', { name: 'Kích hoạt', exact: true }).click();
  await dialogAction(page, 'Kích hoạt hộ gia đình').click();
  await page.getByLabel('Trạng thái').selectOption('active');
  await expect(row).toContainText('Đang hoạt động');
  await row.getByRole('button', { name: 'Sửa hộ A-101' }).click();
  await dialog.getByLabel('Diện tích (m²)').fill(String(home.area));
  await dialogAction(page, 'Lưu thay đổi').click();
  await expect(dialog).toHaveCount(0);

  const name = 'Nguyễn Văn Hùng';
  await page.goto('/tam-tru-tam-vang');
  await page.getByRole('button', { name: 'Đăng ký tạm vắng' }).click();
  await dialog.getByLabel('Căn hộ').selectOption(home.id);
  await dialog.getByLabel('Nhân khẩu').selectOption({ label: `${name} · 900000000001` });
  await dialog.getByLabel('Ngày bắt đầu').fill('2027-01-03');
  await dialog.getByLabel('Ngày kết thúc').fill('2027-01-10');
  await dialog.getByLabel('Lý do / Ghi chú').fill('Kiểm thử API cư trú');
  await dialogAction(page, 'Xác nhận').click();
  await page.getByLabel('Loại đăng ký', { exact: true }).selectOption('absent');
  await page.getByLabel('Từ ngày').fill('2027-01-05');
  const detail = page.waitForResponse((response) => /\/api\/residency-records\/[^/]+$/.test(new URL(response.url()).pathname));
  await page.getByRole('button', { name: `Xem hồ sơ ${name}` }).click();
  expect((await detail).status()).toBe(200);
  await expect(dialog.getByText('Kiểm thử API cư trú')).toBeVisible();
  await dialog.getByText('Đóng', { exact: true }).click();

  await page.goto('/nhan-khau');
  await page.getByLabel('Lọc theo căn hộ').selectOption(home.id);
  await page.getByRole('searchbox').fill('900000000001');
  const resident = page.getByRole('row', { name: new RegExp(name) });
  await expect(resident).toContainText('Tạm vắng');
  await resident.getByRole('button', { name: 'Đánh dấu đã chuyển đi' }).click();
  await dialogAction(page, 'Đánh dấu đã chuyển đi').click();
  await page.getByLabel('Tình trạng cư trú').selectOption('residing');
  await expect(page.getByText('Không tìm thấy nhân khẩu')).toBeVisible();
  await page.getByLabel('Tình trạng cư trú').selectOption('moved-out');
  await expect(resident).toContainText('Đã chuyển đi');
  await resident.getByRole('button', { name: 'Cho cư trú trở lại' }).click();
  await dialogAction(page, 'Cho cư trú trở lại').click();
  await page.getByLabel('Tình trạng cư trú').selectOption('');
  await expect(resident).toContainText('Tạm vắng');
  expect((await page.request.get('/api/charges')).status()).toBe(403);
});

test('API thật: Thủ quỹ lọc phí, thu tiền theo charge và đối chiếu báo cáo hai kỳ', async ({ page }) => {
  await signIn(page, 'treasurer', process.env.BLUEMOON_TREASURER_PASSWORD, '/khoan-thu');
  await page.getByLabel('Loại khoản thu').selectOption('voluntary');
  await expect(page.getByRole('row').filter({ hasText: 'Tự nguyện' })).toHaveCount(1);
  await page.getByRole('searchbox').fill('không có khoản này');
  await expect(page.getByText('Không có khoản thu phù hợp')).toBeVisible();
  await page.goto('/bang-phi');
  await page.getByLabel('Kỳ thu').fill('2027-01');
  await page.getByRole('button', { name: 'Lập bảng phí tháng' }).click();
  await expect(page.getByRole('table', { name: 'Bảng phí theo căn hộ' })).toBeVisible();
  await page.goto('/thu-phi?ky=2026-12&canHo=A-101');
  await page.getByLabel('Trạng thái').selectOption('unpaid');
  const chargeRow = page.getByRole('row').filter({ hasText: 'A-101' });
  await expect(chargeRow).toContainText(formatMoney(217500));
  await chargeRow.getByRole('button', { name: 'Xác nhận đã thu' }).click();
  const receipt = page.waitForResponse((response) => /\/api\/charges\/[^/]+\/receipt$/.test(new URL(response.url()).pathname));
  await dialogAction(page, 'Xác nhận đã thu').click();
  expect((await receipt).status()).toBe(201);
  await expect(page.getByText(/Đã thu 217\.500/)).toBeVisible();
  await page.getByLabel('Trạng thái').selectOption('paid');
  await expect(chargeRow).toHaveCount(2);
  await expect(page.locator('main')).not.toContainText('Nguyễn Văn Hùng');

  await page.goto('/bao-cao');
  await page.getByLabel('Phạm vi').selectOption('range');
  await page.getByLabel('Từ kỳ').fill('2026-12');
  await page.getByLabel('Đến kỳ').fill('2027-01');
  await page.getByRole('button', { name: 'Xem báo cáo' }).click();
  await page.getByLabel('Thanh toán', { exact: true }).selectOption('');
  const charges = (await Promise.all(['2026-12', '2027-01'].map(async (period) =>
    (await page.request.get('/api/charges?period=' + period)).json()))).flat();
  const total = charges.reduce((sum, charge) => sum + charge.amount, 0);
  const paid = charges.filter((charge) => charge.status === 'paid').reduce((sum, charge) => sum + charge.amount, 0);
  const uniqueHouseholds = new Set(charges.map((charge) => charge.householdId));
  const summary = page.getByRole('region', { name: 'Tổng hợp thu phí' });
  for (const amount of [total, paid, total - paid]) await expect(summary).toContainText(formatMoney(amount));
  const report = await (await page.request.get('/api/reports/fees?from=2026-12&to=2027-01')).json();
  expect(report.householdCount).toBe(uniqueHouseholds.size);
  await page.getByRole('searchbox').fill('A-101');
  await expect(page.getByRole('row').filter({ hasText: 'A-101' })).toHaveCount(2);
  await page.getByRole('button', { name: 'Xem phí căn A-101 kỳ 12/2026' }).click();
  await page.getByRole('link', { name: 'Đến xác nhận thu phí' }).click();
  await expect(page).toHaveURL(/\/thu-phi\?ky=2026-12&canHo=A-101$/);
  await expect(page.getByRole('searchbox')).toHaveValue('A-101');
  expect((await page.request.get('/api/accounts')).status()).toBe(403);
  expect((await page.request.get('/api/residents')).status()).toBe(403);
});
