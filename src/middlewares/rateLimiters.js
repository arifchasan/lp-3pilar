'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const ApiError = require('../utils/apiError');

function buildLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Disabled during automated tests; production values come from .env.
    skip: () => env.isTest,
    handler: (_req, _res, next) => next(new ApiError(429, message, 'RATE_LIMITED')),
  });
}

const authLimiter = buildLimiter({
  windowMs: env.security.rateLimit.windowMs,
  max: env.security.rateLimit.authMax,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const apiLimiter = buildLimiter({
  windowMs: env.security.rateLimit.windowMs,
  max: env.security.rateLimit.apiMax,
  message: 'Too many requests. Please slow down and try again shortly.',
});

const writeLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 60,
  message: 'Too many changes submitted. Please wait a moment before trying again.',
});

module.exports = { authLimiter, apiLimiter, writeLimiter };
