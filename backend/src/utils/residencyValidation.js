const AppError = require("./AppError");
const { normalizeText } = require("./text");
const {
  hoChiMinhTodayString,
  isValidDate,
  validateResidentFields,
} = require("./residentValidation");

const RESIDENCY_TYPES = {
  temporary: "Tạm trú",
  absent: "Tạm vắng",
};

const TERM_STATUSES = ["upcoming", "active", "expired"];

function deriveResidencyStatus(latestType) {
  return RESIDENCY_TYPES[latestType] || "Thường trú";
}

function deriveTermStatus(startDate, endDate, today = hoChiMinhTodayString()) {
  if (today < startDate) return "upcoming";
  if (today > endDate) return "expired";
  return "active";
}

/**
 * Kiểm tra đầu vào khi đăng ký tạm trú / tạm vắng (US-03).
 */
function validateResidencyPayload(body) {
  const input = body ?? {};
  const fields = {};

  const type = input.type;
  const householdId = String(input.householdId ?? "").trim();
  const residentId = String(input.residentId ?? "").trim();
  const startDate = String(input.startDate ?? "").trim();
  const endDate = String(input.endDate ?? "").trim();
  const reason = String(input.reason ?? "").trim();
  const rawRequestId =
    input.requestId != null ? String(input.requestId).trim() : "";

  if (!RESIDENCY_TYPES[type]) {
    fields.type = "Loại đăng ký không hợp lệ.";
  }
  if (!householdId) {
    fields.householdId = "Vui lòng chọn căn hộ tồn tại.";
  }

  const validStart = isValidDate(startDate);
  const validEnd = isValidDate(endDate);
  if (!validStart) {
    fields.startDate = "Vui lòng nhập ngày bắt đầu hợp lệ.";
  }
  if (!validEnd) {
    fields.endDate = "Vui lòng nhập ngày kết thúc hợp lệ.";
  } else if (validStart && endDate <= startDate) {
    fields.endDate = "Ngày kết thúc phải lớn hơn ngày bắt đầu.";
  }

  if (!reason) {
    fields.reason = "Vui lòng nhập lý do.";
  } else if (reason.length > 1000) {
    fields.reason = "Lý do tối đa 1.000 ký tự.";
  }

  if (rawRequestId && rawRequestId.length > 36) {
    fields.requestId = "Mã yêu cầu tối đa 36 ký tự.";
  }

  let residentValues = null;
  if (type === "temporary") {
    const resCheck = validateResidentFields(input);
    Object.assign(fields, resCheck.fields);
    residentValues = resCheck.values;
  } else if (type === "absent" && !residentId) {
    fields.residentId = "Vui lòng chọn nhân khẩu thuộc căn hộ.";
  }

  if (Object.keys(fields).length) {
    throw new AppError(422, "Vui lòng kiểm tra các trường được đánh dấu.", fields);
  }

  return {
    type,
    householdId,
    residentId: type === "absent" ? residentId : null,
    startDate,
    endDate,
    reason,
    requestId: rawRequestId || null,
    ...(residentValues || {}),
  };
}

/**
 * Kiểm tra query lọc danh sách hồ sơ cư trú.
 */
function validateResidencyFilters(query = {}) {
  const fields = {};
  const q = String(query.q ?? "").trim();
  const type = String(query.type ?? "").trim();
  const term = String(query.term ?? "").trim();
  const from = String(query.from ?? "").trim();
  const to = String(query.to ?? "").trim();

  if (type && !RESIDENCY_TYPES[type]) {
    fields.type = "Loại đăng ký không hợp lệ.";
  }
  if (term && !TERM_STATUSES.includes(term)) {
    fields.term = "Trạng thái thời hạn không hợp lệ.";
  }
  if (from && !isValidDate(from)) {
    fields.from = "Ngày bắt đầu lọc không hợp lệ (YYYY-MM-DD).";
  }
  if (to && !isValidDate(to)) {
    fields.to = "Ngày kết thúc lọc không hợp lệ (YYYY-MM-DD).";
  } else if (from && to && isValidDate(from) && to < from) {
    fields.to = "Ngày kết thúc lọc không được trước ngày bắt đầu.";
  }

  if (Object.keys(fields).length) {
    throw new AppError(400, "Tham số lọc cư trú không hợp lệ.", fields);
  }

  return { q, type, term, from, to };
}

/**
 * So sánh payload gửi lại cùng requestId để phân biệt retry hợp lệ (200) với xung đột (409).
 */
function matchesResidencyPayload(existingRow, payload) {
  if (
    existingRow.type !== payload.type ||
    existingRow.householdId !== payload.householdId ||
    existingRow.startDate !== payload.startDate ||
    existingRow.endDate !== payload.endDate ||
    existingRow.reason !== payload.reason
  ) {
    return false;
  }
  if (payload.type === "absent") {
    return existingRow.residentId === payload.residentId;
  }
  return (
    normalizeText(existingRow.fullName) === normalizeText(payload.fullName) &&
    existingRow.birthDate === payload.birthDate &&
    existingRow.nationalId === payload.nationalId &&
    existingRow.relationship === payload.relationship
  );
}

module.exports = {
  RESIDENCY_TYPES,
  TERM_STATUSES,
  deriveResidencyStatus,
  deriveTermStatus,
  validateResidencyPayload,
  validateResidencyFilters,
  matchesResidencyPayload,
};
