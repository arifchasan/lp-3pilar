import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

export default async function globalSetup() {
  const root = path.resolve(process.cwd());
  dotenv.config({ path: path.join(root, '.env') });

  const databaseName = process.env.TEST_DB_NAME || 'bnimonitoring_test';
  if (!/^[A-Za-z0-9_]+$/.test(databaseName)) {
    throw new Error('TEST_DB_NAME may only contain letters, numbers and underscores');
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    socketPath: process.env.DB_SOCKET || undefined,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    connectTimeout: 10000,
  });

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await connection.end();

  const result = spawnSync(process.execPath, ['scripts/migrate.js'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DB_NAME: databaseName,
      LOG_TO_CONSOLE: 'false',
      LOG_LEVEL: 'error',
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(
      `Test database migration failed.\n${result.stdout || ''}\n${result.stderr || ''}`,
    );
  }
}
