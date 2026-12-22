import { test, expect } from '@playwright/test';

const accounts = [
  { username: 'admin', password: 'BlueMoon123!', role: 'ADMIN', label: 'Quản trị viên', home: '/' },
  { username: 'manager', password: 'Manager123!', role: 'MANAGER', label: 'Ban quản trị', home: '/' },
  { username: 'treasurer', password: 'Treasurer123!', role: 'TREASURER', label: 'Thủ quỹ', home: '/bao-cao' },
];
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (error) => errors.get(page).push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.get(page).push(message.text()); });
  // Đếm truy cập kho mock ngay từ trước khi app mount; không thay dữ liệu của người dùng.
  await page.addInitScript(() => {
    window.rbacProbe = { dataReads: 0, feeOpens: 0 };
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'bluemoon-sprint1-data-v1') window.rbacProbe.dataReads++;
      return read.call(this, key);
    };
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) { window.rbacProbe.feeOpens++; return open.apply(this, args); };
  });
});
test.afterEach(async ({ page }) => { expect(errors.get(page)).toEqual([]); });

async function login(page, account, destination = account.home) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill(account.username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${destination === '/' ? '/$' : destination + '$'}`));
  await expect(page.locator('main h1')).toBeVisible();
}

for (const account of accounts) {
  test(`${account.role}: menu, mọi URL, dashboard, tài khoản, reload và logout`, async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await login(page, account);
    const nav = page.locator('.sidebar nav');
    await expect(page.getByRole('link', { name: `Tài khoản ${account.label} Demo, ${account.label}`, exact: true })).toBeVisible();
    const population = account.role !== 'TREASURER';
    const finance = account.role !== 'MANAGER';
    for (const label of ['Hộ gia đình', 'Nhân khẩu', 'Tạm trú/Tạm vắng']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(population ? 1 : 0);
    }
    for (const label of ['Danh mục khoản thu', 'Bảng phí tháng', 'Xác nhận thu phí', 'Báo cáo thống kê']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(finance ? 1 : 0);
    }
    const routes = [
      ['/ho-gia-dinh', population], ['/nhan-khau', population], ['/tam-tru-tam-vang', population],
      ['/khoan-thu', finance], ['/bang-phi', finance], ['/thu-phi', finance], ['/bao-cao', finance],
      ['/tai-khoan', true], ['/doi-mat-khau', true],
    ];
    for (const [path, allowed] of routes) {
      await page.goto(path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByRole('heading', { name: /403/ })).toHaveCount(allowed ? 0 : 1);
      if (!allowed) {
        expect(await page.evaluate(() => window.rbacProbe)).toEqual({ dataReads: 0, feeOpens: 0 });
        await expect(page.locator('main button')).toHaveCount(0);
      }
    }
    await page.goto('/');
    await expect(page.getByRole('region', { name: population ? 'Tổng quan dân cư' : 'Tổng quan thu phí', exact: true })).toBeVisible();
    await expect(page.getByText('Đang tải dữ liệu…')).toHaveCount(0);
    if (!finance) {
      await expect(page.getByRole('region', { name: 'Tổng quan thu phí', exact: true })).toHaveCount(0);
      expect((await page.evaluate(() => window.rbacProbe)).feeOpens).toBe(0);
    }
    if (!population) {
      await expect(page.getByRole('region', { name: 'Tổng quan dân cư', exact: true })).toHaveCount(0);
      await expect(page.locator('main')).not.toContainText('Nguyễn Thu Hà');
      await expect(page.getByRole('columnheader', { name: 'Chủ hộ', exact: true })).toHaveCount(0);
    }
    await page.screenshot({ path: testInfo.outputPath(`${account.role}-dashboard.png`), fullPage: true });
    await page.reload();
    await expect(page.locator('main h1')).toHaveText('Tổng quan');
    await page.goto('/tai-khoan');
    await expect(page.locator('main dd').last()).toHaveText(account.label);
    await page.locator('.sidebar').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await expect(page).toHaveURL(/\/dang-nhap$/);
    expect(await page.evaluate(() => sessionStorage.getItem('bluemoon-demo-session-v2'))).toBeNull();
    await page.goto('/bao-cao'); await expect(page).toHaveURL(/\/dang-nhap$/);
  });

  test(`${account.role}: đổi mật khẩu của chính mình, đăng xuất và đăng nhập lại`, async ({ page }) => {
    await login(page, account);
    // Điều hướng client để giữ bộ nhớ mật khẩu demo, không tải document mới.
    await page.locator('.sidebar').getByRole('link', { name: 'Đổi mật khẩu', exact: true }).click();
    await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(account.password);
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('ChangedDemo123!');
    await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('ChangedDemo123!');
    await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    await expect(page.getByText('Đã đổi mật khẩu thành công.')).toBeVisible();
    await page.locator('.sidebar').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await page.getByLabel('Tên đăng nhập', { exact: true }).fill(account.username);
    await page.getByLabel('Mật khẩu', { exact: true }).fill('ChangedDemo123!');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page).not.toHaveURL(/\/dang-nhap$/);
  });
}

test('Chưa đăng nhập, session hỏng, account không hợp lệ và legacy không được cấp ADMIN', async ({ page }) => {
  await page.goto('/tam-tru-tam-vang'); await expect(page).toHaveURL(/\/dang-nhap$/);
  for (const raw of ['{bad', JSON.stringify({ username: 'root', sessionId: 'fake', role: 'ADMIN' }), 'null']) {
    await page.evaluate((value) => sessionStorage.setItem('bluemoon-demo-session-v2', value), raw);
    await page.goto('/bao-cao'); await expect(page).toHaveURL(/\/dang-nhap$/);
  }
  await page.evaluate(() => {
    sessionStorage.removeItem('bluemoon-demo-session-v2');
    sessionStorage.setItem('bluemoon-sprint1-session', 'admin');
  });
  await page.goto('/nhan-khau'); await expect(page).toHaveURL(/\/dang-nhap$/);
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill('admin');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('incorrect');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tên đăng nhập hoặc mật khẩu không đúng.');
  await expect(page.getByRole('combobox')).toHaveCount(0);
});

test('Giả role ở storage không đổi quyền; login từ URL trái quyền về đúng dashboard', async ({ page }) => {
  await page.goto('/bao-cao');
  const account = accounts[1];
  await page.getByLabel('Tên đăng nhập', { exact: true }).fill(account.username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => {
    const session = JSON.parse(sessionStorage.getItem('bluemoon-demo-session-v2'));
    sessionStorage.setItem('bluemoon-demo-session-v2', JSON.stringify({ ...session, role: 'ADMIN' }));
  });
  await page.goto('/bao-cao'); await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
  expect(await page.evaluate(() => window.rbacProbe)).toEqual({ dataReads: 0, feeOpens: 0 });
});

for (const account of accounts.slice(0, 2)) {
  test(`${account.role}: US-03 đăng ký hai loại, lọc nhân khẩu, xuất TXT và reload`, async ({ page }) => {
    await login(page, account);
    await page.goto('/tam-tru-tam-vang');
    await page.getByRole('button', { name: 'Đăng ký tạm trú', exact: true }).click();
    let modal = page.getByRole('dialog');
    await modal.getByLabel('Căn hộ', { exact: true }).selectOption('h1');
    await modal.getByLabel('Họ và tên', { exact: true }).fill('Cư Dân RBAC Demo');
    await modal.getByLabel('Ngày sinh', { exact: true }).fill('2020-01-01');
    await modal.getByLabel('Quan hệ với chủ hộ', { exact: true }).selectOption('Con');
    await modal.getByLabel('Ngày bắt đầu', { exact: true }).fill('2026-12-22');
    await modal.getByLabel('Ngày kết thúc', { exact: true }).fill('2026-12-22');
    await modal.getByLabel('Lý do / Ghi chú', { exact: true }).fill('Học tập demo');
    await modal.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(modal.getByText('Ngày kết thúc phải lớn hơn ngày bắt đầu.')).toBeVisible();
    await modal.getByLabel('Ngày kết thúc', { exact: true }).fill('2027-01-22');
    await modal.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Cư Dân RBAC Demo' })).toBeVisible();
    await page.getByRole('button', { name: 'Đăng ký tạm vắng', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByLabel('Căn hộ', { exact: true }).selectOption('h1');
    await modal.getByLabel('Nhân khẩu', { exact: true }).selectOption('r1');
    await modal.getByLabel('Căn hộ', { exact: true }).selectOption('h2');
    await expect(modal.getByLabel('Nhân khẩu', { exact: true })).toHaveValue('');
    await expect(modal.locator('option[value="r1"]')).toHaveCount(0);
    await modal.getByLabel('Căn hộ', { exact: true }).selectOption('h1');
    await modal.getByLabel('Nhân khẩu', { exact: true }).selectOption('r1');
    await modal.getByLabel('Ngày bắt đầu', { exact: true }).fill('2026-12-22');
    await modal.getByLabel('Ngày kết thúc', { exact: true }).fill('2026-12-28');
    await modal.getByLabel('Lý do / Ghi chú', { exact: true }).fill('Công tác demo');
    await modal.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Nguyễn Văn Minh' })).toContainText('Tạm vắng');
    const pendingDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Xuất danh sách', exact: true }).click();
    const download = await pendingDownload;
    const stream = await download.createReadStream(); let text = '';
    for await (const chunk of stream) text += chunk.toString('utf8');
    expect(text).toContain('Cư Dân RBAC Demo'); expect(text).toContain('Công tác demo');
    await page.reload(); await expect(page.getByRole('row').filter({ hasText: 'Cư Dân RBAC Demo' })).toBeVisible();
    await page.goto('/nhan-khau');
    await expect(page.getByRole('row').filter({ hasText: 'Cư Dân RBAC Demo' })).toContainText('Tạm trú');
    await expect(page.getByRole('row').filter({ hasText: 'Nguyễn Văn Minh' })).toContainText('Tạm vắng');
  });
}

test('TREASURER: Sprint 2 → US-07 thu một phần/đủ, giữ snapshot và ẩn tên chủ hộ', async ({ page }) => {
  test.setTimeout(60000);
  await login(page, accounts[2]);
  await page.goto('/khoan-thu');
  for (const [name, rate] of [['Dịch vụ RBAC', '10000'], ['Quản lý RBAC', '7000']]) {
    await page.getByRole('button', { name: 'Thêm khoản thu', exact: true }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Tên khoản thu', { exact: true }).fill(name);
    await modal.getByLabel('Đơn giá (VNĐ/m²/tháng)', { exact: true }).fill(rate);
    await modal.getByLabel('Từ tháng', { exact: true }).fill('2026-10');
    await modal.getByLabel('Đến hết tháng', { exact: true }).fill('2026-10');
    await modal.getByRole('button', { name: 'Lưu khoản thu', exact: true }).click();
    await expect(modal).toHaveCount(0);
  }
  await page.goto('/bang-phi');
  await page.getByLabel('Kỳ thu', { exact: true }).fill('2026-10');
  await page.getByRole('button', { name: 'Lập bảng phí tháng', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('1.360.000');
  await expect(page.getByRole('columnheader', { name: 'Chủ hộ', exact: true })).toHaveCount(0);
  for (const expected of ['Đã nộp một phần', 'Đã nộp đủ']) {
    await page.goto('/thu-phi?ky=2026-10&canHo=1002');
    await page.getByRole('button', { name: 'Xác nhận đã thu', exact: true }).first().click();
    await expect(page.getByRole('dialog')).not.toContainText('Nguyễn Thu Hà');
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận đã thu', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/bao-cao');
    await page.getByLabel('Thanh toán', { exact: true }).selectOption('');
    await page.getByRole('searchbox', { name: 'Tìm số căn hộ', exact: true }).fill('1002');
    await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText(expected);
    await expect(page.locator('main')).not.toContainText('Nguyễn Thu Hà');
    if (expected === 'Đã nộp một phần') {
      await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('560.000');
      await page.getByLabel('Thanh toán', { exact: true }).selectOption('debt');
      await expect(page.getByRole('row').filter({ hasText: '1002' })).toBeVisible();
    }
  }
  const redacted = await page.evaluate(async () => {
    const { feeApi } = await import('/src/services/feeApi.js'); return feeApi.list();
  });
  expect(redacted.sheets['2026-10'].rows[0]).not.toHaveProperty('headName');
  await page.locator('.sidebar').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  // Đăng xuất ở báo cáo giữ đích quay lại; Admin cũng có quyền ở trang này.
  await login(page, accounts[0], '/bao-cao'); await page.goto('/bang-phi');
  await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('Nguyễn Thu Hà');
  await expect(page.getByRole('row').filter({ hasText: '1002' })).toContainText('1.360.000');
});

test('Chuyển ADMIN → TREASURER không giữ form/dữ liệu dân cư; menu mobile đúng quyền', async ({ page }, testInfo) => {
  await login(page, accounts[0]); await page.goto('/nhan-khau');
  await expect(page.getByText('Nguyễn Văn Minh', { exact: true })).toBeVisible();
  await page.locator('.sidebar').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await login(page, accounts[2]);
  await expect(page.locator('main')).not.toContainText('Nguyễn Văn Minh');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Menu quản trị', exact: true });
  await expect(menu.getByRole('link', { name: 'Nhân khẩu', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Báo cáo thống kê', exact: true })).toBeVisible();
  await menu.getByRole('link', { name: 'Thông tin tài khoản', exact: true }).click();
  await expect(page.locator('main h1')).toHaveText('Thông tin tài khoản');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile-account.png'), fullPage: true });
});
