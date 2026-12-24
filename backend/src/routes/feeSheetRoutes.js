const router = require("express").Router();
const controller = require("../controllers/feeSheetController");

router.post("/preview", controller.preview);
router.post("/", controller.generate);
router.get("/:period", controller.getByPeriod);

module.exports = router;
