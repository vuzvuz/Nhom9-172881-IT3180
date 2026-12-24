
const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const path = require("node:path");

function withMockedPool(mockPool) {
  const dbPath = path.resolve(__dirname, "../src/config/database.js");

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockPool,
  };

  delete require.cache[
    path.resolve(__dirname, "../src/services/accountService.js")
  ];
}

function unusedPool() {
  return {
    async query() {
      throw new Error("Database should not be queried for invalid input");
    },
  };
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

test("accountService.list returns all accounts ordered newest first", async () => {
  const expected = [
    validAccount(),
    validAccount({
      id: "account-2",
      username: "manager",
      role: "manager",
      isActive: 0,
    }),
  ];

  let receivedSql = "";

  withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [expected];
    },
  });

  const accountService = require("../src/services/accountService");
  const rows = await accountService.list();

  assert.equal(rows.length, 2);
  assert.equal(rows[0].isActive, true);
  assert.equal(rows[1].isActive, false);
  assert.match(receivedSql, /ORDER BY created_at DESC/);
});

test("accountService.list searches by username or name", async () => {
  let receivedParams;

  withMockedPool({
    async query(sql, params) {
      assert.match(sql, /username LIKE \? OR name LIKE \?/);
      receivedParams = params;
      return [[]];
    },
  });

  const accountService = require("../src/services/accountService");
  await accountService.list(" admin ");

  assert.deepEqual(receivedParams, ["%admin%", "%admin%"]);
});

test("accountService.list escapes LIKE special characters", async () => {
  let receivedParams;

  withMockedPool({
    async query(sql, params) {
      receivedParams = params;
      return [[]];
    },
  });

  const accountService = require("../src/services/accountService");
  await accountService.list("a%_\\b");

  assert.deepEqual(receivedParams, [
    "%a\\%\\_\\\\b%",
    "%a\\%\\_\\\\b%",
  ]);
});

test("accountService.list filters by role and status", async () => {
  let receivedSql = "";
  let receivedParams;

  withMockedPool({
    async query(sql, params) {
      receivedSql = sql;
      receivedParams = params;
      return [[]];
    },
  });

  const accountService = require("../src/services/accountService");
  await accountService.list("admin", "manager", "inactive");

  assert.match(receivedSql, /role = \?/);
  assert.match(receivedSql, /is_active = 0/);
  assert.deepEqual(receivedParams, [
    "%admin%",
    "%admin%",
    "manager",
  ]);
});

test("accountService.list ignores blank keyword", async () => {
  let receivedSql = "";

  withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [[]];
    },
  });

  const accountService = require("../src/services/accountService");
  await accountService.list("   ");

  assert.doesNotMatch(receivedSql, /LIKE/);
});

test("accountService.list rejects invalid role", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.list("", "invalid"),
    (err) => err.status === 422 && Boolean(err.fields?.role)
  );
});

test("accountService.list rejects invalid status", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.list("", "", "invalid"),
    (err) => err.status === 422 && Boolean(err.fields?.status)
  );
});

// CREATE

test("accountService.create creates an account and hashes its password", async () => {
  let insertedParams;
  let insertSql = "";

  withMockedPool({
    async query(sql, params) {
      if (sql.includes("INSERT INTO accounts")) {
        insertSql = sql;
        insertedParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE id = ?")) {
        return [[
          validAccount({
            id: params[0],
            username: insertedParams[1],
            name: insertedParams[3],
            role: insertedParams[4],
            isActive: 1,
          }),
        ]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  const created = await accountService.create({
    username: " newadmin ",
    password: "password123",
    name: " Nguyen Van B ",
    role: " MANAGER ",
  });

  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "newadmin");
  assert.equal(insertedParams[3], "Nguyen Van B");
  assert.equal(insertedParams[4], "manager");
  assert.ok(await bcrypt.compare("password123", insertedParams[2]));
  assert.match(insertSql, /INSERT INTO accounts/);
  assert.equal(created.username, "newadmin");
  assert.equal(created.role, "manager");
  assert.equal(created.isActive, true);
});

test("accountService.create accepts all valid roles", async (t) => {
  for (const role of ["admin", "manager", "treasurer"]) {
    await t.test(role, async () => {
      withMockedPool({
        async query(sql, params) {
          if (sql.includes("INSERT INTO accounts")) {
            return [{ affectedRows: 1 }];
          }

          if (sql.includes("WHERE id = ?")) {
            return [[validAccount({
              id: params[0],
              role,
            })]];
          }

          throw new Error(`Unexpected SQL: ${sql}`);
        },
      });

      const accountService = require("../src/services/accountService");

      const created = await accountService.create({
        username: "user01",
        password: "password123",
        name: "Nguyen Van A",
        role,
      });

      assert.equal(created.role, role);
    });
  }
});

test("accountService.create rejects invalid fields with 422", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  const invalidCases = [
    [{ username: "", password: "password123", name: "A", role: "admin" }, "username"],
    [{ username: "   ", password: "password123", name: "A", role: "admin" }, "username"],
    [{ username: "A".repeat(51), password: "password123", name: "A", role: "admin" }, "username"],
    [{ username: "admin", password: "", name: "A", role: "admin" }, "password"],
    [{ username: "admin", password: "1234567", name: "A", role: "admin" }, "password"],
    [{ username: "admin", password: "password123", name: "", role: "admin" }, "name"],
    [{ username: "admin", password: "password123", name: "   ", role: "admin" }, "name"],
    [{ username: "admin", password: "password123", name: "A".repeat(151), role: "admin" }, "name"],
    [{ username: "admin", password: "password123", name: "A", role: "invalid" }, "role"],
  ];

  for (const [body, field] of invalidCases) {
    await assert.rejects(
      () => accountService.create(body),
      (err) => err.status === 422 && Boolean(err.fields?.[field]),
      `expected 422 on ${field}`
    );
  }
});

test("accountService.create reports all invalid fields when body is empty", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.create(undefined),
    (err) => err.status === 422
      && Boolean(err.fields?.username)
      && Boolean(err.fields?.password)
      && Boolean(err.fields?.name)
      && Boolean(err.fields?.role)
  );
});

test("accountService.create rejects duplicate username with 409", async () => {
  withMockedPool({
    async query(sql) {
      if (sql.includes("INSERT INTO accounts")) {
        const err = new Error("Duplicate entry");
        err.code = "ER_DUP_ENTRY";
        throw err;
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.create({
      username: "admin",
      password: "password123",
      name: "Nguyen Van A",
      role: "admin",
    }),
    (err) => err.status === 409 && Boolean(err.fields?.username)
  );
});

// UPDATE STATUS

test("accountService.updateStatus activates an account", async () => {
  const receivedQueries = [];

  withMockedPool({
    async query(sql, params) {
      receivedQueries.push({ sql, params });

      if (sql.includes("SELECT id FROM accounts")) {
        return [[{ id: params[0] }]];
      }

      if (sql.includes("UPDATE accounts")) {
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({
          id: params[0],
          isActive: 1,
        })]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  const updated = await accountService.updateStatus(
    "account-1",
    { isActive: true },
    "account-2"
  );

  assert.equal(updated.isActive, true);
  assert.equal(receivedQueries[1].params[0], 1);
  assert.match(receivedQueries[1].sql, /failed_attempts = 0/);
  assert.match(receivedQueries[1].sql, /locked_until = NULL/);
});

test("accountService.updateStatus deactivates an account", async () => {
  let updateParams;

  withMockedPool({
    async query(sql, params) {
      if (sql.includes("SELECT id FROM accounts")) {
        return [[{ id: params[0] }]];
      }

      if (sql.includes("UPDATE accounts")) {
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({
          id: params[0],
          isActive: 0,
        })]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  const updated = await accountService.updateStatus(
    "account-1",
    { isActive: false },
    "account-2"
  );

  assert.equal(updateParams[0], 0);
  assert.equal(updated.isActive, false);
});

test("accountService.updateStatus accepts numeric status values", async () => {
  let updateParams;

  withMockedPool({
    async query(sql, params) {
      if (sql.includes("SELECT id FROM accounts")) {
        return [[{ id: params[0] }]];
      }

      if (sql.includes("UPDATE accounts")) {
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE id = ?")) {
        return [[validAccount({
          id: params[0],
          isActive: updateParams[0],
        })]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  await accountService.updateStatus(
    "account-1",
    { isActive: 0 },
    "account-2"
  );

  assert.equal(updateParams[0], 0);
});

test("accountService.updateStatus rejects invalid status", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.updateStatus(
      "account-1",
      { isActive: "false" },
      "account-2"
    ),
    (err) => err.status === 422 && Boolean(err.fields?.isActive)
  );
});

test("accountService.updateStatus prevents disabling current account", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.updateStatus(
      "account-1",
      { isActive: false },
      "account-1"
    ),
    (err) => err.status === 422
  );
});

test("accountService.updateStatus returns 404 when account does not exist", async () => {
  withMockedPool({
    async query(sql) {
      if (sql.includes("SELECT id FROM accounts")) {
        return [[]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.updateStatus(
      "missing-account",
      { isActive: false },
      "account-2"
    ),
    (err) => err.status === 404
  );
});

// RESET PASSWORD

test("accountService.resetPassword updates password and resets lockout state", async () => {
  let updateParams;
  let updateSql = "";

  withMockedPool({
    async query(sql, params) {
      if (sql.includes("SELECT id FROM accounts")) {
        return [[{ id: params[0] }]];
      }

      if (sql.includes("UPDATE accounts")) {
        updateSql = sql;
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  await accountService.resetPassword("account-1", {
    newPassword: "newpassword123",
    confirmPassword: "newpassword123",
  });

  assert.ok(await bcrypt.compare("newpassword123", updateParams[0]));
  assert.equal(updateParams[1], "account-1");
  assert.match(updateSql, /failed_attempts = 0/);
  assert.match(updateSql, /locked_until = NULL/);
});

test("accountService.resetPassword rejects invalid password fields", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  const invalidCases = [
    [{ newPassword: "", confirmPassword: "" }, "newPassword"],
    [{ newPassword: "1234567", confirmPassword: "1234567" }, "newPassword"],
    [{ newPassword: "password123", confirmPassword: "different123" }, "confirmPassword"],
  ];

  for (const [body, field] of invalidCases) {
    await assert.rejects(
      () => accountService.resetPassword("account-1", body),
      (err) => err.status === 422 && Boolean(err.fields?.[field])
    );
  }
});

test("accountService.resetPassword reports all invalid fields when body is empty", async () => {
  withMockedPool(unusedPool());

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.resetPassword("account-1", undefined),
    (err) => err.status === 422
      && Boolean(err.fields?.newPassword)
      && Boolean(err.fields?.confirmPassword)
  );
});

test("accountService.resetPassword returns 404 when account does not exist", async () => {
  withMockedPool({
    async query(sql) {
      if (sql.includes("SELECT id FROM accounts")) {
        return [[]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const accountService = require("../src/services/accountService");

  await assert.rejects(
    () => accountService.resetPassword("missing-account", {
      newPassword: "newpassword123",
      confirmPassword: "newpassword123",
    }),
    (err) => err.status === 404
  );
});
