const router = require("express").Router();
const controller = require("../controllers/feeController");

router.get("/", controller.list);
router.post("/", controller.create);
router.patch("/:id", controller.update);

module.exports = router;
