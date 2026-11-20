#!/usr/bin/env node
'use strict';

const mysql = require('mysql2/promise');
const env = require('../src/config/env');

const MAX_ATTEMPTS = Number(process.env.DB_WAIT_ATTEMPTS || 40);
const DELAY_MS = Number(process.env.DB_WAIT_DELAY_MS || 2000);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const connection = await mysql.createConnection({
        host: env.db.host,
        port: env.db.port,
        socketPath: env.db.socket || undefined,
        user: env.db.user,
        password: env.db.password,
        database: env.db.name,
        connectTimeout: 5000,
      });
      await connection.query('SELECT 1');
      await connection.end();
      process.stdout.write(`Database ready (attempt ${attempt}).\n`);
      return;
    } catch (error) {
      process.stdout.write(
        `Waiting for database (${attempt}/${MAX_ATTEMPTS}): ${error.code || error.message}\n`,
      );
      await sleep(DELAY_MS);
    }
  }
  process.stderr.write('Database did not become ready in time.\n');
  process.exit(1);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
