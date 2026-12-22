const router = require("express").Router();
const controller = require("../controllers/chargeController");

router.get("/", controller.list);
router.post("/:id/receipt", controller.collect);

module.exports = router;
