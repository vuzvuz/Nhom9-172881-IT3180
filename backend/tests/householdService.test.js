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
  delete require.cache[path.resolve(__dirname, "../src/services/householdService.js")];
}

function unusedPool() {
  return {
    async query() {
      throw new Error("Database should not be queried for invalid input");
    },
  };
}

function createPool(onInsert) {
  return {
    async query(sql, params) {
      if (sql.includes("INSERT INTO households")) {
        onInsert?.(params);
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("WHERE id = ?")) {
        return [[{
          id: params[0],
          apartmentNumber: "A101",
          area: 75.5,
          headName: "Nguyen Van A",
        }]];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

test("householdService.list returns all households ordered newest first", async () => {
  const expected = [{
    id: "h-1",
    apartmentNumber: "A101",
    area: 75.5,
    headName: "Nguyen Van A",
    isActive: true,
  }];
  let receivedSql = "";
  const pool = {
    async query(sql) {
      receivedSql = sql;
      return [expected];
    },
  };
  withMockedPool(pool);
  const householdService = require("../src/services/householdService");
  const rows = await householdService.list();
  assert.deepEqual(rows, expected);
  assert.match(receivedSql, /ORDER BY created_at DESC/);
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
  const pool = {
    async query(sql, params) {
      assert.match(sql, /apartment_number LIKE \? OR head_name LIKE \?/);
      receivedParams = params;
      return [expected];
    },
  };
  withMockedPool(pool);
  const householdService = require("../src/services/householdService");
  const rows = await householdService.list(" A101 ");
  assert.deepEqual(rows, expected);
  assert.deepEqual(receivedParams, ["%A101%", "%A101%"]);
});

test("householdService.list ignores a blank keyword", async () => {
  let receivedSql = "";
  withMockedPool({
    async query(sql) {
      receivedSql = sql;
      return [[]];
    },
  });
  const householdService = require("../src/services/householdService");
  await householdService.list("   ");
  assert.doesNotMatch(receivedSql, /LIKE/);
});

test("householdService.create normalizes and inserts household data", async () => {
  let insertedParams;
  withMockedPool(
    createPool((params) => {
      insertedParams = params;
    })
  );
  const householdService = require("../src/services/householdService");
  const created = await householdService.create({
    apartmentNumber: " a101 ",
    area: "75.5",
    headName: " Nguyen Van A ",
  });
  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "A101");
  assert.equal(insertedParams[2], 75.5);
  assert.equal(insertedParams[3], "Nguyen Van A");
  assert.equal(created.apartmentNumber, "A101");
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
      withMockedPool(createPool());
      const householdService = require("../src/services/householdService");
      assert.ok(await householdService.create(body));
    });
  }
});

test("householdService.create rejects duplicate apartment number with 409", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("INSERT INTO households")) {
        const err = new Error("Duplicate entry");
        err.code = "ER_DUP_ENTRY";
        throw err;
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
  withMockedPool(pool);
  const householdService = require("../src/services/householdService");
  await assert.rejects(
    () => householdService.create({
      apartmentNumber: "A101",
      area: 75.5,
      headName: "Nguyen Van A",
    }),
    (err) => err.status === 409 && Boolean(err.fields?.apartmentNumber)
  );
});

test("householdService.create rejects invalid fields with 422", async () => {
  withMockedPool(unusedPool());
  const householdService = require("../src/services/householdService");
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
  withMockedPool(unusedPool());
  const householdService = require("../src/services/householdService");
  await assert.rejects(
    () => householdService.create(undefined),
    (err) => err.status === 422
      && Boolean(err.fields?.apartmentNumber)
      && Boolean(err.fields?.area)
      && Boolean(err.fields?.headName)
  );
});

test("householdService.create rejects too many decimals instead of rounding", async () => {
  withMockedPool(unusedPool());
  const householdService = require("../src/services/householdService");
  await assert.rejects(
    () => householdService.create({
      apartmentNumber: "A101",
      area: 75.555,
      headName: "A",
    }),
    (err) => err.status === 422 && /thập phân/.test(err.fields.area)
  );
});