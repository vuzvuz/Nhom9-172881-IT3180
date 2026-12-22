const authService = require("../services/authService");
const asyncHandler = require("../utils/asyncHandler");
const { normalizeRole } = require("../middlewares/authMiddleware");

function serializeSessionUser(user) {
  return {
    username: user.username,
    name: user.name,
    role: normalizeRole(user.role),
  };
}

exports.login = asyncHandler(async (req, res) => {
  const { username, password } = req.body ?? {};
  const user = await authService.login(username, password);
  req.session.user = user;
  res.status(200).json(serializeSessionUser(user));
});

exports.session = (req, res) => {
  const user = req.session && req.session.user;
  if (!user) {
    return res.status(401).json({ message: "Chưa đăng nhập hoặc phiên đã hết hạn" });
  }
  const role = normalizeRole(user.role);
  if (!role) {
    return res.status(403).json({ message: "Tài khoản chưa được phân quyền hợp lệ." });
  }
  res.status(200).json(serializeSessionUser(user));
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("connect.sid");
    res.status(204).end();
  });
};

exports.changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.session.user.id, req.body);
  res.status(204).end();
});
