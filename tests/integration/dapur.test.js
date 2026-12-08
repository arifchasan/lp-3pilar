import { beforeEach, describe, expect, it } from 'vitest';
import { agent, db, resetDatabase, signIn, tokenFrom } from '../setup/testHelpers.mjs';

async function dapurPost(client, body) {
  const csrf = await tokenFrom(client, '/dapur-lp201');
  return client
    .post('/dapur-lp201')
    .type('form')
    .send({ _csrf: csrf, ...body });
}

async function signInWith(client, email, password) {
  const csrf = await tokenFrom(client, '/masuk');
  await client.post('/masuk').type('form').send({ _csrf: csrf, email });
  const csrf2 = await tokenFrom(client, '/masuk/sandi');
  return client.post('/masuk/sandi').type('form').send({ _csrf: csrf2, password });
}

describe('/dapur-lp201 password reset', () => {
  beforeEach(resetDatabase);

  it('needs the PIN, resets to 12345678 and forces a new password', async () => {
    await signIn(agent(), 'lupa@example.com', 'Lupa Sandi');

    const coordinator = agent();
    const page = await coordinator.get('/dapur-lp201');
    expect(page.status).toBe(200);
    expect(page.headers['x-robots-tag']).toContain('noindex');
    expect(page.text).toContain('name="pin"');

    const wrongPin = await dapurPost(coordinator, { email: 'lupa@example.com', pin: 'salah' });
    expect(wrongPin.status).toBe(422);
    expect(wrongPin.text).toContain('PIN salah');

    const unknown = await dapurPost(coordinator, {
      email: 'tidak-ada@example.com',
      pin: 'pin-dapur-test',
    });
    expect(unknown.status).toBe(422);
    expect(unknown.text).toContain('tidak terdaftar');

    // The PIN stays unlocked for this session, so the next reset needs only the email.
    expect((await coordinator.get('/dapur-lp201')).text).not.toContain('name="pin"');
    const done = await dapurPost(coordinator, { email: 'LUPA@example.com' });
    expect(done.headers.location).toBe('/dapur-lp201');
    expect((await coordinator.get('/dapur-lp201')).text).toContain('sekarang 12345678');

    // The participant signs in with 12345678 and must choose a new password first.
    const participant = agent();
    const login = await signInWith(participant, 'lupa@example.com', '12345678');
    expect(login.headers.location).toBe('/ganti-sandi');
    expect((await participant.get('/ppg')).headers.location).toBe('/ganti-sandi');

    const csrf = await tokenFrom(participant, '/ganti-sandi');
    const same = await participant
      .post('/ganti-sandi')
      .type('form')
      .send({ _csrf: csrf, password: '12345678', password_confirm: '12345678' });
    expect(same.status).toBe(422);

    const changed = await participant
      .post('/ganti-sandi')
      .type('form')
      .send({ _csrf: csrf, password: 'sandi-baru-99', password_confirm: 'sandi-baru-99' });
    expect(changed.headers.location).toBe('/');
    expect((await participant.get('/ppg')).status).toBe(200);

    const [row] = await db.execute(
      "SELECT must_change_password FROM users WHERE email = 'lupa@example.com'",
    );
    expect(row.must_change_password).toBe(0);
    const again = await signInWith(agent(), 'lupa@example.com', 'sandi-baru-99');
    expect(again.headers.location).toBe('/');
  });
});
