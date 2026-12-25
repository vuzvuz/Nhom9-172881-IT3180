
const bcrypt = require("bcryptjs");
const pool = require("../config/database");
const AppError = require("../utils/AppError");
const { normalizeRole } = require("../middlewares/authMiddleware");
const { logAction } = require("./auditService");

async function login(username, password) {
  const connection = await pool.getConnection();
  let authError = null;
  let user = null;

  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT id, username, name, password_hash, role, is_active,
              failed_attempts, locked_until,
              (locked_until IS NOT NULL AND locked_until > NOW(3)) AS is_locked
       FROM accounts
       WHERE username = ?
       FOR UPDATE`,
      [String(username ?? "").trim()]
    );
    const account = rows[0];
    if (!account) {
      authError = new AppError(401, "Tên đăng nhập hoặc mật khẩu không đúng");
    } else if (!account.is_active) {
      authError = new AppError(403, "Tài khoản đã bị vô hiệu hóa");
    } else if (account.is_locked) {
      authError = new AppError(423, "Tài khoản đang bị khóa. Vui lòng thử lại sau");
    } else {
      if (account.locked_until !== null) {
        await connection.query(
          `UPDATE accounts
           SET failed_attempts = 0, locked_until = NULL
           WHERE id = ?`,
          [account.id]
        );
        account.failed_attempts = 0;
      }
      const ok = await bcrypt.compare(
        String(password ?? ""),
        account.password_hash
      );
      if (!ok) {
        const failedAttempts = Number(account.failed_attempts) + 1;
        if (failedAttempts >= 5) {
          await connection.query(
            `UPDATE accounts
             SET failed_attempts = 5,
                 locked_until = DATE_ADD(NOW(3), INTERVAL 10 MINUTE)
             WHERE id = ?`,
            [account.id]
          );
          await logAction(connection, {
            actor: account,
            action: "ACCOUNT_LOCKED",
            entityType: "account",
            entityId: account.id,
            details: {
              failedAttempts: 5,
              lockDurationMinutes: 10
            }
          });
          authError = new AppError(
            423,
            "Bạn đã nhập sai mật khẩu 5 lần. Tài khoản bị khóa trong 10 phút"
          );
        } else {
          await connection.query(
            "UPDATE accounts SET failed_attempts = ? WHERE id = ?",
            [failedAttempts, account.id]
          );
          authError = new AppError(401, "Tên đăng nhập hoặc mật khẩu không đúng");
        }
      } else if (!normalizeRole(account.role)) {
        authError = new AppError(403, "Tài khoản chưa được phân quyền hợp lệ.");
      } else {
        await connection.query(
          `UPDATE accounts
           SET failed_attempts = 0, locked_until = NULL
           WHERE id = ?`,
          [account.id]
        );
        user = {
          id: account.id,
          username: account.username,
          name: account.name,
          role: account.role
        };
        await logAction(connection, {
          actor: user,
          action: "LOGIN",
          entityType: "account",
          entityId: user.id
        });
      }
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  if (authError) throw authError;
  return user;
}

async function changePassword(accountId, body, actor) {
  const { currentPassword, newPassword, confirmPassword } = body ?? {};
  const fields = {};
  if (!currentPassword) {
    fields.currentPassword = "Vui lòng nhập mật khẩu hiện tại";
  }
  if (!newPassword || String(newPassword).length < 8) {
    fields.newPassword = "Mật khẩu mới phải có ít nhất 8 ký tự";
  } else if (newPassword === currentPassword) {
    fields.newPassword = "Mật khẩu mới phải khác mật khẩu hiện tại";
  }
  if (newPassword !== confirmPassword) {
    fields.confirmPassword = "Mật khẩu xác nhận không khớp";
  }
  if (Object.keys(fields).length) {
    throw new AppError(422, "Dữ liệu không hợp lệ", fields);
  }
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      "SELECT password_hash FROM accounts WHERE id = ?",
      [accountId]
    );
    if (!rows.length) {
      throw new AppError(401, "Phiên đăng nhập không hợp lệ");
    }
    const ok = await bcrypt.compare(
      String(currentPassword),
      rows[0].password_hash
    );
    if (!ok) {
      throw new AppError(422, "Mật khẩu hiện tại không đúng", {
        currentPassword: "Mật khẩu hiện tại không đúng"
      });
    }
    const hash = await bcrypt.hash(String(newPassword), 10);
    await connection.query(
      "UPDATE accounts SET password_hash = ? WHERE id = ?",
      [hash, accountId]
    );
    await logAction(connection, {
      actor,
      action: "CHANGE_PASSWORD",
      entityType: "account",
      entityId: accountId
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function logout(actor) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await logAction(connection, {
      actor,
      action: "LOGOUT",
      entityType: "account",
      entityId: actor.id
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { login, changePassword, logout };
