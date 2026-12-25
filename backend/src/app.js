const express = require("express");
const cors = require("cors");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);

const pool = require("./config/database");
const { requireAuth, requireRole } = require("./middlewares/authMiddleware");
const authRoutes = require("./routes/authRoutes");
const householdRoutes = require("./routes/householdRoutes");
const residentRoutes = require("./routes/residentRoutes");
const feeRoutes = require("./routes/feeRoutes");
const feeSheetRoutes = require("./routes/feeSheetRoutes");
const chargeRoutes = require("./routes/chargeRoutes");
const residencyRoutes = require("./routes/residencyRoutes");
const reportRoutes = require("./routes/reportRoutes");
const accountRoutes = require("./routes/accountRoutes");

const app = express();

app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json());

if (!process.env.SESSION_SECRET) {
  throw new Error("Thiếu SESSION_SECRET trong file .env");
}
const sessionStore = new MySQLStore({}, pool); // tự tạo bảng `sessions`
app.locals.sessionStore = sessionStore;

app.use(
  session({
    name: "connect.sid",
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false, // đổi thành true khi chạy HTTPS
      maxAge: 1000 * 60 * 60 * 8, // 8 giờ
    },
  })
);

app.get("/api/health", (req, res) => {
  res.json({ message: "BlueMoon Backend is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/households", requireAuth, requireRole("ADMIN", "MANAGER"), householdRoutes);
app.use("/api/residents", requireAuth, requireRole("ADMIN", "MANAGER"), residentRoutes);
app.use("/api/residency-records", requireAuth, requireRole("ADMIN", "MANAGER"), residencyRoutes);
app.use("/api/fees", requireAuth, requireRole("ADMIN", "TREASURER"), feeRoutes);
app.use("/api/fee-sheets", requireAuth, requireRole("ADMIN", "TREASURER"), feeSheetRoutes);
app.use("/api/charges", requireAuth, requireRole("ADMIN", "TREASURER"), chargeRoutes);
app.use("/api/reports", requireAuth, reportRoutes);
app.use("/api/accounts", requireAuth, accountRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Không tìm thấy đường dẫn" });
});

// Xử lý lỗi tập trung: { message, fields? }
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(422).json({ message: "JSON gửi lên không hợp lệ" });
  }
  if (err.status) {
    const body = { message: err.message };
    if (err.fields) body.fields = err.fields;
    return res.status(err.status).json(body);
  }
  console.error(err);
  res.status(500).json({ message: "Lỗi máy chủ" });
});

module.exports = app;
