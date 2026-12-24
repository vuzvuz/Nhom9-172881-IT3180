const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { isValidPeriod } = require("../utils/feeValidation");
const { logAction } = require("./auditService");

async function list({ period, q, status }, { includeHeadName = true } = {}) {
  if (period && !isValidPeriod(period)) {
    throw new AppError(422, "Kỳ thu không hợp lệ (định dạng YYYY-MM).");
  }

  const conditions = [];
  const params = [];

  if (period) {
    conditions.push("c.period = ?");
    params.push(period);
  }

  const keyword = String(q ?? "").trim();
  if (keyword) {
    const like = `%${keyword}%`;
    if (includeHeadName) {
      conditions.push("(c.apartment_number LIKE ? OR c.head_name LIKE ?)");
      params.push(like, like);
    } else {
      conditions.push("c.apartment_number LIKE ?");
      params.push(like);
    }
  }

  if (status === "paid") {
    conditions.push("r.id IS NOT NULL");
  } else if (status === "unpaid") {
    conditions.push("r.id IS NULL");
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await pool.query(
    `SELECT
       c.id,
       c.period,
       c.household_id AS householdId,
       c.apartment_number AS apartmentNumber,
       c.head_name AS headName,
       c.area,
       c.fee_id AS feeId,
       COALESCE(fsi.fee_name, f.name) AS feeName,
       c.amount,
       r.id AS receiptId,
       r.collected_at AS collectedAt,
       r.collector_username AS collectorUsername,
       r.collector_name AS collectorName,
       r.method
     FROM charges c
     LEFT JOIN fee_sheet_items fsi ON fsi.period = c.period AND fsi.fee_id = c.fee_id
     LEFT JOIN fees f ON f.id = c.fee_id
     LEFT JOIN receipts r ON r.charge_id = c.id
     ${where}
     ORDER BY c.period DESC, c.apartment_number ASC, c.fee_id ASC`,
    params
  );

  return rows.map((row) => ({
    id: row.id,
    period: row.period,
    householdId: row.householdId,
    apartmentNumber: row.apartmentNumber,
    headName: row.headName,
    area: Number(row.area),
    feeId: row.feeId,
    feeName: row.feeName,
    amount: Number(row.amount),
    status: row.receiptId ? "paid" : "unpaid",
    receipt: row.receiptId
      ? {
          id: row.receiptId,
          date: row.collectedAt,
          username: row.collectorUsername,
          collector: row.collectorName,
          method: row.method,
        }
      : null,
  }));
}

async function collect(chargeId, body, actor) {
  const method = (body && body.method) || "Tiền mặt";
  if (method !== "Tiền mặt") {
    throw new AppError(422, "Phương thức thanh toán không hợp lệ.", {
      method: "Hiện chỉ hỗ trợ phương thức Tiền mặt.",
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [charges] = await conn.query(
      `SELECT id, period, household_id, apartment_number, fee_id, amount
       FROM charges
       WHERE id = ?
       FOR UPDATE`,
      [chargeId]
    );
    if (!charges.length) {
      throw new AppError(404, "Không tìm thấy khoản phí.");
    }
    const charge = charges[0];

    const [existing] = await conn.query(
      "SELECT id FROM receipts WHERE charge_id = ?",
      [chargeId]
    );
    if (existing.length) {
      throw new AppError(409, "Khoản phí này đã được thu.");
    }

    const receiptId = crypto.randomUUID();
    await conn.query(
      `INSERT INTO receipts (id, charge_id, collector_id, collector_username, collector_name, method)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [receiptId, chargeId, actor.id, actor.username, actor.name, method]
    );

    await logAction(conn, {
      actor,
      action: "COLLECT_FEE",
      entityType: "receipt",
      entityId: receiptId,
      details: {
        chargeId,
        period: charge.period,
        apartmentNumber: charge.apartment_number,
        feeId: charge.fee_id,
        amount: charge.amount,
        method,
      },
    });

    await conn.commit();

    const [rows] = await conn.query(
      `SELECT
         id,
         charge_id AS chargeId,
         collected_at AS date,
         collector_username AS username,
         collector_name AS collector,
         method
       FROM receipts
       WHERE id = ?`,
      [receiptId]
    );
    return rows[0];
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Khoản phí này đã được thu.");
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { list, collect };
