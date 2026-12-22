const feeService = require("../services/feeService");
const asyncHandler = require("../utils/asyncHandler");

exports.list = asyncHandler(async (req, res) => {
  res.status(200).json(await feeService.list(req.query.q, req.query.type));
});

exports.create = asyncHandler(async (req, res) => {
  res.status(201).json(await feeService.create(req.body, req.session.user));
});

exports.update = asyncHandler(async (req, res) => {
  res.status(200).json(await feeService.update(req.params.id, req.body, req.session.user));
});
