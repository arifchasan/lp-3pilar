import { beforeEach, describe, expect, it } from 'vitest';
import { agent, db, post, resetDatabase, signIn, userId } from '../setup/testHelpers.mjs';

async function ppgs() {
  return db.execute('SELECT * FROM ppgs ORDER BY id');
}

describe('PPG', () => {
  beforeEach(resetDatabase);

  it('accepts rupiah values up to trillions with thousand separators', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/ppg', {
      title: 'Omzet usaha',
      metric_type: 'increase',
      unit: 'Rp',
      start_value: '0',
      target_value: 'Rp 2.000.000.000.000',
    });
    const [ppg] = await ppgs();
    expect(Number(ppg.target_value)).toBe(2e12);

    await post(client, `/ppg/${ppg.id}/progress`, { value: '1.500.000.000.000' });
    const [updated] = await ppgs();
    expect(Number(updated.current_value)).toBe(1.5e12);
    const detail = (await client.get(`/ppg/${ppg.id}`)).text;
    expect(detail).toContain('1.500.000.000.000');
    expect(detail).toContain('name="start_value" value="0"');
    expect(detail).toContain('name="target_value" value="2.000.000.000.000"');

    // The start value can be corrected from "Ubah detail PPG".
    await post(client, `/ppg/${ppg.id}`, {
      title: 'Omzet usaha',
      unit: 'Rp',
      start_value: '500.000.000.000',
      target_value: '2.000.000.000.000',
    });
    const [edited] = await ppgs();
    expect(Number(edited.start_value)).toBe(5e11);
    expect(Number(edited.target_value)).toBe(2e12);
  });

  it('edits the details of every PPG type, including its type', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/ppg', { title: 'Proyek kantor', metric_type: 'percent' });
    const [ppg] = await ppgs();

    const page = (await client.get(`/ppg/${ppg.id}`)).text;
    expect(page).toContain('Ubah detail PPG');
    expect(page).toContain('name="metric_type" value="increase"');

    await post(client, `/ppg/${ppg.id}`, {
      title: 'Klien baru',
      metric_type: 'increase',
      start_value: '2',
      target_value: '12',
      unit: 'klien',
    });
    const [edited] = await ppgs();
    expect(edited).toMatchObject({ title: 'Klien baru', metric_type: 'increase', unit: 'klien' });
    expect(Number(edited.start_value)).toBe(2);
    expect(Number(edited.target_value)).toBe(12);

    await post(client, `/ppg/${ppg.id}`, { title: 'Proyek kantor', metric_type: 'percent' });
    const [back] = await ppgs();
    expect(back.metric_type).toBe('percent');
    expect(Number(back.target_value)).toBe(100);
  });

  it('tracks decrease, increase and percent goals and limits to 3 active', async () => {
    const client = agent();
    await signIn(client);

    await post(client, '/ppg', {
      title: 'Turun berat badan',
      metric_type: 'decrease',
      unit: 'kg',
      start_value: '78',
      target_value: '68',
    });
    await post(client, '/ppg', {
      title: 'Menulis buku',
      metric_type: 'increase',
      unit: 'bab',
      start_value: '0',
      target_value: '18',
    });
    await post(client, '/ppg', { title: 'Proyek kantor', metric_type: 'percent' });

    const [weight, book, project] = await ppgs();
    expect(Number(project.target_value)).toBe(100);

    await post(client, `/ppg/${weight.id}/progress`, { value: '74,5' });
    await post(client, `/ppg/${book.id}/progress`, { value: '9' });
    await post(client, `/ppg/${project.id}/progress`, { value: '100' });

    const page = await client.get('/ppg');
    expect(page.text).toContain('Selesai &amp; buat PPG baru');

    const fourth = await post(client, '/ppg', { title: 'PPG keempat', metric_type: 'percent' });
    expect(fourth.status).toBe(302);
    expect((await ppgs()).length).toBe(3);

    // Finishing a 100% PPG frees a slot.
    const done = await post(client, `/ppg/${project.id}/selesai`, {});
    expect(done.headers.location).toBe('/ppg/baru');
    await post(client, '/ppg', { title: 'PPG keempat', metric_type: 'percent' });
    expect((await ppgs()).length).toBe(4);

    // An unfinished PPG cannot be completed.
    await post(client, `/ppg/${weight.id}/selesai`, {});
    const [w] = await ppgs();
    expect(w.archived_at).toBeNull();
    expect(Number(w.current_value)).toBe(74.5);
  });

  it('validates direction of numeric goals', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/ppg', {
      title: 'Turun berat',
      metric_type: 'decrease',
      start_value: '68',
      target_value: '78',
    });
    expect((await ppgs()).length).toBe(0);
  });

  it('never exposes another participant’s PPG', async () => {
    const owner = agent();
    await signIn(owner, 'ana@example.com', 'Ana');
    await post(owner, '/ppg', { title: 'Rahasia', metric_type: 'percent' });
    const [ppg] = await ppgs();

    const intruder = agent();
    await signIn(intruder, 'budi@example.com', 'Budi');
    expect((await intruder.get(`/ppg/${ppg.id}`)).status).toBe(404);
  });
});

describe('Enrollment, CS and LS', () => {
  beforeEach(resetDatabase);

  it('enrollment is 100% once the office has confirmed it', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/enrollment', { title: 'LP Batch 1' });
    const [enrollment] = await db.execute('SELECT id FROM enrollments');
    let page = await client.get('/enrollment');
    expect(page.text).toContain('Sudah konfirmasi office OK');
    expect(page.text).toContain('Menunggu konfirmasi office');

    await post(client, `/enrollment/${enrollment.id}/step`, { step: 'office', done: '1' });
    page = await client.get('/enrollment');
    expect(page.text).toContain('Office OK');
    expect(page.text).toContain('Ikut Basic yang mana?');

    await post(client, `/enrollment/${enrollment.id}/step`, { step: 'office', done: '0' });
    expect((await client.get('/enrollment')).text).toContain('Menunggu konfirmasi office');
  });

  it('community service sums weekly hours toward 13', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/cs', { hours: '5', date: '2026-11-01' });
    await post(client, '/cs', { hours: '8' });
    const [row] = await db.execute('SELECT SUM(hours) AS total FROM cs_logs');
    expect(Number(row.total)).toBe(13);
    const rows = await db.execute(
      `SELECT DATE_FORMAT(activity_date, '%Y-%m-%d') AS d, DATE_FORMAT(week_start, '%Y-%m-%d') AS w
       FROM cs_logs ORDER BY id`,
    );
    // A Sunday keeps its own date; the weekly list groups it under Monday 26 Oct.
    expect(rows[0]).toEqual({ d: '2026-11-01', w: '2026-10-26' });
    const page = (await client.get('/cs')).text;
    expect(page).toContain('1 Nov 2026');
    expect(page).toContain('26 Okt – 1 Nov 2026');
    expect((await client.get('/')).text).toContain('Target tercapai');
  });

  it('leadership study finishes a book and allows a new one', async () => {
    const client = agent();
    await signIn(client);
    await post(client, '/ls', { title: 'Buku A', total_pages: '100' });
    await post(client, '/ls', { title: 'Buku B', total_pages: '50' });
    let books = await db.execute('SELECT * FROM ls_books');
    expect(books.length).toBe(1);

    await post(client, `/ls/${books[0].id}/progress`, { pages: '40', mode: 'set' });
    await post(client, `/ls/${books[0].id}/progress`, { pages: '80', mode: 'add' });
    books = await db.execute('SELECT * FROM ls_books');
    expect(books[0].pages_read).toBe(100);
    expect(books[0].finished_at).not.toBeNull();

    await post(client, '/ls', { title: 'Buku B', total_pages: '50' });
    expect((await db.execute('SELECT * FROM ls_books')).length).toBe(2);
    expect(await userId()).toBeTruthy();
  });
});
