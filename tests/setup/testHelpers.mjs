import request from 'supertest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const database = require('../../src/config/database.js');
const { createApp } = require('../../src/config/app.js');

export const app = createApp().app;
export const db = database;

const TABLES = [
  'participant_comments',
  'assistant_logs',
  'ls_reading_logs',
  'ls_books',
  'cs_logs',
  'enrollments',
  'ppg_updates',
  'ppgs',
  'sessions',
  'users',
];

export function agent() {
  return request.agent(app);
}

export async function resetDatabase() {
  await database.execute('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of TABLES) await database.execute(`TRUNCATE TABLE ${table}`);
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

export const TEST_PASSWORD = 'rahasia-uji-123';

/** Signs in (registering with `name` when the email is new). Returns the CSRF token. */
export async function signIn(
  client,
  email = 'peserta@example.com',
  name = 'Peserta Uji',
  sgName = 'Avengers',
  { onboard = true } = {},
) {
  const csrf = await tokenFrom(client, '/masuk');
  const first = await client.post('/masuk').type('form').send({ _csrf: csrf, email });
  if (first.headers.location === '/masuk/nama') {
    const csrf2 = await tokenFrom(client, '/masuk/nama');
    const group = await groupByName(sgName);
    await client.post('/masuk/nama').type('form').send({
      _csrf: csrf2,
      name,
      lp_id: group.lp_id,
      sg_id: group.id,
      password: TEST_PASSWORD,
      password_confirm: TEST_PASSWORD,
    });
  } else if (first.headers.location === '/masuk/sandi') {
    const csrf2 = await tokenFrom(client, '/masuk/sandi');
    await client
      .post('/masuk/sandi')
      .type('form')
      .send({ _csrf: csrf2, password: TEST_PASSWORD, password_confirm: TEST_PASSWORD });
  }
  // Most tests skip the first-time wizard; wizard.test.js covers it.
  if (onboard) {
    await database.execute(
      'UPDATE users SET onboarded_at = COALESCE(onboarded_at, UTC_TIMESTAMP()) WHERE email = ?',
      [email],
    );
    return tokenFrom(client, '/profil');
  }
  return tokenFrom(client, '/mulai');
}

export async function post(client, path, body) {
  const csrf = await tokenFrom(client, '/profil');
  return client
    .post(path)
    .type('form')
    .send({ _csrf: csrf, ...body });
}

export async function apiPost(client, path, body) {
  const csrf = await tokenFrom(client, '/profil');
  return client.post(path).set('X-CSRF-Token', csrf).send(body);
}

export async function userId(email = 'peserta@example.com') {
  const rows = await database.execute('SELECT id FROM users WHERE email = ?', [email]);
  return rows[0]?.id;
}

export async function groupByName(name) {
  const rows = await database.execute('SELECT id, lp_id FROM small_groups WHERE name = ?', [name]);
  return rows[0];
}
