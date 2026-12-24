const router = require("express").Router();
const controller = require("../controllers/residentController");

router.get("/", controller.list);
router.post("/", controller.create);
router.put("/:id", controller.update);
router.patch("/:id/move-out", controller.moveOut);
router.patch("/:id/residing", controller.updateResiding);

module.exports = router;
