import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../setup/testHelpers.mjs';

describe('health endpoints', () => {
  it('exposes a liveness probe', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.headers['cache-control']).toContain('no-store');
  });

  it('exposes a readiness probe backed by MySQL and migrations', async () => {
    const response = await request(app).get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body.checks.database).toBe('up');
    expect(response.body.checks.migrationsApplied).toBeGreaterThanOrEqual(7);
  });

  it('returns a JSON 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/v1/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('redirects anonymous visitors to the email page', async () => {
    const response = await request(app).get('/');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/masuk');
  });
});
