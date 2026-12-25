import * as backend from './backendApi.js';
import * as mock from './mockApi.js';
import { chargeApi as mockChargeApi, feeApi as mockFeeApi } from './feeApi.js';
import { residencyApi as mockResidencyApi } from './residencyApi.js';
import { financeView } from './permissions.js';
import { demoPeriod } from '../data/feeDemo.js';
import { currentPeriod } from '../utils/format.js';
export const useMock = import.meta.env ? import.meta.env.VITE_USE_MOCK === 'true' : true;
export const authApi = useMock ? mock.authApi : backend.authApi;
if (useMock) authApi.restore = async () => authApi.session();
function guarded(api, permission, project = (value) => value) {
  return Object.fromEntries(Object.entries(api).map(([method, fn]) => [method, async (...args) => {
    const ensure = authApi.capture(permission);
    const result = await fn(...args);
    return project(result, ensure());
  }]));
}
export const householdApi = useMock ? mock.householdApi : guarded(backend.householdApi, 'population');
export const residentApi = useMock ? mock.residentApi : guarded(backend.residentApi, 'population');
export const feeApi = useMock ? mockFeeApi : guarded(backend.feeApi, 'finance', financeView);
export const chargeApi = useMock ? mockChargeApi : guarded(backend.chargeApi, 'finance', financeView);
export const backendReportApi = guarded(backend.reportApi, 'finance', financeView);
export const billingHouseholdApi = useMock ? mock.billingHouseholdApi : {
  async list() {
    const db = await feeApi.list();
    const latest = Object.keys(db.sheets).sort().at(-1);
    return (db.sheets[latest]?.rows ?? []).map(({ householdId, apartmentNumber, area }) => ({ id: householdId, apartmentNumber, area }));
  },
};
export const residencyApi = useMock ? mockResidencyApi : guarded(backend.residencyApi, 'population');
// Dữ liệu demo gắn với một kỳ cố định; khi chạy thật mặc định là tháng hiện tại.
export const defaultPeriod = () => useMock ? demoPeriod : currentPeriod();
