require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../src/config/database");
const VALID_ROLES = ["admin", "manager", "treasurer"];

async function main() {
  const [usernameInput, password, name, rawRole] = process.argv.slice(2);
  const username = String(usernameInput ?? "").trim();
  const role = String(rawRole ?? "").trim().toLowerCase();
  if (!username || !password || !name || !role) {
    throw new Error(
      'Cách dùng: node database/createAccount.js <username> <password> "<Họ tên>" <role>'
    );
  }
  if (!VALID_ROLES.includes(role)) {
    throw new Error(`Role không hợp lệ. Chọn: ${VALID_ROLES.join(", ")}`);
  }
  if (password.length < 8) {
    throw new Error("Mật khẩu phải có ít nhất 8 ký tự");
  }
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO accounts
      (id, username, password_hash, name, role)
     VALUES (?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), username, hash, name, role]
  );
  console.log(`Đã tạo tài khoản ${username} với role ${role}`);
}
main()
  .catch((error) => {
    console.error("Lỗi tạo tài khoản:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
