const router = require("express").Router();
const controller = require("../controllers/householdController");
const { authorize } = require("../middlewares/authorize");

router.get("/", authorize("admin", "manager"), controller.list);
router.post("/", authorize("admin", "manager"), controller.create);

module.exports = router;