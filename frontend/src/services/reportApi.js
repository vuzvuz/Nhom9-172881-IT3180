import { authApi, backendReportApi, feeApi, useMock } from './index.js';
import { searchText } from '../utils/format.js';

export const paymentLabels = { paid: 'Đã nộp đủ', partial: 'Đã nộp một phần', unpaid: 'Chưa nộp' };
const validPeriod = (value) => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value ?? '');

export function validateReportFilters(filters) {
  if (filters.mode === 'range') {
    if (!validPeriod(filters.from) || !validPeriod(filters.to) || filters.to < filters.from) {
      throw new Error('Vui lòng chọn khoảng kỳ thu hợp lệ, kỳ cuối không trước kỳ đầu.');
    }
  } else if (!validPeriod(filters.period)) throw new Error('Vui lòng chọn tháng và năm hợp lệ.');
}

export function validReceipt(receipt) {
  return Boolean(receipt && typeof receipt.date === 'string' && Number.isFinite(Date.parse(receipt.date))
    && typeof receipt.username === 'string' && receipt.username.trim()
    && typeof receipt.collector === 'string' && receipt.collector.trim() && receipt.method === 'Tiền mặt');
}

export function paymentStatus(total, paid) {
  return paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
}

export function aggregateReport(db, filters) {
  validateReportFilters(filters);
  const periods = Object.keys(db.sheets).filter((period) => filters.mode === 'range'
    ? period >= filters.from && period <= filters.to : period === filters.period).sort();
  const rows = [];
  const seen = new Set();
  const safeAdd = (a, b) => {
    const result = a + b;
    if (!Number.isSafeInteger(result)) throw new Error('Tổng tiền vượt phạm vi tính toán an toàn.');
    return result;
  };
  for (const period of periods) {
    const sheet = db.sheets[period];
    const fees = new Map(sheet.fees.map((fee) => [fee.id, fee]));
    const homes = new Map();
    for (const row of sheet.rows) {
      const lines = [];
      for (const line of row.lines) {
        if (filters.feeId && line.feeId !== filters.feeId) continue;
        const key = JSON.stringify([period, row.householdId, line.feeId]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!Number.isSafeInteger(line.amount) || line.amount < 0) throw new Error('Số tiền trong bảng phí không hợp lệ.');
        // Chỉ lấy nghĩa vụ trong snapshot; không đọc đơn giá/diện tích hiện tại hay danh mục tự nguyện.
        lines.push({ ...line, name: fees.get(line.feeId)?.name ?? line.feeId, paid: validReceipt(line.receipt) });
      }
      if (!lines.length) continue;
      const home = homes.get(row.householdId) ?? { ...row, period, lines: [] };
      home.lines.push(...lines);
      homes.set(row.householdId, home);
    }
    for (const home of homes.values()) {
      const total = home.lines.reduce((sum, line) => safeAdd(sum, line.amount), 0);
      const paid = home.lines.reduce((sum, line) => safeAdd(sum, line.paid ? line.amount : 0), 0);
      rows.push({ ...home, total, paid, debt: total - paid, status: paymentStatus(total, paid) });
    }
  }
  const total = rows.reduce((sum, row) => safeAdd(sum, row.total), 0);
  const paid = rows.reduce((sum, row) => safeAdd(sum, row.paid), 0);
  const homes = new Map();
  for (const row of rows) {
    const home = homes.get(row.householdId) ?? { total: 0, paid: 0 };
    home.total = safeAdd(home.total, row.total); home.paid = safeAdd(home.paid, row.paid);
    homes.set(row.householdId, home);
  }
  const statuses = [...homes.values()].map((home) => paymentStatus(home.total, home.paid));
  return { rows, periods, total, paid, debt: total - paid, rate: total > 0 ? paid / total * 100 : 0,
    householdCount: homes.size, paidCount: statuses.filter((value) => value === 'paid').length,
    debtCount: statuses.filter((value) => value !== 'paid').length, unpaidCount: statuses.filter((value) => value === 'unpaid').length };
}

export function filterReportRows(rows, { q = '', status = '' }) {
  const term = searchText(q.trim());
  return rows.filter((row) => searchText(`${row.apartmentNumber} ${row.headName ?? ''}`).includes(term)
    && (!status || (status === 'debt' ? row.debt > 0 : row.status === status)));
}

export const reportApi = {
  async load(filters) {
    const ensure = authApi.capture('finance');
    validateReportFilters(filters);
    if (!useMock) return backendReportApi.load(filters);
    const db = await feeApi.list();
    ensure();
    const fees = new Map();
    for (const sheet of Object.values(db.sheets)) for (const fee of sheet.fees) fees.set(fee.id, fee);
    const report = aggregateReport(db, filters);
    return { ...report, fees: [...fees.values()], rows: filterReportRows(report.rows, filters) };
  },
};
