'use strict';

const env = require('../config/env');
const userRepository = require('../repositories/userRepository');
const { toPublicUser } = require('../models/user');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { generateToken } = require('../utils/csrf');
const { safeRedirect } = require('../utils/url');

function isApiRequest(req) {
  return req.originalUrl.startsWith('/api/');
}

/** Loads the authenticated user on every request, honouring deactivation. */
const loadUser = asyncHandler(async (req, res, next) => {
  res.locals.currentUser = null;
  if (!req.session?.userId) return next();

  const row = await userRepository.findById(req.session.userId);
  if (!row || !row.is_active) {
    return req.session.destroy(() => {
      res.clearCookie(env.session.cookieName);
      next();
    });
  }

  req.user = toPublicUser(row);
  res.locals.currentUser = req.user;
  return next();
});

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (isApiRequest(req)) return next(ApiError.unauthorized());
  const target = safeRedirect(req.originalUrl) || '/dashboard';
  return res.redirect(`/login?next=${encodeURIComponent(target)}`);
}

function requireGuest(req, res, next) {
  if (req.user) return res.redirect(safeRedirect(req.query.next) || '/dashboard');
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return requireAuth(req, res, next);
  if (req.user.role !== 'admin') {
    return next(ApiError.forbidden('Administrator access is required for this page'));
  }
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

/** Rotates the session id on privilege changes and stores the authenticated user. */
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
  requireAdmin,
  establishSession,
  destroySession,
  isApiRequest,
};
