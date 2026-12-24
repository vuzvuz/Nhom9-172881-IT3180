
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

  delete require.cache[
    path.resolve(__dirname, "../src/services/residentService.js")
  ];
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

function createPool(onInsert) {
  return {
    async query(sql, params) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("INSERT INTO residents")) {
        onInsert?.(params);
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ?")) {
        return [[{ id: params[0] }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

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

  const pool = {
    async query(sql, params) {
      receivedSql = sql;
      receivedParams = params;
      return [expected];
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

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
});

test("residentService.create inserts valid resident data", async () => {
  let insertedParams;

  const pool = {
    async query(sql, params) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("INSERT INTO residents")) {
        insertedParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ?")) {
        return [[{
          id: params[0],
          householdId: "h-1",
          fullName: "Nguyen Van A",
          birthDate: dateYearsAgo(20),
          nationalId: "012345678901",
          relationship: "Chủ hộ",
        }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  const created = await residentService.create(validResident());

  assert.match(insertedParams[0], /^[0-9a-f-]{36}$/i);
  assert.equal(insertedParams[1], "h-1");
  assert.equal(insertedParams[2], "Nguyen Van A");
  assert.equal(insertedParams[4], "012345678901");
  assert.equal(created.fullName, "Nguyen Van A");
});

test("residentService.create trims names and national ID before saving", async () => {
  let insertedParams;

  withMockedPool(
    createPool((params) => {
      insertedParams = params;
    })
  );

  const residentService = require("../src/services/residentService");

  await residentService.create(validResident({
    fullName: "  Nguyen Van A  ",
    nationalId: " 012345678901 ",
  }));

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

      withMockedPool(
        createPool((params) => {
          insertedParams = params;
        })
      );

      const residentService = require("../src/services/residentService");

      assert.ok(await residentService.create(validResident(overrides)));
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
      withMockedPool(createPool());

      const residentService = require("../src/services/residentService");

      await assert.rejects(
        () => residentService.create(validResident(overrides)),
        (err) => err.status === 422 && Boolean(err.fields?.nationalId)
      );
    });
  }
});

test("residentService.create accepts a full name of 150 characters", async () => {
  withMockedPool(createPool());

  const residentService = require("../src/services/residentService");

  assert.ok(
    await residentService.create(
      validResident({ fullName: "A".repeat(150) })
    )
  );
});

test("residentService.create rejects invalid resident fields with 422", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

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
      () => residentService.create(body),
      (err) => err.status === 422 && Boolean(err.fields?.[field]),
      `expected 422 on ${field} for ${JSON.stringify(body).slice(0, 90)}`
    );
  }
});

test("residentService.create rejects a household that does not exist", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.create(validResident()),
    (err) => err.status === 422 && Boolean(err.fields?.householdId)
  );
});

test("residentService.update rejects missing resident with 404", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.update("missing-id", validResident()),
    (err) => err.status === 404
  );
});

test("residentService.update updates an existing resident", async () => {
  let updateParams;

  const pool = {
    async query(sql, params) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("UPDATE residents")) {
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ?")) {
        return [[{
          id: params[0],
          fullName: "Tran Van B",
        }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  const updated = await residentService.update(
    "r-1",
    validResident({ fullName: "Tran Van B" })
  );

  assert.equal(updateParams[1], "Tran Van B");
  assert.equal(updateParams[5], "r-1");
  assert.equal(updated.fullName, "Tran Van B");
});

test("residentService.update rejects invalid data with 422 and does not run UPDATE", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.update(
      "r-1",
      validResident({ nationalId: "123" })
    ),
    (err) => err.status === 422 && Boolean(err.fields?.nationalId)
  );
});

test("residentService.create rejects duplicate national ID with 409", async () => {
  let inserted = false;

  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[{ id: "existing-resident" }]];
      }

      if (sql.includes("INSERT INTO residents")) {
        inserted = true;
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.create(validResident()),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );

  assert.equal(inserted, false);
});

test("residentService.update allows keeping its own national ID", async () => {
  let updateParams;

  const pool = {
    async query(sql, params) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        assert.deepEqual(params, ["012345678901", "r-1"]);
        return [[]];
      }

      if (sql.includes("UPDATE residents")) {
        updateParams = params;
        return [{ affectedRows: 1 }];
      }

      if (sql.includes("WHERE r.id = ?")) {
        return [[{ id: params[0] }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await residentService.update("r-1", validResident());

  assert.ok(updateParams);
  assert.equal(updateParams[3], "012345678901");
});

test("residentService.update rejects another resident's national ID with 409", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[{ id: "another-resident" }]];
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.update("r-1", validResident()),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );
});

test("residentService.create converts national ID race condition to 409", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("INSERT INTO residents")) {
        const error = new Error(
          "Duplicate entry '012345678901' for key 'residents.national_id'"
        );
        error.code = "ER_DUP_ENTRY";
        error.sqlMessage = error.message;
        throw error;
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.create(validResident()),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );
});

test("residentService.update converts national ID race condition to 409", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM residents WHERE id = ?")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("UPDATE residents")) {
        const error = new Error(
          "Duplicate entry '012345678901' for key 'residents.national_id'"
        );
        error.code = "ER_DUP_ENTRY";
        error.sqlMessage = error.message;
        throw error;
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.update("r-1", validResident()),
    (err) => err.status === 409 && Boolean(err.fields?.nationalId)
  );
});

test("residentService.create does not mistake duplicate primary key for duplicate national ID", async () => {
  const pool = {
    async query(sql) {
      if (sql.includes("SELECT 1 FROM households")) {
        return [[{ 1: 1 }]];
      }

      if (sql.includes("SELECT id FROM residents WHERE national_id = ?")) {
        return [[]];
      }

      if (sql.includes("INSERT INTO residents")) {
        const error = new Error(
          "Duplicate entry 'some-id' for key 'residents.PRIMARY'"
        );
        error.code = "ER_DUP_ENTRY";
        error.sqlMessage = error.message;
        throw error;
      }

      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  withMockedPool(pool);
  const residentService = require("../src/services/residentService");

  await assert.rejects(
    () => residentService.create(validResident()),
    (err) =>
      err.code === "ER_DUP_ENTRY" &&
      err.status !== 409
  );
});
