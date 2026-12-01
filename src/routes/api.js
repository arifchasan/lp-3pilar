'use strict';

const express = require('express');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const { requireAuth } = require('../middlewares/auth');
const { apiLimiter, aiLimiter } = require('../middlewares/rateLimiters');
const assistant = require('../controllers/assistantController');

const router = express.Router();

// The API is session-authenticated and same-origin only.
router.use(apiLimiter);
router.use((req, res, next) => {
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'private, no-store');
  const origin = req.get('origin');
  // Same-origin only: the configured APP_URL, or the host the page was actually
  // served from (e.g. http://192.168.1.17:3000 when opened from a phone on the LAN).
  const selfOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin && origin !== env.app.origin && origin !== selfOrigin) {
    return next(ApiError.forbidden('Cross-origin API requests are not allowed', 'CORS_ORIGIN'));
  }
  return next();
});

function requireJson(req, res, next) {
  if (!req.is('application/json')) {
    return next(
      new ApiError(
        415,
        'Requests must use Content-Type: application/json',
        'UNSUPPORTED_MEDIA_TYPE',
      ),
    );
  }
  return next();
}

router.get('/csrf', (req, res) => {
  res.json({ data: { csrfToken: req.session.csrfToken } });
});

router.get('/overview', requireAuth, assistant.overview);
router.post('/assistant/propose', requireAuth, aiLimiter, requireJson, assistant.propose);
router.post('/assistant/apply', requireAuth, requireJson, assistant.apply);
router.post(
  '/assistant/transcribe',
  requireAuth,
  aiLimiter,
  express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '10mb' }),
  assistant.transcribe,
);

module.exports = router;
