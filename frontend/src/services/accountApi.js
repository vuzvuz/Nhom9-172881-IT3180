import { http, withQuery } from './http.js';
import { roleLabels } from './permissions.js';

export function validateNewAccount({ username, name, role, password }) {
  const errors = {};
  if (!username.trim()) errors.username = 'Vui lòng nhập tên đăng nhập.';
  else if (username.trim().length > 50) errors.username = 'Tên đăng nhập tối đa 50 ký tự.';
  if (!name.trim()) errors.name = 'Vui lòng nhập họ tên.';
  else if (name.trim().length > 150) errors.name = 'Họ tên tối đa 150 ký tự.';
  if (!Object.hasOwn(roleLabels, role)) errors.role = 'Vui lòng chọn vai trò.';
  if (password.length < 8) errors.password = 'Mật khẩu phải có ít nhất 8 ký tự.';
  return errors;
}

export function validateAccountReset({ newPassword, confirmPassword }) {
  const errors = {};
  if (newPassword.length < 8) errors.newPassword = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
  if (!confirmPassword || confirmPassword !== newPassword) errors.confirmPassword = 'Mật khẩu xác nhận phải trùng với mật khẩu mới.';
  return errors;
}

export const accountApi = {
  list: ({ q, role, status } = {}) => http.get(withQuery('/accounts', { q, role: role?.toLowerCase(), status })),
  create: ({ username, name, role, password }) => http.post('/accounts', {
    username: username.trim(), name: name.trim(), role: role.toLowerCase(), password,
  }),
  setActive: (id, isActive) => http.patch(`/accounts/${encodeURIComponent(id)}/status`, { isActive }),
  resetPassword: (id, { newPassword, confirmPassword }) => http.patch(`/accounts/${encodeURIComponent(id)}/password`, {
    newPassword, confirmPassword,
  }),
};
