const RELATIONSHIPS = ["Chủ hộ", "Vợ/chồng", "Con", "Cha/mẹ", "Khác"];

/**
 * Ngày hiện tại theo múi giờ nghiệp vụ Asia/Ho_Chi_Minh (YYYY-MM-DD).
 */
function hoChiMinhTodayString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Kiểm tra chuỗi ngày YYYY-MM-DD là ngày lịch có thật.
 */
function isValidDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Tính tuổi theo ngày sinh đầy đủ so với ngày tham chiếu.
 */
function calcAge(birthDate, today = hoChiMinhTodayString()) {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age--;
  }
  return age;
}

/**
 * Kiểm tra các trường thông tin cá nhân của nhân khẩu và trả về lỗi theo trường nếu không hợp lệ.
 */
function validateResidentFields(body) {
  const input = body ?? {};
  const fields = {};
  const fullName = String(input.fullName ?? "").trim().replace(/\s+/g, " ");
  const birthDate = String(input.birthDate ?? "").trim();
  const nationalId = String(input.nationalId ?? "").trim();
  const relationship = input.relationship;
  const today = hoChiMinhTodayString();

  if (!fullName) {
    fields.fullName = "Họ và tên là bắt buộc";
  } else if (fullName.length > 150) {
    fields.fullName = "Họ và tên tối đa 150 ký tự";
  }

  if (!isValidDate(birthDate)) {
    fields.birthDate = "Ngày sinh phải đúng định dạng YYYY-MM-DD";
  } else if (birthDate > today) {
    fields.birthDate = "Ngày sinh không được sau hôm nay";
  }

  // Có nhập CCCD thì phải đủ 12 chữ số; từ 14 tuổi bắt buộc có CCCD.
  if (nationalId && !/^\d{12}$/.test(nationalId)) {
    fields.nationalId = "Số CCCD phải gồm đúng 12 chữ số";
  } else if (!nationalId && isValidDate(birthDate) && calcAge(birthDate, today) >= 14) {
    fields.nationalId = "Người từ 14 tuổi phải có CCCD";
  }

  if (!RELATIONSHIPS.includes(relationship)) {
    fields.relationship = "Quan hệ với chủ hộ không hợp lệ";
  }

  return {
    fields,
    values: { fullName, birthDate, nationalId, relationship },
  };
}

module.exports = {
  RELATIONSHIPS,
  hoChiMinhTodayString,
  isValidDate,
  calcAge,
  validateResidentFields,
};
