import { beforeEach, describe, expect, it } from 'vitest';
import { agent, db, resetDatabase, signIn, tokenFrom } from '../setup/testHelpers.mjs';

async function step(client, body) {
  const csrf = await tokenFrom(client, '/mulai');
  return client
    .post('/mulai')
    .type('form')
    .send({ _csrf: csrf, ...body });
}

describe('wizard pertama kali', () => {
  beforeEach(resetDatabase);

  it('requires PPG 1-3, enroll target and LS target before the app opens', async () => {
    const client = agent();
    await signIn(client, 'baru@example.com', 'Baru', 'Wolf', { onboard: false });

    for (const path of ['/', '/ppg', '/peringkat', '/cs']) {
      expect((await client.get(path)).headers.location, path).toBe('/mulai');
    }

    expect((await client.get('/mulai')).text).toContain('PPG 1');
    await step(client, {
      step: 'ppg1',
      title: 'Turun berat badan',
      metric_type: 'decrease',
      unit: 'kg',
      start_value: '78',
      target_value: '68',
    });
    expect((await client.get('/mulai')).text).toContain('PPG 2');

    // Invalid input keeps you on the same step with a message.
    const bad = await step(client, { step: 'ppg2', title: 'X', metric_type: 'percent' });
    expect(bad.headers.location).toBe('/mulai');
    expect((await client.get('/mulai')).text).toContain('PPG 2');

    await step(client, {
      step: 'ppg2',
      title: 'Menulis buku',
      metric_type: 'increase',
      start_value: '0',
      target_value: '18',
      unit: 'bab',
    });
    await step(client, { step: 'ppg3', title: 'Proyek kantor', metric_type: 'percent' });
    expect((await client.get('/mulai')).text).toContain('Target Enroll');

    await step(client, { step: 'enroll', enroll_target: '2' });
    expect((await client.get('/mulai')).text).toContain('Target jumlah buku');

    const done = await step(client, {
      step: 'ls',
      ls_target_books: '4',
      title: 'Buku Pertama',
      total_pages: '200',
    });
    expect(done.headers.location).toBe('/');

    const [user] = await db.execute('SELECT * FROM users WHERE email = ?', ['baru@example.com']);
    expect(user.enroll_target).toBe(2);
    expect(user.ls_target_books).toBe(4);
    expect(user.onboarded_at).not.toBeNull();
    expect((await db.execute('SELECT id FROM ppgs')).length).toBe(3);
    expect((await db.execute('SELECT id FROM ls_books')).length).toBe(1);

    const home = await client.get('/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('0/4 buku');
    expect((await client.get('/mulai')).headers.location).toBe('/');
  });

  it('uses the targets for enrollment and LS progress', async () => {
    const client = agent();
    await signIn(client);
    const csrf = await tokenFrom(client, '/enrollment');
    await client.post('/enrollment/target').type('form').send({ _csrf: csrf, enroll_target: '2' });
    await client.post('/enrollment').type('form').send({ _csrf: csrf, title: 'Budi' });
    const [e] = await db.execute('SELECT id FROM enrollments');
    await client
      .post(`/enrollment/${e.id}/step`)
      .type('form')
      .send({ _csrf: csrf, step: 'office', done: '1' });
    // Office OK asks for the Basic.
    let page = await client.get('/enrollment');
    expect(page.text).toContain('Ikut Basic yang mana?');
    const [desember] = await db.execute("SELECT id FROM basics WHERE name = 'Desember'");
    await client
      .post(`/enrollment/${e.id}/basic`)
      .type('form')
      .send({ _csrf: csrf, basic_id: desember.id });
    const [withBasic] = await db.execute('SELECT basic_id FROM enrollments WHERE id = ?', [e.id]);
    expect(withBasic.basic_id).toBe(desember.id);

    // 1 of 2 people fully enrolled => 50%.
    page = await client.get('/enrollment');
    expect(page.text).toContain('Basic Desember');
    expect(page.text).toContain('1<small> / 2 orang lunas');
    expect(page.text).toContain('aria-label="Enrollment 50%"');

    // A Basic whose month has not arrived yet does not count.
    const [{ starts_on: realStart }] = await db.execute(
      "SELECT DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on FROM basics WHERE id = ?",
      [desember.id],
    );
    await db.execute("UPDATE basics SET starts_on = '2099-12-01' WHERE id = ?", [desember.id]);
    try {
      page = await client.get('/enrollment');
      expect(page.text).toContain('dihitung mulai Desember 2099');
      expect(page.text).toContain('aria-label="Enrollment 0%"');
    } finally {
      await db.execute('UPDATE basics SET starts_on = ? WHERE id = ?', [realStart, desember.id]);
    }

    await client.post('/ls/target').type('form').send({ _csrf: csrf, ls_target_books: '2' });
    await client
      .post('/ls')
      .type('form')
      .send({ _csrf: csrf, title: 'Buku A', total_pages: '100' });
    const [book] = await db.execute('SELECT id FROM ls_books');
    await client
      .post(`/ls/${book.id}/progress`)
      .type('form')
      .send({ _csrf: csrf, pages: '100', mode: 'set' });
    await client
      .post('/ls')
      .type('form')
      .send({ _csrf: csrf, title: 'Buku B', total_pages: '100' });
    const [, second] = await db.execute('SELECT id FROM ls_books ORDER BY id');
    await client
      .post(`/ls/${second.id}/progress`)
      .type('form')
      .send({ _csrf: csrf, pages: '50', mode: 'set' });
    // (1 finished + 0.5) / 2 books => 75%.
    expect((await client.get('/ls')).text).toContain('aria-label="Leadership Study 75%"');
  });
});
