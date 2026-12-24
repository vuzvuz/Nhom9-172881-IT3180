
const path = require("path");
const crypto = require("crypto");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const pool = require("../src/config/database");

const TOTAL = 500;
const PREFIX = "SEED500-";

const FIRST_NAMES = [
  "Nguyen Van",
  "Tran Van",
  "Le Van",
  "Pham Van",
  "Hoang Van",
  "Do Van",
  "Bui Van",
  "Vu Van",
  "Dang Van",
  "Ngo Van"
];

const LAST_NAMES = [
  "An", "Binh", "Cuong", "Dung", "Giang",
  "Hanh", "Khoa", "Lan", "Minh", "Nam",
  "Phong", "Quan", "Son", "Tuan", "Viet",
  "Hoa", "Linh", "Mai", "Nga", "Phuc"
];

function generateHouseholds() {
  const households = [];

  for (let i = 1; i <= TOTAL; i++) {
    const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const area = (40 + Math.random() * 80).toFixed(2);

    households.push([
      crypto.randomUUID(),
      `${PREFIX}${String(i).padStart(3, "0")}`,
      area,
      `${firstName} ${lastName}`
    ]);
  }

  return households;
}

async function seed500() {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existing] = await conn.query(
      "SELECT COUNT(*) AS total FROM households WHERE apartment_number LIKE ?",
      [`${PREFIX}%`]
    );

    if (existing[0].total > 0) {
      throw new Error(
        `Da ton tai ${existing[0].total} ho co tien to ${PREFIX}. Khong tao them de tranh trung du lieu.`
      );
    }

    const households = generateHouseholds();

    await conn.query(
      `INSERT INTO households
        (id, apartment_number, area, head_name)
       VALUES ?`,
      [households]
    );

    await conn.commit();

    console.log(`Da tao thanh cong ${TOTAL} ho gia dinh.`);
    console.log(`Ma can ho: ${PREFIX}001 den ${PREFIX}500`);
  } catch (error) {
    await conn.rollback();
    console.error("Khong the tao du lieu 500 ho:", error.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

seed500();
