#!/usr/bin/env node
'use strict';

const env = require('../src/config/env');

const target = process.env.HEALTHCHECK_URL || `http://127.0.0.1:${env.app.port}/health/ready`;

async function main() {
  const response = await fetch(target, {
    signal: AbortSignal.timeout(Number(process.env.HEALTHCHECK_TIMEOUT_MS || 5000)),
  });
  const body = await response.text();
  process.stdout.write(`${response.status} ${body}\n`);
  if (!response.ok) process.exit(1);
}

main().catch((error) => {
  process.stderr.write(`Healthcheck failed: ${error.message}\n`);
  process.exit(1);
});
