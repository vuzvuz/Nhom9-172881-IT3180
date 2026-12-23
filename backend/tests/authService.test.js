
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
    path.resolve(__dirname, "../src/services/authService.js")
  ];
}

function createLoginPool(account) {
  const state = account ? { ...account } : null;

  const connection = {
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

      if (sql.includes("FROM accounts") && sql.includes("FOR UPDATE")) {
        return [state ? [{ ...state }] : []];
      }

      if (sql.includes("SET failed_attempts = 0, locked_until = NULL")) {
        state.failed_attempts = 0;
        state.locked_until = null;
        state.is_locked = 0;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("SET failed_attempts = 5")) {
        state.failed_attempts = 5;
        state.locked_until = new Date(Date.now() + 10 * 60 * 1000);
        state.is_locked = 1;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("SET failed_attempts = ?")) {
        state.failed_attempts = params[0];
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  return {
    state,
    connection,
    pool: {
      async getConnection() {
        return connection;
      },
    },
  };
}

function validAccount(overrides = {}) {
  return {
    id: "acc-1",
    username: "admin",
    name: "Admin",
    password_hash: "",
    role: "admin",
    is_active: 1,
    failed_attempts: 0,
    locked_until: null,
    is_locked: 0,
    ...overrides,
  };
}

// LOGIN

test("authService.login returns user when credentials are correct", async () => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, connection } = createLoginPool(
    validAccount({ password_hash: passwordHash })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  const user = await authService.login(" admin ", "password123");

  assert.deepEqual(user, {
    id: "acc-1",
    username: "admin",
    name: "Admin",
    role: "admin",
  });

  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
  assert.equal(connection.rolledBack, false);
});

test("authService.login rejects incorrect username or password with 401", async (t) => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, state } = createLoginPool(
    validAccount({ password_hash: passwordHash })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await t.test("wrong password", async () => {
    await assert.rejects(
      () => authService.login("admin", "wrong-password"),
      (err) => err.status === 401
    );

    assert.equal(state.failed_attempts, 1);
  });

  await t.test("unknown username", async () => {
    const unknownPool = createLoginPool(null);

    withMockedPool(unknownPool.pool);
    const unknownAuthService = require("../src/services/authService");

    await assert.rejects(
      () => unknownAuthService.login("unknown", "password123"),
      (err) => err.status === 401
    );

    assert.equal(unknownPool.connection.committed, true);
    assert.equal(unknownPool.connection.released, true);
  });
});

test("authService.login rejects missing username or password with 401", async (t) => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool } = createLoginPool(
    validAccount({ password_hash: passwordHash })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await t.test("no username and no password", async () => {
    await assert.rejects(
      () => authService.login(undefined, undefined),
      (err) => err.status === 401
    );
  });

  await t.test("existing username without a password", async () => {
    await assert.rejects(
      () => authService.login("admin", undefined),
      (err) => err.status === 401
    );
  });

  await t.test("existing username with an empty password", async () => {
    await assert.rejects(
      () => authService.login("admin", ""),
      (err) => err.status === 401
    );
  });
});

test("authService.login rejects disabled account with 403", async () => {
  const { pool, connection } = createLoginPool(
    validAccount({ is_active: 0 })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.login("admin", "password123"),
    (err) => err.status === 403
  );

  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
});

// ACCOUNT LOCKOUT

test("authService.login increments failed attempts for incorrect passwords", async () => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, state, connection } = createLoginPool(
    validAccount({ password_hash: passwordHash })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.login("admin", "wrongpassword"),
    (err) => err.status === 401
  );

  assert.equal(state.failed_attempts, 1);
  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
  assert.equal(connection.rolledBack, false);
});

test("authService.login locks account after the fifth incorrect password", async () => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, state, connection } = createLoginPool(
    validAccount({
      password_hash: passwordHash,
      failed_attempts: 4,
    })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.login("admin", "wrongpassword"),
    (err) => err.status === 423
      && /5 lần/.test(err.message)
      && /10 phút/.test(err.message)
  );

  assert.equal(state.failed_attempts, 5);
  assert.ok(state.locked_until instanceof Date);
  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
});

test("authService.login rejects an account that is still locked", async () => {
  const { pool, state, connection } = createLoginPool(
    validAccount({
      failed_attempts: 5,
      locked_until: new Date(Date.now() + 5 * 60 * 1000),
      is_locked: 1,
    })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.login("admin", "password123"),
    (err) => err.status === 423
  );

  assert.equal(state.failed_attempts, 5);

  const updateQueries = connection.queries.filter(
    (q) => q.sql.includes("UPDATE accounts")
  );

  assert.equal(updateQueries.length, 0);
  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
});

test("authService.login resets expired lock before checking password", async () => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, state, connection } = createLoginPool(
    validAccount({
      password_hash: passwordHash,
      failed_attempts: 5,
      locked_until: new Date(Date.now() - 60 * 1000),
      is_locked: 0,
    })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.login("admin", "wrongpassword"),
    (err) => err.status === 401
  );

  assert.equal(state.failed_attempts, 1);
  assert.equal(state.locked_until, null);
  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
});

test("authService.login resets failed attempts after successful login", async () => {
  const passwordHash = await bcrypt.hash("password123", 10);

  const { pool, state, connection } = createLoginPool(
    validAccount({
      password_hash: passwordHash,
      failed_attempts: 3,
    })
  );

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  const user = await authService.login("admin", "password123");

  assert.deepEqual(user, {
    id: "acc-1",
    username: "admin",
    name: "Admin",
    role: "admin",
  });

  assert.equal(state.failed_attempts, 0);
  assert.equal(state.locked_until, null);
  assert.equal(connection.committed, true);
  assert.equal(connection.released, true);
});

// CHANGE PASSWORD

test("authService.changePassword updates the password hash", async () => {
  const oldHash = await bcrypt.hash("oldpassword", 10);
  let updatedHash;

  const pool = {
    async query(sql, params) {
      if (sql.includes("SELECT password_hash FROM accounts")) {
        return [[{ password_hash: oldHash }]];
      }

      if (sql.includes("UPDATE accounts SET password_hash")) {
        updatedHash = params[0];
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await authService.changePassword("acc-1", {
    currentPassword: "oldpassword",
    newPassword: "newpassword",
    confirmPassword: "newpassword",
  });

  assert.ok(updatedHash);
  assert.equal(await bcrypt.compare("newpassword", updatedHash), true);
});

test("authService.changePassword rejects invalid input with 422", async () => {
  const pool = {
    async query() {
      throw new Error("Database should not be queried for invalid input");
    },
  };

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.changePassword("acc-1", {
      currentPassword: "oldpassword",
      newPassword: "short",
      confirmPassword: "short",
    }),
    (err) => err.status === 422 && Boolean(err.fields?.newPassword)
  );

  await assert.rejects(
    () => authService.changePassword("acc-1", {
      currentPassword: "samepassword",
      newPassword: "samepassword",
      confirmPassword: "samepassword",
    }),
    (err) => err.status === 422 && Boolean(err.fields?.newPassword)
  );

  await assert.rejects(
    () => authService.changePassword("acc-1", {
      currentPassword: "oldpassword",
      newPassword: "newpassword",
      confirmPassword: "differentpassword",
    }),
    (err) => err.status === 422 && Boolean(err.fields?.confirmPassword)
  );
});

test("authService.changePassword rejects missing account and incorrect current password", async (t) => {
  const missingPool = {
    async query() {
      return [[]];
    },
  };

  withMockedPool(missingPool);
  let authService = require("../src/services/authService");

  await t.test("account does not exist", async () => {
    await assert.rejects(
      () => authService.changePassword("missing", {
        currentPassword: "oldpassword",
        newPassword: "newpassword",
        confirmPassword: "newpassword",
      }),
      (err) => err.status === 401
    );
  });

  const passwordHash = await bcrypt.hash("actualpassword", 10);

  const existingPool = {
    async query() {
      return [[{ password_hash: passwordHash }]];
    },
  };

  withMockedPool(existingPool);
  authService = require("../src/services/authService");

  await t.test("current password is incorrect", async () => {
    await assert.rejects(
      () => authService.changePassword("acc-1", {
        currentPassword: "wrongpassword",
        newPassword: "newpassword",
        confirmPassword: "newpassword",
      }),
      (err) => err.status === 422 && Boolean(err.fields?.currentPassword)
    );
  });
});

test("authService.changePassword enforces the 8-character minimum", async (t) => {
  const oldHash = await bcrypt.hash("oldpassword", 10);
  let updated = false;

  const pool = {
    async query(sql) {
      if (sql.includes("SELECT password_hash FROM accounts")) {
        return [[{ password_hash: oldHash }]];
      }

      if (sql.includes("UPDATE accounts SET password_hash")) {
        updated = true;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await t.test("7 characters is rejected", async () => {
    updated = false;

    await assert.rejects(
      () => authService.changePassword("acc-1", {
        currentPassword: "oldpassword",
        newPassword: "1234567",
        confirmPassword: "1234567",
      }),
      (err) => err.status === 422 && Boolean(err.fields?.newPassword)
    );

    assert.equal(updated, false);
  });

  await t.test("8 characters is accepted", async () => {
    updated = false;

    await authService.changePassword("acc-1", {
      currentPassword: "oldpassword",
      newPassword: "12345678",
      confirmPassword: "12345678",
    });

    assert.equal(updated, true);
  });
});

test("authService.changePassword reports every missing field", async () => {
  const pool = {
    async query() {
      throw new Error("Database should not be queried for invalid input");
    },
  };

  withMockedPool(pool);
  const authService = require("../src/services/authService");

  await assert.rejects(
    () => authService.changePassword("acc-1", undefined),
    (err) => err.status === 422
      && Boolean(err.fields?.currentPassword)
      && Boolean(err.fields?.newPassword)
  );

  await assert.rejects(
    () => authService.changePassword("acc-1", {
      currentPassword: "",
      newPassword: "newpassword",
      confirmPassword: "newpassword",
    }),
    (err) => err.status === 422 && Boolean(err.fields?.currentPassword)
  );
});
