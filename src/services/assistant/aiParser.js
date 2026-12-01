'use strict';

const openai = require('./openaiClient');

const nullable = (type) => ({ type: [type, 'null'] });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'actions'],
  properties: {
    reply: { type: 'string' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'type',
          'ppg_id',
          'value',
          'book_id',
          'pages',
          'mode',
          'hours',
          'enrollment_id',
          'step',
          'name',
          'basic',
          'done',
          'note',
        ],
        properties: {
          type: {
            type: 'string',
            enum: [
              'ppg_update',
              'ls_pages',
              'cs_hours',
              'enrollment_step',
              'enrollment_add',
              'enrollment_basic',
            ],
          },
          ppg_id: nullable('integer'),
          value: nullable('number'),
          book_id: nullable('integer'),
          pages: nullable('integer'),
          mode: { type: ['string', 'null'], enum: ['set', 'add', null] },
          hours: nullable('number'),
          enrollment_id: nullable('integer'),
          step: { type: ['string', 'null'], enum: ['form', 'dp', 'pr', 'pelunasan', 'all', null] },
          name: nullable('string'),
          basic: nullable('string'),
          done: nullable('boolean'),
          note: nullable('string'),
        },
      },
    },
  },
};

function buildContext(overview) {
  return {
    ppg: overview.ppgs.map((ppg) => ({
      ppg_id: ppg.id,
      judul: ppg.title,
      jenis: ppg.metric_type,
      satuan: ppg.unitLabel || null,
      nilai_awal: ppg.start_value,
      target: ppg.target_value,
      nilai_sekarang: ppg.current_value,
      progres_persen: ppg.progress,
    })),
    leadership_study_buku_aktif: overview.book
      ? {
          book_id: overview.book.id,
          judul: overview.book.title,
          total_halaman: overview.book.total_pages,
          halaman_sudah_dibaca: overview.book.pages_read,
        }
      : null,
    community_service: { total_jam: overview.cs.total, target_jam: overview.cs.target },
    enrollment: overview.enrollments.map((e) => ({
      enrollment_id: e.id,
      nama: e.title,
      langkah: Object.fromEntries(e.steps.map((s) => [s.key, s.done])),
      basic: e.basic_name || null,
    })),
    pilihan_basic: overview.basics.map((b) => b.name),
  };
}

const SYSTEM_PROMPT = `Kamu adalah asisten pencatat progres aplikasi "3 Pilar LP".
Ubah kalimat peserta (Bahasa Indonesia, kadang hasil voice-to-text yang tidak rapi) menjadi aksi update data.

Pilar dan aturan:
1. PPG (Personal Professional Goals), aksi "ppg_update": isi ppg_id dan value = NILAI ABSOLUT BARU dalam satuan PPG tsb.
   - Cocokkan kalimat dengan judul/satuan PPG (mis. "berat badan saya 74" -> PPG berat badan, value 74).
   - Jika kalimat relatif ("turun 2 kg lagi", "nambah 1 bab"), hitung dari nilai_sekarang.
   - PPG jenis "percent" bernilai 0-100.
2. LS (Leadership Study / membaca buku), aksi "ls_pages": isi book_id, pages, mode.
   - mode "set" jika peserta menyebut total/posisi halaman ("sudah baca 18 halaman", "sampai halaman 50").
   - mode "add" jika menyebut tambahan ("baca 10 halaman lagi", "hari ini baca 12 halaman").
3. CS (Community Service, target total jam), aksi "cs_hours": isi hours = jam yang DITAMBAHKAN minggu ini.
4. Enrollment (orang yang di-enroll; tiap orang punya langkah Isi Form, DP, PR, Pelunasan).
   - Aksi "enrollment_step" untuk orang yang SUDAH ada di data: isi enrollment_id, step, done.
   - step = "all" jika peserta bilang semua proses/langkah sudah selesai/lengkap/beres
     (mis. "enroll Budi sudah selesai semua proses" -> step "all"): Form, DP, PR dan Pelunasan dicentang.
   - step = form|dp|pr|pelunasan untuk satu langkah. done = false jika dibatalkan/belum.
   - Aksi "enrollment_add" jika nama orang BELUM ada di data: isi name (nama orang, huruf kapital di awal kata)
     dan step (langkah yang sudah selesai, "all", atau null jika baru didaftarkan).
   - Jika nama tidak disebut dan hanya ada satu enrollment, gunakan itu; jika ada beberapa, minta klarifikasi.
   - Basic: setelah Form, DP, PR dan Pelunasan lengkap, orang tsb memilih jadwal Basic (lihat pilihan_basic).
     Jika kalimat menyebut Basic (mis. "ikut basic Desember"), isi field basic dengan nama dari pilihan_basic.
     Boleh digabung dengan enrollment_step/enrollment_add. Jika HANYA memilih Basic untuk orang yang sudah
     lengkap, gunakan aksi "enrollment_basic" (enrollment_id/name + basic).

Ketentuan:
- Boleh lebih dari satu aksi bila kalimat menyebut beberapa hal.
- Gunakan HANYA id yang ada di data. Isi field yang tidak relevan dengan null.
- Jika tidak yakin pilar/PPG mana yang dimaksud, atau data yang dibutuhkan belum ada (mis. belum ada buku aktif), kembalikan actions kosong dan tulis di reply pertanyaan klarifikasi singkat.
- reply: 1 kalimat ramah dalam Bahasa Indonesia yang merangkum apa yang akan diupdate.`;

async function parse(text, overview) {
  const result = await openai.structuredChat({
    system: SYSTEM_PROMPT,
    user: `Data peserta saat ini (JSON):\n${JSON.stringify(buildContext(overview))}\n\nKalimat peserta:\n"""${text}"""`,
    schemaName: 'progress_update',
    schema: SCHEMA,
  });
  return {
    reply: typeof result.reply === 'string' ? result.reply : '',
    actions: Array.isArray(result.actions) ? result.actions : [],
  };
}

module.exports = { parse, SCHEMA, buildContext };
