function authorize(...allowedRoles) {
  return (req, res, next) => {
    const user = req.session?.user;
    if (!user) {
      return res.status(401).json({
        message: "Chưa đăng nhập hoặc phiên đã hết hạn"
      });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        message: "Bạn không có quyền thực hiện chức năng này"
      });
    }
    next();
  };
}

module.exports = { authorize };
