'use strict';

const fs = require('fs');
const path = require('path');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const env = require('../config/env');

const SENSITIVE_KEYS = new Set([
  'password',
  'pin',
  'passwordhash',
  'password_hash',
  'newpassword',
  'currentpassword',
  'token',
  'csrftoken',
  'csrf',
  'secret',
  'sessionsecret',
  'authorization',
  'cookie',
  'set-cookie',
  'apikey',
  'api_key',
  'db_password',
]);

function redactValue(value, seen = new WeakSet(), depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (depth > 6) return '[truncated]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);

  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => redactValue(item, seen, depth + 1));

  const output = {};
  for (const [key, nested] of Object.entries(value)) {
    output[key] = SENSITIVE_KEYS.has(key.toLowerCase())
      ? '[redacted]'
      : redactValue(nested, seen, depth + 1);
  }
  return output;
}

const redactFormat = winston.format((info) => redactValue(info));

fs.mkdirSync(env.logging.dir, { recursive: true });

const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf((info) => {
    const { timestamp, level, message, stack, requestId, ...meta } = info;
    const rid = requestId ? ` [${requestId}]` : '';
    const extra = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} ${level}${rid}: ${stack || message}${extra}`;
  }),
);

const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  redactFormat(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

const transports = [
  new DailyRotateFile({
    dirname: env.logging.dir,
    filename: 'app-%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxSize: '20m',
    maxFiles: '14d',
    level: env.logging.level,
    format: fileFormat,
  }),
  new DailyRotateFile({
    dirname: env.logging.dir,
    filename: 'error-%DATE%.log',
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxSize: '20m',
    maxFiles: '30d',
    level: 'error',
    format: fileFormat,
  }),
];

if (env.logging.toConsole && !env.isTest) {
  transports.push(
    new winston.transports.Console({
      level: env.logging.level,
      format: consoleFormat,
    }),
  );
}

const logger = winston.createLogger({
  level: env.logging.level,
  defaultMeta: { service: 'tiga-pilar', env: env.nodeEnv },
  transports,
  exitOnError: false,
});

logger.on('error', (error) => {
  // Last-resort reporting: never let logging failures crash the process.
  process.stderr.write(`logger failure: ${error.message}\n`);
});

module.exports = { logger, redactValue, logDirectory: path.resolve(env.logging.dir) };
