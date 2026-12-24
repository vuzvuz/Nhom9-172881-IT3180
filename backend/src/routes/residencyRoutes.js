const router = require("express").Router();
const controller = require("../controllers/residencyController");

router.get("/", controller.list);
router.get("/:id", controller.getById);
router.post("/", controller.create);

module.exports = router;
