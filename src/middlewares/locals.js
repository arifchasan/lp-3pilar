'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const env = require('../config/env');
const format = require('../utils/format');

/**
 * Cache-busting token for /static assets: a hash of the CSS and JS, so every
 * deploy that changes them gets a new URL (production caches them for 30 days).
 */
function computeAssetVersion() {
  const hash = crypto.createHash('sha256');
  for (const file of ['css/styles.css', 'js/app.js']) {
    try {
      hash.update(fs.readFileSync(path.join(__dirname, '../public', file)));
    } catch {
      hash.update(file);
    }
  }
  return hash.digest('hex').slice(0, 10);
}

const assetVersion = computeAssetVersion();

function viewLocals(req, res, next) {
  res.locals.app = {
    name: env.app.name,
    url: env.app.url,
    version: env.version,
    assetVersion,
    environment: env.nodeEnv,
  };
  res.locals.currentPath = req.path;
  res.locals.currentQuery = req.query || {};
  res.locals.currentUser = res.locals.currentUser || null;
  res.locals.errors = res.locals.errors || {};
  res.locals.values = res.locals.values || {};
  res.locals.formError = res.locals.formError || null;
  res.locals.format = format;
  res.locals.csTargetHours = env.program.csTargetHours;
  res.locals.aiEnabled = env.openai.enabled;
  res.locals.pageTitle = '';
  res.locals.bodyClass = '';
  next();
}

module.exports = viewLocals;
