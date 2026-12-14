'use strict';

const env = require('../config/env');
const userRepository = require('../repositories/userRepository');
const format = require('../utils/format');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { generateToken } = require('../utils/csrf');

function isApiRequest(req) {
  return req.originalUrl.startsWith('/api/');
}

function toPublicUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    firstName: format.firstName(row.name),
    initials: format.initials(row.name),
    lpId: row.lp_id,
    sgId: row.sg_id,
    lpCode: row.lp_code,
    sgName: row.sg_name,
    enrollTarget: row.enroll_target,
    lsTargetBooks: row.ls_target_books,
    participation: row.participation_pct === null ? null : Number(row.participation_pct),
    teamPlayer: row.team_player_pct === null ? null : Number(row.team_player_pct),
    onboarded: Boolean(row.onboarded_at),
    mustChangePassword: Boolean(row.must_change_password),
  };
}

/** Loads the signed-in participant on every request. */
const loadUser = asyncHandler(async (req, res, next) => {
  res.locals.currentUser = null;
  if (!req.session?.userId) return next();

  const row = await userRepository.findById(req.session.userId);
  if (!row) {
    // The account is gone: carry on signed out. The session itself (and its
    // CSRF token, already handed to this request's form) stays.
    delete req.session.userId;
    return next();
  }

  req.user = toPublicUser(row);
  res.locals.currentUser = req.user;
  return next();
});

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (isApiRequest(req)) return next(ApiError.unauthorized('Silakan masuk terlebih dahulu'));
  return res.redirect('/masuk');
}

/** Participants must belong to an LP + SG before using the app. */
function requireGroup(req, res, next) {
  if (!req.user || req.user.sgId) return next();
  return res.redirect('/lengkapi');
}

/** First-time participants must finish the onboarding wizard. */
function requireOnboarded(req, res, next) {
  if (!req.user || req.user.onboarded) return next();
  return res.redirect('/mulai');
}

/** A password reset by a coordinator must be replaced before anything else. */
function requirePasswordChange(req, res, next) {
  if (!req.user || !req.user.mustChangePassword) return next();
  return res.redirect('/ganti-sandi');
}

function requireGuest(req, res, next) {
  if (req.user) return res.redirect('/');
  return next();
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

/** Rotates the session id and stores the participant. */
async function establishSession(req, user) {
  await regenerateSession(req);
  req.session.userId = user.id;
  req.session.csrfToken = generateToken();
  await saveSession(req);
}

function destroySession(req, res) {
  return new Promise((resolve) => {
    req.session.destroy(() => {
      res.clearCookie(env.session.cookieName);
      resolve();
    });
  });
}

module.exports = {
  loadUser,
  requireAuth,
  requireGuest,
  requireGroup,
  requireOnboarded,
  requirePasswordChange,
  establishSession,
  destroySession,
  saveSession,
  isApiRequest,
  toPublicUser,
};
