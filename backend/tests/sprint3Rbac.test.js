const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const bcrypt = require("bcryptjs");

const {
  normalizeRole,
  toDbRole,
  requireRole,
  canViewPopulation,
  stripHeadName,
} = require("../src/middlewares/authMiddleware");

const { filterReportRows } = require("../src/utils/reportAggregation");

function withMockedPool(mockPool) {
  const dbPath = path.resolve(__dirname, "../src/config/database.js");

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockPool,
  };

  for (const rel of [
    "../src/services/authService.js",
    "../src/services/householdService.js",
    "../src/services/residentService.js",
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

function mockRes() {
  return {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.body = data;
      return this;
    },
  };
}

// ROLE

test("role normalization maps IT3180 DB lowercase roles to FE uppercase roles and fails closed", () => {
  assert.equal(normalizeRole("admin"), "ADMIN");
  assert.equal(normalizeRole("MANAGER"), "MANAGER");
  assert.equal(normalizeRole("treasurer"), "TREASURER");
  assert.equal(normalizeRole("invalid"), null);
  assert.equal(normalizeRole(undefined), null);

  assert.equal(toDbRole("ADMIN"), "admin");
  assert.equal(toDbRole("Treasurer"), "treasurer");
  assert.equal(toDbRole("unknown"), null);
});

test("requireRole enforces 401 when unauthenticated, 403 when wrong or missing role, and passes allowed roles", () => {
  const mw = requireRole("ADMIN", "MANAGER");
  let nextCalled = false;

  const r401 = mockRes();

  mw({}, r401, () => {
    nextCalled = true;
  });

  assert.equal(r401.statusCode, 401);
  assert.equal(nextCalled, false);

  const r403Missing = mockRes();

  mw(
    { session: { user: { username: "legacy" } } },
    r403Missing,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(r403Missing.statusCode, 403);
  assert.equal(nextCalled, false);

  const r403Role = mockRes();

  mw(
    { session: { user: { username: "t1", role: "TREASURER" } } },
    r403Role,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(r403Role.statusCode, 403);
  assert.equal(nextCalled, false);

  const rOk = mockRes();

  mw(
    { session: { user: { username: "m1", role: "manager" } } },
    rOk,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(nextCalled, true);
});

// REPORT RBAC

test("stripHeadName and filterReportRows hide headName from TREASURER but keep it for ADMIN/MANAGER", () => {
  const payload = {
    period: "2026-10",
    rows: [
      {
        householdId: "h1",
        apartmentNumber: "A-101",
        headName: "Nguyễn Văn Minh",
        debt: 500000,
        status: "unpaid",
      },
    ],
  };

  assert.equal(canViewPopulation({ role: "ADMIN" }), true);
  assert.equal(canViewPopulation({ role: "MANAGER" }), true);
  assert.equal(canViewPopulation({ role: "TREASURER" }), false);

  const stripped = stripHeadName(payload, { role: "TREASURER" });

  assert.equal("headName" in stripped.rows[0], false);
  assert.equal(stripped.rows[0].apartmentNumber, "A-101");

  assert.equal(
    filterReportRows(payload.rows, {
      q: "van minh",
      includeHeadName: false,
    }).length,
    0
  );

  assert.equal(
    filterReportRows(payload.rows, {
      q: "a-101",
      includeHeadName: false,
    }).length,
    1
  );

  assert.equal(
    filterReportRows(payload.rows, {
      q: "van minh",
      includeHeadName: true,
    }).length,
    1
  );
});

// AUTH

test("authService.login keeps the DB role in session and rejects inactive or invalid-role accounts", async () => {
  const passwordHash = await bcrypt.hash("BlueMoon123!", 4);

  let mockAccount = {
    id: "acc-1",
    username: "manager",
    name: "Ban quản trị",
    password_hash: passwordHash,
    role: "manager",
    is_active: 1,
    failed_attempts: 0,
    locked_until: null,
    is_locked: 0,
  };

  withMockedPool({
    async getConnection() {
      return createConn((sql) =>
        sql.includes("FOR UPDATE")
          ? [[mockAccount]]
          : [{ affectedRows: 1 }]
      );
    },
  });

  const authService = require("../src/services/authService");

  const user = await authService.login("manager", "BlueMoon123!");

  assert.deepEqual(user, {
    id: "acc-1",
    username: "manager",
    name: "Ban quản trị",
    role: "manager",
  });

  assert.equal(normalizeRole(user.role), "MANAGER");

  mockAccount = {
    ...mockAccount,
    is_active: 0,
  };

  await assert.rejects(
    () => authService.login("manager", "BlueMoon123!"),
    (err) => err.status === 403
  );

  mockAccount = {
    ...mockAccount,
    is_active: 1,
    role: "unknown",
  };

  await assert.rejects(
    () => authService.login("manager", "BlueMoon123!"),
    (err) => err.status === 403
  );
});

// RESIDENT

test("residentService handles UNIQUE CCCD conflict (409) and move-out (is_residing = 0 -> Đã chuyển đi)", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("FROM residents") && sql.includes("WHERE id = ?") && sql.includes("FOR UPDATE")) {
      return [[{
        id: "r1",
        householdId: "h1",
        fullName: "Trần An",
        isResiding: 1,
      }]];
    }

    if (sql.includes("INSERT INTO residents")) {
      const err = new Error(
        "Duplicate entry '001190000111' for key 'residents.national_id'"
      );

      err.code = "ER_DUP_ENTRY";
      err.sqlMessage = err.message;

      throw err;
    }

    if (sql.includes("UPDATE residents SET is_residing = ?")) {
      return [{ affectedRows: 1 }];
    }

    if (sql.includes("INSERT INTO audit_logs")) {
      return [{ affectedRows: 1 }];
    }

    if (sql.includes("WHERE r.id = ?")) {
      return [[{
        id: "r1",
        householdId: "h1",
        fullName: "Trần An",
        birthDate: "1990-01-01",
        nationalId: "001190000111",
        relationship: "Chủ hộ",
        isResiding: 0,
        residencyStatus: "Đã chuyển đi",
      }]];
    }

    return [[]];
  });

  withMockedPool({
    async getConnection() {
      return conn;
    },

    async query(sql) {
      if (sql.includes("FROM households WHERE id = ?")) {
        return [[{ id: "h1" }]];
      }

      return [[]];
    },
  });

  const residentService = require("../src/services/residentService");

  const actor = {
    id: "acc-1",
    username: "manager",
    role: "MANAGER",
  };

  await assert.rejects(
    () =>
      residentService.create(
        {
          householdId: "h1",
          fullName: "Trần An",
          birthDate: "1990-01-01",
          nationalId: "001190000111",
          relationship: "Chủ hộ",
        },
        actor
      ),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(conn.rolledBack, true);

  const moved = await residentService.setResiding("r1", false, actor);

  assert.equal(moved.isResiding, false);
  assert.equal(moved.residencyStatus, "Đã chuyển đi");
  assert.equal(conn.committed, true);

  assert.ok(
    conn.queries.some((q) => q.sql.includes("INSERT INTO audit_logs"))
  );
});

// RESIDENCY

test("residencyService rejects registering residency for a resident who moved out (409)", async () => {
  const conn = createConn((sql) => {
    if (sql.includes("WHERE rr.request_id = ?")) {
      return [[]];
    }

    if (sql.includes("FROM households WHERE id = ?")) {
      return [[{ id: "h1" }]];
    }

    if (sql.includes("FROM residents")) {
      return [[{
        id: "r-out",
        householdId: "h1",
        fullName: "Lê Minh",
        birthDate: "1992-05-01",
        nationalId: "001192000222",
        relationship: "Khác",
        isResiding: 0,
      }]];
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
          residentId: "r-out",
          startDate: "2026-12-01",
          endDate: "2026-12-20",
          reason: "Công tác",
          requestId: "req-out-1",
        },
        {
          id: "acc-1",
          username: "manager",
          role: "MANAGER",
        }
      ),
    (err) => err.status === 409
  );

  assert.equal(conn.rolledBack, true);
});