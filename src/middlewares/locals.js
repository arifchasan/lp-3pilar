'use strict';

const env = require('../config/env');
const format = require('../utils/format');
const { buildQuery } = require('../utils/url');

function viewLocals(req, res, next) {
  res.locals.app = {
    name: env.app.name,
    url: env.app.url,
    version: env.version,
    environment: env.nodeEnv,
  };
  res.locals.currentPath = req.path;
  res.locals.currentQuery = req.query || {};
  res.locals.currentUser = res.locals.currentUser || null;
  res.locals.errors = res.locals.errors || {};
  res.locals.values = res.locals.values || {};
  res.locals.formError = res.locals.formError || null;
  res.locals.format = format;
  res.locals.buildQuery = buildQuery;
  res.locals.pageTitle = '';
  res.locals.bodyClass = '';
  next();
}

module.exports = viewLocals;
