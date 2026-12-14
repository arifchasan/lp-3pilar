'use strict';

/**
 * Offline fallback used when OPENAI_API_KEY is not configured (and in tests).
 * It understands simple sentences such as "berat badan saya sekarang 74",
 * "buku sudah saya baca 18 halaman", "CS minggu ini 2 jam" or
 * "enroll Budi sudah selesai semua proses".
 */

const STOP_WORDS = new Set(
  'saya aku sudah udah sekarang sampai jadi ini itu yang dan di ke dari untuk dengan minggu hari lagi tambah sebanyak baru adalah ada mau nya'.split(
    ' ',
  ),
);

function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

function firstNumber(text) {
  const match = /-?\d+(?:[.,]\d+)?/.exec(text);
  return match ? Number(match[0].replace(',', '.')) : null;
}

const STEP_PATTERNS = [
  ['office', /\b(office|kantor|konfirmasi|dikonfirmasi|terkonfirmasi|lunas|pelunasan)\b/],
];

const ALL_STEPS =
  /\b(semua (proses|langkah|tahap|tahapan|step)|selesai semua|sudah semua|beres semua|lengkap|komplit|full|ok|oke|okay)\b/;
const ENROLL_WORD = /\b(enroll|enrol|enrollment|di-?enroll)\b/;
const STATUS_WORDS =
  'sudah|udah|telah|selesai|beres|lengkap|lunas|office|konfirmasi|ok|oke|semua|belum|ikut|basic';
// The name after "enroll", up to a status word; it never starts with one.
const NAME_AFTER_ENROLL = new RegExp(
  `\\b(?:enroll(?:ment)?|enrol)\\s+(?:atas nama\\s+|untuk\\s+|si\\s+|pak\\s+|bu\\s+|ibu\\s+|bapak\\s+)?` +
    `(?!(?:${STATUS_WORDS})\\b)([a-z][a-z.'-]*(?:\\s+[a-z][a-z.'-]*){0,3}?)\\s+(?=(?:${STATUS_WORDS})\\b)`,
  'i',
);

function titleCase(value) {
  return value.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/**
 * "enroll Budi sudah konfirmasi office" / "... selesai semua" => office OK for Budi.
 * Unknown names become a new enrollment.
 */
function parseEnrollment(text, lower, overview) {
  const step = STEP_PATTERNS.find(([, pattern]) => pattern.test(lower));
  const allSteps = ALL_STEPS.test(lower);
  const words = tokens(lower).filter((w) => w !== 'basic');
  const basicMatch = /\bbasic\s+([a-z]+)/.exec(lower);
  const basic = basicMatch ? basicMatch[1] : null;
  const match = overview.enrollments.find((e) => tokens(e.title).some((w) => words.includes(w)));

  // "Budi ikut basic Desember" for someone already complete.
  if (basic && !step && !allSteps) {
    const target = match || (overview.enrollments.length === 1 ? overview.enrollments[0] : null);
    if (!target) {
      return { reply: 'Basic untuk enrollment siapa? Sebutkan namanya ya.', actions: [] };
    }
    return {
      reply: `${target.title} ikut Basic ${basic}.`,
      actions: [{ type: 'enrollment_basic', enrollment_id: target.id, basic }],
    };
  }
  if (!step && !(allSteps && (match || ENROLL_WORD.test(lower)))) return null;

  const stepKey = 'office';
  const done = !/\b(belum|batal|dibatalkan|cancel)\b/.test(lower);
  const label = 'konfirmasi office OK';

  if (match) {
    return {
      reply: `Enrollment ${match.title}: ${label} ${done ? 'selesai' : 'dibatalkan'}.`,
      actions: [{ type: 'enrollment_step', enrollment_id: match.id, step: stepKey, done, basic }],
    };
  }

  const nameMatch = NAME_AFTER_ENROLL.exec(text);
  const name = nameMatch ? titleCase(nameMatch[1].trim()) : '';
  if (name) {
    return {
      reply: `Tambah enrollment ${name} (${label} selesai).`,
      actions: [{ type: 'enrollment_add', name, step: stepKey, done, basic }],
    };
  }
  if (overview.enrollments.length === 1) {
    const only = overview.enrollments[0];
    return {
      reply: `Enrollment ${only.title}: ${label} ${done ? 'selesai' : 'dibatalkan'}.`,
      actions: [{ type: 'enrollment_step', enrollment_id: only.id, step: stepKey, done, basic }],
    };
  }
  return { reply: 'Enrollment atas nama siapa? Sebutkan namanya ya.', actions: [] };
}

function parseClause(text, overview) {
  const lower = String(text).toLowerCase();
  const number = firstNumber(lower);
  const isRelative = /\b(lagi|tambah|nambah|bertambah)\b/.test(lower);

  // Enrollment checklist
  const enrollment = parseEnrollment(text, lower, overview);
  if (enrollment) return enrollment;

  if (number === null) {
    return { reply: 'Sebutkan angkanya ya, misalnya "berat badan saya sekarang 74".', actions: [] };
  }

  // Leadership study
  if (/\b(halaman|hlm|hal|buku|baca|membaca|dibaca)\b/.test(lower) && overview.book) {
    const mode = isRelative || /\bhari ini\b/.test(lower) ? 'add' : 'set';
    return {
      reply: `Update bacaan "${overview.book.title}".`,
      actions: [{ type: 'ls_pages', book_id: overview.book.id, pages: Math.round(number), mode }],
    };
  }

  // Community service
  if (/\b(jam|cs|community|service|pelayanan|sosial|volunteer)\b/.test(lower)) {
    return {
      reply: `Tambah ${number} jam community service.`,
      actions: [{ type: 'cs_hours', hours: number }],
    };
  }

  // PPG: best keyword overlap between the sentence and title/unit
  const words = tokens(lower);
  const scored = overview.ppgs
    .map((ppg) => {
      const keywords = new Set([...tokens(ppg.title), ...tokens(ppg.unit)]);
      let score = words.filter((w) => keywords.has(w)).length;
      if ((lower.includes('%') || lower.includes('persen')) && ppg.metric_type === 'percent') {
        score += 1;
      }
      return { ppg, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0 || (scored[1] && scored[1].score === scored[0].score)) {
    return {
      reply: 'Maaf, aku belum yakin ini untuk PPG yang mana. Sebutkan nama PPG-nya ya.',
      actions: [],
    };
  }

  const { ppg } = scored[0];
  let value = number;
  if (isRelative) {
    value =
      ppg.metric_type === 'decrease' || /\b(turun|berkurang)\b/.test(lower)
        ? Number(ppg.current_value) - number
        : Number(ppg.current_value) + number;
  }
  return {
    reply: `Update PPG "${ppg.title}".`,
    actions: [{ type: 'ppg_update', ppg_id: ppg.id, value }],
  };
}

/** Splits "berat 74, buku 60 halaman dan CS 2 jam" into clauses (keeps "74,5" intact). */
function parse(text, overview) {
  // "enroll Budi selesai semua, basic Desember" belongs together.
  if (/\bbasic\s+[a-z]+/i.test(text)) return parseClause(text, overview);
  const clauses = String(text)
    .split(/,\s+|;|\s+(?:dan|terus|lalu|juga)\s+/i)
    .map((clause) => clause.trim())
    .filter(Boolean);
  if (clauses.length <= 1) return parseClause(text, overview);

  const results = clauses.map((clause) => parseClause(clause, overview));
  const actions = results.flatMap((result) => result.actions);
  if (actions.length === 0) return parseClause(text, overview);
  return {
    reply: results
      .filter((result) => result.actions.length)
      .map((result) => result.reply)
      .join(' '),
    actions,
  };
}

module.exports = { parse };
