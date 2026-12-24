const reportService = require("../services/reportService");
const asyncHandler = require("../utils/asyncHandler");
const { canViewPopulation, stripHeadName } = require("../middlewares/authMiddleware");

exports.fees = asyncHandler(async (req, res) => {
  const includeHeadName = canViewPopulation(req.session?.user);
  const data = await reportService.getFeesReport(req.query, { includeHeadName });
  res.status(200).json(stripHeadName(data, req.session?.user));
});

exports.debts = asyncHandler(async (req, res) => {
  const includeHeadName = canViewPopulation(req.session?.user);
  const data = await reportService.getDebtsReport(req.query, { includeHeadName });
  res.status(200).json(stripHeadName(data, req.session?.user));
});
