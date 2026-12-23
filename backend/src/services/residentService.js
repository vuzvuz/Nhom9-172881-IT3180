const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const RELATIONSHIPS = ["Chủ hộ", "Vợ/chồng", "Con", "Cha/mẹ", "Khác"];
const SELECT = `
  SELECT id,
         household_id AS householdId,
         full_name AS fullName,
         DATE_FORMAT(birth_date, '%Y-%m-%d') AS birthDate,
         COALESCE(national_id, '') AS nationalId,
         relationship
  FROM residents
`;
const pad = (n) => String(n).padStart(2, "0");

function todayString() {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
}

function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

function calcAge(s) {
  const [y, m, d] = s.split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  const month = now.getMonth() + 1;
  if (month < m || (month === m && now.getDate() < d)) {
    age--;
  }
  return age;
}

async function validate(body) {
  body = body ?? {};
  const fields = {};
  const householdId = String(body.householdId ?? "").trim();
  const fullName = String(body.fullName ?? "").trim();
  const birthDate = String(body.birthDate ?? "").trim();
  const nationalId = String(body.nationalId ?? "").trim() || null;
  const relationship = body.relationship;

  if (!householdId) {
    fields.householdId = "Hộ gia đình là bắt buộc";
  } else {
    const [rows] = await pool.query(
      "SELECT 1 FROM households WHERE id = ?",
      [householdId]
    );
    if (!rows.length) {
      fields.householdId = "Hộ gia đình không tồn tại";
    }
  }

  if (!fullName) {
    fields.fullName = "Họ và tên là bắt buộc";
  } else if (fullName.length > 150) {
    fields.fullName = "Họ và tên tối đa 150 ký tự";
  }
  if (!isValidDate(birthDate)) {
    fields.birthDate = "Ngày sinh phải đúng định dạng YYYY-MM-DD";
  } else if (birthDate > todayString()) {
    fields.birthDate = "Ngày sinh không được sau hôm nay";
  }
  if (nationalId && !/^\d{12}$/.test(nationalId)) {
    fields.nationalId = "Số CCCD phải gồm đúng 12 chữ số";
  } else if (
    isValidDate(birthDate) &&
    !nationalId &&
    calcAge(birthDate) >= 14
  ) {
    fields.nationalId = "Người từ 14 tuổi phải có CCCD";
  }
  if (!RELATIONSHIPS.includes(relationship)) {
    fields.relationship = "Quan hệ với chủ hộ không hợp lệ";
  }
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  return {
    householdId,
    fullName,
    birthDate,
    nationalId,
    relationship
  };
}

async function checkNationalIdDuplicate(nationalId, excludeId = null) {
  if (!nationalId) return;
  let sql = "SELECT id FROM residents WHERE national_id = ?";
  const params = [nationalId];
  if (excludeId) {
    sql += " AND id <> ?";
    params.push(excludeId);
  }
  sql += " LIMIT 1";
  const [rows] = await pool.query(sql, params);
  if (rows.length) {
    throw new AppError(409, "Số CCCD đã được sử dụng", {
      nationalId: "Số CCCD này đã thuộc về nhân khẩu khác"
    });
  }
}

function handleDuplicateNationalId(error, nationalId) {
  const messages = [
    error.sqlMessage,
    error.message,
  ].filter(Boolean);
  const isNationalIdDuplicate =
    error.code === "ER_DUP_ENTRY" &&
    Boolean(nationalId) &&
    messages.some((message) =>
      /for key ['`]?([^'`]*\.)?national_id['`]?$/i.test(message)
    );
  if (isNationalIdDuplicate) {
    throw new AppError(409, "Số CCCD đã được sử dụng", {
      nationalId: "Số CCCD này đã thuộc về nhân khẩu khác",
    });
  }
  throw error;
}

async function list(householdId) {
  const id = String(householdId ?? "").trim();
  if (!id) {
    const [rows] = await pool.query(
      `${SELECT} ORDER BY created_at DESC`
    );
    return rows;
  }
  const [rows] = await pool.query(
    `${SELECT} WHERE household_id = ? ORDER BY created_at DESC`,
    [id]
  );
  return rows;
}

async function create(body) {
  const d = await validate(body);
  await checkNationalIdDuplicate(d.nationalId);
  const id = crypto.randomUUID();
  try {
    await pool.query(
      `INSERT INTO residents
        (id, household_id, full_name, birth_date, national_id, relationship)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, d.householdId, d.fullName, d.birthDate, d.nationalId, d.relationship]
    );
  } catch (error) {
    handleDuplicateNationalId(error, d.nationalId);
  }
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [id]);
  return rows[0];
}

async function update(id, body) {
  const [exists] = await pool.query(
    "SELECT 1 FROM residents WHERE id = ?",
    [id]
  );
  if (!exists.length) {
    throw new AppError(404, "Không tìm thấy nhân khẩu");
  }
  const d = await validate(body);
  await checkNationalIdDuplicate(d.nationalId, id);
  try {
    await pool.query(
      `UPDATE residents
       SET household_id = ?, full_name = ?, birth_date = ?,
           national_id = ?, relationship = ?
       WHERE id = ?`,
      [d.householdId, d.fullName, d.birthDate, d.nationalId, d.relationship, id]
    );
  } catch (error) {
    handleDuplicateNationalId(error, d.nationalId);
  }
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [id]);
  return rows[0];
}

module.exports = { list, create, update };
