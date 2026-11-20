import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  agent,
  app,
  createUser,
  DEFAULT_PASSWORD,
  login,
  register,
  resetDatabase,
  tokenFrom,
} from '../setup/testHelpers.mjs';

beforeEach(async () => {
  await resetDatabase();
});

describe('HTTP security headers', () => {
  it('sets a strict content security policy and hardening headers', async () => {
    const response = await request(app).get('/login');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('sets no-store caching on authenticated API responses', async () => {
    const user = await createUser({ email: 'cache@example.com' });
    const client = agent();
    await login(client, { email: user.email });

    const response = await client.get('/api/v1/measurements');
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.headers.vary).toContain('Origin');
  });
});

describe('CSRF protection', () => {
  it('rejects POSTs with an invalid token', async () => {
    const user = await createUser({ email: 'csrf2@example.com' });
    const client = agent();
    const csrf = await tokenFrom(client, '/login');

    const response = await client
      .post('/login')
      .type('form')
      .send({ _csrf: `${csrf}tampered`, email: user.email, password: user.password });

    expect(response.status).toBe(403);
    expect(response.text).toContain('session token is invalid');
  });

  it('accepts POSTs with the session token', async () => {
    const user = await createUser({ email: 'csrf3@example.com' });
    const client = agent();
    const response = await login(client, { email: user.email });
    expect(response.status).toBe(302);
  });
});

describe('output encoding', () => {
  it('escapes user-controlled HTML in rendered pages', async () => {
    const client = agent();
    await register(client, {
      name: '<script>alert(1)</script>',
      email: 'xss@example.com',
      password: 'XssPassword1',
      confirmPassword: 'XssPassword1',
    });

    const dashboard = await client.get('/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.text).not.toContain('<script>alert(1)</script>');
    expect(dashboard.text).toContain('&lt;script&gt;');
  });
});

describe('SQL injection resistance', () => {
  it('treats search input as data, not SQL', async () => {
    const admin = await createUser({ email: 'sql-admin@example.com', role: 'admin' });
    const victim = await createUser({ name: 'Victim User', email: 'victim@example.com' });
    const client = agent();
    await login(client, { email: admin.email });

    const response = await client.get(`/admin/users?search=${encodeURIComponent("' OR 1=1 -- ")}`);
    expect(response.status).toBe(200);
    expect(response.text).not.toContain(victim.email);
    expect(response.text).toContain('No accounts match');
  });
});

describe('session handling', () => {
  it('rotates the session identifier on login', async () => {
    const user = await createUser({ email: 'rotate@example.com' });
    const client = agent();

    const before = await client.get('/login');
    const beforeCookie = (before.headers['set-cookie'] || []).join(';');
    const csrf = await tokenFrom(client, '/login');
    const response = await client
      .post('/login')
      .type('form')
      .send({ _csrf: csrf, email: user.email, password: DEFAULT_PASSWORD });

    const afterCookie = (response.headers['set-cookie'] || []).join(';');
    const extractSid = (cookie) => /bni\.test\.sid=s%3A([^.;]+)/.exec(cookie)?.[1];
    expect(extractSid(beforeCookie)).toBeTruthy();
    expect(extractSid(afterCookie)).toBeTruthy();
    expect(extractSid(afterCookie)).not.toBe(extractSid(beforeCookie));
  });
});
