const router = require("express").Router();
const controller = require("../controllers/residentController");
const { authorize } = require("../middlewares/authorize");

router.get("/", authorize("admin", "manager"), controller.list);
router.post("/", authorize("admin", "manager"), controller.create);
router.put("/:id", authorize("admin", "manager"), controller.update);

module.exports = router;