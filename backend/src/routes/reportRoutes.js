const router = require("express").Router();
const { requireRole } = require("../middlewares/authMiddleware");
const controller = require("../controllers/reportController");

router.get("/fees", requireRole("ADMIN", "TREASURER"), controller.fees);
router.get("/debts", requireRole("ADMIN", "TREASURER"), controller.debts);

module.exports = router;
