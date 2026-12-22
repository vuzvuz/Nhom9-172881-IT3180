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
    "../src/services/residencyService.js",
    "../src/services/reportService.js",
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

const actor = { id: "acc-1", username: "admin", name: "Quản trị viên" };

test("residencyService.create registers temporary resident, writes audit log, and handles idempotent retry", async () => {
  const storedRow = {
    id: "rec-1",
    residentId: "res-1",
    type: "temporary",
    startDate: "2026-10-01",
    endDate: "2026-10-30",
    reason: "Học tập demo",
    createdBy: "admin",
    createdAt: "2026-10-01T00:00:00.000Z",
    requestId: "req-temp-1",
    fullName: "Cư Dân Demo",
    nationalId: "",
    householdId: "h1",
    apartmentNumber: "A-101",
    birthDate: "2020-01-01",
    relationship: "Con",
  };

  let created = false;
  const conn = createConn((sql) => {
    if (sql.includes("WHERE rr.request_id = ?")) {
      return [created ? [storedRow] : []];
    }
    if (sql.includes("SELECT id FROM households WHERE id = ?")) {
      return [[{ id: "h1" }]];
    }
    if (sql.includes("FROM residents") && sql.includes("FOR UPDATE")) {
      return [[]];
    }
    if (sql.includes("INSERT INTO residents")) {
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("FROM residency_records") && sql.includes("start_date <= ?")) {
      return [[]];
    }
    if (sql.includes("INSERT INTO residency_records")) {
      created = true;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("WHERE rr.id = ?")) {
      return [[storedRow]];
    }
    if (sql.includes("SELECT type FROM residency_records")) {
      return [[{ type: "temporary" }]];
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

  const residencyService = require("../src/services/residencyService");
  const payload = {
    type: "temporary",
    householdId: "h1",
    fullName: "Cư Dân Demo",
    birthDate: "2020-01-01",
    nationalId: "",
    relationship: "Con",
    startDate: "2026-10-01",
    endDate: "2026-10-30",
    reason: "Học tập demo",
    requestId: "req-temp-1",
  };

  const first = await residencyService.create(payload, actor);
  assert.equal(first.status, 201);
  assert.equal(first.data.record.type, "temporary");
  assert.equal(first.data.resident.residencyStatus, "Tạm trú");
  assert.equal(conn.committed, true);
  assert.ok(conn.queries.some((q) => q.sql.includes("INSERT INTO audit_logs")));

  const retry = await residencyService.create(payload, actor);
  assert.equal(retry.status, 200);
  assert.equal(retry.data.record.id, "rec-1");

  await assert.rejects(
    () =>
      residencyService.create(
        { ...payload, reason: "Thay đổi lý do khác" },
        actor
      ),
    (err) => err.status === 409
  );
});

test("residencyService.create rejects overlapping residency dates with 409", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("WHERE rr.request_id = ?")) return [[]];
    if (sql.includes("SELECT id FROM households WHERE id = ?")) return [[{ id: "h1" }]];
    if (sql.includes("FROM residents")) {
      return [[{
        id: "r1",
        householdId: "h1",
        fullName: "Nguyễn Văn Minh",
        birthDate: "1985-05-17",
        nationalId: "099000000001",
        relationship: "Chủ hộ",
      }]];
    }
    if (sql.includes("FROM residency_records") && sql.includes("start_date <= ?")) {
      return [[{ id: "existing-overlap" }]];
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

  const residencyService = require("../src/services/residencyService");
  await assert.rejects(
    () =>
      residencyService.create(
        {
          type: "absent",
          householdId: "h1",
          residentId: "r1",
          startDate: "2026-12-06",
          endDate: "2026-12-20",
          reason: "Công tác",
          requestId: "req-absent-1",
        },
        actor
      ),
    (err) => err.status === 409
  );
  assert.equal(conn.rolledBack, true);
  assert.equal(conn.released, true);
});

test("reportService returns empty report when no fee sheet exists in scope", async () => {
  withMockedPool({
    async getConnection() {
      throw new Error("Unexpected connection");
    },
    async query() {
      return [[]];
    },
  });

  const reportService = require("../src/services/reportService");
  const result = await reportService.getFeesReport({
    mode: "month",
    period: "2026-12",
  });

  assert.deepEqual(result, {
    periods: [],
    total: 0,
    paid: 0,
    debt: 0,
    rate: 0,
    householdCount: 0,
    paidCount: 0,
    debtCount: 0,
    unpaidCount: 0,
    fees: [],
    rows: [],
  });
});

test("residencyService.create rejects CCCD conflict (409), list filters accent-insensitively, and getById throws 404", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("WHERE rr.request_id = ?")) return [[]];
    if (sql.includes("SELECT id FROM households WHERE id = ?")) return [[{ id: "h2" }]];
    if (sql.includes("WHERE national_id = ?")) {
      return [[{
        id: "r1",
        householdId: "h1",
        fullName: "Nguyễn Văn Minh",
        birthDate: "1985-05-17",
        nationalId: "099000000001",
        relationship: "Chủ hộ",
      }]];
    }
    return [[]];
  });

  withMockedPool({
    async getConnection() {
      return conn;
    },
    async query(sql) {
      if (sql.includes("WHERE rr.id = ?")) return [[]];
      if (sql.includes("FROM residency_records rr")) {
        return [[{
          id: "rec-1",
          residentId: "r2",
          type: "temporary",
          startDate: "2026-10-01",
          endDate: "2026-10-30",
          reason: "Học tập",
          createdBy: "admin",
          createdAt: "2026-10-01T00:00:00.000Z",
          requestId: "req-1",
          fullName: "Cư Dân Demo",
          nationalId: "",
          householdId: "h1",
          apartmentNumber: "A-101",
          birthDate: "2020-01-01",
          relationship: "Con",
        }]];
      }
      return [[]];
    },
  });

  const residencyService = require("../src/services/residencyService");

  await assert.rejects(
    () =>
      residencyService.create(
        {
          type: "temporary",
          householdId: "h2",
          fullName: "Người Khác",
          birthDate: "1990-01-01",
          nationalId: "099000000001",
          relationship: "Khác",
          startDate: "2026-10-01",
          endDate: "2026-10-30",
          reason: "Tạm trú",
          requestId: "req-conflict",
        },
        actor
      ),
    (err) => err.status === 409 && Boolean(err.fields.nationalId)
  );

  const listResult = await residencyService.list({ q: "cu dan" });
  assert.equal(listResult.items.length, 1);
  assert.equal(listResult.items[0].apartmentNumber, "A-101");

  await assert.rejects(
    () => residencyService.getById("missing-id"),
    (err) => err.status === 404
  );
});

test("reportService.getDebtsReport keeps range totals while returning only matching debt rows", async () => {
  withMockedPool({
    async getConnection() {
      throw new Error("Unexpected connection");
    },
    async query(sql) {
      if (sql.includes("FROM fee_sheets")) {
        return [[{ period: "2026-10" }]];
      }
      if (sql.includes("FROM fee_sheet_items")) {
        return [[{ feeId: "KT001", feeName: "Phí dịch vụ", rate: 10000 }]];
      }
      if (sql.includes("FROM charges c")) {
        return [[
          {
            period: "2026-10",
            householdId: "h1",
            apartmentNumber: "A-101",
            headName: "Nguyễn Văn Minh",
            area: 72.5,
            feeId: "KT001",
            feeName: "Phí dịch vụ",
            amount: 725000,
            receiptId: "rec-paid",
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
            feeId: "KT001",
            feeName: "Phí dịch vụ",
            amount: 800000,
            receiptId: null,
          },
        ]];
      }
      return [[]];
    },
  });

  const reportService = require("../src/services/reportService");
  const report = await reportService.getDebtsReport({
    mode: "month",
    period: "2026-10",
    q: "1002",
  });

  assert.equal(report.total, 1525000);
  assert.equal(report.paid, 725000);
  assert.equal(report.debt, 800000);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].apartmentNumber, "1002");
});
