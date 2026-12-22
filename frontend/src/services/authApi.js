import { validateLogin, validatePasswordChange } from './validation.js';
import { assertPermission, can, roleLabels } from './permissions.js';

export const demoAuthEnabled = import.meta.env?.DEV === true || import.meta.env?.VITE_ENABLE_DEMO_AUTH === 'true';
export const demoAccounts = Object.freeze([
  { username: 'admin', name: 'Quản trị viên Demo', role: 'ADMIN', password: 'BlueMoon123!' },
  { username: 'manager', name: 'Ban quản trị Demo', role: 'MANAGER', password: 'Manager123!' },
  { username: 'treasurer', name: 'Thủ quỹ Demo', role: 'TREASURER', password: 'Treasurer123!' },
]);
const sessionKey = 'bluemoon-demo-session-v2';
const oldSessionKey = 'bluemoon-sprint1-session';
const wait = () => new Promise((resolve) => setTimeout(resolve, 220));
const validate = (errors) => {
  if (Object.keys(errors).length) throw Object.assign(new Error('Vui lòng kiểm tra các trường được đánh dấu.'), { fields: errors });
};

// Adapter mock tách riêng. Không gọi hoặc thay thế endpoint xác thực thật.
// Factory cho phép test bằng storage riêng, không cần bật mock trong bản production.
export function createDemoAuth({ enabled = false, storage = () => globalThis.sessionStorage, delay = wait } = {}) {
  const passwords = new Map(demoAccounts.map((account) => [account.username, account.password]));
  const listeners = new Set();
  let revision = 0;
  let signedOut = false;
  let lastSession;
  let lastValue = null;
  const notify = () => { revision++; listeners.forEach((listener) => listener()); };
  const api = {
    enabled,
    session() {
      if (!enabled || signedOut) return null;
      try {
        const raw = storage().getItem(sessionKey);
        if (raw === lastSession) return lastValue;
        lastSession = raw; lastValue = null;
        if (!raw) return null;
        const saved = JSON.parse(raw);
        const account = demoAccounts.find((item) => item.username === saved.username);
        if (!account || !Object.hasOwn(roleLabels, account.role) || typeof saved.sessionId !== 'string' || !saved.sessionId) return null;
        // Role luôn từ account/adapter, không dùng role do form hoặc sessionStorage gửi vào.
        lastValue = Object.freeze({ username: account.username, name: account.name, role: account.role, sessionId: saved.sessionId });
        return lastValue;
      } catch { return null; }
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    capture(permission) {
      const user = assertPermission(api.session(), permission);
      const capturedRevision = revision;
      return () => {
        const current = assertPermission(api.session(), permission);
        if (revision !== capturedRevision || current.sessionId !== user.sessionId) {
          throw Object.assign(new Error('Phiên đăng nhập đã thay đổi. Vui lòng thử lại.'), { status: 401 });
        }
        return current;
      };
    },
    async login(values) {
      if (!enabled) throw new Error('Xác thực demo đang tắt. Cần tích hợp dịch vụ xác thực trước khi sử dụng bản production.');
      const started = revision;
      await delay();
      validate(validateLogin(values));
      const account = demoAccounts.find((item) => item.username === values.username.trim());
      if (!account || !can(account, 'account') || passwords.get(account.username) !== values.password) {
        throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
      }
      if (revision !== started) throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng thử lại.');
      const saved = { username: account.username, sessionId: crypto.randomUUID() };
      storage().setItem(sessionKey, JSON.stringify(saved));
      storage().removeItem(oldSessionKey);
      signedOut = false;
      notify();
      return api.session();
    },
    logout() {
      // Vô hiệu hóa ngay các thao tác đang đợi, kể cả khi storage bị lỗi.
      signedOut = true;
      notify();
      lastSession = undefined; lastValue = null;
      try { storage().removeItem(sessionKey); storage().removeItem(oldSessionKey); }
      catch { /* Bộ nhớ phiên đã hủy dù trình duyệt chặn storage. */ }
      finally { listeners.forEach((listener) => listener()); }
    },
    async changePassword(values) {
      const ensure = api.capture('account');
      await delay();
      const user = ensure();
      validate(validatePasswordChange(values));
      if (values.currentPassword !== passwords.get(user.username)) {
        throw Object.assign(new Error('Mật khẩu hiện tại không đúng.'), { fields: { currentPassword: 'Mật khẩu hiện tại không đúng.' } });
      }
      passwords.set(user.username, values.newPassword);
    },
  };
  return api;
}

export const authApi = createDemoAuth({ enabled: demoAuthEnabled });
