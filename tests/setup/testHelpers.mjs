import request from 'supertest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const database = require('../../src/config/database.js');
const { createApp } = require('../../src/config/app.js');
const userRepository = require('../../src/repositories/userRepository.js');
const measurementRepository = require('../../src/repositories/measurementRepository.js');
const { hashPassword } = require('../../src/utils/password.js');

export const app = createApp().app;
export const db = database;
export const users = userRepository;
export const measurements = measurementRepository;

export const DEFAULT_PASSWORD = 'TestPassw0rd!';

export function agent() {
  return request.agent(app);
}

export async function resetDatabase() {
  await database.execute('SET FOREIGN_KEY_CHECKS = 0');
  await database.execute('TRUNCATE TABLE measurements');
  await database.execute('TRUNCATE TABLE sessions');
  await database.execute('TRUNCATE TABLE users');
  await database.execute('SET FOREIGN_KEY_CHECKS = 1');
}

export function extractCsrf(html) {
  const match = /name="_csrf" value="([^"]+)"/.exec(html || '');
  if (!match) throw new Error('CSRF token not found in page');
  return match[1];
}

export async function tokenFrom(client, path) {
  const response = await client.get(path);
  if (response.status !== 200) {
    throw new Error(`Expected 200 from ${path}, received ${response.status}`);
  }
  return extractCsrf(response.text);
}

export async function createUser({
  name = 'Test User',
  email = 'user@example.com',
  password = DEFAULT_PASSWORD,
  role = 'user',
  heightCm = 175,
  targetWeightKg = null,
  isActive = true,
} = {}) {
  const passwordHash = await hashPassword(password);
  const id = await userRepository.create({
    name,
    email,
    passwordHash,
    role,
    heightCm,
    targetWeightKg,
  });
  if (!isActive) await userRepository.setActive(id, false);
  return { id, name, email, password, role, heightCm };
}

export async function login(client, { email, password = DEFAULT_PASSWORD, path = '/login' } = {}) {
  const csrf = await tokenFrom(client, path);
  return client.post('/login').type('form').send({ _csrf: csrf, email, password });
}

export async function register(client, payload, path = '/register') {
  const csrf = await tokenFrom(client, path);
  return client
    .post('/register')
    .type('form')
    .send({ _csrf: csrf, ...payload });
}

export async function apiCsrf(client) {
  const response = await client.get('/api/v1/csrf');
  return response.body.data.csrfToken;
}

export async function createMeasurement(userId, overrides = {}) {
  const payload = {
    userId,
    weightKg: 80,
    heightCm: 175,
    bmi: 26.12,
    category: 'overweight',
    notes: null,
    measuredAt: new Date('2026-01-15T08:00:00.000Z'),
    ...overrides,
  };
  return measurementRepository.create(payload);
}
