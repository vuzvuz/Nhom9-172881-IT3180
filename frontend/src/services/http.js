// HTTP client dùng chung để gọi backend BlueMoon.
// Mặc định gọi cùng origin qua `/api` (Vite proxy chuyển tiếp sang backend),
// nên cookie phiên `connect.sid` được gửi kèm mà không vướng CORS.

import { authApi } from './backendApi.js';
const baseUrl = (import.meta.env?.VITE_API_BASE ?? '/api').replace(/\/$/, '');

export const UNAUTHORIZED_EVENT = 'bluemoon:unauthorized';

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    if (fields) this.fields = fields;
  }
}

export function withQuery(path, filters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value != null) query.set(key, value);
  }
  return query.size ? `${path}?${query}` : path;
}

export async function request(method, path, body) {
  const resource = path.split(/[/?]/)[1];
  const permission = {
    auth: null, accounts: 'manageAccounts', households: 'population',
    residents: 'population', 'residency-records': 'population',
  }[resource];
  const session = authApi.session();
  const ensure = permission === null ? null : authApi.capture(permission ?? 'finance');
  let response;
  try {
    response = await fetch(baseUrl + path, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra backend đã chạy chưa.');
  }

  if (response.status === 204) { ensure?.(); return null; }
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Phiên hết hạn khi đang thao tác: báo cho App để quay về màn hình đăng nhập.
    if (response.status === 401 && authApi.session() === session && path !== '/auth/login' && path !== '/auth/session') {
      authApi.invalidate();
      globalThis.dispatchEvent?.(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(response.status, data?.message || 'Không thể xử lý yêu cầu. Vui lòng thử lại.', data?.fields);
  }
  ensure?.();
  return data;
}

export const http = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
};
