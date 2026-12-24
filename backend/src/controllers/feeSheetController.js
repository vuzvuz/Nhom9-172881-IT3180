const feeSheetService = require("../services/feeSheetService");
const asyncHandler = require("../utils/asyncHandler");
const { stripHeadName } = require("../middlewares/authMiddleware");

exports.getByPeriod = asyncHandler(async (req, res) => {
  const data = await feeSheetService.getByPeriod(req.params.period);
  res.status(200).json(stripHeadName(data, req.session?.user));
});

exports.preview = asyncHandler(async (req, res) => {
  const { period } = req.body ?? {};
  const data = await feeSheetService.preview(period);
  res.status(200).json(stripHeadName(data, req.session?.user));
});

exports.generate = asyncHandler(async (req, res) => {
  const { period } = req.body ?? {};
  const data = await feeSheetService.generate(period, req.session.user);
  res.status(201).json(stripHeadName(data, req.session?.user));
});
