const authService = require("../services/authService");
const asyncHandler = require("../utils/asyncHandler");
const { normalizeRole } = require("../middlewares/authMiddleware");
const { destroyUserSessions } = require("../utils/sessionUtils");

// DB và session lưu role chữ thường; frontend nhận role chữ hoa.
function toUserResponse(user) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: normalizeRole(user.role)
  };
}

exports.login = asyncHandler(async (req, res, next) => {
  const { username, password } = req.body ?? {};
  const user = await authService.login(username, password);
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.user = user;
    req.session.save((err) => {
      if (err) return next(err);
      res.status(200).json(toUserResponse(user));
    });
  });
});

exports.session = (req, res) => {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({
      message: "Chưa đăng nhập hoặc phiên đã hết hạn"
    });
  }
  if (!normalizeRole(user.role)) {
    return res.status(403).json({
      message: "Tài khoản chưa được phân quyền hợp lệ."
    });
  }
  res.status(200).json(toUserResponse(user));
};

exports.logout = asyncHandler(async (req, res, next) => {
  await authService.logout(req.session.user);
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("connect.sid");
    res.status(204).end();
  });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const user = req.session.user;
  await authService.changePassword(user.id, req.body, user);
  await destroyUserSessions(
    user.id,
    req.app.locals.sessionStore,
    req.sessionID
  );
  res.status(204).end();
});
