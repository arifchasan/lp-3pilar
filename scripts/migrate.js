#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const { logger } = require('../src/utils/logger');

const MIGRATIONS_DIR = path.join(__dirname, '../src/database/migrations');
const STATUS_ONLY = process.argv.includes('--status');
const CREATE_DATABASE = process.argv.includes('--create-database');

function baseConnectionOptions() {
  return {
    host: env.db.host,
    port: env.db.port,
    socketPath: env.db.socket || undefined,
    user: env.db.user,
    password: env.db.password,
    connectTimeout: env.db.connectTimeout,
    charset: 'utf8mb4',
    timezone: 'Z',
  };
}

async function connect(database) {
  return mysql.createConnection({
    ...baseConnectionOptions(),
    database,
    multipleStatements: true,
  });
}

async function main() {
  if (CREATE_DATABASE) {
    if (!/^[A-Za-z0-9_]+$/.test(env.db.name)) {
      throw new Error('DB_NAME may only contain letters, numbers and underscores');
    }
    const admin = await mysql.createConnection(baseConnectionOptions());
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.db.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await admin.end();
    logger.info('Database ensured', { database: env.db.name });
  }

  let connection;
  try {
    connection = await connect(env.db.name);
  } catch (error) {
    if (error.code === 'ER_BAD_DB_ERROR') {
      throw new Error(
        `Database "${env.db.name}" does not exist. Create it, or run: npm run migrate -- --create-database`,
      );
    }
    throw error;
  }

  await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id VARCHAR(191) NOT NULL,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci`);

  const [appliedRows] = await connection.query(
    'SELECT id, applied_at FROM schema_migrations ORDER BY id',
  );
  const applied = new Map(appliedRows.map((row) => [row.id, row.applied_at]));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  if (STATUS_ONLY) {
    for (const file of files) {
      const appliedAt = applied.get(file);
      const marker = appliedAt ? `applied ${new Date(appliedAt).toISOString()}` : 'PENDING';
      process.stdout.write(`${file.padEnd(40)} ${marker}\n`);
    }
    await connection.end();
    return;
  }

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    logger.info('Applying migration', { file });
    try {
      await connection.query(sql);
      await connection.execute('INSERT INTO schema_migrations (id) VALUES (?)', [file]);
      count += 1;
      logger.info('Migration applied', { file });
    } catch (error) {
      logger.error('Migration failed', { file, error: error.message });
      throw error;
    }
  }

  logger.info(count > 0 ? `${count} migration(s) applied` : 'Schema is up to date', {
    database: env.db.name,
    migrations: files.length,
  });
  await connection.end();
}

main().catch((error) => {
  process.stderr.write(`Migration failed: ${error.message}\n`);
  process.exit(1);
});
