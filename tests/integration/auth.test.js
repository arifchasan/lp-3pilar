import { beforeEach, describe, expect, it } from 'vitest';
import {
  agent,
  createUser,
  db,
  DEFAULT_PASSWORD,
  login,
  register,
  resetDatabase,
  tokenFrom,
} from '../setup/testHelpers.mjs';

beforeEach(async () => {
  await resetDatabase();
});

describe('registration', () => {
  it('creates an account, signs the user in and stores normalised data', async () => {
    const client = agent();
    const response = await register(client, {
      name: 'Amara Okafor',
      email: 'Amara@Example.COM',
      password: 'RegisterPass1',
      confirmPassword: 'RegisterPass1',
      heightCm: '180',
    });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');

    const [rows] = await db.pool.query('SELECT name, email, height_cm, role FROM users');
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe('amara@example.com');
    expect(Number(rows[0].height_cm)).toBe(180);
    expect(rows[0].role).toBe('user');

    const dashboard = await client.get('/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.text).toContain('Amara');
  });

  it('rejects weak passwords without creating an account', async () => {
    const client = agent();
    const response = await register(client, {
      name: 'Weak Password',
      email: 'weak@example.com',
      password: 'short',
      confirmPassword: 'short',
    });

    expect(response.status).toBe(422);
    expect(response.text).toContain('Password must be at least 10 characters');
    const [rows] = await db.pool.query('SELECT COUNT(*) AS total FROM users');
    expect(Number(rows[0].total)).toBe(0);
  });

  it('rejects mismatched password confirmation', async () => {
    const client = agent();
    const response = await register(client, {
      name: 'Mismatch User',
      email: 'mismatch@example.com',
      password: 'RegisterPass1',
      confirmPassword: 'RegisterPass2',
    });

    expect(response.status).toBe(422);
    expect(response.text).toContain('Passwords do not match');
  });

  it('rejects duplicate email addresses', async () => {
    await createUser({ email: 'duplicate@example.com' });
    const client = agent();
    const response = await register(client, {
      name: 'Duplicate User',
      email: 'duplicate@example.com',
      password: 'RegisterPass1',
      confirmPassword: 'RegisterPass1',
    });

    expect(response.status).toBe(409);
    expect(response.text).toContain('already exists');
  });
});

describe('login and session handling', () => {
  it('rejects invalid credentials with a generic message', async () => {
    await createUser({ email: 'valid@example.com' });
    const client = agent();
    const response = await login(client, {
      email: 'valid@example.com',
      password: 'WrongPassw0rd!',
    });

    expect(response.status).toBe(401);
    expect(response.text).toContain('Invalid email or password');
    expect(response.text).not.toContain('TestPassw0rd!');
  });

  it('signs in with valid credentials and sets a hardened cookie', async () => {
    const user = await createUser({ email: 'valid@example.com' });
    const client = agent();
    const response = await login(client, { email: user.email, password: user.password });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');

    const cookie = (response.headers['set-cookie'] || []).join(';');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure'); // HTTP development/test environment

    const dashboard = await client.get('/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.text).toContain(user.name);
  });

  it('blocks deactivated accounts', async () => {
    await createUser({ email: 'inactive@example.com', isActive: false });
    const client = agent();
    const response = await login(client, { email: 'inactive@example.com' });

    expect(response.status).toBe(403);
    expect(response.text).toContain('deactivated');
  });

  it('rejects a login POST without a CSRF token', async () => {
    await createUser({ email: 'csrf@example.com' });
    const response = await agent()
      .post('/login')
      .type('form')
      .send({ email: 'csrf@example.com', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(403);
    expect(response.text).toContain('session token is invalid');
  });

  it('destroys the session on sign out', async () => {
    const user = await createUser({ email: 'logout@example.com' });
    const client = agent();
    await login(client, { email: user.email });

    const csrf = await tokenFrom(client, '/dashboard');
    const logout = await client.post('/logout').type('form').send({ _csrf: csrf });
    expect(logout.status).toBe(302);
    expect(logout.headers.location).toBe('/login');

    const dashboard = await client.get('/dashboard');
    expect(dashboard.status).toBe(302);
    expect(dashboard.headers.location).toContain('/login');
  });

  it('protects pages with a redirect that preserves the destination', async () => {
    const response = await agent().get('/measurements');
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login?next=%2Fmeasurements');
  });

  it('does not follow unsafe redirect targets after login', async () => {
    const user = await createUser({ email: 'redirect@example.com' });
    const client = agent();
    const csrf = await tokenFrom(client, '/login');
    const response = await client.post('/login').type('form').send({
      _csrf: csrf,
      email: user.email,
      password: user.password,
      next: 'https://evil.example/phish',
    });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/dashboard');
  });
});

describe('password change', () => {
  it('validates the current password and then invalidates existing sessions', async () => {
    const user = await createUser({ email: 'change@example.com' });
    const client = agent();
    await login(client, { email: user.email });

    let csrf = await tokenFrom(client, '/profile');
    const wrong = await client.post('/profile/password').type('form').send({
      _csrf: csrf,
      currentPassword: 'WrongPassw0rd!',
      newPassword: 'BrandNewPass1',
      confirmPassword: 'BrandNewPass1',
    });
    expect(wrong.status).toBe(422);
    expect(wrong.text).toContain('Current password is incorrect');

    csrf = await tokenFrom(client, '/profile');
    const success = await client.post('/profile/password').type('form').send({
      _csrf: csrf,
      currentPassword: user.password,
      newPassword: 'BrandNewPass1',
      confirmPassword: 'BrandNewPass1',
    });
    expect(success.status).toBe(302);
    expect(success.headers.location).toBe('/login?changed=1');

    const dashboard = await client.get('/dashboard');
    expect(dashboard.status).toBe(302);

    const oldLogin = await login(agent(), { email: user.email });
    expect(oldLogin.status).toBe(401);

    const newLogin = await login(agent(), { email: user.email, password: 'BrandNewPass1' });
    expect(newLogin.status).toBe(302);
    expect(newLogin.headers.location).toBe('/dashboard');
  });
});
