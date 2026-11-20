import { beforeEach, describe, expect, it } from 'vitest';
import {
  agent,
  apiCsrf,
  createMeasurement,
  createUser,
  db,
  login,
  measurements,
  resetDatabase,
  tokenFrom,
} from '../setup/testHelpers.mjs';

let client;
let user;

beforeEach(async () => {
  await resetDatabase();
  user = await createUser({ email: 'measure@example.com', heightCm: 175 });
  client = agent();
  const response = await login(client, { email: user.email });
  expect(response.status).toBe(302);
});

describe('measurement pages', () => {
  it('requires authentication', async () => {
    const response = await agent().get('/measurements');
    expect(response.status).toBe(302);
    expect(response.headers.location).toContain('/login');
  });

  it('creates a measurement, calculates BMI and updates the profile height', async () => {
    const csrf = await tokenFrom(client, '/measurements');
    const response = await client.post('/measurements').type('form').send({
      _csrf: csrf,
      weightKg: '82.5',
      heightCm: '180',
      measuredAt: '2026-02-01T09:30',
      notes: 'Morning weigh-in',
      returnTo: '/measurements',
    });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/measurements');

    const [rows] = await db.pool.query('SELECT * FROM measurements');
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].weight_kg)).toBe(82.5);
    expect(Number(rows[0].bmi)).toBe(25.46);
    expect(rows[0].category).toBe('overweight');
    expect(rows[0].notes).toBe('Morning weigh-in');

    const [users] = await db.pool.query('SELECT height_cm FROM users WHERE id = ?', [user.id]);
    expect(Number(users[0].height_cm)).toBe(180);

    const page = await client.get('/measurements');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Morning weigh-in');
    expect(page.text).toContain('Overweight');
  });

  it('rejects out-of-range weights and future dates with field errors', async () => {
    const csrf = await tokenFrom(client, '/measurements');
    const response = await client
      .post('/measurements')
      .type('form')
      .send({ _csrf: csrf, weightKg: '5', heightCm: '175' });
    expect(response.status).toBe(422);
    expect(response.text).toContain('Weight must be between 20 and 400');

    const future = await client.post('/measurements').type('form').send({
      _csrf: csrf,
      weightKg: '75',
      measuredAt: '2999-01-01T00:00',
    });
    expect(future.status).toBe(422);
    expect(future.text).toContain('cannot be in the future');

    const [rows] = await db.pool.query('SELECT COUNT(*) AS total FROM measurements');
    expect(Number(rows[0].total)).toBe(0);
  });

  it('renders the edit form and updates a measurement', async () => {
    const id = await createMeasurement(user.id, { weightKg: 80, notes: 'Original' });

    const editPage = await client.get(`/measurements/${id}/edit`);
    expect(editPage.status).toBe(200);
    expect(editPage.text).toContain('Original');

    const csrf = await tokenFrom(client, `/measurements/${id}/edit`);
    const response = await client.post(`/measurements/${id}`).type('form').send({
      _csrf: csrf,
      weightKg: '70',
      heightCm: '175',
      measuredAt: '2026-01-15T08:00',
      notes: 'Updated',
    });

    expect(response.status).toBe(302);
    const [rows] = await db.pool.query(
      'SELECT weight_kg, bmi, notes FROM measurements WHERE id = ?',
      [id],
    );
    expect(Number(rows[0].weight_kg)).toBe(70);
    expect(Number(rows[0].bmi)).toBe(22.86);
    expect(rows[0].notes).toBe('Updated');
  });

  it('deletes a measurement', async () => {
    const id = await createMeasurement(user.id);
    const csrf = await tokenFrom(client, '/measurements');
    const response = await client
      .post(`/measurements/${id}/delete`)
      .type('form')
      .send({ _csrf: csrf });

    expect(response.status).toBe(302);
    const remaining = await measurements.countForUser(user.id);
    expect(remaining).toBe(0);
  });

  it('keeps measurements private to their owner', async () => {
    const other = await createUser({ email: 'other@example.com' });
    const otherMeasurement = await createMeasurement(other.id);

    const edit = await client.get(`/measurements/${otherMeasurement}/edit`);
    expect(edit.status).toBe(404);

    const csrf = await tokenFrom(client, '/measurements');
    const update = await client
      .post(`/measurements/${otherMeasurement}`)
      .type('form')
      .send({ _csrf: csrf, weightKg: '70', heightCm: '175' });
    expect(update.status).toBe(404);

    const [rows] = await db.pool.query('SELECT weight_kg FROM measurements WHERE id = ?', [
      otherMeasurement,
    ]);
    expect(Number(rows[0].weight_kg)).toBe(80);
  });

  it('rejects invalid measurement ids', async () => {
    const response = await client.get('/measurements/not-a-number/edit');
    expect(response.status).toBe(400);
  });

  it('exports a CSV file with UTF-8 BOM and headers', async () => {
    await createMeasurement(user.id, { notes: 'First, "quoted"' });
    const response = await client.get('/measurements/export');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain('attachment');
    expect(response.text.charCodeAt(0)).toBe(0xfeff);
    expect(response.text).toContain(
      '"Date (UTC)","Weight (kg)","Height (cm)","BMI","Category","Notes"',
    );
    expect(response.text).toContain('First, ""quoted""');
  });

  it('paginates measurements', async () => {
    for (let index = 0; index < 12; index += 1) {
      await createMeasurement(user.id, {
        measuredAt: new Date(Date.UTC(2026, 0, index + 1, 8, 0, 0)),
      });
    }

    const response = await client.get('/api/v1/measurements?page=2&per_page=10');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.meta.pagination.total).toBe(12);
    expect(response.body.meta.pagination.totalPages).toBe(2);
  });

  it('filters by date range', async () => {
    await createMeasurement(user.id, { measuredAt: new Date('2026-01-01T08:00:00Z') });
    await createMeasurement(user.id, { measuredAt: new Date('2026-03-01T08:00:00Z') });

    const response = await client.get('/api/v1/measurements?from=2026-02-01&to=2026-04-01');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });
});

describe('measurement API', () => {
  it('requires an authenticated session', async () => {
    const response = await agent().get('/api/v1/measurements');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('lists measurements for the current user only', async () => {
    const other = await createUser({ email: 'api-other@example.com' });
    await createMeasurement(other.id, { notes: 'Other user secret' });
    await createMeasurement(user.id, { notes: 'Mine' });

    const response = await client.get('/api/v1/measurements');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].notes).toBe('Mine');
  });

  it('creates a measurement with a CSRF header', async () => {
    const token = await apiCsrf(client);
    const response = await client
      .post('/api/v1/measurements')
      .set('X-CSRF-Token', token)
      .send({ weightKg: 78.4, heightCm: 175, notes: 'API entry' });

    expect(response.status).toBe(201);
    expect(response.body.data.bmi).toBe(25.6);
    expect(response.body.data.category).toBe('overweight');
    expect(response.headers.location).toMatch(/^\/api\/v1\/measurements\/\d+$/);
  });

  it('rejects API writes without a CSRF token', async () => {
    const response = await client.post('/api/v1/measurements').send({ weightKg: 78.4 });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects non-JSON payloads', async () => {
    const token = await apiCsrf(client);
    const response = await client
      .post('/api/v1/measurements')
      .set('X-CSRF-Token', token)
      .type('form')
      .send('weightKg=78');
    expect(response.status).toBe(415);
  });

  it('returns validation details as JSON', async () => {
    const token = await apiCsrf(client);
    const response = await client
      .post('/api/v1/measurements')
      .set('X-CSRF-Token', token)
      .send({ weightKg: 5 });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.weightKg).toBeTruthy();
  });

  it('partially updates a measurement', async () => {
    const id = await createMeasurement(user.id, { weightKg: 80 });
    const token = await apiCsrf(client);
    const response = await client
      .patch(`/api/v1/measurements/${id}`)
      .set('X-CSRF-Token', token)
      .send({ weightKg: 77.5 });

    expect(response.status).toBe(200);
    expect(response.body.data.weightKg).toBe(77.5);
    expect(response.body.data.bmi).toBe(25.31);
  });

  it('returns a summary for charting', async () => {
    await createMeasurement(user.id, { weightKg: 82, bmi: 26.78 });
    await createMeasurement(user.id, { weightKg: 80, bmi: 26.12 });

    const response = await client.get('/api/v1/measurements/summary');
    expect(response.status).toBe(200);
    expect(response.body.data.series).toHaveLength(2);
    expect(response.body.data.totalMeasurements).toBe(2);
    expect(response.body.data.averageBmi).toBeCloseTo(26.45, 2);
  });

  it('deletes a measurement through the API', async () => {
    const id = await createMeasurement(user.id);
    const token = await apiCsrf(client);
    const response = await client.delete(`/api/v1/measurements/${id}`).set('X-CSRF-Token', token);
    expect(response.status).toBe(204);
    expect(await measurements.countForUser(user.id)).toBe(0);
  });

  it('rejects cross-origin calls', async () => {
    const response = await client.get('/api/v1/measurements').set('Origin', 'https://evil.example');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CORS_ORIGIN');
  });

  it('hides other users measurements', async () => {
    const other = await createUser({ email: 'hidden@example.com' });
    const id = await createMeasurement(other.id);
    const response = await client.get(`/api/v1/measurements/${id}`);
    expect(response.status).toBe(404);
  });
});
