const residencyService = require("../services/residencyService");
const asyncHandler = require("../utils/asyncHandler");

exports.list = asyncHandler(async (req, res) => {
  res.status(200).json(await residencyService.list(req.query));
});

exports.getById = asyncHandler(async (req, res) => {
  res.status(200).json(await residencyService.getById(req.params.id));
});

exports.create = asyncHandler(async (req, res) => {
  const result = await residencyService.create(req.body, req.session.user);
  res.status(result.status).json(result.data);
});
