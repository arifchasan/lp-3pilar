'use strict';

const ApiError = require('../utils/apiError');

function notFound(req, _res, next) {
  next(ApiError.notFound(`Halaman ${req.path} tidak ditemukan`));
}

module.exports = notFound;
