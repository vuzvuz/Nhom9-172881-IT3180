const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { validateFeePayload, normalizeFeeName } = require("../utils/feeValidation");
const { logAction } = require("./auditService");

const SELECT_FEE = `
  SELECT
    id,
    name,
    type,
    rate,
    start_period AS start,
    end_period AS end,
    note,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM fees
`;

async function nextFeeId(conn) {
  const [rows] = await conn.query(
    "SELECT id FROM fees WHERE id REGEXP '^KT[0-9]+$' ORDER BY CAST(SUBSTRING(id, 3) AS UNSIGNED) DESC LIMIT 1 FOR UPDATE"
  );
  const currentMax = rows.length ? Number(rows[0].id.slice(2)) : 0;
  return "KT" + String(currentMax + 1).padStart(3, "0");
}

function formatFee(row) {
  return {
    ...row,
    rate: row.rate == null ? null : Number(row.rate),
  };
}

async function list(q, type) {
  const conditions = [];
  const params = [];

  if (type === "required" || type === "voluntary") {
    conditions.push("type = ?");
    params.push(type);
  }

  const keyword = String(q ?? "").trim();
  if (keyword) {
    const like = `%${keyword}%`;
    const normLike = `%${normalizeFeeName(keyword)}%`;
    conditions.push("(id LIKE ? OR name LIKE ? OR normalized_name LIKE ?)");
    params.push(like, like, normLike);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(`${SELECT_FEE} ${where} ORDER BY id ASC`, params);
  return rows.map(formatFee);
}

async function create(body, actor) {
  const data = validateFeePayload(body);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = await nextFeeId(conn);

    await conn.query(
      `INSERT INTO fees (id, name, normalized_name, type, rate, start_period, end_period, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, data.name, data.normalizedName, data.type, data.rate, data.start, data.end, data.note]
    );

    await logAction(conn, {
      actor,
      action: "CREATE_FEE",
      entityType: "fee",
      entityId: id,
      details: { name: data.name, type: data.type, rate: data.rate },
    });

    await conn.commit();
    const [rows] = await conn.query(`${SELECT_FEE} WHERE id = ?`, [id]);
    return formatFee(rows[0]);
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Tên khoản thu đã tồn tại.", {
        name: "Tên khoản thu đã tồn tại.",
      });
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function update(id, body, actor) {
  const data = validateFeePayload(body);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.query("SELECT id FROM fees WHERE id = ? FOR UPDATE", [id]);
    if (!existing.length) {
      throw new AppError(404, "Không tìm thấy khoản thu.");
    }

    await conn.query(
      `UPDATE fees
       SET name = ?, normalized_name = ?, type = ?, rate = ?, start_period = ?, end_period = ?, note = ?
       WHERE id = ?`,
      [data.name, data.normalizedName, data.type, data.rate, data.start, data.end, data.note, id]
    );

    await logAction(conn, {
      actor,
      action: "UPDATE_FEE",
      entityType: "fee",
      entityId: id,
      details: { name: data.name, type: data.type, rate: data.rate },
    });

    await conn.commit();
    const [rows] = await conn.query(`${SELECT_FEE} WHERE id = ?`, [id]);
    return formatFee(rows[0]);
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Tên khoản thu đã tồn tại.", {
        name: "Tên khoản thu đã tồn tại.",
      });
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, create, update };
