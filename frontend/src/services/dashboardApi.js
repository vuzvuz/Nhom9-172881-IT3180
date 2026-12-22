import { authApi } from './index.js';
import { billingHouseholdApi, householdApi, residentApi } from './index.js';
import { feeApi } from './index.js';
import { aggregateReport } from './reportApi.js';

export async function loadPopulationDashboard() {
  const ensure = authApi.capture('population');
  const [households, residents] = await Promise.all([householdApi.list(), residentApi.list()]);
  ensure();
  return { households, residents };
}

export async function loadFinanceDashboard() {
  const ensure = authApi.capture('finance');
  const [db, apartments] = await Promise.all([feeApi.list(), billingHouseholdApi.list()]);
  ensure();
  const period = Object.keys(db.sheets).sort().at(-1);
  return { apartments, period, report: period ? aggregateReport(db, { mode: 'month', period }) : null };
}
