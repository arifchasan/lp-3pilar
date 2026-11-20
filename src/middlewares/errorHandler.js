'use strict';

const env = require('../config/env');
const ApiError = require('../utils/apiError');

function wantsJson(req) {
  return (
    req.originalUrl.startsWith('/api/') ||
    ((req.get('accept') || '').includes('application/json') &&
      !(req.get('accept') || '').includes('text/html'))
  );
}

function normaliseError(error) {
  if (error instanceof ApiError) return error;

  // Translate common infrastructure failures into actionable responses.
  if (error.type === 'entity.too.large') {
    return new ApiError(413, 'The submitted data is too large', 'PAYLOAD_TOO_LARGE');
  }
  if (error.type === 'entity.parse.failed') {
    return new ApiError(400, 'Malformed request body', 'INVALID_BODY');
  }
  if (
    ['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ETIMEDOUT'].includes(
      error.code,
    )
  ) {
    return new ApiError(
      503,
      'The service is temporarily unavailable. Please try again.',
      'SERVICE_UNAVAILABLE',
    );
  }
  if (error.code === 'ER_DUP_ENTRY') {
    return new ApiError(409, 'That record already exists', 'DUPLICATE');
  }

  const status = Number.isInteger(error.status) && error.status >= 400 ? error.status : 500;
  return new ApiError(status, status >= 500 ? 'An unexpected error occurred' : error.message);
}

function errorHandler(error, req, res, next) {
  const normalized = normaliseError(error);
  const status = normalized.status;
  const logger = req.log || require('../utils/logger').logger;

  if (status >= 500) {
    logger.error('Unhandled request failure', {
      status,
      code: normalized.code,
      error: error.message,
      stack: error.stack,
      method: req.method,
      path: req.originalUrl.split('?')[0],
    });
  } else {
    logger.warn('Request rejected', {
      status,
      code: normalized.code,
      message: normalized.message,
      method: req.method,
      path: req.originalUrl.split('?')[0],
    });
  }

  if (res.headersSent) {
    next(error);
    return;
  }

  const payload = {
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details ? { details: normalized.details } : {}),
      requestId: req.requestId,
    },
  };

  if (wantsJson(req)) {
    res.status(status).json(payload);
    return;
  }

  try {
    res.status(status).render('errors/error', {
      title: status === 500 ? 'Something went wrong' : normalized.message,
      pageTitle: status === 500 ? 'Something went wrong' : normalized.message,
      status,
      code: normalized.code,
      message: normalized.message,
      requestId: req.requestId || null,
      showDetails: !env.isProduction && status >= 500 ? error.stack : null,
    });
  } catch (renderError) {
    logger.error('Error page rendering failed', { error: renderError.message });
    res.status(status).type('text/plain').send(`${status} ${normalized.message}\n`);
  }
}

module.exports = errorHandler;
module.exports.wantsJson = wantsJson;
