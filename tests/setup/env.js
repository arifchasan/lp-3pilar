'use strict';

process.env.NODE_ENV = 'test';
process.env.APP_NAME = '3 Pilar LP Test';
process.env.APP_URL = 'http://127.0.0.1:3000';
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef0123456789abcdef';
process.env.SESSION_COOKIE_NAME = 'pilar.test.sid';
process.env.LOG_LEVEL = 'error';
process.env.LOG_TO_CONSOLE = 'false';
process.env.RATE_LIMIT_AUTH_MAX = '10000';
process.env.RATE_LIMIT_API_MAX = '10000';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'tigapilar_test';
process.env.DB_CONNECTION_LIMIT = '5';
process.env.OPENAI_API_KEY = '';
process.env.DAPUR_PIN = 'pin-dapur-test';
