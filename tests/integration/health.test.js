import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../setup/testHelpers.mjs';

describe('health endpoints', () => {
  it('exposes a liveness probe', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.version).toBeTruthy();
    expect(response.body.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(response.headers['cache-control']).toContain('no-store');
  });

  it('exposes a readiness probe backed by MySQL and migrations', async () => {
    const response = await request(app).get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ready');
    expect(response.body.checks.database).toBe('up');
    expect(response.body.checks.migrationsApplied).toBeGreaterThanOrEqual(3);
  });

  it('returns a JSON 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/v1/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.requestId).toBeTruthy();
  });

  it('returns an HTML 404 page for unknown pages', async () => {
    const response = await request(app).get('/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('could not be found');
  });
});
