const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { logAction } = require("../services/auditService");
const VALID_ROLES = ["admin", "manager", "treasurer"];
const SELECT = `
  SELECT id, username, name, role,
         is_active AS isActive,
         created_at AS createdAt,
         updated_at AS updatedAt
  FROM accounts
`;

function toAccountResponse(account) {
  return {
    ...account,
    isActive: Number(account.isActive) === 1
  };
}

function validateCreate(body) {
  body = body ?? {};
  const fields = {};
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  const name = String(body.name ?? "").trim();
  const role = String(body.role ?? "").trim().toLowerCase();
  if (!username) {
    fields.username = "Tên đăng nhập là bắt buộc";
  } else if (username.length > 50) {
    fields.username = "Tên đăng nhập tối đa 50 ký tự";
  }
  if (!password || password.length < 8) {
    fields.password = "Mật khẩu phải có ít nhất 8 ký tự";
  }
  if (!name) {
    fields.name = "Họ tên là bắt buộc";
  } else if (name.length > 150) {
    fields.name = "Họ tên tối đa 150 ký tự";
  }
  if (!VALID_ROLES.includes(role)) {
    fields.role = "Vai trò không hợp lệ";
  }
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  return { username, password, name, role };
}

async function list(q, role, status) {
  const conditions = [];
  const params = [];
  const keyword = String(q ?? "").trim();
  if (keyword) {
    const escaped = keyword.replace(/[\\%_]/g, "\\$&");
    conditions.push("(username LIKE ? OR name LIKE ?)");
    params.push(`%${escaped}%`, `%${escaped}%`);
  }
  if (role !== undefined && role !== "") {
    const normalizedRole = String(role).toLowerCase();
    if (!VALID_ROLES.includes(normalizedRole)) {
      throw new AppError(422, "Vai trò tìm kiếm không hợp lệ", {
        role: "Vai trò không hợp lệ"
      });
    }
    conditions.push("role = ?");
    params.push(normalizedRole);
  }
  if (status !== undefined && status !== "") {
    if (status === "active") {
      conditions.push("is_active = 1");
    } else if (status === "inactive") {
      conditions.push("is_active = 0");
    } else {
      throw new AppError(422, "Trạng thái tìm kiếm không hợp lệ", {
        status: "Chọn active hoặc inactive"
      });
    }
  }
  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";
  const [rows] = await pool.query(
    `${SELECT} ${where} ORDER BY created_at DESC`,
    params
  );
  return rows.map(toAccountResponse);
}

async function create(body, actor) {
  const data = validateCreate(body);
  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(data.password, 10);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      `INSERT INTO accounts
        (id, username, password_hash, name, role)
       VALUES (?, ?, ?, ?, ?)`,
      [id, data.username, passwordHash, data.name, data.role]
    );
    await logAction(connection, {
      actor,
      action: "CREATE_ACCOUNT",
      entityType: "account",
      entityId: id,
      details: {
        username: data.username,
        name: data.name,
        role: data.role
      }
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw new AppError(409, "Tên đăng nhập đã tồn tại", {
        username: "Tên đăng nhập đã tồn tại"
      });
    }
    throw error;
  } finally {
    connection.release();
  }
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [id]);
  return toAccountResponse(rows[0]);
}

async function updateStatus(id, body, currentUserId, actor) {
  const isActive = body?.isActive;
  if (![true, false, 0, 1].includes(isActive)) {
    throw new AppError(422, "Dữ liệu không hợp lệ", {
      isActive: "Trạng thái tài khoản không hợp lệ"
    });
  }
  const active = isActive === true || isActive === 1 ? 1 : 0;
  if (String(id) === String(currentUserId) && active === 0) {
    throw new AppError(422, "Bạn không thể tự vô hiệu hóa tài khoản của mình");
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [exists] = await connection.query(
      "SELECT id, username, is_active FROM accounts WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!exists.length) {
      throw new AppError(404, "Không tìm thấy tài khoản");
    }
    const previousStatus = Number(exists[0].is_active);
    await connection.query(
      `UPDATE accounts
       SET is_active = ?, failed_attempts = 0, locked_until = NULL
       WHERE id = ?`,
      [active, id]
    );
    if (previousStatus !== active) {
      await logAction(connection, {
        actor,
        action: active === 1 ? "ACTIVATE_ACCOUNT" : "DEACTIVATE_ACCOUNT",
        entityType: "account",
        entityId: id,
        details: {
          username: exists[0].username,
          before: { isActive: previousStatus === 1 },
          after: { isActive: active === 1 }
        }
      });
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const [rows] = await pool.query(`${SELECT} WHERE id = ?`, [id]);
  return toAccountResponse(rows[0]);
}

async function resetPassword(id, body, actor) {
  const { newPassword, confirmPassword } = body ?? {};
  const fields = {};
  if (!newPassword || String(newPassword).length < 8) {
    fields.newPassword = "Mật khẩu mới phải có ít nhất 8 ký tự";
  }
  if (!confirmPassword || newPassword !== confirmPassword) {
    fields.confirmPassword = "Mật khẩu xác nhận không khớp";
  }
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [exists] = await connection.query(
      "SELECT id, username FROM accounts WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!exists.length) {
      throw new AppError(404, "Không tìm thấy tài khoản");
    }
    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await connection.query(
      `UPDATE accounts
       SET password_hash = ?, failed_attempts = 0, locked_until = NULL
       WHERE id = ?`,
      [passwordHash, id]
    );
    await logAction(connection, {
      actor,
      action: "RESET_ACCOUNT_PASSWORD",
      entityType: "account",
      entityId: id,
      details: {
        username: exists[0].username
      }
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {list, create, updateStatus, resetPassword};