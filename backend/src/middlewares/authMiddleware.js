const pool = require("../config/database");

const ROLE_MAP = Object.freeze({
  admin: "ADMIN",
  manager: "MANAGER",
  treasurer: "TREASURER",
});

/**
 * Chuẩn hóa vai trò từ DB (chữ thường) hoặc input sang format chuẩn của Frontend IT3180 (chữ hoa).
 */
function normalizeRole(role) {
  if (typeof role !== "string") return null;
  return ROLE_MAP[role.trim().toLowerCase()] || null;
}

/**
 * Chuyển vai trò sang định dạng lưu DB ENUM('admin', 'manager', 'treasurer').
 */
function toDbRole(role) {
  const normalized = normalizeRole(role);
  return normalized ? normalized.toLowerCase() : null;
}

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

/**
 * Middleware phân quyền RBAC. Fail-closed khi thiếu hoặc sai role.
 */
function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles.map((r) => normalizeRole(r)).filter(Boolean));
  return (req, res, next) => {
    const user = req.session && req.session.user;
    if (!user) {
      return res.status(401).json({ message: "Chưa đăng nhập hoặc phiên đã hết hạn" });
    }
    const role = normalizeRole(user.role);
    if (!role || !allowed.has(role)) {
      return res.status(403).json({ message: "Bạn không có quyền sử dụng chức năng này." });
    }
    next();
  };
}

/**
 * Kiểm tra quyền ẩn tên chủ hộ (headName) đối với vai trò Thủ quỹ (TREASURER).
 */
function canViewPopulation(user) {
  const role = normalizeRole(user?.role);
  return role === "ADMIN" || role === "MANAGER";
}

function stripHeadName(value, user) {
  if (canViewPopulation(user)) return value;
  if (Array.isArray(value)) return value.map((item) => stripHeadName(item, user));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "headName")
        .map(([key, item]) => [key, stripHeadName(item, user)])
    );
  }
  return value;
}

module.exports = {
  ROLE_MAP,
  normalizeRole,
  toDbRole,
  requireAuth,
  requireRole,
  canViewPopulation,
  stripHeadName,
};
