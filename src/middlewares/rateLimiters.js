'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const ApiError = require('../utils/apiError');

function buildLimiter({ windowMs, max, message, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit: max,
    ...(keyGenerator ? { keyGenerator } : {}),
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
  message: 'Terlalu banyak percobaan masuk. Tunggu beberapa menit lalu coba lagi.',
});

const apiLimiter = buildLimiter({
  windowMs: env.security.rateLimit.windowMs,
  max: env.security.rateLimit.apiMax,
  message: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
});

// Counted per account: behind a proxy or shared Wi-Fi a whole LP can share one IP,
// and the 100 Hours Game makes one write per tick.
const writeLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 60,
  message: 'Terlalu banyak perubahan. Tunggu sebentar lalu coba lagi.',
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
});

// Each AI call costs money; keep it to a sensible per-minute budget.
const aiLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 20,
  message: 'Terlalu banyak permintaan ke asisten. Tunggu sebentar lalu coba lagi.',
});

module.exports = { authLimiter, apiLimiter, writeLimiter, aiLimiter };
