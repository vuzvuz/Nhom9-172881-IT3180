const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { logAction } = require("./auditService");

const SELECT = `
  SELECT id,
         apartment_number AS apartmentNumber,
         area,
         head_name AS headName,
         is_active AS isActive
  FROM households
`;

function formatHousehold(row) {
  return {
    id: row.id,
    apartmentNumber: row.apartmentNumber,
    area: Number(row.area),
    headName: row.headName,
    isActive: Boolean(row.isActive),
  };
}

function validate(body) {
  body = body ?? {};
  const fields = {};
  const apartmentNumber = String(body.apartmentNumber ?? "").trim().toUpperCase();
  const headName = String(body.headName ?? "").trim();
  const area = Number(body.area);
  if (!apartmentNumber) fields.apartmentNumber = "Số căn hộ là bắt buộc";
  else if (apartmentNumber.length > 50) fields.apartmentNumber = "Số căn hộ tối đa 50 ký tự";
  if (body.area === "" || body.area == null || !Number.isFinite(area) || area <= 0) {
    fields.area = "Diện tích phải là số lớn hơn 0";
  } else if (area > 99999999.99) {
    fields.area = "Diện tích quá lớn";
  } else if (Math.abs(area * 100 - Math.round(area * 100)) > 1e-6) {
    fields.area = "Diện tích tối đa 2 chữ số thập phân";
  }
  if (!headName) fields.headName = "Họ tên chủ hộ là bắt buộc";
  else if (headName.length > 150) fields.headName = "Họ tên chủ hộ tối đa 150 ký tự";
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  return { apartmentNumber, area, headName };
}

async function list(q, { includeInactive = false } = {}) {
  const conditions = [];
  const params = [];
  if (!includeInactive) {
    conditions.push("is_active = 1");
  }
  const keyword = String(q ?? "").trim();
  if (keyword) {
    const like = `%${keyword}%`;
    conditions.push("(apartment_number LIKE ? OR head_name LIKE ?)");
    params.push(like, like);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `${SELECT} ${where} ORDER BY created_at DESC`,
    params
  );
  return rows.map(formatHousehold);
}

async function create(body, actor) {
  const data = validate(body);
  const id = crypto.randomUUID();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO households
        (id, apartment_number, area, head_name, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [id, data.apartmentNumber, data.area, data.headName]
    );
    const [rows] = await conn.query(`${SELECT} WHERE id = ?`, [id]);
    const after = formatHousehold(rows[0]);
    if (actor) {
      await logAction(conn, {
        actor,
        action: "CREATE_HOUSEHOLD",
        entityType: "household",
        entityId: id,
        details: { after },
      });
    }
    await conn.commit();
    return after;
  } catch (error) {
    await conn.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Số căn hộ đã tồn tại", {
        apartmentNumber: "Số căn hộ đã tồn tại",
      });
    }
    throw error;
  } finally {
    conn.release();
  }
}

async function update(id, body, actor) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query(
      `${SELECT} WHERE id = ? FOR UPDATE`,
      [id]
    );
    if (!existing.length) {
      throw new AppError(404, "Không tìm thấy hộ gia đình");
    }
    const before = formatHousehold(existing[0]);
    const data = validate(body);
    await conn.query(
      `UPDATE households
       SET apartment_number = ?, area = ?, head_name = ?
       WHERE id = ?`,
      [data.apartmentNumber, data.area, data.headName, id]
    );
    const [rows] = await conn.query(`${SELECT} WHERE id = ?`, [id]);
    const after = formatHousehold(rows[0]);
    if (actor) {
      await logAction(conn, {
        actor,
        action: "UPDATE_HOUSEHOLD",
        entityType: "household",
        entityId: id,
        details: { before, after },
      });
    }
    await conn.commit();
    return after;
  } catch (error) {
    await conn.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Số căn hộ đã tồn tại", {
        apartmentNumber: "Số căn hộ đã tồn tại",
      });
    }
    throw error;
  } finally {
    conn.release();
  }
}

async function setActive(id, isActive, actor) {
  if (typeof isActive !== "boolean") {
    throw new AppError(422, "Trạng thái hộ gia đình không hợp lệ.", {
      isActive: "isActive phải là true hoặc false.",
    });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query(
      "SELECT id, apartment_number AS apartmentNumber, is_active AS isActive FROM households WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existing.length) {
      throw new AppError(404, "Không tìm thấy hộ gia đình.");
    }
    await conn.query(
      "UPDATE households SET is_active = ? WHERE id = ?",
      [isActive ? 1 : 0, id]
    );
    if (actor) {
      await logAction(conn, {
        actor,
        action: isActive ? "ACTIVATE_HOUSEHOLD" : "DEACTIVATE_HOUSEHOLD",
        entityType: "household",
        entityId: id,
        details: {
          apartmentNumber: existing[0].apartmentNumber,
          isActive,
        },
      });
    }
    const [rows] = await conn.query(`${SELECT} WHERE id = ?`, [id]);
    await conn.commit();
    return formatHousehold(rows[0]);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, create, update, setActive };
