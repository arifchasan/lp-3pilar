import { beforeEach, describe, expect, it } from 'vitest';
import {
  TEST_PASSWORD,
  agent,
  db,
  groupByName,
  post,
  resetDatabase,
  signIn,
  tokenFrom,
} from '../setup/testHelpers.mjs';

async function startWithEmail(client, email) {
  const csrf = await tokenFrom(client, '/masuk');
  return client.post('/masuk').type('form').send({ _csrf: csrf, email });
}

async function submitPassword(client, body) {
  const csrf = await tokenFrom(client, '/masuk/sandi');
  return client
    .post('/masuk/sandi')
    .type('form')
    .send({ _csrf: csrf, ...body });
}

describe('sign in with email + password', () => {
  beforeEach(resetDatabase);

  it('asks new participants for a name, group and password, then signs them in', async () => {
    const client = agent();
    const step1 = await startWithEmail(client, '  Baru@Example.com ');
    expect(step1.headers.location).toBe('/masuk/nama');

    const namePage = await client.get('/masuk/nama');
    expect(namePage.text).toContain('baru@example.com');
    expect(namePage.text).toContain('Amore Armor');
    expect(namePage.text).toContain('name="password"');

    const csrf = await tokenFrom(client, '/masuk/nama');
    const garuda = await groupByName('Garuda');
    const base = { _csrf: csrf, name: 'Budi Santoso', lp_id: garuda.lp_id, sg_id: garuda.id };

    const noGroup = await client
      .post('/masuk/nama')
      .type('form')
      .send({ _csrf: csrf, name: 'Budi Santoso' });
    expect(noGroup.status).toBe(422);
    expect(noGroup.text).toContain('Pilih LP');

    const short = await client
      .post('/masuk/nama')
      .type('form')
      .send({ ...base, password: 'pendek', password_confirm: 'pendek' });
    expect(short.status).toBe(422);
    expect(short.text).toContain('minimal 8');
    expect(short.text).not.toContain('pendek"');

    const mismatch = await client
      .post('/masuk/nama')
      .type('form')
      .send({ ...base, password: TEST_PASSWORD, password_confirm: 'lain-lagi-123' });
    expect(mismatch.status).toBe(422);
    expect(mismatch.text).toContain('tidak sama');

    const step2 = await client
      .post('/masuk/nama')
      .type('form')
      .send({ ...base, password: TEST_PASSWORD, password_confirm: TEST_PASSWORD });
    expect(step2.headers.location).toBe('/mulai');
    expect((await client.get('/')).headers.location).toBe('/mulai');

    const [row] = await db.execute('SELECT password_hash FROM users WHERE email = ?', [
      'baru@example.com',
    ]);
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain(TEST_PASSWORD);
  });

  it('requires the right password for existing participants', async () => {
    await signIn(agent(), 'ada@example.com', 'Ada Lovelace', 'Wolf');

    const client = agent();
    const step1 = await startWithEmail(client, 'ADA@example.com');
    expect(step1.headers.location).toBe('/masuk/sandi');
    expect((await client.get('/masuk/sandi')).text).toContain('Halo lagi, Ada');

    const wrong = await submitPassword(client, { password: 'salah-sekali' });
    expect(wrong.status).toBe(422);
    expect(wrong.text).toContain('Password salah');
    expect((await client.get('/')).headers.location).toBe('/masuk');

    const right = await submitPassword(client, { password: TEST_PASSWORD });
    expect(right.headers.location).toBe('/');
    expect((await client.get('/')).status).toBe(200);
  });

  it('lets participants from before passwords create one, then requires it', async () => {
    const wolf = await groupByName('Wolf');
    await db.execute(
      "INSERT INTO users (email, name, lp_id, sg_id, onboarded_at) VALUES ('lama@example.com', 'Peserta Lama', ?, ?, NOW())",
      [wolf.lp_id, wolf.id],
    );
    const client = agent();
    await startWithEmail(client, 'lama@example.com');
    expect((await client.get('/masuk/sandi')).text).toContain('Buat password');

    const mismatch = await submitPassword(client, {
      password: TEST_PASSWORD,
      password_confirm: 'beda-sendiri-1',
    });
    expect(mismatch.status).toBe(422);

    const created = await submitPassword(client, {
      password: TEST_PASSWORD,
      password_confirm: TEST_PASSWORD,
    });
    expect(created.headers.location).toBe('/');

    const other = agent();
    await startWithEmail(other, 'lama@example.com');
    expect((await submitPassword(other, { password: 'tebak-tebakan-1' })).status).toBe(422);
  });

  it('changes the password from the profile page', async () => {
    const client = agent();
    await signIn(client);
    const wrong = await post(client, '/profil/sandi', {
      current_password: 'bukan-ini-123',
      password: 'baru-sekali-123',
      password_confirm: 'baru-sekali-123',
    });
    expect(wrong.headers.location).toBe('/profil');
    expect((await client.get('/profil')).text).toContain('Password lama salah');

    await post(client, '/profil/sandi', {
      current_password: TEST_PASSWORD,
      password: 'baru-sekali-123',
      password_confirm: 'baru-sekali-123',
    });

    const other = agent();
    await startWithEmail(other, 'peserta@example.com');
    expect((await submitPassword(other, { password: TEST_PASSWORD })).status).toBe(422);
    expect((await submitPassword(other, { password: 'baru-sekali-123' })).headers.location).toBe(
      '/',
    );
  });

  it('forces existing participants without LP/SG to choose one', async () => {
    await db.execute(
      "INSERT INTO users (email, name, onboarded_at) VALUES ('lama@example.com', 'Peserta Lama', NOW())",
    );
    const client = agent();
    await startWithEmail(client, 'lama@example.com');
    await submitPassword(client, { password: TEST_PASSWORD, password_confirm: TEST_PASSWORD });
    expect((await client.get('/')).headers.location).toBe('/lengkapi');
    expect((await client.get('/ppg')).headers.location).toBe('/lengkapi');

    const csrf = await tokenFrom(client, '/lengkapi');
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

  it('signs out cleanly when the account was deleted', async () => {
    const client = agent();
    await signIn(client, 'hilang@example.com', 'Akan Hilang');
    await db.execute("DELETE FROM users WHERE email = 'hilang@example.com'");
    expect((await client.get('/')).headers.location).toBe('/masuk');
    // The very next form still works (its CSRF token stays valid).
    const step = await startWithEmail(client, 'baru.lagi@example.com');
    expect(step.headers.location).toBe('/masuk/nama');
  });

  it("lists only the chosen LP's small groups", async () => {
    await db.execute("INSERT INTO lps (code) VALUES ('999')");
    const [lp] = await db.execute("SELECT id FROM lps WHERE code = '999'");
    await db.execute("INSERT INTO small_groups (lp_id, name) VALUES (?, 'Elang')", [lp.id]);
    try {
      const client = agent();
      await startWithEmail(client, 'pilih@example.com');
      const page = (await client.get('/masuk/nama')).text;
      // Two LPs: nothing chosen yet, so the SG list waits for an LP.
      expect(page).toContain('Pilih LP dulu');
      const sgSelect = page.slice(
        page.indexOf('data-sg-select'),
        page.indexOf('</select>', page.indexOf('data-sg-select')),
      );
      expect(sgSelect).not.toContain('Elang');
      expect(sgSelect).not.toContain('Garuda');
      expect(page).toContain('Elang'); // in the data the browser uses to fill the list

      // After a failed submit the chosen LP's groups are rendered.
      const csrf = await tokenFrom(client, '/masuk/nama');
      const retry = await client
        .post('/masuk/nama')
        .type('form')
        .send({ _csrf: csrf, name: 'Pilih', lp_id: lp.id });
      const retrySelect = retry.text.slice(retry.text.indexOf('data-sg-select'));
      expect(retrySelect.slice(0, retrySelect.indexOf('</select>'))).toContain('Elang');
      expect(retrySelect.slice(0, retrySelect.indexOf('</select>'))).not.toContain('Garuda');
    } finally {
      await db.execute('DELETE FROM small_groups WHERE lp_id = ?', [lp.id]);
      await db.execute('DELETE FROM lps WHERE id = ?', [lp.id]);
    }
  });

  it('rejects invalid emails', async () => {
    const response = await startWithEmail(agent(), 'nope');
    expect(response.status).toBe(422);
    expect(response.text).toContain('email yang valid');
  });

  it('requires a CSRF token', async () => {
    const response = await agent().post('/masuk').type('form').send({ email: 'x@example.com' });
    expect(response.status).toBe(403);
  });

  it('does not show the name or password step without an email', async () => {
    expect((await agent().get('/masuk/nama')).headers.location).toBe('/masuk');
    expect((await agent().get('/masuk/sandi')).headers.location).toBe('/masuk');
  });
});
