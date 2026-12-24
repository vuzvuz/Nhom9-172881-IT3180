const AppError = require("./AppError");
const { isValidPeriod } = require("./feeValidation");
const { normalizeText } = require("./text");

const REPORT_STATUSES = ["", "paid", "partial", "unpaid", "debt"];

function safeAdd(a, b) {
  const result = a + b;
  if (!Number.isSafeInteger(result)) {
    throw new AppError(500, "Tổng tiền vượt phạm vi tính toán an toàn.");
  }
  return result;
}

function paymentStatus(total, paid) {
  if (paid >= total) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

function isValidReceiptRow(row) {
  return Boolean(
    row.receiptId &&
      row.collectedAt &&
      !Number.isNaN(new Date(row.collectedAt).getTime()) &&
      typeof row.collectorUsername === "string" &&
      row.collectorUsername.trim() &&
      typeof row.collectorName === "string" &&
      row.collectorName.trim() &&
      row.method === "Tiền mặt"
  );
}

/**
 * Kiểm tra và chuẩn hóa tham số truy vấn báo cáo thu phí / công nợ (US-07).
 */
function validateReportQuery(query = {}) {
  const fields = {};
  const period = String(query.period ?? "").trim();
  const from = String(query.from ?? "").trim();
  const to = String(query.to ?? "").trim();
  const feeId = String(query.feeId ?? "").trim();
  const q = String(query.q ?? "").trim();
  const status = String(query.status ?? "").trim();

  let mode = String(query.mode ?? "").trim();
  if (!mode) {
    mode = from || to ? "range" : "month";
  }

  if (mode !== "month" && mode !== "range") {
    fields.mode = "Chế độ báo cáo phải là month hoặc range.";
  } else if (mode === "range") {
    if (!isValidPeriod(from)) {
      fields.from = "Kỳ bắt đầu không hợp lệ (định dạng YYYY-MM).";
    }
    if (!isValidPeriod(to)) {
      fields.to = "Kỳ kết thúc không hợp lệ (định dạng YYYY-MM).";
    } else if (isValidPeriod(from) && to < from) {
      fields.to = "Kỳ kết thúc không được trước kỳ bắt đầu.";
    }
  } else if (!isValidPeriod(period)) {
    fields.period = "Vui lòng chọn tháng và năm hợp lệ (YYYY-MM).";
  }

  if (!REPORT_STATUSES.includes(status)) {
    fields.status = "Trạng thái lọc báo cáo không hợp lệ.";
  }

  if (Object.keys(fields).length) {
    throw new AppError(
      400,
      "Vui lòng chọn khoảng kỳ thu hợp lệ, kỳ cuối không trước kỳ đầu.",
      fields
    );
  }

  return {
    mode,
    fromPeriod: mode === "range" ? from : period,
    toPeriod: mode === "range" ? to : period,
    feeId,
    q,
    status,
  };
}

/**
 * Tổng hợp báo cáo thu phí và công nợ từ snapshot bảng phí tháng và biên nhận thu tiền (US-07).
 */
function aggregateFeeReport({ periods = [], feeItems = [], chargeRows = [], feeId = "" }) {
  const feeMap = new Map();
  for (const item of feeItems) {
    if (!feeMap.has(item.feeId)) {
      feeMap.set(item.feeId, {
        id: item.feeId,
        name: item.feeName,
        rate: Number(item.rate),
      });
    }
  }
  const fees = Array.from(feeMap.values());

  const seen = new Set();
  const periodHomes = new Map();

  for (const row of chargeRows) {
    if (feeId && row.feeId !== feeId) continue;

    const dedupeKey = `${row.period}\0${row.householdId}\0${row.feeId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const amount = Number(row.amount);
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new AppError(500, "Số tiền trong bảng phí không hợp lệ.");
    }

    const paid = isValidReceiptRow(row);
    const line = {
      feeId: row.feeId,
      name: row.feeName || feeMap.get(row.feeId)?.name || row.feeId,
      amount,
      paid,
      receipt: paid
        ? {
            date: new Date(row.collectedAt).toISOString(),
            username: row.collectorUsername,
            collector: row.collectorName,
            method: row.method,
          }
        : null,
    };

    const groupKey = `${row.period}\0${row.householdId}`;
    if (!periodHomes.has(groupKey)) {
      periodHomes.set(groupKey, {
        householdId: row.householdId,
        apartmentNumber: row.apartmentNumber,
        headName: row.headName,
        area: Number(row.area),
        period: row.period,
        lines: [],
      });
    }
    periodHomes.get(groupKey).lines.push(line);
  }

  const rows = [];
  for (const home of periodHomes.values()) {
    const total = home.lines.reduce((sum, line) => safeAdd(sum, line.amount), 0);
    const paid = home.lines.reduce(
      (sum, line) => safeAdd(sum, line.paid ? line.amount : 0),
      0
    );
    rows.push({
      ...home,
      total,
      paid,
      debt: total - paid,
      status: paymentStatus(total, paid),
    });
  }

  const total = rows.reduce((sum, row) => safeAdd(sum, row.total), 0);
  const paid = rows.reduce((sum, row) => safeAdd(sum, row.paid), 0);
  const debt = total - paid;

  const uniqueHomes = new Map();
  for (const row of rows) {
    const prev = uniqueHomes.get(row.householdId) ?? { total: 0, paid: 0 };
    prev.total = safeAdd(prev.total, row.total);
    prev.paid = safeAdd(prev.paid, row.paid);
    uniqueHomes.set(row.householdId, prev);
  }

  const statuses = Array.from(uniqueHomes.values()).map((h) =>
    paymentStatus(h.total, h.paid)
  );

  return {
    periods,
    total,
    paid,
    debt,
    rate: total > 0 ? (paid / total) * 100 : 0,
    householdCount: uniqueHomes.size,
    paidCount: statuses.filter((s) => s === "paid").length,
    debtCount: statuses.filter((s) => s !== "paid").length,
    unpaidCount: statuses.filter((s) => s === "unpaid").length,
    fees,
    rows,
  };
}

function filterReportRows(rows, { q = "", status = "", includeHeadName = true } = {}) {
  const term = normalizeText(q);
  return rows.filter((row) => {
    const haystack = includeHeadName
      ? `${row.apartmentNumber} ${row.headName}`
      : `${row.apartmentNumber}`;
    if (term && !normalizeText(haystack).includes(term)) {
      return false;
    }
    if (!status) return true;
    return status === "debt" ? row.debt > 0 : row.status === status;
  });
}

module.exports = {
  paymentStatus,
  isValidReceiptRow,
  validateReportQuery,
  aggregateFeeReport,
  filterReportRows,
};
