'use strict';

const ApiError = require('./apiError');

function parseId(value, label = 'Resource') {
  const id = Number.parseInt(value, 10);
  if (!Number.isInteger(id) || id <= 0 || String(id) !== String(value).trim()) {
    throw new ApiError(400, `${label} id is invalid`, 'INVALID_ID');
  }
  return id;
}

module.exports = { parseId };
