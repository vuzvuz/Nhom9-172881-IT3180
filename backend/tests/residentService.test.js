const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const ACTOR = {
  id: "actor-1",
  username: "admin",
};

function withMockedPool(mockPool) {
  const dbPath = path.resolve(__dirname, "../src/config/database.js");
  const auditPath = path.resolve(__dirname, "../src/services/auditService.js");
  const servicePath = path.resolve(__dirname, "../src/services/residentService.js");

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockPool,
  };

  require.cache[auditPath] = {
    id: auditPath,
    filename: auditPath,
    loaded: true,
    exports: {
      async logAction(connection, data) {
        connection.auditLogs.push(data);
      },
    },
  };

  delete require.cache[servicePath];

  return require("../src/services/residentService");
}

function isoDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function dateYearsAgo(years, extraDays = 0) {
  const now = new Date();
  const date = new Date(now.getFullYear() - years, now.getMonth(), 1);
  const lastDay = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0
  ).getDate();

  date.setDate(Math.min(now.getDate(), lastDay));
  date.setDate(date.getDate() + extraDays);

  return isoDate(date);
}

function validResident(overrides = {}) {
  return {
    householdId: "h-1",
    fullName: "Nguyen Van A",
    birthDate: dateYearsAgo(20),
    nationalId: "012345678901",
    relationship: "Chủ hộ",
    ...overrides,
  };
}

function residentRow(id = "r-1", overrides = {}) {
  return {
    id,
    householdId: "h-1",
    fullName: "Nguyen Van A",
    birthDate: dateYearsAgo(20),
    nationalId: "012345678901",
    relationship: "Chủ hộ",
    isResiding: 1,
    residencyStatus: "Thường trú",
    ...overrides,
  };
}

function createConnection(options = {}) {
  const {
    duplicateNationalId = false,
    duplicatePrimaryKey = false,
    duplicateOnInsert = false,
    duplicateOnUpdate = false,
    existingResident = residentRow(),
    onInsert,
    onUpdate,
    nationalIdExists = false,
    resultOverrides = {},
  } = options;

  const connection = {
    queries: [],
    auditLogs: [],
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

    async query(sql, params = []) {
      this.queries.push({ sql, params });

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        if (duplicateNationalId || nationalIdExists) {
          return [[{ id: "another-resident" }]];
        }
        return [[]];
      }

      if (sql.includes("INSERT INTO residents")) {
        onInsert?.(params);

        if (duplicateOnInsert) {
          const error = new Error(
            "Duplicate entry '012345678901' for key 'residents.national_id'"
          );
          error.code = "ER_DUP_ENTRY";
          error.sqlMessage = error.message;
          throw error;
        }

        if (duplicatePrimaryKey) {
          const error = new Error(
            "Duplicate entry 'some-id' for key 'residents.PRIMARY'"
          );
          error.code = "ER_DUP_ENTRY";
          error.sqlMessage = error.message;
          throw error;
        }

        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ? FOR UPDATE")) {
        return existingResident
          ? [[{ ...existingResident, id: params[0] }]]
          : [[]];
      }

      if (sql.includes("UPDATE residents")) {
        onUpdate?.(params);

        if (duplicateOnUpdate) {
          const error = new Error(
            "Duplicate entry '012345678901' for key 'residents.national_id'"
          );
          error.code = "ER_DUP_ENTRY";
          error.sqlMessage = error.message;
          throw error;
        }

        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ?")) {
        return [[
          {
            ...residentRow(params[0]),
            ...resultOverrides,
          },
        ]];
      }

      if (sql.includes("FROM residents") && sql.includes("FOR UPDATE")) {
        return existingResident
          ? [[{ ...existingResident, id: params[0] }]]
          : [[]];
      }

      if (sql.includes("FROM residents")) {
        return [[residentRow(params[0])]];
      }

      throw new Error(`Unexpected connection SQL: ${sql}`);
    },
  };

  return connection;
}

function createPool(options = {}) {
  const {
    householdExists = true,
    connectionOptions = {},
    onPoolQuery,
  } = options;

  const connection = createConnection(connectionOptions);

  return {
    connection,
    pool: {
      async query(sql, params = []) {
        onPoolQuery?.(sql, params);

        if (sql.includes("SELECT 1 FROM households")) {
          return householdExists ? [[{ 1: 1 }]] : [[]];
        }

        if (sql.includes("FROM residents")) {
          return [[residentRow()]];
        }

        throw new Error(`Unexpected pool SQL: ${sql}`);
      },

      async getConnection() {
        return connection;
      },
    },
  };
}

function unusedPool() {
  return {
    async query() {
      throw new Error("Database should not be queried for invalid input");
    },

    async getConnection() {
      throw new Error("Database should not be queried for invalid input");
    },
  };
}

// LIST

test("residentService.list returns all residents or filters by household", async (t) => {
  const expected = [
    {
      id: "r-1",
      householdId: "h-1",
      fullName: "Nguyen Van A",
      birthDate: "2000-01-01",
      nationalId: "012345678901",
      relationship: "Chủ hộ",
      isResiding: true,
      residencyStatus: "Thường trú",
    },
  ];

  let receivedSql = "";
  let receivedParams;

  const residentService = withMockedPool({
    async query(sql, params) {
      receivedSql = sql;
      receivedParams = params;
      return [expected];
    },
  });

  await t.test("all residents", async () => {
    const rows = await residentService.list();

    assert.deepEqual(rows, expected);
    assert.match(receivedSql, /ORDER BY r\.created_at DESC/);
  });

  await t.test("residents of one household", async () => {
    const rows = await residentService.list(" h-1 ");

    assert.deepEqual(rows, expected);
    assert.match(receivedSql, /WHERE r\.household_id = \?/);
    assert.deepEqual(receivedParams, ["h-1"]);
  });

  await t.test("excludes moved-out residents when requested", async () => {
    await residentService.list("", { includeMovedOut: false });

    assert.match(receivedSql, /r\.is_residing = 1/);
  });
});

// CREATE

test("residentService.create inserts valid resident data", async () => {
  let insertedParams;

  const mock = createPool({
    connectionOptions: {
      onInsert(params) {
        insertedParams = params;
      },
    },
  });

  const residentService = withMockedPool(mock.pool);
  const created = await residentService.create(validResident(), ACTOR);

  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "h-1");
  assert.equal(insertedParams[2], "Nguyen Van A");
  assert.equal(insertedParams[4], "012345678901");

  assert.equal(created.id, insertedParams[0]);
  assert.equal(created.fullName, "Nguyen Van A");
  assert.equal(created.isResiding, true);

  assert.equal(mock.connection.committed, true);
  assert.equal(mock.connection.rolledBack, false);
  assert.equal(mock.connection.released, true);

  assert.equal(mock.connection.auditLogs.length, 1);
  assert.equal(mock.connection.auditLogs[0].action, "CREATE_RESIDENT");
});

test("residentService.create trims names and national ID before saving", async () => {
  let insertedParams;

  const mock = createPool({
    connectionOptions: {
      onInsert(params) {
        insertedParams = params;
      },
    },
  });

  const residentService = withMockedPool(mock.pool);

  await residentService.create(
    validResident({
      fullName: "  Nguyen Van A  ",
      nationalId: " 012345678901 ",
    }),
    ACTOR
  );

  assert.equal(insertedParams[2], "Nguyen Van A");
  assert.equal(insertedParams[4], "012345678901");
});

test("residentService.create applies the national ID rule by age", async (t) => {
  const accepted = [
    [
      "under 14 without a national ID",
      {
        birthDate: dateYearsAgo(10),
        nationalId: "",
        relationship: "Con",
      },
      null,
    ],
    [
      "under 14 with a valid 12-digit national ID",
      {
        birthDate: dateYearsAgo(10),
        nationalId: "012345678901",
        relationship: "Con",
      },
      "012345678901",
    ],
    [
      "turns 14 tomorrow without a national ID",
      {
        birthDate: dateYearsAgo(14, 1),
        nationalId: "",
        relationship: "Con",
      },
      null,
    ],
    [
      "age 14 or over with a valid national ID",
      {
        birthDate: dateYearsAgo(14),
        nationalId: "012345678901",
      },
      "012345678901",
    ],
  ];

  for (const [label, overrides, savedId] of accepted) {
    await t.test(`accepts ${label}`, async () => {
      let insertedParams;

      const mock = createPool({
        connectionOptions: {
          onInsert(params) {
            insertedParams = params;
          },
        },
      });

      const residentService = withMockedPool(mock.pool);

      assert.ok(
        await residentService.create(validResident(overrides), ACTOR)
      );

      assert.equal(insertedParams[4], savedId);
    });
  }

  const rejected = [
    [
      "turns 14 today without a national ID",
      {
        birthDate: dateYearsAgo(14),
        nationalId: "",
      },
    ],
    [
      "age 14 or over without a national ID",
      {
        birthDate: dateYearsAgo(20),
        nationalId: "",
      },
    ],
    [
      "under 14 with a too-short national ID",
      {
        birthDate: dateYearsAgo(10),
        nationalId: "123",
        relationship: "Con",
      },
    ],
  ];

  for (const [label, overrides] of rejected) {
    await t.test(`rejects ${label}`, async () => {
      const mock = createPool();
      const residentService = withMockedPool(mock.pool);

      await assert.rejects(
        () => residentService.create(validResident(overrides), ACTOR),
        (err) => err.status === 422 && Boolean(err.fields?.nationalId)
      );

      assert.equal(mock.connection.released, false);
    });
  }
});

test("residentService.create accepts a full name of 150 characters", async () => {
  const mock = createPool();
  const residentService = withMockedPool(mock.pool);

  assert.ok(
    await residentService.create(
      validResident({ fullName: "A".repeat(150) }),
      ACTOR
    )
  );
});

test("residentService.create rejects invalid resident fields with 422", async () => {
  const residentService = withMockedPool({
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });

  const cases = [
    [validResident({ householdId: "" }), "householdId"],
    [validResident({ fullName: "" }), "fullName"],
    [validResident({ fullName: "   " }), "fullName"],
    [validResident({ fullName: "A".repeat(151) }), "fullName"],
    [validResident({ birthDate: "2024-02-30" }), "birthDate"],
    [validResident({ birthDate: "20-01-2000" }), "birthDate"],
    [validResident({ birthDate: "" }), "birthDate"],
    [validResident({ birthDate: dateYearsAgo(-1) }), "birthDate"],
    [validResident({ nationalId: "123" }), "nationalId"],
    [validResident({ nationalId: "01234567890a" }), "nationalId"],
    [validResident({ nationalId: "0123456789012" }), "nationalId"],
    [validResident({ relationship: "Bạn bè" }), "relationship"],
    [validResident({ relationship: undefined }), "relationship"],
  ];

  for (const [body, field] of cases) {
    await assert.rejects(
      () => residentService.create(body, ACTOR),
      (err) => err.status === 422 && Boolean(err.fields?.[field]),
      `expected 422 on ${field} for ${JSON.stringify(body).slice(0, 90)}`
    );
  }
});

test("residentService.create rejects a household that does not exist", async () => {
  const mock = createPool({ householdExists: false });
  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.create(validResident(), ACTOR),
    (err) => err.status === 422 && Boolean(err.fields?.householdId)
  );

  assert.equal(mock.connection.released, false);
});

test("residentService.create rejects duplicate national ID with 409", async () => {
  const mock = createPool({
    connectionOptions: {
      duplicateNationalId: true,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.create(validResident(), ACTOR),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
  assert.equal(mock.connection.committed, false);
});

test("residentService.create converts national ID race condition to 409", async () => {
  const mock = createPool({
    connectionOptions: {
      duplicateOnInsert: true,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.create(validResident(), ACTOR),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
});

test("residentService.create does not mistake duplicate primary key for duplicate national ID", async () => {
  const mock = createPool({
    connectionOptions: {
      duplicatePrimaryKey: true,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.create(validResident(), ACTOR),
    (err) => err.code === "ER_DUP_ENTRY" && err.status !== 409
  );
});

// UPDATE

test("residentService.update rejects missing resident with 404", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: null,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.update("missing-id", validResident(), ACTOR),
    (err) => err.status === 404
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
});

test("residentService.update updates an existing resident", async () => {
  let updateParams;

  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
      resultOverrides: {
        fullName: "Tran Van B",
      },
      onUpdate(params) {
        updateParams = params;
      },
    },
  });

  const residentService = withMockedPool(mock.pool);

  const updated = await residentService.update(
    "r-1",
    validResident({ fullName: "Tran Van B" }),
    ACTOR
  );

  assert.equal(updateParams[1], "Tran Van B");
  assert.equal(updateParams[5], "r-1");
  assert.equal(updated.fullName, "Tran Van B");

  assert.equal(mock.connection.committed, true);
  assert.equal(mock.connection.rolledBack, false);
  assert.equal(mock.connection.released, true);
  assert.equal(mock.connection.auditLogs[0].action, "UPDATE_RESIDENT");
});

test("residentService.update rejects invalid data with 422 and does not run UPDATE", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.update(
      "r-1",
      validResident({ nationalId: "123" }),
      ACTOR
    ),
    (err) => err.status === 422 && Boolean(err.fields?.nationalId)
  );

  assert.equal(
    mock.connection.queries.some((query) =>
      query.sql.includes("UPDATE residents")
    ),
    false
  );

  assert.equal(mock.connection.rolledBack, true);
});

test("residentService.update allows keeping its own national ID", async () => {
  let duplicateParams;
  let updateParams;

  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
      onUpdate(params) {
        updateParams = params;
      },
    },
  });

  const originalQuery = mock.connection.query.bind(mock.connection);

  mock.connection.query = async (sql, params = []) => {
    if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
      duplicateParams = params;
    }
    return originalQuery(sql, params);
  };

  const residentService = withMockedPool(mock.pool);

  await residentService.update("r-1", validResident(), ACTOR);

  assert.deepEqual(duplicateParams, ["012345678901", "r-1"]);
  assert.ok(updateParams);
  assert.equal(updateParams[3], "012345678901");
});

test("residentService.update rejects another resident's national ID with 409", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
      duplicateNationalId: true,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.update("r-1", validResident(), ACTOR),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(mock.connection.rolledBack, true);
});

test("residentService.update converts national ID race condition to 409", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
      duplicateOnUpdate: true,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.update("r-1", validResident(), ACTOR),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
});

// RESIDENCY STATUS

test("residentService.setResiding marks resident as moved out", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1"),
      resultOverrides: {
        isResiding: 0,
        residencyStatus: "Đã chuyển đi",
      },
    },
  });

  const residentService = withMockedPool(mock.pool);

  const result = await residentService.setResiding("r-1", false, ACTOR);

  const updateQuery = mock.connection.queries.find((query) =>
    query.sql.includes("UPDATE residents SET is_residing")
  );

  assert.ok(updateQuery);
  assert.deepEqual(updateQuery.params, [0, "r-1"]);
  assert.equal(result.isResiding, false);
  assert.equal(result.residencyStatus, "Đã chuyển đi");

  assert.equal(mock.connection.committed, true);
  assert.equal(mock.connection.released, true);
  assert.equal(mock.connection.auditLogs[0].action, "RESIDENT_MOVE_OUT");
});

test("residentService.setResiding restores a resident", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: residentRow("r-1", {
        isResiding: 0,
        residencyStatus: "Đã chuyển đi",
      }),
      resultOverrides: {
        isResiding: 1,
        residencyStatus: "Thường trú",
      },
    },
  });

  const residentService = withMockedPool(mock.pool);

  const result = await residentService.setResiding("r-1", true, ACTOR);

  const updateQuery = mock.connection.queries.find((query) =>
    query.sql.includes("UPDATE residents SET is_residing")
  );

  assert.ok(updateQuery);
  assert.deepEqual(updateQuery.params, [1, "r-1"]);
  assert.equal(result.isResiding, true);
  assert.equal(result.residencyStatus, "Thường trú");
  assert.equal(mock.connection.auditLogs[0].action, "RESIDENT_RETURN");
});

test("residentService.setResiding rejects invalid status with 422", async () => {
  const residentService = withMockedPool(unusedPool());

  await assert.rejects(
    () => residentService.setResiding("r-1", "false", ACTOR),
    (err) => err.status === 422 && Boolean(err.fields?.isResiding)
  );
});

test("residentService.setResiding rejects missing resident with 404", async () => {
  const mock = createPool({
    connectionOptions: {
      existingResident: null,
    },
  });

  const residentService = withMockedPool(mock.pool);

  await assert.rejects(
    () => residentService.setResiding("missing-id", false, ACTOR),
    (err) => err.status === 404
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
});