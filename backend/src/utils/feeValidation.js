const AppError = require("./AppError");
const { normalizeText } = require("./text");

const PERIOD_RE = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

/**
 * Chuẩn hóa tên khoản thu để kiểm tra trùng lặp (không phân biệt dấu, hoa/thường, khoảng trắng thừa).
 */
function normalizeFeeName(name) {
  return normalizeText(name);
}

function isValidPeriod(value) {
  return typeof value === "string" && PERIOD_RE.test(value);
}

/**
 * Kiểm tra dữ liệu đầu vào khi tạo/sửa khoản thu (US-04).
 */
function validateFeePayload(body) {
  const input = body ?? {};
  const fields = {};

  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const type = input.type;
  const start = input.start ? String(input.start).trim() : null;
  const end = input.end ? String(input.end).trim() : null;
  const note = input.note != null ? String(input.note).trim() : null;

  if (!name) {
    fields.name = "Nhập tên khoản thu.";
  } else if (name.length > 150) {
    fields.name = "Tên khoản thu tối đa 150 ký tự.";
  }

  if (type !== "required" && type !== "voluntary") {
    fields.type = "Loại khoản thu phải là required hoặc voluntary.";
  }

  let rate = null;
  if (type === "required") {
    const parsedRate = Number(input.rate);
    if (
      input.rate === "" ||
      input.rate == null ||
      !Number.isSafeInteger(parsedRate) ||
      parsedRate <= 0
    ) {
      fields.rate = "Nhập đơn giá nguyên dương theo VNĐ.";
    } else {
      rate = parsedRate;
    }
  }

  if (start && !isValidPeriod(start)) {
    fields.start = "Kỳ bắt đầu không hợp lệ (định dạng YYYY-MM).";
  }

  if (end && (!isValidPeriod(end) || (start && isValidPeriod(start) && end < start))) {
    fields.end = "Kiểm tra lại kỳ kết thúc.";
  }

  if (note && note.length > 500) {
    fields.note = "Ghi chú tối đa 500 ký tự.";
  }

  if (Object.keys(fields).length) {
    throw new AppError(422, "Kiểm tra lại thông tin khoản thu.", fields);
  }

  return {
    name,
    normalizedName: normalizeFeeName(name),
    type,
    rate,
    start,
    end,
    note: note || null,
  };
}

/**
 * Tính số tiền phải thu của một dòng phí theo diện tích m2, làm tròn đến VNĐ (US-05).
 */
function calculateChargeAmount(area, rate) {
  const amount = Math.round(Number(area) * Number(rate));
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new AppError(422, "Số tiền vượt phạm vi tính phí.");
  }
  return amount;
}

/**
 * Dựng dữ liệu bảng phí tháng từ danh sách phí bắt buộc và danh sách hộ gia đình (US-05).
 */
function buildSheetData(period, applicableFees, households) {
  if (!isValidPeriod(period)) {
    throw new AppError(422, "Vui lòng chọn kỳ thu hợp lệ (YYYY-MM).", {
      period: "Kỳ thu không hợp lệ.",
    });
  }
  if (!applicableFees.length) {
    throw new AppError(
      422,
      "Kỳ này chưa có phí bắt buộc. Hãy thêm khoản thu vào danh mục."
    );
  }
  if (!households.length) {
    throw new AppError(422, "Hãy thêm hộ gia đình trước khi lập bảng phí.");
  }

  const fees = applicableFees.map((f) => ({
    id: f.id,
    name: f.name,
    rate: f.rate,
  }));

  const rows = households.map((h) => ({
    householdId: h.id,
    apartmentNumber: h.apartmentNumber,
    headName: h.headName,
    area: Number(h.area),
    lines: fees.map((fee) => ({
      feeId: fee.id,
      amount: calculateChargeAmount(h.area, fee.rate),
      receipt: null,
    })),
  }));

  return { period, fees, rows };
}

module.exports = {
  normalizeFeeName,
  isValidPeriod,
  validateFeePayload,
  calculateChargeAmount,
  buildSheetData,
};
