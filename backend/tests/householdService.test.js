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
  const servicePath = path.resolve(__dirname, "../src/services/householdService.js");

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

  return require("../src/services/householdService");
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

function createConnection(queryHandler) {
  return {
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
      return queryHandler(sql, params, this);
    },
  };
}

function createPool(options = {}) {
  const {
    onInsert,
    duplicate = false,
  } = options;

  const connection = createConnection((sql, params) => {
    if (sql.includes("INSERT INTO households")) {
      if (duplicate) {
        const error = new Error("Duplicate entry");
        error.code = "ER_DUP_ENTRY";
        throw error;
      }

      onInsert?.(params);
      return [{ affectedRows: 1 }];
    }

    if (sql.includes("WHERE id = ?")) {
      return [[{
        id: params[0],
        apartmentNumber: "A101",
        area: 75.5,
        headName: "Nguyen Van A",
        isActive: 1,
      }]];
    }

    throw new Error(`Unexpected SQL: ${sql}`);
  });

  return {
    connection,
    pool: {
      async query() {
        throw new Error("Unexpected pool.query");
      },
      async getConnection() {
        return connection;
      },
    },
  };
}

// LIST

test("householdService.list returns all households ordered newest first", async () => {
  const expected = [{
    id: "h-1",
    apartmentNumber: "A101",
    area: 75.5,
    headName: "Nguyen Van A",
    isActive: true,
  }];

  let receivedSql = "";

  const householdService = withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [expected];
    },
  });

  const rows = await householdService.list();

  assert.deepEqual(rows, expected);
  assert.match(receivedSql, /ORDER BY created_at DESC/);
  assert.match(receivedSql, /is_active = 1/);
});

test("householdService.list searches by apartment number or head name", async () => {
  const expected = [{
    id: "h-1",
    apartmentNumber: "A101",
    area: 75.5,
    headName: "Nguyen Van A",
    isActive: true,
  }];

  let receivedParams;

  const householdService = withMockedPool({
    async query(sql, params) {
      assert.match(sql, /apartment_number LIKE \? OR head_name LIKE \?/);
      receivedParams = params;
      return [expected];
    },
  });

  const rows = await householdService.list(" A101 ");

  assert.deepEqual(rows, expected);
  assert.deepEqual(receivedParams, ["%A101%", "%A101%"]);
});

test("householdService.list ignores a blank keyword", async () => {
  let receivedSql = "";

  const householdService = withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [[]];
    },
  });

  await householdService.list("   ");

  assert.doesNotMatch(receivedSql, /LIKE/);
});

test("householdService.list includes inactive households when requested", async () => {
  let receivedSql = "";

  const householdService = withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [[]];
    },
  });

  await householdService.list("", { includeInactive: true });

  assert.doesNotMatch(receivedSql, /is_active = 1/);
});

// CREATE

test("householdService.create normalizes and inserts household data", async () => {
  let insertedParams;

  const mock = createPool({
    onInsert(params) {
      insertedParams = params;
    },
  });

  const householdService = withMockedPool(mock.pool);

  const created = await householdService.create({
    apartmentNumber: " a101 ",
    area: "75.5",
    headName: " Nguyen Van A ",
  }, ACTOR);

  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "A101");
  assert.equal(insertedParams[2], 75.5);
  assert.equal(insertedParams[3], "Nguyen Van A");

  assert.equal(created.id, insertedParams[0]);
  assert.equal(created.apartmentNumber, "A101");
  assert.equal(created.area, 75.5);
  assert.equal(created.headName, "Nguyen Van A");
  assert.equal(created.isActive, true);

  assert.equal(mock.connection.committed, true);
  assert.equal(mock.connection.rolledBack, false);
  assert.equal(mock.connection.released, true);

  assert.equal(mock.connection.auditLogs.length, 1);
  assert.equal(
    mock.connection.auditLogs[0].action,
    "CREATE_HOUSEHOLD"
  );
  assert.equal(
    mock.connection.auditLogs[0].entityId,
    created.id
  );
});

test("householdService.create accepts values at the limits", async (t) => {
  const accepted = [
    ["area with 2 decimals", {
      apartmentNumber: "A101",
      area: 72.55,
      headName: "A",
    }],
    ["smallest area 0.01", {
      apartmentNumber: "A101",
      area: 0.01,
      headName: "A",
    }],
    ["largest area 99999999.99", {
      apartmentNumber: "A101",
      area: 99999999.99,
      headName: "A",
    }],
    ["apartment number of 50 characters", {
      apartmentNumber: "A".repeat(50),
      area: 75,
      headName: "A",
    }],
    ["head name of 150 characters", {
      apartmentNumber: "A101",
      area: 75,
      headName: "A".repeat(150),
    }],
  ];

  for (const [label, body] of accepted) {
    await t.test(label, async () => {
      const mock = createPool();
      const householdService = withMockedPool(mock.pool);

      const result = await householdService.create(body, ACTOR);

      assert.ok(result);
      assert.equal(mock.connection.committed, true);
      assert.equal(mock.connection.released, true);
    });
  }
});

test("householdService.create rejects duplicate apartment number with 409", async () => {
  const mock = createPool({ duplicate: true });
  const householdService = withMockedPool(mock.pool);

  await assert.rejects(
    () => householdService.create({
      apartmentNumber: "A101",
      area: 75.5,
      headName: "Nguyen Van A",
    }, ACTOR),
    (err) =>
      err.status === 409 &&
      Boolean(err.fields?.apartmentNumber)
  );

  assert.equal(mock.connection.rolledBack, true);
  assert.equal(mock.connection.released, true);
  assert.equal(mock.connection.committed, false);
});

test("householdService.create rejects invalid fields with 422", async () => {
  const householdService = withMockedPool(unusedPool());

  const invalidCases = [
    [{ apartmentNumber: "", area: 75, headName: "A" }, "apartmentNumber"],
    [{ apartmentNumber: "   ", area: 75, headName: "A" }, "apartmentNumber"],
    [{ apartmentNumber: "A".repeat(51), area: 75, headName: "A" }, "apartmentNumber"],
    [{ apartmentNumber: "A101", area: 0, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: -5, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: "", headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: null, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: "abc", headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: 75.555, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: 0.001, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: 100000000, headName: "A" }, "area"],
    [{ apartmentNumber: "A101", area: 75, headName: "" }, "headName"],
    [{ apartmentNumber: "A101", area: 75, headName: "   " }, "headName"],
    [{ apartmentNumber: "A101", area: 75, headName: "A".repeat(151) }, "headName"],
  ];

  for (const [body, field] of invalidCases) {
    await assert.rejects(
      () => householdService.create(body),
      (err) => err.status === 422 && Boolean(err.fields?.[field]),
      `expected 422 on ${field} for ${JSON.stringify(body).slice(0, 80)}`
    );
  }
});

test("householdService.create reports every invalid field when the body is empty", async () => {
  const householdService = withMockedPool(unusedPool());

  await assert.rejects(
    () => householdService.create(undefined),
    (err) =>
      err.status === 422 &&
      Boolean(err.fields?.apartmentNumber) &&
      Boolean(err.fields?.area) &&
      Boolean(err.fields?.headName)
  );
});

test("householdService.create rejects too many decimals instead of rounding", async () => {
  const householdService = withMockedPool(unusedPool());

  await assert.rejects(
    () => householdService.create({
      apartmentNumber: "A101",
      area: 75.555,
      headName: "A",
    }),
    (err) =>
      err.status === 422 &&
      /thập phân/.test(err.fields.area)
  );
});