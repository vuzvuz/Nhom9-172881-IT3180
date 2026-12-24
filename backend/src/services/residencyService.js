const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { normalizeText } = require("../utils/text");
const {
  deriveResidencyStatus,
  deriveTermStatus,
  validateResidencyPayload,
  validateResidencyFilters,
  matchesResidencyPayload,
} = require("../utils/residencyValidation");
const { logAction } = require("./auditService");

const SELECT_RESIDENCY_ROW = `
  SELECT
    rr.id,
    rr.resident_id AS residentId,
    rr.type,
    DATE_FORMAT(rr.start_date, '%Y-%m-%d') AS startDate,
    DATE_FORMAT(rr.end_date, '%Y-%m-%d') AS endDate,
    rr.reason,
    a.username AS createdBy,
    rr.created_at AS createdAt,
    rr.request_id AS requestId,
    r.full_name AS fullName,
    COALESCE(r.national_id, '') AS nationalId,
    r.household_id AS householdId,
    h.apartment_number AS apartmentNumber,
    DATE_FORMAT(r.birth_date, '%Y-%m-%d') AS birthDate,
    r.relationship
  FROM residency_records rr
  JOIN residents r ON r.id = rr.resident_id
  JOIN households h ON h.id = r.household_id
  JOIN accounts a ON a.id = rr.created_by
`;

function formatResidencyRow(row) {
  return {
    id: row.id,
    residentId: row.residentId,
    type: row.type,
    startDate: row.startDate,
    endDate: row.endDate,
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: new Date(row.createdAt).toISOString(),
    requestId: row.requestId,
    fullName: row.fullName,
    nationalId: row.nationalId,
    householdId: row.householdId,
    apartmentNumber: row.apartmentNumber,
    birthDate: row.birthDate,
    relationship: row.relationship,
    term: deriveTermStatus(row.startDate, row.endDate),
  };
}

function formatRecord(row) {
  return {
    id: row.id,
    residentId: row.residentId,
    type: row.type,
    startDate: row.startDate,
    endDate: row.endDate,
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: new Date(row.createdAt).toISOString(),
    requestId: row.requestId,
  };
}

function formatResident(resident, statusType) {
  const isResiding = resident.isResiding === undefined ? true : Boolean(resident.isResiding);
  return {
    id: resident.id,
    householdId: resident.householdId,
    fullName: resident.fullName,
    birthDate: resident.birthDate,
    nationalId: resident.nationalId,
    relationship: resident.relationship,
    isResiding,
    residencyStatus: isResiding ? deriveResidencyStatus(statusType) : "Đã chuyển đi",
  };
}

async function list(query = {}) {
  const filters = validateResidencyFilters(query);
  const conditions = [];
  const params = [];

  if (filters.type) {
    conditions.push("rr.type = ?");
    params.push(filters.type);
  }
  if (filters.from) {
    conditions.push("rr.end_date >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    conditions.push("rr.start_date <= ?");
    params.push(filters.to);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `${SELECT_RESIDENCY_ROW} ${where} ORDER BY rr.created_at DESC, rr.id DESC`,
    params
  );

  const keyword = normalizeText(filters.q);
  const items = rows.map(formatResidencyRow).filter((row) => {
    if (
      keyword &&
      !normalizeText(`${row.fullName} ${row.nationalId} ${row.apartmentNumber}`).includes(keyword)
    ) {
      return false;
    }
    if (filters.term && row.term !== filters.term) {
      return false;
    }
    return true;
  });

  return { items };
}

async function getById(id) {
  const [rows] = await pool.query(`${SELECT_RESIDENCY_ROW} WHERE rr.id = ?`, [id]);
  if (!rows.length) {
    throw new AppError(404, "Không tìm thấy hồ sơ cư trú.");
  }
  return formatResidencyRow(rows[0]);
}

async function resolveResidentForTemporary(conn, d) {
  const SELECT_RES = `
    SELECT id,
           household_id AS householdId,
           full_name AS fullName,
           DATE_FORMAT(birth_date, '%Y-%m-%d') AS birthDate,
           COALESCE(national_id, '') AS nationalId,
           relationship,
           is_residing AS isResiding
    FROM residents
  `;

  if (d.nationalId) {
    const [existing] = await conn.query(
      `${SELECT_RES} WHERE national_id = ? FOR UPDATE`,
      [d.nationalId]
    );
    if (existing.length) {
      const found = existing[0];
      if (
        found.householdId !== d.householdId ||
        found.birthDate !== d.birthDate ||
        normalizeText(found.fullName) !== normalizeText(d.fullName)
      ) {
        throw new AppError(
          409,
          "CCCD đã thuộc hồ sơ khác. Vui lòng kiểm tra tại màn hình nhân khẩu.",
          { nationalId: "CCCD đã tồn tại với thông tin khác." }
        );
      }
      return { resident: found, createdNew: false };
    }
  } else {
    const [candidates] = await conn.query(
      `${SELECT_RES}
       WHERE household_id = ?
         AND (national_id IS NULL OR national_id = '')
         AND birth_date = ?
       FOR UPDATE`,
      [d.householdId, d.birthDate]
    );
    const matched = candidates.find(
      (item) => normalizeText(item.fullName) === normalizeText(d.fullName)
    );
    if (matched) {
      return { resident: matched, createdNew: false };
    }
  }

  const residentId = crypto.randomUUID();
  await conn.query(
    `INSERT INTO residents (id, household_id, full_name, birth_date, national_id, relationship)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      residentId,
      d.householdId,
      d.fullName,
      d.birthDate,
      d.nationalId || null,
      d.relationship,
    ]
  );

  return {
    resident: {
      id: residentId,
      householdId: d.householdId,
      fullName: d.fullName,
      birthDate: d.birthDate,
      nationalId: d.nationalId,
      relationship: d.relationship,
    },
    createdNew: true,
  };
}

async function resolveResidentForAbsent(conn, d) {
  const [rows] = await conn.query(
    `SELECT id,
            household_id AS householdId,
            full_name AS fullName,
            DATE_FORMAT(birth_date, '%Y-%m-%d') AS birthDate,
            COALESCE(national_id, '') AS nationalId,
            relationship,
            is_residing AS isResiding
     FROM residents
     WHERE id = ?
     FOR UPDATE`,
    [d.residentId]
  );

  if (!rows.length || rows[0].householdId !== d.householdId) {
    throw new AppError(422, "Vui lòng kiểm tra các trường được đánh dấu.", {
      residentId: "Vui lòng chọn nhân khẩu thuộc căn hộ.",
    });
  }

  return { resident: rows[0], createdNew: false };
}

async function create(body, actor) {
  const d = validateResidencyPayload(body);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    if (d.requestId) {
      const [existingByReq] = await conn.query(
        `${SELECT_RESIDENCY_ROW} WHERE rr.request_id = ? FOR UPDATE`,
        [d.requestId]
      );
      if (existingByReq.length) {
        const existingRow = existingByReq[0];
        if (!matchesResidencyPayload(existingRow, d)) {
          throw new AppError(409, "Mã yêu cầu đã được sử dụng cho nội dung khác.");
        }
        const [latestRows] = await conn.query(
          `SELECT type FROM residency_records
           WHERE resident_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT 1`,
          [existingRow.residentId]
        );
        await conn.commit();
        return {
          status: 200,
          data: {
            record: formatRecord(existingRow),
            resident: formatResident(
              existingRow,
              latestRows[0]?.type ?? existingRow.type
            ),
          },
        };
      }
    }

    const [households] = await conn.query(
      "SELECT id FROM households WHERE id = ? AND is_active = 1 FOR UPDATE",
      [d.householdId]
    );
    if (!households.length) {
      throw new AppError(422, "Vui lòng kiểm tra các trường được đánh dấu.", {
        householdId: "Vui lòng chọn căn hộ đang hoạt động.",
      });
    }

    const { resident, createdNew } =
      d.type === "temporary"
        ? await resolveResidentForTemporary(conn, d)
        : await resolveResidentForAbsent(conn, d);

    if (resident.isResiding === 0 || resident.isResiding === false) {
      throw new AppError(
        409,
        "Nhân khẩu đã chuyển đi. Vui lòng khôi phục trạng thái cư trú trước khi đăng ký."
      );
    }

    const [overlaps] = await conn.query(
      `SELECT id
       FROM residency_records
       WHERE resident_id = ?
         AND start_date <= ?
         AND end_date >= ?
       LIMIT 1
       FOR UPDATE`,
      [resident.id, d.endDate, d.startDate]
    );
    if (overlaps.length) {
      throw new AppError(
        409,
        "Nhân khẩu đã có đăng ký trong khoảng thời gian này. Vui lòng kiểm tra lại."
      );
    }

    const recordId = crypto.randomUUID();
    const requestId = d.requestId || crypto.randomUUID();
    await conn.query(
      `INSERT INTO residency_records
         (id, resident_id, type, start_date, end_date, reason, created_by, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recordId,
        resident.id,
        d.type,
        d.startDate,
        d.endDate,
        d.reason,
        actor.id,
        requestId,
      ]
    );

    await logAction(conn, {
      actor,
      action: "REGISTER_RESIDENCY",
      entityType: "residency_record",
      entityId: recordId,
      details: {
        residentId: resident.id,
        householdId: d.householdId,
        type: d.type,
        startDate: d.startDate,
        endDate: d.endDate,
        createdNewResident: createdNew,
      },
    });

    await conn.commit();

    const [createdRows] = await conn.query(
      `${SELECT_RESIDENCY_ROW} WHERE rr.id = ?`,
      [recordId]
    );
    const created = createdRows[0];

    return {
      status: 201,
      data: {
        record: formatRecord(created),
        resident: formatResident(resident, created.type),
      },
    };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Yêu cầu đăng ký cư trú bị trùng lặp.");
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, getById, create };
