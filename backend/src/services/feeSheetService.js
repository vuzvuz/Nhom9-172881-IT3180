const crypto = require("crypto");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { isValidPeriod, buildSheetData } = require("../utils/feeValidation");
const { logAction } = require("./auditService");

async function fetchApplicableFees(conn, period) {
  const [rows] = await conn.query(
    `SELECT id, name, rate
     FROM fees
     WHERE type = 'required'
       AND (start_period IS NULL OR start_period <= ?)
       AND (end_period IS NULL OR ? <= end_period)
     ORDER BY id ASC`,
    [period, period]
  );
  return rows;
}

async function fetchHouseholds(conn) {
  const [rows] = await conn.query(
    `SELECT id, apartment_number AS apartmentNumber, head_name AS headName, area
     FROM households
     WHERE is_active = 1
     ORDER BY apartment_number ASC`
  );
  return rows;
}

function formatSavedSheet(period, feeItems, chargeRows) {
  const fees = feeItems.map((item) => ({
    id: item.fee_id,
    name: item.fee_name,
    rate: Number(item.rate),
  }));

  const rowMap = new Map();
  for (const c of chargeRows) {
    if (!rowMap.has(c.household_id)) {
      rowMap.set(c.household_id, {
        householdId: c.household_id,
        apartmentNumber: c.apartment_number,
        headName: c.head_name,
        area: Number(c.area),
        lines: [],
      });
    }
    rowMap.get(c.household_id).lines.push({
      id: c.id,
      feeId: c.fee_id,
      amount: Number(c.amount),
      receipt: c.receipt_id
        ? {
            id: c.receipt_id,
            date: c.collected_at,
            username: c.collector_username,
            collector: c.collector_name,
            method: c.method,
          }
        : null,
    });
  }

  return {
    period,
    fees,
    rows: Array.from(rowMap.values()),
  };
}

async function findSavedSheet(conn, period) {
  const [sheets] = await conn.query(
    "SELECT period FROM fee_sheets WHERE period = ?",
    [period]
  );
  if (!sheets.length) return null;

  const [feeItems] = await conn.query(
    "SELECT fee_id, fee_name, rate FROM fee_sheet_items WHERE period = ? ORDER BY fee_id ASC",
    [period]
  );

  const [chargeRows] = await conn.query(
    `SELECT
       c.id,
       c.household_id,
       c.fee_id,
       c.apartment_number,
       c.head_name,
       c.area,
       c.amount,
       r.id AS receipt_id,
       r.collected_at,
       r.collector_username,
       r.collector_name,
       r.method
     FROM charges c
     LEFT JOIN receipts r ON r.charge_id = c.id
     WHERE c.period = ?
     ORDER BY c.apartment_number ASC, c.fee_id ASC`,
    [period]
  );

  return formatSavedSheet(period, feeItems, chargeRows);
}

async function getByPeriod(period) {
  if (!isValidPeriod(period)) {
    throw new AppError(422, "Kỳ thu không hợp lệ (định dạng YYYY-MM).");
  }
  const sheet = await findSavedSheet(pool, period);
  if (!sheet) {
    throw new AppError(404, "Chưa có bảng phí cho kỳ này.");
  }
  return sheet;
}

async function preview(period) {
  if (!isValidPeriod(period)) {
    throw new AppError(422, "Vui lòng chọn kỳ thu hợp lệ (YYYY-MM).");
  }
  const existing = await findSavedSheet(pool, period);
  if (existing) return existing;

  const [fees, households] = await Promise.all([
    fetchApplicableFees(pool, period),
    fetchHouseholds(pool),
  ]);
  return buildSheetData(period, fees, households);
}

async function generate(period, actor) {
  if (!isValidPeriod(period)) {
    throw new AppError(422, "Vui lòng chọn kỳ thu hợp lệ (YYYY-MM).");
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.query(
      "SELECT period FROM fee_sheets WHERE period = ? FOR UPDATE",
      [period]
    );
    if (existing.length) {
      throw new AppError(409, "Bảng phí của kỳ này đã được lập.");
    }

    const fees = await fetchApplicableFees(conn, period);
    const households = await fetchHouseholds(conn);
    const sheetData = buildSheetData(period, fees, households);

    await conn.query(
      "INSERT INTO fee_sheets (period, created_by) VALUES (?, ?)",
      [period, actor.id]
    );

    const itemValues = sheetData.fees.map((f) => [
      crypto.randomUUID(),
      period,
      f.id,
      f.name,
      f.rate,
    ]);
    await conn.query(
      "INSERT INTO fee_sheet_items (id, period, fee_id, fee_name, rate) VALUES ?",
      [itemValues]
    );

    const chargeValues = [];
    for (const row of sheetData.rows) {
      for (const line of row.lines) {
        chargeValues.push([
          crypto.randomUUID(),
          period,
          row.householdId,
          line.feeId,
          row.apartmentNumber,
          row.headName,
          row.area,
          line.amount,
        ]);
      }
    }

    if (chargeValues.length) {
      await conn.query(
        `INSERT INTO charges
         (id, period, household_id, fee_id, apartment_number, head_name, area, amount)
         VALUES ?`,
        [chargeValues]
      );
    }

    await logAction(conn, {
      actor,
      action: "GENERATE_FEE_SHEET",
      entityType: "fee_sheet",
      entityId: period,
      details: {
        householdCount: sheetData.rows.length,
        feeCount: sheetData.fees.length,
        chargeCount: chargeValues.length,
      },
    });

    await conn.commit();
    return await findSavedSheet(conn, period);
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Bảng phí của kỳ này đã được lập.");
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { getByPeriod, preview, generate };
