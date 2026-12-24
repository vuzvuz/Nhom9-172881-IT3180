const pool = require("../config/database");
const {
  validateReportQuery,
  aggregateFeeReport,
  filterReportRows,
} = require("../utils/reportAggregation");

async function loadScopedReport(query) {
  const params = validateReportQuery(query);

  const [sheetRows] = await pool.query(
    `SELECT period
     FROM fee_sheets
     WHERE period BETWEEN ? AND ?
     ORDER BY period ASC`,
    [params.fromPeriod, params.toPeriod]
  );

  const periods = sheetRows.map((row) => row.period);
  if (!periods.length) {
    return {
      params,
      report: aggregateFeeReport({ periods: [], feeItems: [], chargeRows: [] }),
    };
  }

  const [feeItems] = await pool.query(
    `SELECT fee_id AS feeId, fee_name AS feeName, rate
     FROM fee_sheet_items
     WHERE period BETWEEN ? AND ?
     ORDER BY period ASC, fee_id ASC`,
    [params.fromPeriod, params.toPeriod]
  );

  const chargeConditions = ["c.period BETWEEN ? AND ?"];
  const chargeParams = [params.fromPeriod, params.toPeriod];
  if (params.feeId) {
    chargeConditions.push("c.fee_id = ?");
    chargeParams.push(params.feeId);
  }

  const [chargeRows] = await pool.query(
    `SELECT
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
     WHERE ${chargeConditions.join(" AND ")}
     ORDER BY c.period ASC, c.apartment_number ASC, c.fee_id ASC`,
    chargeParams
  );

  const report = aggregateFeeReport({
    periods,
    feeItems,
    chargeRows,
    feeId: params.feeId,
  });

  return { params, report };
}

async function getFeesReport(query = {}, { includeHeadName = true } = {}) {
  const { params, report } = await loadScopedReport(query);
  if (!params.q && !params.status) {
    return report;
  }
  return {
    ...report,
    rows: filterReportRows(report.rows, {
      q: params.q,
      status: params.status,
      includeHeadName,
    }),
  };
}

async function getDebtsReport(query = {}, { includeHeadName = true } = {}) {
  const { params, report } = await loadScopedReport(query);
  return {
    ...report,
    rows: filterReportRows(report.rows, {
      q: params.q,
      status: "debt",
      includeHeadName,
    }),
  };
}

module.exports = { getFeesReport, getDebtsReport };
