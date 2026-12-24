// Cài đặt các service bằng API thật của backend (Express + MySQL).
// Giữ nguyên "hình dạng" dữ liệu mà các trang đang dùng với bản mock,
// để các trang chỉ cần đổi chỗ import, không phải viết lại giao diện.
import { http } from './http.js';
import { assertPermission } from './permissions.js';

let currentUser = null;
let revision = 0;
const listeners = new Set();
function setUser(data) {
  currentUser = data ? Object.freeze({ username: data.username, name: data.name, role: data.role, sessionId: crypto.randomUUID() }) : null;
  revision++;
  listeners.forEach((listener) => listener());
}

export const authApi = {
  // Người dùng đã biết trong phiên hiện tại (đồng bộ, giống bản mock).
  session: () => currentUser,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  invalidate() { setUser(null); },
  capture(permission) {
    const user = assertPermission(currentUser, permission);
    const started = revision;
    return () => {
      assertPermission(currentUser, permission);
      if (started !== revision || currentUser.sessionId !== user.sessionId) throw Object.assign(new Error('Phiên đăng nhập đã thay đổi.'), { status: 401 });
      return currentUser;
    };
  },
  // Hỏi backend xem cookie phiên còn hợp lệ không (dùng khi tải lại trang).
  async restore() {
    const started = revision;
    try {
      const data = await http.get('/auth/session');
      if (started === revision) setUser(data);
    } catch {
      if (started === revision) setUser(null);
    }
    return currentUser;
  },
  async login(values) {
    const started = revision;
    const data = await http.post('/auth/login', {
      username: values.username.trim(),
      password: values.password,
    });
    if (started !== revision) throw new Error('Phiên đăng nhập đã thay đổi.');
    setUser(data);
    return currentUser;
  },
  async logout() {
    setUser(null);
    await http.post('/auth/logout').catch(() => {});
  },
  async changePassword(values) {
    const ensure = authApi.capture('account');
    await http.post('/auth/change-password', {
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      confirmPassword: values.confirmPassword,
    });
    ensure();
  },
};

export const householdApi = {
  list: () => http.get('/households'),
  create: (values) => http.post('/households', {
    apartmentNumber: values.apartmentNumber.trim(),
    area: Number(values.area),
    headName: values.headName.trim(),
  }),
};

export const residentApi = {
  list: () => http.get('/residents'),
  save(values, id) {
    const body = {
      householdId: values.householdId,
      fullName: values.fullName.trim(),
      birthDate: values.birthDate,
      nationalId: values.nationalId.trim(),
      relationship: values.relationship,
    };
    return id ? http.put(`/residents/${encodeURIComponent(id)}`, body) : http.post('/residents', body);
  },
};

export const residencyApi = {
  // Trang cư trú cần cả hộ và nhân khẩu để hiển thị form đăng ký.
  async list() {
    const [households, residents, { items }] = await Promise.all([
      householdApi.list(), residentApi.list(), http.get('/residency-records'),
    ]);
    return { households, residents, records: items };
  },
  get: (id) => http.get(`/residency-records/${encodeURIComponent(id)}`),
  async create(values) {
    const body = {
      type: values.type,
      householdId: values.householdId,
      startDate: values.startDate,
      endDate: values.endDate,
      reason: values.reason.trim(),
      requestId: values.requestId,
      ...(values.type === 'absent' ? { residentId: values.residentId } : {
        fullName: values.fullName.trim(),
        birthDate: values.birthDate,
        nationalId: values.nationalId.trim(),
        relationship: values.relationship,
      }),
    };
    const { record } = await http.post('/residency-records', body);
    return record;
  },
};

// Backend trả null cho các trường trống; form phía frontend cần chuỗi rỗng.
const toFee = (fee) => ({
  id: fee.id,
  name: fee.name,
  type: fee.type,
  rate: fee.rate ?? null,
  start: fee.start ?? '',
  end: fee.end ?? '',
  note: fee.note ?? '',
});

// Gom dữ liệu khoản thu về dạng { catalog, sheets } mà các trang đang dùng.
async function loadFeeData() {
  const [fees, charges] = await Promise.all([http.get('/fees'), http.get('/charges')]);
  const periods = [...new Set(charges.map((charge) => charge.period))];
  const sheets = await Promise.all(periods.map((period) => http.get(`/fee-sheets/${period}`)));
  return {
    catalog: fees.map(toFee),
    sheets: Object.fromEntries(sheets.map((sheet) => [sheet.period, sheet])),
  };
}

export const feeApi = {
  list: loadFeeData,
  async saveFee(values) {
    const body = {
      name: values.name.trim(),
      type: values.type,
      rate: values.type === 'required' ? Number(values.rate) : null,
      start: values.start || null,
      end: values.end || null,
      note: values.note?.trim() || null,
    };
    if (values.id) await http.patch(`/fees/${encodeURIComponent(values.id)}`, body);
    else await http.post('/fees', body);
    return loadFeeData();
  },
  preview: (period) => http.post('/fee-sheets/preview', { period }),
  async generate(period) {
    await http.post('/fee-sheets', { period });
    return loadFeeData();
  },
  async collect(period, householdId, feeId) {
    const sheet = await http.get(`/fee-sheets/${period}`);
    const line = sheet.rows.find((row) => row.householdId === householdId)?.lines.find((item) => item.feeId === feeId);
    if (!line) throw new Error('Không tìm thấy khoản phí.');
    await http.post(`/charges/${encodeURIComponent(line.id)}/receipt`, { method: 'Tiền mặt' });
    return loadFeeData();
  },
};
