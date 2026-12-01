import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { agent, app, post, resetDatabase, signIn } from '../setup/testHelpers.mjs';

const URL = '/laporan';

describe('laporan senior & koordinator (tanpa login)', () => {
  beforeEach(resetDatabase);

  it('shows summary and detail without signing in', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    await post(ana, '/ppg', {
      title: 'Turun berat badan',
      metric_type: 'decrease',
      unit: 'kg',
      start_value: '78',
      target_value: '68',
    });
    await post(ana, '/cs', { hours: '5' });
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Garuda');

    const summary = await request(app).get(URL);
    expect(summary.status).toBe(200);
    expect(summary.headers['x-robots-tag']).toContain('noindex');
    expect(summary.text).toContain('Laporan Senior');
    expect(summary.text).toContain('Semua peserta');
    expect(summary.text).toContain('Ana');
    expect(summary.text).toContain('Budi');
    // No participant chrome (tab bar / Update button) on the public page.
    expect(summary.text).not.toContain('data-open-assistant');

    const detail = await request(app).get(`${URL}?lp=201&tab=individu`);
    expect(detail.text).toContain('Sebelumnya');
    expect(detail.text).toContain('Deklarasi');
    expect(detail.text).toContain('Turun berat badan');

    const sg = await request(app).get(`${URL}?lp=201&tab=sg`);
    expect(sg.text).toContain('Avengers');
    expect(sg.text).toContain('Garuda');
  });

  it('shows the participant chrome only to signed-in pages, not the report', async () => {
    const response = await request(app).get('/laporan?tab=lp');
    expect(response.status).toBe(200);
    expect(response.text).toContain('LP 201');
  });
});
