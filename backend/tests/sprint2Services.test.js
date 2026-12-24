const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

function withMockedPool(mockPool) {
  const dbPath = path.resolve(__dirname, "../src/config/database.js");
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockPool,
  };
  for (const rel of [
    "../src/services/feeService.js",
    "../src/services/feeSheetService.js",
    "../src/services/chargeService.js",
  ]) {
    delete require.cache[path.resolve(__dirname, rel)];
  }
}

function createConn(handler) {
  return {
    queries: [],
    committed: false,
    rolledBack: false,
    released: false,
    async beginTransaction() {},
    async commit() {
      this.committed = true;
    },
    async rollback() {
      this.rolledBack = true;
    },
    release() {
      this.released = true;
    },
    async query(sql, params) {
      this.queries.push({ sql, params });
      return handler(sql, params);
    },
  };
}

test("feeService.create generates KT001, inserts fee, and writes audit log", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("FROM fees WHERE id REGEXP")) return [[]];
    if (sql.includes("INSERT INTO fees")) return [{ affectedRows: 1 }];
    if (sql.includes("INSERT INTO audit_logs")) return [{ affectedRows: 1 }];
    if (sql.includes("WHERE id = ?")) {
      return [[{ id: "KT001", name: "Phí dịch vụ", type: "required", rate: 10000 }]];
    }
    return [[]];
  });
  const pool = {
    async getConnection() {
      return conn;
    },
    async query() {
      return [[]];
    },
  };
  withMockedPool(pool);
  const feeService = require("../src/services/feeService");

  const created = await feeService.create(
    { name: "Phí dịch vụ", type: "required", rate: 10000 },
    { id: "acc-1", username: "admin", name: "Admin" }
  );

  assert.equal(created.id, "KT001");
  assert.equal(conn.committed, true);
  assert.equal(conn.released, true);
  assert.ok(conn.queries.some((q) => q.sql.includes("INSERT INTO audit_logs")));
});

test("feeSheetService.generate rejects duplicate period with 409", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("FROM fee_sheets WHERE period = ?")) {
      return [[{ period: "2026-10" }]];
    }
    return [[]];
  });
  withMockedPool({
    async getConnection() {
      return conn;
    },
    async query() {
      return [[]];
    },
  });
  const feeSheetService = require("../src/services/feeSheetService");

  await assert.rejects(
    () => feeSheetService.generate("2026-10", { id: "acc-1", username: "admin" }),
    (err) => err.status === 409
  );
  assert.equal(conn.rolledBack, true);
  assert.equal(conn.released, true);
});

test("chargeService.collect rejects missing charge (404) and already paid charge (409)", async () => {
  const missingConn = createConn(() => [[]]);
  withMockedPool({
    async getConnection() {
      return missingConn;
    },
    async query() {
      return [[]];
    },
  });
  let chargeService = require("../src/services/chargeService");
  await assert.rejects(
    () => chargeService.collect("missing-id", { method: "Tiền mặt" }, { id: "acc-1", username: "admin", name: "Admin" }),
    (err) => err.status === 404
  );

  const paidConn = createConn((sql) => {
    if (sql.includes("FROM charges")) {
      return [[{ id: "c-1", period: "2026-10", household_id: "h-1", apartment_number: "1002", fee_id: "KT001", amount: 800000 }]];
    }
    if (sql.includes("FROM receipts")) {
      return [[{ id: "r-1" }]];
    }
    return [[]];
  });
  withMockedPool({
    async getConnection() {
      return paidConn;
    },
    async query() {
      return [[]];
    },
  });
  chargeService = require("../src/services/chargeService");
  await assert.rejects(
    () => chargeService.collect("c-1", { method: "Tiền mặt" }, { id: "acc-1", username: "admin", name: "Admin" }),
    (err) => err.status === 409
  );
});
