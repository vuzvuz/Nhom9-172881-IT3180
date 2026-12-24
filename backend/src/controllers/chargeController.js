const chargeService = require("../services/chargeService");
const asyncHandler = require("../utils/asyncHandler");
const { canViewPopulation, stripHeadName } = require("../middlewares/authMiddleware");

exports.list = asyncHandler(async (req, res) => {
  const { period, q, status } = req.query;
  const includeHeadName = canViewPopulation(req.session?.user);
  const data = await chargeService.list({ period, q, status }, { includeHeadName });
  res.status(200).json(stripHeadName(data, req.session?.user));
});

exports.collect = asyncHandler(async (req, res) => {
  res.status(201).json(await chargeService.collect(req.params.id, req.body, req.session.user));
});
