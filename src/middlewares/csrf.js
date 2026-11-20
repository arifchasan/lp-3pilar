'use strict';

const ApiError = require('../utils/apiError');
const { generateToken, tokensMatch } = require('../utils/csrf');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function ensureToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken) {
    req.session.csrfToken = generateToken();
  }
  return req.session.csrfToken;
}

/**
 * Synchroniser-token CSRF protection.
 * HTML forms submit `_csrf`; API clients send `X-CSRF-Token`.
 */
function csrfProtection(req, res, next) {
  const token = ensureToken(req);
  res.locals.csrfToken = token;

  if (SAFE_METHODS.has(req.method)) return next();

  const candidate =
    req.body?._csrf || req.get('x-csrf-token') || req.get('x-xsrf-token') || req.get('csrf-token');

  if (!tokensMatch(String(candidate || ''), String(token || ''))) {
    return next(
      new ApiError(
        403,
        'Your session token is invalid or expired. Refresh the page and try again.',
        'CSRF_INVALID',
      ),
    );
  }

  return next();
}

module.exports = csrfProtection;
module.exports.ensureToken = ensureToken;
