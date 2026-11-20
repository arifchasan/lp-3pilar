'use strict';

const crypto = require('crypto');
const { logger } = require('../utils/logger');

/**
 * Attaches a request id, a child logger and emits one structured access log
 * line per request on completion. Request bodies and headers are never logged.
 */
function requestContext(req, res, next) {
  const requestId = crypto.randomUUID();
  req.requestId = requestId;
  req.startedAt = process.hrtime.bigint();
  req.log = logger.child({ requestId });
  res.setHeader('X-Request-Id', requestId);
  res.locals.requestId = requestId;

  res.on('finish', () => {
    if (req.path === '/health' || req.path === '/health/ready') return;
    const durationMs = Number(process.hrtime.bigint() - req.startedAt) / 1e6;
    req.log.http?.('HTTP request', {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      query: Object.keys(req.query || {}),
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      ip: req.ip,
      userId: req.session?.userId ?? null,
    });
  });

  next();
}

module.exports = requestContext;
