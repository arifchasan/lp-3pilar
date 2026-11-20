'use strict';

const mysql = require('mysql2/promise');
const env = require('./env');
const { logger } = require('../utils/logger');

/**
 * MySQL connection pool. Connections use prepared statements (`execute`) and
 * UTC handling so DATETIME values round-trip predictably.
 */
const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  socketPath: env.db.socket || undefined,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  waitForConnections: true,
  connectionLimit: env.db.poolLimit,
  maxIdle: env.db.poolLimit,
  idleTimeout: 60000,
  queueLimit: 0,
  connectTimeout: env.db.connectTimeout,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  charset: 'utf8mb4',
  timezone: 'Z',
  decimalNumbers: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
  multipleStatements: false,
});

pool.on('connection', (connection) => {
  connection.on('error', (error) => {
    logger.error('MySQL connection error', { error: error.message, code: error.code });
  });
});

// `undefined` is not a valid prepared-statement parameter; normalise it.
function normaliseParams(params) {
  if (!Array.isArray(params)) return params;
  return params.map((value) => (value === undefined ? null : value));
}

async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, normaliseParams(params));
  return result;
}

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, normaliseParams(params));
  return rows;
}

async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      logger.error('Transaction rollback failed', { error: rollbackError.message });
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function ping(timeoutMs = 3000) {
  let timer;
  try {
    await Promise.race([
      pool.query('SELECT 1 AS ok'),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Database health check timed out')), timeoutMs);
      }),
    ]);
    return true;
  } catch (error) {
    logger.error('Database health check failed', { error: error.message });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function getSchemaStatus() {
  try {
    const rows = await query('SELECT COUNT(*) AS applied FROM schema_migrations');
    return { reachable: true, migrationsApplied: Number(rows[0]?.applied ?? 0) };
  } catch {
    return { reachable: true, migrationsApplied: 0, migrationsTableMissing: true };
  }
}

async function close() {
  await pool.end();
}

module.exports = {
  pool,
  execute,
  query,
  withTransaction,
  ping,
  getSchemaStatus,
  close,
  getConnection: () => pool.getConnection(),
  databaseName: env.db.name,
};
