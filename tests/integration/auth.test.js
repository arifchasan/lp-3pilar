import { beforeEach, describe, expect, it } from 'vitest';
import { agent, db, groupByName, resetDatabase, tokenFrom } from '../setup/testHelpers.mjs';

describe('email-only sign in', () => {
  beforeEach(resetDatabase);

  it('asks new participants for a name, then signs them in', async () => {
    const client = agent();
    const csrf = await tokenFrom(client, '/masuk');
    const step1 = await client
      .post('/masuk')
      .type('form')
      .send({ _csrf: csrf, email: '  Baru@Example.com ' });
    expect(step1.headers.location).toBe('/masuk/nama');

    const namePage = await client.get('/masuk/nama');
    expect(namePage.text).toContain('baru@example.com');

    expect(namePage.text).toContain('Amore Armor');

    const csrf2 = await tokenFrom(client, '/masuk/nama');
    const missing = await client
      .post('/masuk/nama')
      .type('form')
      .send({ _csrf: csrf2, name: 'Budi Santoso' });
    expect(missing.status).toBe(422);
    expect(missing.text).toContain('Pilih LP');

    const garuda = await groupByName('Garuda');
    const step2 = await client
      .post('/masuk/nama')
      .type('form')
      .send({ _csrf: csrf2, name: 'Budi Santoso', lp_id: garuda.lp_id, sg_id: garuda.id });
    expect(step2.headers.location).toBe('/mulai');
    expect((await client.get('/')).headers.location).toBe('/mulai');
  });

  it('signs existing participants straight in and shows their data', async () => {
    const first = agent();
    let csrf = await tokenFrom(first, '/masuk');
    await first.post('/masuk').type('form').send({ _csrf: csrf, email: 'ada@example.com' });
    csrf = await tokenFrom(first, '/masuk/nama');
    const wolf = await groupByName('Wolf');
    await first
      .post('/masuk/nama')
      .type('form')
      .send({ _csrf: csrf, name: 'Ada Lovelace', lp_id: wolf.lp_id, sg_id: wolf.id });

    const second = agent();
    csrf = await tokenFrom(second, '/masuk');
    const response = await second
      .post('/masuk')
      .type('form')
      .send({ _csrf: csrf, email: 'ADA@example.com' });
    expect(response.headers.location).toBe('/');
    expect((await second.get('/mulai')).text).toContain('PPG 1');
  });

  it('forces existing participants without LP/SG to choose one', async () => {
    await db.execute(
      "INSERT INTO users (email, name, onboarded_at) VALUES ('lama@example.com', 'Peserta Lama', NOW())",
    );
    const client = agent();
    let csrf = await tokenFrom(client, '/masuk');
    await client.post('/masuk').type('form').send({ _csrf: csrf, email: 'lama@example.com' });
    expect((await client.get('/')).headers.location).toBe('/lengkapi');
    expect((await client.get('/ppg')).headers.location).toBe('/lengkapi');

    csrf = await tokenFrom(client, '/lengkapi');
    const wolf = await groupByName('Wolf');
    const garuda = await groupByName('Garuda');
    // SG must belong to the chosen LP.
    const bad = await client
      .post('/lengkapi')
      .type('form')
      .send({ _csrf: csrf, lp_id: 999, sg_id: wolf.id });
    expect(bad.status).toBe(422);
    await client
      .post('/lengkapi')
      .type('form')
      .send({ _csrf: csrf, lp_id: garuda.lp_id, sg_id: garuda.id });
    const home = await client.get('/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('SG Garuda');
  });

  it('rejects invalid emails', async () => {
    const client = agent();
    const csrf = await tokenFrom(client, '/masuk');
    const response = await client.post('/masuk').type('form').send({ _csrf: csrf, email: 'nope' });
    expect(response.status).toBe(422);
    expect(response.text).toContain('email yang valid');
  });

  it('requires a CSRF token', async () => {
    const response = await agent().post('/masuk').type('form').send({ email: 'x@example.com' });
    expect(response.status).toBe(403);
  });

  it('does not show the name step without an email', async () => {
    const response = await agent().get('/masuk/nama');
    expect(response.headers.location).toBe('/masuk');
  });
});
