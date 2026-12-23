const pool = require("../config/database");

async function requireAuth(req, res, next) {
  try {
    const user = req.session?.user;
    if (!user?.id) {
      return res.status(401).json({
        message: "Chưa đăng nhập hoặc phiên đã hết hạn"
      });
    }
    const [rows] = await pool.query(
      `SELECT id, username, name, role, is_active
       FROM accounts
       WHERE id = ?`,
      [user.id]
    );
    const account = rows[0];
    if (!account || !account.is_active) {
      return res.status(401).json({
        message: "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa"
      });
    }
    req.session.user = {
      id: account.id,
      username: account.username,
      name: account.name,
      role: account.role
    };
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { requireAuth };
