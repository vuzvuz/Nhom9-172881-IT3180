export const roleLabels = Object.freeze({ ADMIN: 'Quản trị viên', MANAGER: 'Ban quản trị', TREASURER: 'Thủ quỹ' });

const grants = Object.freeze({
  ADMIN: ['dashboard', 'population', 'finance', 'account', 'manageAccounts'],
  MANAGER: ['dashboard', 'population', 'account'],
  TREASURER: ['dashboard', 'finance', 'account'],
});

export const routePermissions = Object.freeze({
  '/': 'dashboard',
  '/ho-gia-dinh': 'population',
  '/nhan-khau': 'population',
  '/tam-tru-tam-vang': 'population',
  '/khoan-thu': 'finance',
  '/bang-phi': 'finance',
  '/thu-phi': 'finance',
  '/bao-cao': 'finance',
  '/tai-khoan': 'account',
  '/quan-ly-tai-khoan': 'manageAccounts',
  '/doi-mat-khau': 'account',
});

export function can(user, permission) {
  return Object.hasOwn(grants, user?.role) && grants[user.role].includes(permission);
}

export function routeAccess(user, pathname) {
  if (!user) return 'login';
  return can(user, routePermissions[pathname]) ? 'allowed' : 'forbidden';
}

export function homeFor(user) {
  if (!can(user, 'dashboard')) return '/403';
  return user.role === 'TREASURER' ? '/bao-cao' : '/';
}

export function loginDestination(user, from) {
  // Chỉ phục hồi URL nội bộ, đã đăng ký và được phép; không nhận redirect ngoài ứng dụng.
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !from.includes('\\')) {
    const path = from.split(/[?#]/)[0];
    if (routeAccess(user, path) === 'allowed') return from;
  }
  return homeFor(user);
}

export function assertPermission(user, permission) {
  if (!user) throw Object.assign(new Error('Vui lòng đăng nhập lại.'), { status: 401 });
  if (!can(user, permission)) throw Object.assign(new Error('Bạn không có quyền sử dụng chức năng này.'), { status: 403 });
  return user;
}

// Giữ dữ liệu snapshot trong kho mock; chỉ chiếu dữ liệu cần thiết ra màn hình tài chính.
export function financeView(value, user) {
  if (can(user, 'population')) return value;
  if (Array.isArray(value)) return value.map((item) => financeView(item, user));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'headName')
      .map(([key, item]) => [key, financeView(item, user)]));
  }
  return value;
}
