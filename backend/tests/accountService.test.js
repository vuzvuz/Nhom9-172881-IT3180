const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const path = require("node:path");

const dbPath = path.resolve(__dirname, "../src/config/database.js");
const servicePath = path.resolve(__dirname, "../src/services/accountService.js");
const auditPath = path.resolve(__dirname, "../src/services/auditService.js");

const actor = {
  id: "admin-1",
  username: "admin",
  name: "Admin",
  role: "admin",
};

function withMockedPool(pool, options = {}) {
  const auditCalls = [];

  require.cache[auditPath] = {
    id: auditPath,
    filename: auditPath,
    loaded: true,
    exports: {
      async logAction(connection, data) {
        auditCalls.push(data);
        if (options.auditError) throw options.auditError;
      },
    },
  };

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: pool,
  };

  delete require.cache[servicePath];

  return {
    service: require(servicePath),
    auditCalls,
  };
}

function createPool(handlers = {}) {
  const state = {
    queries: [],
    committed: false,
    rolledBack: false,
    released: false,
  };

  const connection = {
    async beginTransaction() {},
    async commit() {
      state.committed = true;
    },
    async rollback() {
      state.rolledBack = true;
    },
    release() {
      state.released = true;
    },
    async query(sql, params = []) {
      state.queries.push({ sql, params });

      if (handlers.connectionQuery) {
        return handlers.connectionQuery(sql, params, state);
      }

      throw new Error(`Unexpected connection SQL: ${sql}`);
    },
  };

  const pool = {
    async getConnection() {
      return connection;
    },
    async query(sql, params = []) {
      state.queries.push({ sql, params });

      if (handlers.poolQuery) {
        return handlers.poolQuery(sql, params, state);
      }

      throw new Error(`Unexpected pool SQL: ${sql}`);
    },
  };

  return { pool, connection, state };
}

function validAccount(overrides = {}) {
  return {
    id: "account-1",
    username: "admin",
    name: "Nguyen Van A",
    role: "admin",
    isActive: 1,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    ...overrides,
  };
}

// LIST

test("list returns accounts and converts isActive to boolean", async () => {
  const expected = [
    validAccount(),
    validAccount({
      id: "account-2",
      username: "manager",
      role: "manager",
      isActive: 0,
    }),
  ];

  const { pool } = createPool({
    poolQuery(sql) {
      assert.match(sql, /ORDER BY created_at DESC/);
      return [expected];
    },
  });

  const { service } = withMockedPool(pool);
  const rows = await service.list();

  assert.equal(rows.length, 2);
  assert.equal(rows[0].isActive, true);
  assert.equal(rows[1].isActive, false);
});

test("list searches by username or name", async () => {
  const { pool, state } = createPool({
    poolQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);
  await service.list(" admin ");

  assert.deepEqual(state.queries[0].params, [
    "%admin%",
    "%admin%",
  ]);
});

test("list escapes LIKE special characters", async () => {
  const { pool, state } = createPool({
    poolQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);
  await service.list("a%_\\b");

  assert.deepEqual(state.queries[0].params, [
    "%a\\%\\_\\\\b%",
    "%a\\%\\_\\\\b%",
  ]);
});

test("list filters by role and status", async () => {
  const { pool, state } = createPool({
    poolQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);
  await service.list("admin", "manager", "inactive");

  assert.deepEqual(state.queries[0].params, [
    "%admin%",
    "%admin%",
    "manager",
  ]);
  assert.match(state.queries[0].sql, /role = \?/);
  assert.match(state.queries[0].sql, /is_active = 0/);
});

test("list ignores blank keyword", async () => {
  const { pool, state } = createPool({
    poolQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);
  await service.list("   ");

  assert.doesNotMatch(state.queries[0].sql, /LIKE/);
});

test("list rejects invalid role and status", async () => {
  const { pool } = createPool();
  const { service } = withMockedPool(pool);

  await assert.rejects(
    () => service.list("", "invalid"),
    (err) => err.status === 422 && Boolean(err.fields?.role)
  );

  await assert.rejects(
    () => service.list("", "", "invalid"),
    (err) => err.status === 422 && Boolean(err.fields?.status)
  );
});

// CREATE

test("create inserts account, hashes password and writes audit log", async () => {
  let insertedParams;

  const { pool, state } = createPool({
    connectionQuery(sql, params) {
      if (sql.includes("INSERT INTO accounts")) {
        insertedParams = params;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected connection SQL: ${sql}`);
    },
    poolQuery(sql, params) {
      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({
          id: params[0],
          username: insertedParams[1],
          name: insertedParams[3],
          role: insertedParams[4],
          isActive: 1,
        })]];
      }

      throw new Error(`Unexpected pool SQL: ${sql}`);
    },
  });

  const { service, auditCalls } = withMockedPool(pool);

  const created = await service.create({
    username: " newadmin ",
    password: "password123",
    name: " Nguyen Van B ",
    role: " MANAGER ",
  }, actor);

  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "newadmin");
  assert.equal(insertedParams[3], "Nguyen Van B");
  assert.equal(insertedParams[4], "manager");
  assert.equal(await bcrypt.compare("password123", insertedParams[2]), true);

  assert.equal(created.username, "newadmin");
  assert.equal(created.role, "manager");
  assert.equal(created.isActive, true);

  assert.equal(auditCalls.length, 1);
  assert.equal(auditCalls[0].action, "CREATE_ACCOUNT");
  assert.equal(auditCalls[0].entityType, "account");

  assert.equal(state.committed, true);
  assert.equal(state.rolledBack, false);
  assert.equal(state.released, true);
});

test("create accepts all valid roles", async (t) => {
  for (const role of ["admin", "manager", "treasurer"]) {
    await t.test(role, async () => {
      const { pool } = createPool({
        connectionQuery(sql) {
          if (sql.includes("INSERT INTO accounts")) {
            return [{ affectedRows: 1 }];
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        poolQuery(sql, params) {
          if (sql.includes("WHERE id = ?")) {
            return [[validAccount({ id: params[0], role })]];
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      });

      const { service } = withMockedPool(pool);

      const created = await service.create({
        username: "user01",
        password: "password123",
        name: "Nguyen Van A",
        role,
      }, actor);

      assert.equal(created.role, role);
    });
  }
});

test("create rejects invalid fields without opening transaction", async () => {
  const { pool } = createPool();
  const { service } = withMockedPool(pool);

  const invalidCases = [
    [{ username: "", password: "password123", name: "A", role: "admin" }, "username"],
    [{ username: "A".repeat(51), password: "password123", name: "A", role: "admin" }, "username"],
    [{ username: "admin", password: "1234567", name: "A", role: "admin" }, "password"],
    [{ username: "admin", password: "password123", name: "", role: "admin" }, "name"],
    [{ username: "admin", password: "password123", name: "A".repeat(151), role: "admin" }, "name"],
    [{ username: "admin", password: "password123", name: "A", role: "invalid" }, "role"],
  ];

  for (const [body, field] of invalidCases) {
    await assert.rejects(
      () => service.create(body, actor),
      (err) => err.status === 422 && Boolean(err.fields?.[field])
    );
  }
});

test("create rejects duplicate username with 409 and rolls back", async () => {
  const { pool, state } = createPool({
    connectionQuery() {
      const error = new Error("Duplicate entry");
      error.code = "ER_DUP_ENTRY";
      throw error;
    },
  });

  const { service } = withMockedPool(pool);

  await assert.rejects(
    () => service.create({
      username: "admin",
      password: "password123",
      name: "Nguyen Van A",
      role: "admin",
    }, actor),
    (err) => err.status === 409 && Boolean(err.fields?.username)
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.released, true);
});

// UPDATE STATUS

test("updateStatus activates account and writes audit log", async () => {
  const { pool, state } = createPool({
    connectionQuery(sql) {
      if (sql.includes("SELECT id, username, is_active")) {
        return [[{
          id: "account-1",
          username: "user01",
          is_active: 0,
        }]];
      }

      if (sql.includes("UPDATE accounts")) {
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
    poolQuery(sql, params) {
      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({ id: params[0], isActive: 1 })]];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const { service, auditCalls } = withMockedPool(pool);

  const result = await service.updateStatus(
    "account-1",
    { isActive: true },
    "account-2",
    actor
  );

  assert.equal(result.isActive, true);
  assert.equal(auditCalls[0].action, "ACTIVATE_ACCOUNT");
  assert.equal(state.committed, true);
  assert.equal(state.released, true);
});

test("updateStatus deactivates account and resets lockout state", async () => {
  let updateParams;
  let updateSql = "";

  const { pool } = createPool({
    connectionQuery(sql, params) {
      if (sql.includes("SELECT id, username, is_active")) {
        return [[{
          id: "account-1",
          username: "user01",
          is_active: 1,
        }]];
      }

      if (sql.includes("UPDATE accounts")) {
        updateSql = sql;
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
    poolQuery(sql, params) {
      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({ id: params[0], isActive: 0 })]];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const { service } = withMockedPool(pool);

  const result = await service.updateStatus(
    "account-1",
    { isActive: false },
    "account-2",
    actor
  );

  assert.equal(updateParams[0], 0);
  assert.equal(updateParams[1], "account-1");
  assert.match(updateSql, /failed_attempts = 0/);
  assert.match(updateSql, /locked_until = NULL/);
  assert.equal(result.isActive, false);
});

test("updateStatus does not write audit log when status is unchanged", async () => {
  const { pool } = createPool({
    connectionQuery(sql) {
      if (sql.includes("SELECT id, username, is_active")) {
        return [[{
          id: "account-1",
          username: "user01",
          is_active: 1,
        }]];
      }
      if (sql.includes("UPDATE accounts")) {
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
    poolQuery(sql, params) {
      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({ id: params[0], isActive: 1 })]];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const { service, auditCalls } = withMockedPool(pool);

  await service.updateStatus(
    "account-1",
    { isActive: true },
    "account-2",
    actor
  );

  assert.equal(auditCalls.length, 0);
});

test("updateStatus rejects invalid status and self-deactivation", async () => {
  const { pool } = createPool();
  const { service } = withMockedPool(pool);

  await assert.rejects(
    () => service.updateStatus("account-1", { isActive: "false" }, "account-2", actor),
    (err) => err.status === 422 && Boolean(err.fields?.isActive)
  );

  await assert.rejects(
    () => service.updateStatus("account-1", { isActive: false }, "account-1", actor),
    (err) => err.status === 422
  );
});

test("updateStatus returns 404 when account does not exist", async () => {
  const { pool, state } = createPool({
    connectionQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);

  await assert.rejects(
    () => service.updateStatus("missing", { isActive: false }, "account-2", actor),
    (err) => err.status === 404
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.released, true);
});

// RESET PASSWORD

test("resetPassword updates password, clears lockout and writes audit log", async () => {
  let updateParams;
  let updateSql = "";

  const { pool, state } = createPool({
    connectionQuery(sql, params) {
      if (sql.includes("SELECT id, username FROM accounts")) {
        return [[{ id: "account-1", username: "user01" }]];
      }

      if (sql.includes("UPDATE accounts")) {
        updateSql = sql;
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const { service, auditCalls } = withMockedPool(pool);

  await service.resetPassword("account-1", {
    newPassword: "newpassword123",
    confirmPassword: "newpassword123",
  }, actor);

  assert.equal(await bcrypt.compare("newpassword123", updateParams[0]), true);
  assert.equal(updateParams[1], "account-1");
  assert.match(updateSql, /failed_attempts = 0/);
  assert.match(updateSql, /locked_until = NULL/);

  assert.equal(auditCalls[0].action, "RESET_ACCOUNT_PASSWORD");
  assert.equal(state.committed, true);
  assert.equal(state.released, true);
});

test("resetPassword rejects invalid password fields", async () => {
  const { pool } = createPool();
  const { service } = withMockedPool(pool);

  const invalidCases = [
    [{ newPassword: "", confirmPassword: "" }, "newPassword"],
    [{ newPassword: "1234567", confirmPassword: "1234567" }, "newPassword"],
    [{ newPassword: "password123", confirmPassword: "different123" }, "confirmPassword"],
  ];

  for (const [body, field] of invalidCases) {
    await assert.rejects(
      () => service.resetPassword("account-1", body, actor),
      (err) => err.status === 422 && Boolean(err.fields?.[field])
    );
  }
});

test("resetPassword returns 404 when account does not exist", async () => {
  const { pool, state } = createPool({
    connectionQuery() {
      return [[]];
    },
  });

  const { service } = withMockedPool(pool);

  await assert.rejects(
    () => service.resetPassword("missing", {
      newPassword: "newpassword123",
      confirmPassword: "newpassword123",
    }, actor),
    (err) => err.status === 404
  );

  assert.equal(state.rolledBack, true);
  assert.equal(state.released, true);
});
