const router = require("express").Router();
const accountController = require("../controllers/accountController");
const { requireRole } = require("../middlewares/authMiddleware");

router.use(requireRole("ADMIN"));

router.get("/", accountController.list);
router.post("/", accountController.create);
router.patch("/:id/status", accountController.updateStatus);
router.patch("/:id/password", accountController.resetPassword);

module.exports = router;