const accountService = require("../services/accountService");
const asyncHandler = require("../utils/asyncHandler");
const { destroyUserSessions } = require("../utils/sessionUtils");

exports.list = asyncHandler(async (req, res) => {
  const { q, role, status } = req.query;
  const accounts = await accountService.list(q, role, status);
  res.status(200).json(accounts);
});

exports.create = asyncHandler(async (req, res) => {
  const account = await accountService.create(req.body, req.session.user);
  res.status(201).json(account);
});

exports.updateStatus = asyncHandler(async (req, res) => {
  const account = await accountService.updateStatus(
    req.params.id,
    req.body,
    req.session.user.id,
    req.session.user
  );
  if (!account.isActive) {
    await destroyUserSessions(
      req.params.id,
      req.app.locals.sessionStore
    );
  }
  res.status(200).json(account);
});

exports.resetPassword = asyncHandler(async (req, res) => {
  await accountService.resetPassword(
    req.params.id,
    req.body,
    req.session.user
  );
  await destroyUserSessions(
    req.params.id,
    req.app.locals.sessionStore,
    String(req.params.id) === String(req.session.user.id)
      ? req.sessionID
      : null
  );
  res.status(204).end();
});
