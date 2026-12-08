'use strict';

/**
 * Application configuration.
 *
 * Loads `.env` (never committed) and validates every environment variable at
 * startup so the process fails fast with an actionable message instead of
 * crashing later on a missing credential.
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envFile = process.env.ENV_FILE || path.resolve(__dirname, '../../.env');
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
}

const errors = [];
const warnings = [];

function readString(name, { required = false, fallback, min = 1, max = 10000 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    if (required) {
      errors.push(`${name} is required`);
    }
    return fallback;
  }
  const value = raw.trim();
  if (value.length < min) {
    errors.push(`${name} must be at least ${min} characters long`);
  }
  if (value.length > max) {
    errors.push(`${name} must be at most ${max} characters long`);
  }
  return value;
}

function readInt(
  name,
  { fallback, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {},
) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value)) {
    errors.push(`${name} must be an integer (received "${raw}")`);
    return fallback;
  }
  if (value < min || value > max) {
    errors.push(`${name} must be between ${min} and ${max}`);
  }
  return value;
}

function readBool(name, { fallback = false } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = raw.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(value)) return true;
  if (['false', '0', 'no', 'off'].includes(value)) return false;
  errors.push(`${name} must be a boolean (true/false)`);
  return fallback;
}

function readEnum(name, allowed, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = raw.trim().toLowerCase();
  if (!allowed.includes(value)) {
    errors.push(`${name} must be one of: ${allowed.join(', ')}`);
    return fallback;
  }
  return value;
}

function readTrustProxy() {
  const raw = process.env.TRUST_PROXY;
  if (raw === undefined || raw === '') return false;
  const value = raw.trim();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number.parseInt(value, 10);
  return value;
}

const nodeEnv = readEnum(
  'NODE_ENV',
  ['development', 'test', 'staging', 'production'],
  'development',
);
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const appPort = readInt('APP_PORT', { fallback: 3000, min: 1, max: 65535 });
const appHost = readString('APP_HOST', { fallback: '0.0.0.0' });
const appName = readString('APP_NAME', { fallback: '3 Pilar LP' });
const appUrl = readString('APP_URL', { fallback: `http://localhost:${appPort}`, max: 2048 });

const dbName = readString('DB_NAME', { required: true, fallback: 'tigapilar', max: 64 });
const dbUser = readString('DB_USER', { required: true, fallback: 'root', max: 64 });
const dbPassword = readString('DB_PASSWORD', { fallback: '', max: 512 });
const dbHost = readString('DB_HOST', { fallback: '127.0.0.1' });
const dbPort = readInt('DB_PORT', { fallback: 3306, min: 1, max: 65535 });
const dbSocket = readString('DB_SOCKET', { fallback: undefined, max: 1024 });

const sessionSecret = readString('SESSION_SECRET', {
  required: true,
  min: isProduction ? 32 : 16,
  max: 512,
});
const sessionTtlHours = readInt('SESSION_TTL_HOURS', { fallback: 24 * 30, min: 1, max: 24 * 90 });
const cookieName = readString('SESSION_COOKIE_NAME', { fallback: 'pilar.sid', max: 64 });
const cookieSecure = readBool('COOKIE_SECURE', { fallback: isProduction });

const rateLimitAuthMax = readInt('RATE_LIMIT_AUTH_MAX', { fallback: 10, min: 1, max: 100000 });
const rateLimitApiMax = readInt('RATE_LIMIT_API_MAX', { fallback: 300, min: 1, max: 100000 });
const rateLimitWindowMinutes = readInt('RATE_LIMIT_WINDOW_MINUTES', {
  fallback: 15,
  min: 1,
  max: 1440,
});

const openaiApiKey = readString('OPENAI_API_KEY', { fallback: '', max: 512 });
const openaiModel = readString('OPENAI_MODEL', { fallback: 'gpt-4o-mini', max: 100 });
const openaiTranscribeModel = readString('OPENAI_TRANSCRIBE_MODEL', {
  fallback: 'whisper-1',
  max: 100,
});
const openaiBaseUrl = readString('OPENAI_BASE_URL', {
  fallback: 'https://api.openai.com/v1',
  max: 512,
});
const openaiTimeoutMs = readInt('OPENAI_TIMEOUT_MS', { fallback: 20000, min: 1000, max: 120000 });
// Optional HTTPS listener (needed for microphone access from phones on the LAN).
const httpsPort = readInt('HTTPS_PORT', { fallback: undefined, min: 1, max: 65535 });
const httpsKeyFile = readString('HTTPS_KEY_FILE', { fallback: undefined, max: 1024 });
const httpsCertFile = readString('HTTPS_CERT_FILE', { fallback: undefined, max: 1024 });

const csTargetHours = readInt('CS_TARGET_HOURS', { fallback: 13, min: 1, max: 1000 });
const programWeeks = readInt('PROGRAM_WEEKS', { fallback: 13, min: 1, max: 104 });

const logLevel = readEnum('LOG_LEVEL', ['error', 'warn', 'info', 'http', 'debug'], 'info');
const logDir = readString('LOG_DIR', { fallback: './logs', max: 512 });
const logToConsole = readBool('LOG_TO_CONSOLE', { fallback: !isProduction });

if (isProduction) {
  const placeholders = [
    'change_this_secret',
    'replace_with_a_long_random_string_at_least_32_chars',
  ];
  if (
    sessionSecret &&
    placeholders.some((value) => sessionSecret.toLowerCase().includes(value.slice(0, 20)))
  ) {
    errors.push('SESSION_SECRET must not use the example value in production');
  }
  if (!appUrl.startsWith('https://')) {
    // Non-fatal so Docker demos on http://localhost still start, but it is
    // surfaced loudly because production traffic should always use HTTPS.
    warnings.push('APP_URL should use https:// in production (HTTPS terminates at Nginx).');
  }
  if (!cookieSecure) {
    warnings.push('COOKIE_SECURE is false in production; enable it when serving over HTTPS.');
  }
}

let appOrigin = appUrl.replace(/\/$/, '');
try {
  appOrigin = new URL(appUrl).origin;
} catch {
  errors.push('APP_URL must be a valid absolute URL (e.g. https://3pilar.example.com)');
}

if (errors.length > 0) {
  throw new Error(`Invalid environment configuration:\n - ${errors.join('\n - ')}`);
}

const { version } = require('../../package.json');

// Halaman reset password koordinator (/dapur-lp201). Kosong = halaman mati (404).
const dapurPin = readString('DAPUR_PIN', { fallback: '', min: 6, max: 200 });

module.exports = Object.freeze({
  warnings,
  nodeEnv,
  isProduction,
  isTest,
  isDevelopment: nodeEnv === 'development',
  version,
  app: {
    name: appName,
    host: appHost,
    port: appPort,
    url: appUrl.replace(/\/$/, ''),
    origin: appOrigin,
  },
  http: {
    trustProxy: readTrustProxy(),
  },
  https:
    httpsPort && httpsKeyFile && httpsCertFile
      ? {
          port: httpsPort,
          keyFile: path.resolve(__dirname, '../../', httpsKeyFile),
          certFile: path.resolve(__dirname, '../../', httpsCertFile),
        }
      : null,
  db: {
    host: dbHost,
    port: dbPort,
    name: dbName,
    user: dbUser,
    password: dbPassword,
    socket: dbSocket,
    poolLimit: readInt('DB_CONNECTION_LIMIT', { fallback: 10, min: 1, max: 100 }),
    connectTimeout: readInt('DB_CONNECT_TIMEOUT', { fallback: 10000, min: 1000, max: 120000 }),
  },
  session: {
    secret: sessionSecret,
    ttlMs: sessionTtlHours * 60 * 60 * 1000,
    cookieName,
    secure: cookieSecure,
  },
  security: {
    rateLimit: {
      windowMs: rateLimitWindowMinutes * 60 * 1000,
      authMax: rateLimitAuthMax,
      apiMax: rateLimitApiMax,
    },
  },
  openai: {
    apiKey: openaiApiKey,
    model: openaiModel,
    transcribeModel: openaiTranscribeModel,
    baseUrl: openaiBaseUrl.replace(/\/$/, ''),
    timeoutMs: openaiTimeoutMs,
    enabled: Boolean(openaiApiKey),
  },
  dapur: {
    pin: dapurPin,
    enabled: Boolean(dapurPin),
    resetPassword: '12345678',
  },
  program: {
    csTargetHours,
    weeks: programWeeks,
    maxActivePpg: 3,
  },
  logging: {
    level: logLevel,
    dir: path.resolve(__dirname, '../../', logDir),
    toConsole: logToConsole,
  },
  seed: {
    demoEmail: (process.env.SEED_DEMO_EMAIL || 'demo@example.com').toLowerCase(),
    demoName: process.env.SEED_DEMO_NAME || 'Peserta Demo',
  },
});
