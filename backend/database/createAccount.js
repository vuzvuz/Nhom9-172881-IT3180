require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../src/config/database");

const VALID_ROLES = ["admin", "manager", "treasurer"];

async function main() {
  const [username, password, name, rawRole = "admin"] = process.argv.slice(2);
  const role = String(rawRole).trim().toLowerCase();

  if (!username || !password || !name || !VALID_ROLES.includes(role)) {
    console.log(
      'Cách dùng: node database/createAccount.js <username> <password> "<Họ tên>" [admin|manager|treasurer]'
    );
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    "INSERT INTO accounts (id, username, password_hash, name, role, is_active) VALUES (?, ?, ?, ?, ?, 1)",
    [crypto.randomUUID(), username, hash, name, role]
  );
  console.log(`Đã tạo tài khoản ${username} (vai trò: ${role.toUpperCase()})`);
  await pool.end();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
