'use strict';

/**
 * Operational error with an HTTP status, a stable machine-readable code and
 * optional validation details. Anything thrown that is not an ApiError is
 * treated as an unexpected failure and never leaks internals to the client.
 */
class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.expose = status < 500;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message = 'Invalid request', details) {
    return new ApiError(400, message, 'BAD_REQUEST', details);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message, 'UNAUTHORIZED');
  }

  static forbidden(
    message = 'You do not have permission to perform this action',
    code = 'FORBIDDEN',
  ) {
    return new ApiError(403, message, code);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message, 'NOT_FOUND');
  }

  static validation(errors, message = 'Please correct the highlighted fields') {
    return new ApiError(422, message, 'VALIDATION_ERROR', errors);
  }

  static tooManyRequests(message = 'Too many requests, please try again later') {
    return new ApiError(429, message, 'RATE_LIMITED');
  }

  static internal(message = 'An unexpected error occurred') {
    return new ApiError(500, message, 'INTERNAL_ERROR');
  }
}

module.exports = ApiError;
