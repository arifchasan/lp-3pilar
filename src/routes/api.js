'use strict';

const express = require('express');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const { requireAuth } = require('../middlewares/auth');
const { apiLimiter } = require('../middlewares/rateLimiters');
const measurementApi = require('../controllers/api/measurementApiController');

const router = express.Router();

// The API is session-authenticated and same-origin only. No permissive CORS
// headers are ever emitted, and cross-origin browser calls are rejected.
router.use(apiLimiter);
router.use((req, res, next) => {
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'private, no-store');
  const origin = req.get('origin');
  if (origin && origin !== env.app.origin) {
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

router.get('/measurements', requireAuth, measurementApi.list);
router.get('/measurements/summary', requireAuth, measurementApi.summary);
router.get('/measurements/:id', requireAuth, measurementApi.show);
router.post('/measurements', requireAuth, requireJson, measurementApi.create);
router.put('/measurements/:id', requireAuth, requireJson, measurementApi.update);
router.patch('/measurements/:id', requireAuth, requireJson, measurementApi.update);
router.delete('/measurements/:id', requireAuth, measurementApi.destroy);

module.exports = router;
