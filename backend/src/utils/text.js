/**
 * Chuẩn hóa chuỗi tiếng Việt để so sánh hoặc tìm kiếm không phân biệt dấu, hoa/thường và khoảng trắng thừa.
 */
function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

module.exports = { normalizeText };
