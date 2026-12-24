const router = require("express").Router();
const accountController = require("../controllers/accountController");
const { authorize } = require("../middlewares/authorize");

router.use(authorize("admin"));

router.get("/", accountController.list);
router.post("/", accountController.create);
router.patch("/:id/status", accountController.updateStatus);
router.patch("/:id/password", accountController.resetPassword);

module.exports = router;