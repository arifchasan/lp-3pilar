import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  agent,
  app,
  db,
  groupByName,
  post,
  resetDatabase,
  signIn,
  userId,
} from '../setup/testHelpers.mjs';

const URL = '/100-hour-game';

async function resetGame() {
  await db.execute('DELETE FROM game_sg_checks');
  await db.execute('DELETE FROM game_items');
  // Back to the seeded LP 201 targets (SG id 1-4).
  await db.execute('DELETE FROM game_sg_targets');
  await db.execute(
    `INSERT INTO game_sg_targets (sg_id, action_steps, ips, enrollments, buddy_photos, sg_photos, jingles)
     VALUES (1, 70, 8, 2, 3, 1, 1), (2, 117, 7, 2, 3, 1, 1), (3, 67, 7, 2, 3, 1, 1), (4, 102, 8, 2, 4, 1, 1)`,
  );
}

describe('100 Hours Game', () => {
  beforeEach(async () => {
    await resetGame();
    await resetDatabase();
  });

  it('shows the seeded SG targets and counts only ticked items', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');

    const page = await ana.get(URL);
    expect(page.status).toBe(200);
    expect(page.text).toContain('100 Hours Game');
    // SG id 1 starts at 70 action steps, 8 IPS.
    expect(page.text).toContain('<strong>0</strong>/70');
    expect(page.text).toContain('<strong>0</strong>/8');

    await post(ana, `${URL}/isi`, { kind: 'action', title: 'Jalan kaki 30 menit' });
    await post(ana, `${URL}/isi`, { kind: 'action', title: 'Telepon istri' });
    await post(ana, `${URL}/isi`, { kind: 'ips', title: 'Bantu pak satpam' });
    const items = await db.execute('SELECT id, kind FROM game_items ORDER BY id');
    expect(items).toHaveLength(3);

    let after = await ana.get(URL);
    expect(after.text).toContain('Jalan kaki 30 menit');
    expect(after.text).toContain('Punyamu <strong>0</strong>/2 selesai');

    await post(ana, `${URL}/isi/${items[0].id}/selesai`, { done: '1' });
    after = await ana.get(URL);
    expect(after.text).toContain('Punyamu <strong>1</strong>/2 selesai');
    expect(after.text).toContain('* Action Steps: 1/70');
    expect(after.text).toContain('* IPS: 0/8');

    // Untick.
    await post(ana, `${URL}/isi/${items[0].id}/selesai`, { done: '0' });
    after = await ana.get(URL);
    expect(after.text).toContain('* Action Steps: 0/70');
  });

  it('lets any member change the SG targets and share photo/jingle checks', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Avengers');

    await post(ana, `${URL}/target`, {
      action_steps: '80',
      ips: '9',
      enrollments: '3',
      buddy_photos: '2',
      sg_photos: '1',
      jingles: '1',
    });
    const group = await groupByName('Avengers');
    const [target] = await db.execute('SELECT * FROM game_sg_targets WHERE sg_id = ?', [group.id]);
    expect(target.action_steps).toBe(80);
    expect(target.buddy_photos).toBe(2);

    await post(budi, `${URL}/ceklis`, { kind: 'buddy', slot: '2', done: '1' });
    await post(budi, `${URL}/ceklis`, { kind: 'jingle', slot: '1', done: '1' });
    const page = await ana.get(URL);
    expect(page.text).toContain('Terakhir diubah Ana');
    expect(page.text).toContain('Sudah · Budi');
    expect(page.text).toContain('* Foto Buddy: 1/2');
    expect(page.text).toContain('* Jingle: 1/1 ✅');

    // A slot beyond the target is refused.
    await post(budi, `${URL}/ceklis`, { kind: 'buddy', slot: '3', done: '1' });
    const checks = await db.execute('SELECT * FROM game_sg_checks WHERE kind = ?', ['buddy']);
    expect(checks).toHaveLength(1);

    // Lowering the target drops checks above it.
    await post(ana, `${URL}/target`, {
      action_steps: '80',
      ips: '9',
      enrollments: '3',
      buddy_photos: '1',
      sg_photos: '1',
      jingles: '1',
    });
    const left = await db.execute('SELECT * FROM game_sg_checks WHERE kind = ?', ['buddy']);
    expect(left).toHaveLength(0);
  });

  it('adds one item per line in a single submit', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    await post(ana, `${URL}/isi`, {
      kind: 'action',
      title: '1. Jalan kaki 30 menit\n- Minum 2L\n\n  Telepon istri  ',
    });
    const items = await db.execute('SELECT title FROM game_items ORDER BY id');
    expect(items.map((i) => i.title)).toEqual(['Jalan kaki 30 menit', 'Minum 2L', 'Telepon istri']);

    // One bad line rejects the whole submit.
    await post(ana, `${URL}/isi`, { kind: 'action', title: 'Push up 20x\nx' });
    const after = await db.execute('SELECT id FROM game_items');
    expect(after).toHaveLength(3);
  });

  it('takes any number of lines and long text', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const many = Array.from({ length: 40 }, (_, i) => `Langkah ${i + 1}`);
    const long = 'Ngobrol panjang dengan keluarga '.repeat(10).trim();
    await post(ana, `${URL}/isi`, { kind: 'ips', title: [...many, long].join('\n') });
    const items = await db.execute('SELECT title FROM game_items ORDER BY id');
    expect(items).toHaveLength(41);
    expect(items[40].title).toBe(long);
    expect(long.length).toBeGreaterThan(160);
  });

  it('groups items by WIB day as dd-mm-yyyy, newest first', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const id = await userId('ana@example.com');
    // 13 Des 2026 18.00 UTC = 14 Des 01.00 WIB; 12 Des 10.00 UTC = 12 Des 17.00 WIB.
    await db.execute(
      `INSERT INTO game_items (user_id, kind, title, created_at) VALUES
       (?, 'action', 'Lewat tengah malam', '2026-12-13 18:00:00'),
       (?, 'action', 'Sabtu sore', '2026-12-12 10:00:00')`,
      [id, id],
    );

    const page = await ana.get(URL);
    const section = page.text.slice(page.text.indexOf('id="isi-action"'));
    const first = section.indexOf('14-12-2026');
    const second = section.indexOf('12-12-2026');
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
    expect(section.indexOf('Lewat tengah malam')).toBeLessThan(second);
    expect(section).not.toContain('13-12-2026');
  });

  it('keeps action steps and IPS changeable by their owner only', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Avengers');
    await post(ana, `${URL}/isi`, { kind: 'action', title: 'Lari pagi' });
    await post(ana, `${URL}/isi`, { kind: 'ips', title: 'Bantu ibu kos' });

    for (const item of await db.execute('SELECT id FROM game_items')) {
      await post(budi, `${URL}/isi/${item.id}/selesai`, { done: '1' });
      await post(budi, `${URL}/isi/${item.id}/hapus`, {});
    }
    const left = await db.execute('SELECT done_at FROM game_items');
    expect(left).toHaveLength(2);
    expect(left.every((i) => i.done_at === null)).toBe(true);

    // Budi sees Ana's IPS read-only, but not her action steps.
    const page = await budi.get(URL);
    const peers = page.text.slice(page.text.indexOf('IPS anggota lain'));
    expect(peers).toContain('Bantu ibu kos');
    expect(page.text).not.toContain('Lari pagi');
  });

  it('shares one enrollment list across the SG', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Avengers');
    const cici = agent();
    await signIn(cici, 'cici@example.com', 'Cici', 'Garuda');
    await post(ana, `${URL}/isi`, { kind: 'enroll', title: 'Rahmat Hidayat' });
    const [item] = await db.execute('SELECT id FROM game_items');

    const seen = await budi.get(URL);
    expect(seen.text).toContain('Rahmat Hidayat <small class="game-chip-by">· Ana</small>');

    // Another SG cannot touch it.
    await post(cici, `${URL}/isi/${item.id}/selesai`, { done: '1' });
    let [row] = await db.execute('SELECT done_at FROM game_items WHERE id = ?', [item.id]);
    expect(row.done_at).toBeNull();
    expect((await cici.get(URL)).text).not.toContain('Rahmat Hidayat');

    // Anyone in the SG can tick it and remove it.
    await post(budi, `${URL}/isi/${item.id}/selesai`, { done: '1' });
    [row] = await db.execute('SELECT done_at FROM game_items WHERE id = ?', [item.id]);
    expect(row.done_at).not.toBeNull();
    const board = await ana.get(URL);
    expect(board.text).toContain('* Enrollment: 1/2');
    await post(budi, `${URL}/isi/${item.id}/hapus`, {});
    expect(await db.execute('SELECT id FROM game_items')).toHaveLength(0);
  });

  it('serves a public read-only dashboard', async () => {
    const response = await request(app).get(`${URL}/laporan`);
    expect(response.status).toBe(200);
    expect(response.headers['x-robots-tag']).toContain('noindex');
    expect(response.text).toContain('100 HOURS GAME');
    expect(response.text).toContain('TOTAL PROGRESS');
    expect(response.text).toContain('* Action Steps: 0/356');
    expect(response.text).not.toContain('data-open-assistant');
    // Live countdown to Kamis 17 Des 2026, 19.00 WIB.
    expect(response.text).toContain('data-countdown');
    expect(response.text).toContain('data-deadline="2026-12-17T12:00:00.000Z"');
  });

  it('needs a login for the participant page', async () => {
    const response = await request(app).get(URL);
    expect(response.status).toBe(302);
  });
});
