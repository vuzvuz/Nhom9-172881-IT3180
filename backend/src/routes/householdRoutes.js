const router = require("express").Router();
const controller = require("../controllers/householdController");
const { requireAuth } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/authorize");

router.get("/", requireAuth, authorize("admin", "manager"), controller.list);
router.post("/", requireAuth, authorize("admin", "manager"), controller.create);

module.exports = router;