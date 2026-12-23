const router = require("express").Router();
const controller = require("../controllers/residentController");
const { requireAuth } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/authorize");

router.get("/", requireAuth, authorize("admin", "manager"), controller.list);
router.post("/", requireAuth, authorize("admin", "manager"), controller.create);
router.put("/:id", requireAuth, authorize("admin", "manager"), controller.update);

module.exports = router;