'use strict';

const ApiError = require('../utils/apiError');

function notFound(req, _res, next) {
  next(ApiError.notFound(`The page you requested (${req.method} ${req.path}) could not be found`));
}

module.exports = notFound;
