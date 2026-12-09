// Điểm chọn nguồn dữ liệu cho toàn bộ giao diện.
// Mặc định dùng backend thật; đặt VITE_USE_MOCK=true trong frontend/.env
// để chạy demo offline bằng dữ liệu giả (localStorage/IndexedDB) như trước.
import * as backend from './backendApi.js';
import * as mock from './mockApi.js';
import { feeApi as mockFeeApi } from './feeApi.js';

export const useMock = import.meta.env?.VITE_USE_MOCK === 'true';

const mockAuthApi = {
  ...mock.authApi,
  restore: async () => mock.authApi.session(),
  logout: async () => mock.authApi.logout(),
};

export const authApi = useMock ? mockAuthApi : backend.authApi;
export const householdApi = useMock ? mock.householdApi : backend.householdApi;
export const residentApi = useMock ? mock.residentApi : backend.residentApi;
export const feeApi = useMock ? mockFeeApi : backend.feeApi;
export const { demoCredentials } = mock;
