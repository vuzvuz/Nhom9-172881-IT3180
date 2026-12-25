const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { normalizeText } = require("../utils/text");
const { validateResidentFields } = require("../utils/residentValidation");
const { logAction } = require("./auditService");

const RESIDENCY_STATUS_EXPR = `
  CASE
    WHEN r.is_residing = 0 THEN 'Đã chuyển đi'
    ELSE CASE (
      SELECT rr.type
      FROM residency_records rr
      WHERE rr.resident_id = r.id
      ORDER BY rr.created_at DESC, rr.id DESC
      LIMIT 1
    )
      WHEN 'temporary' THEN 'Tạm trú'
      WHEN 'absent' THEN 'Tạm vắng'
      ELSE 'Thường trú'
    END
  END AS residencyStatus
`;

const SELECT = `
  SELECT r.id,
         r.household_id AS householdId,
         r.full_name AS fullName,
         DATE_FORMAT(r.birth_date, '%Y-%m-%d') AS birthDate,
         COALESCE(r.national_id, '') AS nationalId,
         r.relationship,
         r.is_residing AS isResiding,
         ${RESIDENCY_STATUS_EXPR}
  FROM residents r
`;

function formatResident(row) {
  return {
    id: row.id,
    householdId: row.householdId,
    ...(row.apartmentNumber !== undefined ? { apartmentNumber: row.apartmentNumber } : {}),
    ...(row.headName !== undefined ? { headName: row.headName } : {}),
    fullName: row.fullName,
    birthDate: row.birthDate,
    nationalId: row.nationalId,
    relationship: row.relationship,
    isResiding: Boolean(row.isResiding),
    residencyStatus: row.residencyStatus,
  };
}

async function validate(body) {
  const input = body ?? {};
  const householdId = String(input.householdId ?? "").trim();
  const { fields, values } = validateResidentFields(input);
  if (!householdId) {
    fields.householdId = "Hộ gia đình là bắt buộc";
  } else {
    const [rows] = await pool.query(
      "SELECT 1 FROM households WHERE id = ? AND is_active = 1",
      [householdId]
    );
    if (!rows.length) {
      fields.householdId = "Hộ gia đình không tồn tại hoặc đã ngừng hoạt động";
    }
  }
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  return { householdId, ...values };
}

async function checkNationalIdDuplicate(nationalId, excludeId = null, conn = pool) {
  if (!nationalId) return;
  let sql = "SELECT id FROM residents WHERE national_id = ?";
  const params = [nationalId];
  if (excludeId) {
    sql += " AND id <> ?";
    params.push(excludeId);
  }
  sql += " LIMIT 1";
  const [rows] = await conn.query(sql, params);
  if (rows.length) {
    throw new AppError(409, "Số CCCD đã được sử dụng", {
      nationalId: "Số CCCD này đã thuộc về nhân khẩu khác",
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

async function list(householdId, { includeMovedOut = true } = {}) {
  const id = String(householdId ?? "").trim();
  const conditions = [];
  const params = [];
  if (id) {
    conditions.push("r.household_id = ?");
    params.push(id);
  }
  if (!includeMovedOut) {
    conditions.push("r.is_residing = 1");
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `${SELECT} ${where} ORDER BY r.created_at DESC`,
    params
  );
  return rows.map(formatResident);
}

async function listForExport({ householdId = "", q = "", residencyStatus = "" } = {}) {
  const hid = String(householdId ?? "").trim();
  const statusFilter = String(residencyStatus ?? "").trim();
  const keyword = normalizeText(q);
  const sql = `
    SELECT r.id,
           r.household_id AS householdId,
           h.apartment_number AS apartmentNumber,
           h.head_name AS headName,
           r.full_name AS fullName,
           DATE_FORMAT(r.birth_date, '%Y-%m-%d') AS birthDate,
           COALESCE(r.national_id, '') AS nationalId,
           r.relationship,
           r.is_residing AS isResiding,
           ${RESIDENCY_STATUS_EXPR}
    FROM residents r
    JOIN households h ON h.id = r.household_id
    ${hid ? "WHERE r.household_id = ?" : ""}
    ORDER BY h.apartment_number ASC, r.full_name ASC
  `;
  const [rows] = await pool.query(sql, hid ? [hid] : []);
  return rows.map(formatResident).filter((row) => {
    if (statusFilter && row.residencyStatus !== statusFilter) return false;
    if (
      keyword &&
      !normalizeText(
        `${row.apartmentNumber} ${row.headName} ${row.fullName} ${row.nationalId}`
      ).includes(keyword)
    ) {
      return false;
    }
    return true;
  });
}

async function create(body, actor) {
  const d = await validate(body);
  const id = crypto.randomUUID();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await checkNationalIdDuplicate(d.nationalId, null, connection);
    await connection.query(
      `INSERT INTO residents
        (id, household_id, full_name, birth_date, national_id, relationship, is_residing)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        d.householdId,
        d.fullName,
        d.birthDate,
        d.nationalId || null,
        d.relationship,
      ]
    );
    const [rows] = await connection.query(`${SELECT} WHERE r.id = ?`, [id]);
    const after = formatResident(rows[0]);
    await logAction(connection, {
      actor,
      action: "CREATE_RESIDENT",
      entityType: "resident",
      entityId: id,
      details: {
        after: {
          id: after.id,
          householdId: after.householdId,
          fullName: after.fullName,
          birthDate: after.birthDate,
          relationship: after.relationship,
        },
      },
    });
    await connection.commit();
    return after;
  } catch (error) {
    await connection.rollback();
    handleDuplicateNationalId(error, d.nationalId);
  } finally {
    connection.release();
  }
}

async function update(id, body, actor) {
  const connection = await pool.getConnection();
  let nationalId = null;
  try {
    await connection.beginTransaction();
    const [exists] = await connection.query(
      `${SELECT} WHERE r.id = ? FOR UPDATE`,
      [id]
    );
    if (!exists.length) {
      throw new AppError(404, "Không tìm thấy nhân khẩu");
    }
    const before = formatResident(exists[0]);
    const d = await validate(body);
    nationalId = d.nationalId;
    await checkNationalIdDuplicate(d.nationalId, id, connection);
    await connection.query(
      `UPDATE residents
       SET household_id = ?, full_name = ?, birth_date = ?,
           national_id = ?, relationship = ?
       WHERE id = ?`,
      [
        d.householdId,
        d.fullName,
        d.birthDate,
        d.nationalId || null,
        d.relationship,
        id,
      ]
    );
    const [rows] = await connection.query(`${SELECT} WHERE r.id = ?`, [id]);
    const after = formatResident(rows[0]);
    await logAction(connection, {
      actor,
      action: "UPDATE_RESIDENT",
      entityType: "resident",
      entityId: id,
      details: {
        before: {
          id: before.id,
          householdId: before.householdId,
          fullName: before.fullName,
          birthDate: before.birthDate,
          relationship: before.relationship,
        },
        after: {
          id: after.id,
          householdId: after.householdId,
          fullName: after.fullName,
          birthDate: after.birthDate,
          relationship: after.relationship,
        },
      },
    });
    await connection.commit();
    return after;
  } catch (error) {
    await connection.rollback();
    handleDuplicateNationalId(error, nationalId);
  } finally {
    connection.release();
  }
}

/**
 * Đánh dấu nhân khẩu đã chuyển đi (is_residing = 0) hoặc khôi phục đang cư trú (is_residing = 1).
 */
async function setResiding(id, isResiding, actor) {
  if (typeof isResiding !== "boolean") {
    throw new AppError(422, "Trạng thái cư trú không hợp lệ.", {
      isResiding: "isResiding phải là true hoặc false.",
    });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query(
      `SELECT id,
              household_id AS householdId,
              full_name AS fullName,
              is_residing AS isResiding
       FROM residents
       WHERE id = ?
       FOR UPDATE`,
      [id]
    );
    if (!existing.length) {
      throw new AppError(404, "Không tìm thấy nhân khẩu.");
    }
    await conn.query(
      "UPDATE residents SET is_residing = ? WHERE id = ?",
      [isResiding ? 1 : 0, id]
    );
    if (actor) {
      await logAction(conn, {
        actor,
        action: isResiding ? "RESIDENT_RETURN" : "RESIDENT_MOVE_OUT",
        entityType: "resident",
        entityId: id,
        details: {
          householdId: existing[0].householdId,
          fullName: existing[0].fullName,
          isResiding,
        },
      });
    }
    const [rows] = await conn.query(`${SELECT} WHERE r.id = ?`, [id]);
    await conn.commit();
    return formatResident(rows[0]);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = { list, listForExport, create, update, setResiding };
