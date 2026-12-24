const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeFeeName,
  isValidPeriod,
  validateFeePayload,
  calculateChargeAmount,
  buildSheetData,
} = require("../src/utils/feeValidation");

test("normalizeFeeName strips accents, collapses spaces, and lowercases", () => {
  assert.equal(
    normalizeFeeName("  Phí   Dịch Vụ   Chung Cư "),
    normalizeFeeName("phi dich vu chung cu")
  );
  assert.equal(normalizeFeeName("Đóng góp Quỹ"), "dong gop quy");
});

test("isValidPeriod validates YYYY-MM format", () => {
  assert.equal(isValidPeriod("2026-10"), true);
  assert.equal(isValidPeriod("2026-01"), true);
  assert.equal(isValidPeriod("2026-13"), false);
  assert.equal(isValidPeriod("2026-00"), false);
  assert.equal(isValidPeriod("26-10"), false);
});

test("validateFeePayload accepts valid required and voluntary fees", () => {
  const reqFee = validateFeePayload({
    name: "Phí dịch vụ chung cư",
    type: "required",
    rate: 10000,
    start: "2026-10",
  });
  assert.equal(reqFee.rate, 10000);
  assert.equal(reqFee.start, "2026-10");

  const volFee = validateFeePayload({
    name: "Quỹ vì người nghèo",
    type: "voluntary",
    rate: 5000,
  });
  assert.equal(volFee.rate, null);
});

test("validateFeePayload rejects invalid rate or period range", () => {
  assert.throws(
    () => validateFeePayload({ name: "Phí test", type: "required", rate: 0 }),
    (err) => err.status === 422 && Boolean(err.fields.rate)
  );
  assert.throws(
    () =>
      validateFeePayload({
        name: "Phí test",
        type: "required",
        rate: 5000,
        start: "2026-10",
        end: "2026-09",
      }),
    (err) => err.status === 422 && Boolean(err.fields.end)
  );
});

test("calculateChargeAmount rounds to nearest VND", () => {
  assert.equal(calculateChargeAmount(80, 10000), 800000);
  assert.equal(calculateChargeAmount(75.5, 7000), 528500);
  assert.equal(calculateChargeAmount(75.55, 1005), 75928);
});

test("buildSheetData computes fees for 500 households under 3 seconds", () => {
  const fees = [
    { id: "KT001", name: "Phí dịch vụ", rate: 10000 },
    { id: "KT002", name: "Phí quản lý", rate: 7000 },
  ];
  const households = Array.from({ length: 500 }, (_, i) => ({
    id: `hh-${i + 1}`,
    apartmentNumber: `P${100 + i}`,
    headName: `Chủ hộ ${i + 1}`,
    area: 80,
  }));

  const t0 = performance.now();
  const sheet = buildSheetData("2026-10", fees, households);
  const elapsedMs = performance.now() - t0;

  assert.equal(sheet.rows.length, 500);
  assert.equal(sheet.rows[0].lines[0].amount, 800000);
  assert.equal(sheet.rows[0].lines[1].amount, 560000);
  assert.ok(elapsedMs < 3000, `Expected < 3000ms, got ${elapsedMs}ms`);
});
