const residentService = require("../services/residentService");
const asyncHandler = require("../utils/asyncHandler");

exports.list = asyncHandler(async (req, res) => {
  const includeMovedOut = String(req.query.includeMovedOut ?? "true").toLowerCase() !== "false";
  res.status(200).json(await residentService.list(req.query.householdId, { includeMovedOut }));
});

exports.create = asyncHandler(async (req, res) => {
  res.status(201).json(
    await residentService.create(req.body, req.session.user)
  );
});

exports.update = asyncHandler(async (req, res) => {
  res.status(200).json(
    await residentService.update(req.params.id, req.body, req.session.user)
  );
});

exports.moveOut = asyncHandler(async (req, res) => {
  res.status(200).json(
    await residentService.setResiding(req.params.id, false, req.session.user)
  );
});

exports.updateResiding = asyncHandler(async (req, res) => {
  res.status(200).json(
    await residentService.setResiding(
      req.params.id,
      req.body?.isResiding,
      req.session.user
    )
  );
});