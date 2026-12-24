const test = require("node:test");
const assert = require("node:assert/strict");

const {
  deriveResidencyStatus,
  deriveTermStatus,
  validateResidencyPayload,
  validateResidencyFilters,
  matchesResidencyPayload,
} = require("../src/utils/residencyValidation");
const {
  validateReportQuery,
  aggregateFeeReport,
  filterReportRows,
} = require("../src/utils/reportAggregation");

test("validateResidencyPayload validates dates, reason, CCCD under 14, and absent residentId", () => {
  assert.throws(
    () =>
      validateResidencyPayload({
        type: "temporary",
        householdId: "h1",
        fullName: "Cư Dân Demo",
        birthDate: "2020-01-01",
        nationalId: "123",
        relationship: "Con",
        startDate: "2026-10-10",
        endDate: "2026-10-10",
        reason: "Học tập",
      }),
    (err) =>
      err.status === 422 &&
      Boolean(err.fields.endDate) &&
      Boolean(err.fields.nationalId)
  );

  assert.throws(
    () =>
      validateResidencyPayload({
        type: "absent",
        householdId: "h1",
        startDate: "2026-10-01",
        endDate: "2026-10-15",
        reason: "   ",
      }),
    (err) =>
      err.status === 422 &&
      Boolean(err.fields.residentId) &&
      Boolean(err.fields.reason)
  );

  const validTemp = validateResidencyPayload({
    type: "temporary",
    householdId: "h1",
    fullName: "  Cư Dân Demo  ",
    birthDate: "2020-01-01",
    nationalId: "",
    relationship: "Con",
    startDate: "2026-10-01",
    endDate: "2026-10-30",
    reason: "Học tập demo",
    requestId: "req-1",
  });
  assert.equal(validTemp.fullName, "Cư Dân Demo");
  assert.equal(validTemp.nationalId, "");
  assert.equal(validTemp.requestId, "req-1");

  // Dưới 14 tuổi vẫn được nhập CCCD nếu đủ 12 chữ số.
  const childWithId = validateResidencyPayload({
    type: "temporary",
    householdId: "h1",
    fullName: "Cư Dân Demo",
    birthDate: "2020-01-01",
    nationalId: "099000000001",
    relationship: "Con",
    startDate: "2026-10-01",
    endDate: "2026-10-30",
    reason: "Học tập demo",
    requestId: "req-2",
  });
  assert.equal(childWithId.nationalId, "099000000001");
});

test("deriveResidencyStatus, deriveTermStatus, and validateResidencyFilters handle edge cases", () => {
  assert.equal(deriveResidencyStatus(null), "Thường trú");
  assert.equal(deriveResidencyStatus("temporary"), "Tạm trú");
  assert.equal(deriveResidencyStatus("absent"), "Tạm vắng");

  assert.equal(deriveTermStatus("2026-12-10", "2026-12-20", "2026-12-09"), "upcoming");
  assert.equal(deriveTermStatus("2026-12-01", "2026-12-20", "2026-12-01"), "active");
  assert.equal(deriveTermStatus("2026-12-01", "2026-12-20", "2026-12-20"), "active");
  assert.equal(deriveTermStatus("2026-12-01", "2026-12-20", "2026-12-21"), "expired");

  assert.throws(
    () => validateResidencyFilters({ from: "2026-10-20", to: "2026-10-01" }),
    (err) => err.status === 400 && Boolean(err.fields.to)
  );
});

test("matchesResidencyPayload detects identical retry vs modified payload", () => {
  const existing = {
    type: "temporary",
    householdId: "h1",
    residentId: "r1",
    fullName: "Cư Dân Demo",
    birthDate: "2020-01-01",
    nationalId: "",
    relationship: "Con",
    startDate: "2026-10-01",
    endDate: "2026-10-30",
    reason: "Học tập",
  };
  assert.equal(
    matchesResidencyPayload(existing, {
      ...existing,
      fullName: "  cư   dân demo ",
    }),
    true
  );
  assert.equal(
    matchesResidencyPayload(existing, {
      ...existing,
      endDate: "2026-11-01",
    }),
    false
  );
});

test("validateReportQuery rejects invalid period or inverted range", () => {
  assert.throws(
    () => validateReportQuery({ mode: "month", period: "2026-13" }),
    (err) => err.status === 400 && Boolean(err.fields.period)
  );
  assert.throws(
    () => validateReportQuery({ mode: "range", from: "2026-10", to: "2026-09" }),
    (err) => err.status === 400 && Boolean(err.fields.to)
  );
  const ok = validateReportQuery({ mode: "range", from: "2026-09", to: "2026-10", feeId: "KT001" });
  assert.deepEqual(ok, {
    mode: "range",
    fromPeriod: "2026-09",
    toPeriod: "2026-10",
    feeId: "KT001",
    q: "",
    status: "",
  });
});

test("aggregateFeeReport computes totals, partial/paid/unpaid status, deduplicates, and counts unique households", () => {
  const report = aggregateFeeReport({
    periods: ["2026-09", "2026-10"],
    feeItems: [
      { feeId: "KT001", feeName: "Phí dịch vụ", rate: 10000 },
      { feeId: "KT002", feeName: "Phí quản lý", rate: 7000 },
    ],
    chargeRows: [
      {
        period: "2026-10",
        householdId: "h1002",
        apartmentNumber: "1002",
        headName: "Nguyễn Thu Hà",
        area: 80,
        feeId: "KT001",
        feeName: "Phí dịch vụ",
        amount: 800000,
        receiptId: "rec-1",
        collectedAt: "2026-10-15T02:00:00.000Z",
        collectorUsername: "admin",
        collectorName: "Quản trị viên",
        method: "Tiền mặt",
      },
      // Duplicate row should be ignored
      {
        period: "2026-10",
        householdId: "h1002",
        apartmentNumber: "1002",
        headName: "Nguyễn Thu Hà",
        area: 80,
        feeId: "KT001",
        feeName: "Phí dịch vụ",
        amount: 800000,
        receiptId: "rec-1",
        collectedAt: "2026-10-15T02:00:00.000Z",
        collectorUsername: "admin",
        collectorName: "Quản trị viên",
        method: "Tiền mặt",
      },
      {
        period: "2026-10",
        householdId: "h1002",
        apartmentNumber: "1002",
        headName: "Nguyễn Thu Hà",
        area: 80,
        feeId: "KT002",
        feeName: "Phí quản lý",
        amount: 560000,
        receiptId: null,
      },
      {
        period: "2026-09",
        householdId: "h1002",
        apartmentNumber: "1002",
        headName: "Nguyễn Thu Hà",
        area: 80,
        feeId: "KT001",
        feeName: "Phí dịch vụ",
        amount: 760000,
        receiptId: "rec-0",
        collectedAt: "2026-09-15T02:00:00.000Z",
        collectorUsername: "admin",
        collectorName: "Quản trị viên",
        method: "Tiền mặt",
      },
      {
        period: "2026-10",
        householdId: "h1",
        apartmentNumber: "A-101",
        headName: "Nguyễn Văn Minh",
        area: 72.5,
        feeId: "KT001",
        feeName: "Phí dịch vụ",
        amount: 725000,
        receiptId: null,
      },
    ],
  });

  assert.equal(report.total, 2845000);
  assert.equal(report.paid, 1560000);
  assert.equal(report.debt, 1285000);
  assert.equal(report.householdCount, 2);
  assert.equal(report.paidCount, 0);
  assert.equal(report.debtCount, 2);
  assert.equal(report.unpaidCount, 1);

  const debtRows = filterReportRows(report.rows, { q: "thu ha", status: "debt" });
  assert.equal(debtRows.length, 1);
  assert.equal(debtRows[0].period, "2026-10");
  assert.equal(debtRows[0].status, "partial");
  assert.equal(debtRows[0].debt, 560000);
});
