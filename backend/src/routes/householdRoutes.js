const router = require("express").Router();
const controller = require("../controllers/householdController");

router.get("/", controller.list);
router.post("/", controller.create);
router.patch("/:id/status", controller.updateStatus);
router.put("/:id", controller.update);

module.exports = router;