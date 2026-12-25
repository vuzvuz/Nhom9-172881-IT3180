const householdService = require("../services/householdService");
const asyncHandler = require("../utils/asyncHandler");

exports.list = asyncHandler(async (req, res) => {
  const includeInactive = String(req.query.includeInactive ?? "").toLowerCase() === "true";
  res.status(200).json(
    await householdService.list(req.query.q, { includeInactive })
  );
});

exports.create = asyncHandler(async (req, res) => {
  res.status(201).json(
    await householdService.create(req.body, req.session.user)
  );
});

exports.update = asyncHandler(async (req, res) => {
  res.status(200).json(
    await householdService.update(req.params.id, req.body, req.session.user)
  );
});

exports.updateStatus = asyncHandler(async (req, res) => {
  res.status(200).json(
    await householdService.setActive(
      req.params.id,
      req.body?.isActive,
      req.session.user
    )
  );
});