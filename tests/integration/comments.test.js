import { beforeEach, describe, expect, it } from 'vitest';
import { agent, db, post, resetDatabase, signIn, userId } from '../setup/testHelpers.mjs';

describe('komentar peserta di peringkat individu', () => {
  beforeEach(resetDatabase);

  it('lets participants in the same LP talk on a participant thread', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana Wijaya', 'Avengers');
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi Santoso', 'Garuda');
    const budiId = await userId('budi@example.com');

    const sent = await post(ana, `/peringkat/peserta/${budiId}/komentar`, {
      body: '  Semangat Budi!\r\nCS kamu keren  ',
    });
    expect(sent.headers.location).toBe(`/peringkat?tab=individu#chat-${budiId}`);

    await post(budi, `/peringkat/peserta/${budiId}/komentar`, { body: 'Makasih <b>Ana</b>!' });

    const page = await budi.get('/peringkat?tab=individu');
    expect(page.text).toContain(`data-chat-open="chat-${budiId}"`);
    expect(page.text).toContain('Lihat komentar');
    expect(page.text).toContain('Semangat Budi!\nCS kamu keren');
    expect(page.text).toContain('Makasih &lt;b&gt;Ana&lt;/b&gt;!');
    expect(page.text).toContain('Ana Wijaya');
    expect(page.text).toContain('message is-mine');

    const [{ n }] = await db.execute('SELECT COUNT(*) AS n FROM participant_comments');
    expect(Number(n)).toBe(2);
  });

  it('rejects empty comments and only lets authors delete their own', async () => {
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const budi = agent();
    await signIn(budi, 'budi@example.com', 'Budi', 'Garuda');
    const budiId = await userId('budi@example.com');

    await post(ana, `/peringkat/peserta/${budiId}/komentar`, { body: '   ' });
    expect((await ana.get('/peringkat?tab=individu')).text).toContain('tidak boleh kosong');

    await post(ana, `/peringkat/peserta/${budiId}/komentar`, { body: 'Halo' });
    const [comment] = await db.execute('SELECT id FROM participant_comments');

    const notMine = await post(budi, `/peringkat/komentar/${comment.id}/hapus`, {});
    expect(notMine.status).toBe(404);

    await post(ana, `/peringkat/komentar/${comment.id}/hapus`, {});
    const [{ n }] = await db.execute('SELECT COUNT(*) AS n FROM participant_comments');
    expect(Number(n)).toBe(0);
  });

  it('does not allow comments on participants of another LP', async () => {
    await db.execute("INSERT IGNORE INTO lps (code) VALUES ('999')");
    const [lp] = await db.execute("SELECT id FROM lps WHERE code = '999'");
    await db.execute(
      "INSERT INTO users (email, name, lp_id, onboarded_at) VALUES ('lain@example.com', 'Lain', ?, NOW())",
      [lp.id],
    );
    const ana = agent();
    await signIn(ana, 'ana@example.com', 'Ana', 'Avengers');
    const response = await post(
      ana,
      `/peringkat/peserta/${await userId('lain@example.com')}/komentar`,
      { body: 'Hai' },
    );
    expect(response.status).toBe(404);
    await db.execute("DELETE FROM lps WHERE code = '999'");
  });

  it('requires sign-in', async () => {
    const response = await agent().post('/peringkat/peserta/1/komentar').send({ body: 'x' });
    expect([302, 403]).toContain(response.status);
  });
});
