'use strict';

const database = require('../config/database');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');

function noStore(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
}

function liveness(req, res) {
  noStore(res);
  res.status(200).json({
    status: 'ok',
    service: 'bni-monitoring',
    version: env.version,
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

const readiness = asyncHandler(async (req, res) => {
  noStore(res);
  const [dbReachable, schema] = await Promise.all([database.ping(), database.getSchemaStatus()]);
  const migrationsReady = schema.migrationsApplied > 0;
  const ready = dbReachable && migrationsReady;

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks: {
      database: dbReachable ? 'up' : 'down',
      migrationsApplied: schema.migrationsApplied ?? 0,
      migrationsTablePresent: !schema.migrationsTableMissing,
    },
    timestamp: new Date().toISOString(),
  });
});

module.exports = { liveness, readiness };
