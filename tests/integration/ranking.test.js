import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agent, db, post, resetDatabase, signIn } from '../setup/testHelpers.mjs';

async function setPeriod(start, end) {
  await db.execute("UPDATE lps SET start_date = ?, end_date = ? WHERE code = '201'", [start, end]);
}

describe('peringkat & laporan', () => {
  beforeEach(resetDatabase);
  afterEach(() => setPeriod(null, null));

  async function seed() {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    await post(ana, '/cs', { hours: '13' }); // CS 100% => score 25

    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Garuda');
    await post(budi, '/cs', { hours: '6.5' }); // CS 50% => score 12.5
    await post(budi, '/ppg', {
      title: 'Turun berat badan',
      metric_type: 'decrease',
      unit: 'kg',
      start_value: '78',
      target_value: '68',
    });

    const citra = agent();
    await signIn(citra, 'citra@example.com', 'Citra', 'Garuda'); // score 0
    return { ana, budi, citra };
  }

  it('ranks participants, small groups and LPs', async () => {
    const { budi } = await seed();

    const individu = await budi.get('/peringkat?tab=individu');
    expect(individu.status).toBe(200);
    const list = individu.text.slice(individu.text.indexOf('ranking-list'));
    const order = ['Ana', 'Budi', 'Citra'].map((n) => list.indexOf(n));
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    expect(individu.text).toContain('Budi (kamu)');

    const sg = await budi.get('/peringkat?tab=sg');
    const sgList = sg.text.slice(sg.text.indexOf('group-card'));
    expect(sgList.indexOf('Avengers')).toBeLessThan(sgList.indexOf('Garuda</a> (kamu)'));

    const lp = await budi.get('/peringkat?tab=lp');
    expect(lp.text).toContain('LP 201 (kamu)');
    expect(lp.text).toContain('3 peserta');

    const home = await budi.get('/');
    expect(home.text).toMatch(/#1<\/strong> dari 2 di SG Garuda/);
    expect(home.text).toMatch(/#2<\/strong> dari 3 di LP 201/);
  });

  it('shows before / declared / now per participant', async () => {
    const { budi } = await seed();
    const page = await budi.get('/peringkat?tab=individu');
    expect(page.text).toContain('Sebelumnya');
    expect(page.text).toContain('Deklarasi');
    expect(page.text).toContain('Sekarang');
    expect(page.text).toContain('Turun berat badan');
    expect(page.text).toMatch(/78 <small>kg/); // sebelumnya
    expect(page.text).toMatch(/68 <small>kg/); // deklarasi
  });

  it('compares progress with the target for the current program week', async () => {
    const { budi } = await seed();
    const noPeriod = await budi.get('/peringkat');
    expect(noPeriod.text).toContain('belum diatur');

    // A period that is already over means 100% should be reached.
    await setPeriod('2020-01-01', '2020-06-30');
    const summary = await budi.get('/peringkat');
    expect(summary.text).toContain('target sampai minggu ini');
    expect(summary.text).toContain('Minggu 13 dari 13');
    expect(summary.text).toContain('periode selesai');
    expect(summary.text).toContain('Perlu perhatian');
    expect(summary.text).toContain('status-behind');
    expect(summary.text).toContain('harus 100%');
  });
});
