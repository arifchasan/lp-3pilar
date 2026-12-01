import { beforeEach, describe, expect, it } from 'vitest';
import { agent, apiPost, db, post, resetDatabase, signIn } from '../setup/testHelpers.mjs';

async function setup() {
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
  await post(client, '/ls', { title: 'Leadership 101', total_pages: '200' });
  await post(client, '/enrollment', { title: 'LP Batch 1' });
  return client;
}

describe('AI assistant (offline rules engine)', () => {
  beforeEach(resetDatabase);

  it('proposes, then applies a PPG update from natural language', async () => {
    const client = await setup();
    const proposal = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'berat badan saya sekarang 74',
    });
    expect(proposal.status).toBe(200);
    const { data } = proposal.body;
    expect(data.previews).toHaveLength(1);
    expect(data.previews[0]).toMatchObject({ pillar: 'PPG', before: 0, after: 40 });

    // Nothing changes until the participant confirms.
    let [weight] = await db.execute("SELECT * FROM ppgs WHERE title LIKE 'Turun%'");
    expect(Number(weight.current_value)).toBe(78);

    const applied = await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: data.proposalId,
    });
    expect(applied.status).toBe(200);
    expect(applied.body.data.applied).toHaveLength(1);
    [weight] = await db.execute("SELECT * FROM ppgs WHERE title LIKE 'Turun%'");
    expect(Number(weight.current_value)).toBe(74);

    const again = await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: data.proposalId,
    });
    expect(again.status).toBe(400);
  });

  it('routes reading, CS and enrollment sentences to the right pillar', async () => {
    const client = await setup();
    const cases = [
      ['buku sudah saya baca 18 halaman', 'LS'],
      ['community service minggu ini 2 jam', 'CS'],
      ['DP sudah saya bayar', 'Enrollment'],
      ['sudah selesai 3 bab', 'PPG'],
    ];
    for (const [text, pillar] of cases) {
      const response = await apiPost(client, '/api/v1/assistant/propose', { text });
      expect(response.body.data.previews[0]?.pillar, text).toBe(pillar);
      await apiPost(client, '/api/v1/assistant/apply', {
        proposalId: response.body.data.proposalId,
      });
    }
    const [book] = await db.execute('SELECT pages_read FROM ls_books');
    expect(book.pages_read).toBe(18);
    const [cs] = await db.execute('SELECT SUM(hours) AS total, MAX(source) AS source FROM cs_logs');
    expect(Number(cs.total)).toBe(2);
    expect(cs.source).toBe('ai');
    const [enrollment] = await db.execute('SELECT dp_at FROM enrollments');
    expect(enrollment.dp_at).not.toBeNull();
  });

  it('handles several updates in one sentence', async () => {
    const client = await setup();
    const response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'berat badan saya sekarang 74,5, buku sudah saya baca 60 halaman dan CS 2 jam',
    });
    expect(response.body.data.previews.map((p) => p.pillar)).toEqual(['PPG', 'LS', 'CS']);
    expect(response.body.data.previews[0].detail).toContain('74,5');
  });

  it('checks all four enrollment steps for "selesai semua proses"', async () => {
    const client = await setup(); // has one enrollment: "LP Batch 1"
    await post(client, '/enrollment', { title: 'Budi Santoso' });

    // Existing person => all four steps checked.
    let response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'enroll Budi sudah selesai semua proses',
    });
    expect(response.body.data.previews[0]).toMatchObject({
      pillar: 'Enrollment',
      title: 'Budi Santoso',
      after: 100,
    });
    await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: response.body.data.proposalId,
    });
    const [budi] = await db.execute("SELECT * FROM enrollments WHERE title = 'Budi Santoso'");
    for (const column of ['form_at', 'dp_at', 'pr_at', 'pelunasan_at']) {
      expect(budi[column], column).not.toBeNull();
    }

    // New person => added with every step checked.
    response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'enroll citra lestari sudah lengkap semua',
    });
    expect(response.body.data.previews[0]).toMatchObject({ title: 'Citra Lestari', after: 100 });
    await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: response.body.data.proposalId,
    });
    const [citra] = await db.execute("SELECT * FROM enrollments WHERE title = 'Citra Lestari'");
    expect(citra.pelunasan_at).not.toBeNull();

    // Single step for a named person.
    response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'DP Citra sudah dibayar',
    });
    expect(response.body.data.previews[0].title).toBe('Citra Lestari');
  });

  it('offers the Basic choice once an enrollment is complete', async () => {
    const client = await setup();
    const basics = await db.execute(
      "SELECT b.id, b.name FROM basics b JOIN lps l ON l.id = b.lp_id WHERE l.code = '201' ORDER BY sort_order",
    );
    expect(basics.map((b) => b.name)).toEqual(['November', 'Desember', 'Januari']);

    // Completing everything shows the Basic options in the preview.
    let response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'enroll Dewi sudah selesai semua proses',
    });
    const preview = response.body.data.previews[0];
    expect(preview.basicOptions.map((b) => b.name)).toEqual(['November', 'Desember', 'Januari']);

    // The participant picks Desember in the sheet before saving.
    await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: response.body.data.proposalId,
      basics: { [preview.index]: basics[1].id },
    });
    let [dewi] = await db.execute("SELECT basic_id FROM enrollments WHERE title = 'Dewi'");
    expect(dewi.basic_id).toBe(basics[1].id);

    // Saying it in words works too, and a Basic from another LP is rejected.
    response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'Dewi ikut basic januari',
    });
    expect(response.body.data.previews[0].detail).toContain('Basic Januari');
    await apiPost(client, '/api/v1/assistant/apply', {
      proposalId: response.body.data.proposalId,
      basics: { 0: 999999 },
    });
    [dewi] = await db.execute("SELECT basic_id FROM enrollments WHERE title = 'Dewi'");
    expect(dewi.basic_id).toBe(basics[2].id);

    // An incomplete enrollment never gets a Basic.
    response = await apiPost(client, '/api/v1/assistant/propose', {
      text: 'LP Batch basic november',
    });
    expect(response.body.data.proposalId).toBeNull();
  });

  it('accepts same-host origins (phone on LAN) but rejects other sites', async () => {
    const client = await setup();
    const csrf = (await client.get('/api/v1/csrf')).body.data.csrfToken;
    const lan = await client
      .post('/api/v1/assistant/propose')
      .set('Host', '192.168.1.17:3000')
      .set('Origin', 'http://192.168.1.17:3000')
      .set('X-CSRF-Token', csrf)
      .send({ text: 'berat badan saya sekarang 74' });
    expect(lan.status).toBe(200);

    const evil = await client
      .post('/api/v1/assistant/propose')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', csrf)
      .send({ text: 'berat badan saya sekarang 74' });
    expect(evil.status).toBe(403);
  });

  it('asks for clarification instead of guessing', async () => {
    const client = await setup();
    const response = await apiPost(client, '/api/v1/assistant/propose', { text: 'halo apa kabar' });
    expect(response.body.data.proposalId).toBeNull();
    expect(response.body.data.reply).toBeTruthy();
  });

  it('cannot apply someone else’s proposal', async () => {
    const owner = await setup();
    const { body } = await apiPost(owner, '/api/v1/assistant/propose', {
      text: 'berat badan saya sekarang 74',
    });
    const other = agent();
    await signIn(other, 'lain@example.com', 'Lain');
    const response = await apiPost(other, '/api/v1/assistant/apply', {
      proposalId: body.data.proposalId,
    });
    expect(response.status).toBe(404);
  });

  it('reports that voice transcription needs an API key', async () => {
    const client = await setup();
    const csrf = (await client.get('/api/v1/csrf')).body.data.csrfToken;
    const response = await client
      .post('/api/v1/assistant/transcribe')
      .set('X-CSRF-Token', csrf)
      .set('Content-Type', 'audio/webm')
      .send(Buffer.alloc(4000));
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_NOT_CONFIGURED');
  });
});
