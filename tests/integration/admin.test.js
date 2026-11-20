import { beforeEach, describe, expect, it } from 'vitest';
import {
  agent,
  createMeasurement,
  createUser,
  db,
  login,
  resetDatabase,
  tokenFrom,
  users,
} from '../setup/testHelpers.mjs';

let adminClient;
let admin;

beforeEach(async () => {
  await resetDatabase();
  admin = await createUser({
    name: 'Admin Person',
    email: 'admin@example.com',
    role: 'admin',
  });
  adminClient = agent();
  const response = await login(adminClient, { email: admin.email });
  expect(response.status).toBe(302);
});

describe('admin authorisation', () => {
  it('blocks standard users', async () => {
    const member = await createUser({ email: 'member@example.com' });
    const client = agent();
    await login(client, { email: member.email });

    const overview = await client.get('/admin');
    expect(overview.status).toBe(403);

    const usersPage = await client.get('/admin/users');
    expect(usersPage.status).toBe(403);
  });

  it('redirects anonymous visitors to sign in', async () => {
    const response = await agent().get('/admin');
    expect(response.status).toBe(302);
    expect(response.headers.location).toContain('/login');
  });

  it('shows platform metrics to administrators', async () => {
    const member = await createUser({ email: 'metrics@example.com' });
    await createMeasurement(member.id);

    const response = await adminClient.get('/admin');
    expect(response.status).toBe(200);
    expect(response.text).toContain('Platform overview');
    expect(response.text).toContain('Measurements stored');

    const ready = await adminClient.get('/admin/users');
    expect(ready.status).toBe(200);
    expect(ready.text).toContain('metrics@example.com');
  });
});

describe('admin user management', () => {
  it('promotes a user to administrator', async () => {
    const member = await createUser({ email: 'promote@example.com' });
    const csrf = await tokenFrom(adminClient, '/admin/users');

    const response = await adminClient
      .post(`/admin/users/${member.id}/role`)
      .type('form')
      .send({ _csrf: csrf, role: 'admin', redirectTo: '/admin/users' });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/admin/users');
    const row = await users.findById(member.id);
    expect(row.role).toBe('admin');
  });

  it('deactivates an account and blocks subsequent sign-in', async () => {
    const member = await createUser({ email: 'deactivate@example.com' });
    const csrf = await tokenFrom(adminClient, '/admin/users');

    const response = await adminClient
      .post(`/admin/users/${member.id}/status`)
      .type('form')
      .send({ _csrf: csrf, status: 'inactive', redirectTo: '/admin/users' });
    expect(response.status).toBe(302);

    const row = await users.findById(member.id);
    expect(Boolean(row.is_active)).toBe(false);

    const memberLogin = await login(agent(), { email: member.email });
    expect(memberLogin.status).toBe(403);
  });

  it('prevents administrators from changing their own role', async () => {
    const csrf = await tokenFrom(adminClient, '/admin/users');
    const response = await adminClient
      .post(`/admin/users/${admin.id}/role`)
      .type('form')
      .send({ _csrf: csrf, role: 'user', redirectTo: '/admin/users' });

    expect(response.status).toBe(302);
    const row = await users.findById(admin.id);
    expect(row.role).toBe('admin');
  });

  it('rejects invalid role values without changing data', async () => {
    const member = await createUser({ email: 'invalid-role@example.com' });
    const csrf = await tokenFrom(adminClient, '/admin/users');
    const response = await adminClient
      .post(`/admin/users/${member.id}/role`)
      .type('form')
      .send({ _csrf: csrf, role: 'superuser' });

    expect(response.status).toBe(302);
    const row = await users.findById(member.id);
    expect(row.role).toBe('user');
  });

  it('searches accounts by name or email', async () => {
    await createUser({ name: 'Zainab Bello', email: 'zainab@example.com' });
    await createUser({ name: 'Kwame Mensah', email: 'kwame@example.com' });

    const response = await adminClient.get('/admin/users?search=zainab');
    expect(response.status).toBe(200);
    expect(response.text).toContain('zainab@example.com');
    expect(response.text).not.toContain('kwame@example.com');
  });

  it('stores and retrieves users with a single active admin', async () => {
    const [rows] = await db.pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
    expect(Number(rows[0].total)).toBe(1);
  });
});
