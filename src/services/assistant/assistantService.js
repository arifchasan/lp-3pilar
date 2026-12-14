'use strict';

const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const format = require('../../utils/format');
const overviewService = require('../overviewService');
const ppgService = require('../ppgService');
const lsService = require('../lsService');
const csService = require('../csService');
const enrollmentService = require('../enrollmentService');
const assistantLogs = require('../../repositories/assistantLogRepository');
const {
  ppgProgress,
  bookProgress,
  hoursProgress,
  enrollmentProgress,
} = require('../../utils/progress');
const { ENROLLMENT_STEPS } = require('../../utils/progress');
const aiParser = require('./aiParser');
const ruleParser = require('./ruleParser');

const MAX_INPUT = 1000;
const MAX_ACTIONS = 6;

function engineName() {
  return env.openai.enabled ? `openai:${env.openai.model}` : 'rules';
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function cleanName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/\s+/g, ' ').slice(0, 160);
  return name.length >= 2 ? name : '';
}

/** Resolves a Basic by id or by (partial) name, e.g. "des" => Desember. */
function findBasic(overview, id, name) {
  const list = overview.basics || [];
  const byId = list.find((b) => b.id === Number(id));
  if (byId) return byId;
  if (typeof name !== 'string' || name.trim().length < 3) return null;
  const lower = name.trim().toLowerCase();
  return (
    list.find((b) => b.name.toLowerCase() === lower) ||
    list.find((b) => b.name.toLowerCase().startsWith(lower.slice(0, 3))) ||
    null
  );
}

/** Finds an enrollment by id, then by person name, then the only one. */
function findEnrollment(overview, id, name) {
  const list = overview.enrollments;
  const byId = list.find((e) => e.id === Number(id));
  if (byId) return byId;
  if (name) {
    const lower = name.toLowerCase();
    return (
      list.find((e) => e.title.toLowerCase() === lower) ||
      list.find((e) => {
        const title = e.title.toLowerCase();
        return lower.length >= 3 && (title.includes(lower) || lower.includes(title));
      }) ||
      null
    );
  }
  return list.length === 1 ? list[0] : null;
}

/**
 * Validates one raw action against the user's current data and returns a
 * normalised action plus a human-readable preview, or `{ error }`.
 */
function normalise(raw, overview) {
  switch (raw?.type) {
    case 'ppg_update': {
      const ppg = overview.ppgs.find((p) => p.id === Number(raw.ppg_id));
      const value = toNumber(raw.value);
      if (!ppg || value === null) return { error: 'PPG atau nilai tidak dikenali' };
      if (ppg.metric_type === 'percent' && (value < 0 || value > 100)) {
        return { error: 'Persentase harus 0–100' };
      }
      const after = ppgProgress({ ...ppg, current_value: value });
      return {
        action: { type: 'ppg_update', ppg_id: ppg.id, value, note: raw.note || null },
        preview: {
          pillar: 'PPG',
          title: ppg.title,
          detail:
            `${format.number(ppg.current_value)} → ${format.number(value)} ${ppg.unitLabel}`.trim(),
          before: ppg.progress,
          after,
        },
      };
    }
    case 'ls_pages': {
      const book = overview.book;
      const pages = toNumber(raw.pages);
      if (!book || (raw.book_id && Number(raw.book_id) !== book.id)) {
        return { error: 'Belum ada buku aktif untuk Leadership Study' };
      }
      if (pages === null || pages < 0 || !Number.isInteger(pages)) {
        return { error: 'Jumlah halaman tidak valid' };
      }
      const mode = raw.mode === 'add' ? 'add' : 'set';
      const newRead = Math.min(book.total_pages, mode === 'add' ? book.pages_read + pages : pages);
      return {
        action: { type: 'ls_pages', book_id: book.id, pages, mode },
        preview: {
          pillar: 'LS',
          title: book.title,
          detail: `Halaman ${book.pages_read} → ${newRead} dari ${book.total_pages}`,
          before: book.progress,
          after: bookProgress({ pages_read: newRead, total_pages: book.total_pages }),
        },
      };
    }
    case 'cs_hours': {
      const hours = toNumber(raw.hours);
      if (hours === null || hours <= 0 || hours > 168) return { error: 'Jumlah jam tidak valid' };
      const total = overview.cs.total + hours;
      return {
        action: { type: 'cs_hours', hours, note: raw.note || null },
        preview: {
          pillar: 'CS',
          title: 'Community Service',
          detail: `+${format.number(hours)} jam minggu ini (total ${format.number(total)}/${overview.cs.target} jam)`,
          before: overview.cs.progress,
          after: hoursProgress(total, overview.cs.target),
        },
      };
    }
    case 'enrollment_step':
    case 'enrollment_add':
    case 'enrollment_basic': {
      const done = raw.done !== false;
      const steps =
        raw.type === 'enrollment_basic'
          ? []
          : raw.step === 'all'
            ? ENROLLMENT_STEPS
            : ENROLLMENT_STEPS.filter((s) => s.key === raw.step);
      const stepKey = raw.step === 'all' ? 'all' : steps[0]?.key || null;
      const labels = steps.map((s) => s.label).join(', ');
      const name = cleanName(raw.name);
      const basic = findBasic(overview, raw.basic_id, raw.basic);
      const enrollment = findEnrollment(overview, raw.enrollment_id, name);

      let base;
      let title;
      if (enrollment) {
        if (steps.length === 0 && raw.type !== 'enrollment_basic') {
          return { error: `Langkah enrollment ${enrollment.title} tidak jelas` };
        }
        base = enrollment;
        title = enrollment.title;
      } else if (name && done && raw.type !== 'enrollment_basic') {
        base = { progress: 0 }; // a person who is not on the list yet
        title = name;
      } else {
        return { error: 'Enrollment atas nama siapa? Sebutkan namanya.' };
      }

      const patch = { ...base };
      steps.forEach((s) => {
        patch[s.column] = done ? base[s.column] || new Date() : null;
      });
      const after = enrollmentProgress(patch);
      const complete = after >= 100;
      if (raw.type === 'enrollment_basic' && !complete) {
        return { error: `Basic untuk ${title} dipilih setelah dikonfirmasi office OK` };
      }
      if (raw.type === 'enrollment_basic' && !basic) {
        return {
          error: 'Basic tidak dikenal. Pilihan: ' + overview.basics.map((b) => b.name).join(', '),
        };
      }
      // Basic only applies once the office has confirmed the enrollment.
      const basicId = complete && basic ? basic.id : null;

      const details = [];
      if (!enrollment) details.push('Enrollment baru');
      if (steps.length) details.push(`${labels}: ${done ? 'selesai ✓' : 'belum'}`);
      if (basicId) details.push(`Basic ${basic.name}`);

      const action = enrollment
        ? raw.type === 'enrollment_basic'
          ? { type: 'enrollment_basic', enrollment_id: enrollment.id, basic_id: basicId }
          : {
              type: 'enrollment_step',
              enrollment_id: enrollment.id,
              step: stepKey,
              done,
              basic_id: basicId,
            }
        : { type: 'enrollment_add', name, step: stepKey, done: true, basic_id: basicId };

      // Offer the Basic choice right in the preview when the person becomes complete.
      const askBasic = complete && !basicId && !(enrollment && enrollment.basic_id);
      return {
        action,
        preview: {
          pillar: 'Enrollment',
          title,
          detail: details.join(' · '),
          before: base.progress,
          after,
          ...(askBasic && overview.basics.length
            ? { basicOptions: overview.basics.map((b) => ({ id: b.id, name: b.name })) }
            : {}),
        },
      };
    }
    default:
      return { error: 'Aksi tidak dikenal' };
  }
}

async function propose(userId, rawText) {
  const text = typeof rawText === 'string' ? rawText.trim().replace(/\s+/g, ' ') : '';
  if (text.length < 2) throw ApiError.badRequest('Tulis atau ucapkan update progresmu dulu');
  if (text.length > MAX_INPUT) throw ApiError.badRequest(`Maksimal ${MAX_INPUT} karakter`);

  const overview = await overviewService.forUser(userId);
  const parser = env.openai.enabled ? aiParser : ruleParser;
  const parsed = await parser.parse(text, overview);

  const actions = [];
  const previews = [];
  const problems = [];
  for (const raw of parsed.actions.slice(0, MAX_ACTIONS)) {
    const result = normalise(raw, overview);
    if (result.error) {
      problems.push(result.error);
    } else {
      previews.push({ ...result.preview, index: actions.length });
      actions.push(result.action);
    }
  }

  let reply = parsed.reply;
  if (actions.length === 0 && !reply) {
    reply = problems[0] || 'Aku belum menemukan data yang perlu diupdate dari kalimat itu.';
  }

  const proposalId = actions.length
    ? await assistantLogs.create({ userId, inputText: text, engine: engineName(), actions })
    : null;

  return { proposalId, reply, previews, problems, engine: engineName() };
}

async function setSteps(userId, enrollmentId, step, done) {
  const keys = step === 'all' ? ENROLLMENT_STEPS.map((s) => s.key) : [step];
  let result;
  for (const key of keys) {
    result = await enrollmentService.setStep(userId, enrollmentId, key, done);
  }
  return result;
}

async function execute(userId, action, lpId) {
  switch (action.type) {
    case 'ppg_update':
      return ppgService.recordValue(userId, action.ppg_id, action.value, {
        source: 'ai',
        note: action.note,
      });
    case 'ls_pages':
      return lsService.recordPages(userId, action.book_id, action.pages, {
        mode: action.mode,
        source: 'ai',
      });
    case 'cs_hours':
      return csService.addHours(userId, { hours: action.hours, note: action.note }, 'ai');
    case 'enrollment_step':
      await setSteps(userId, action.enrollment_id, action.step, action.done);
      if (action.basic_id) {
        await enrollmentService.setBasic(userId, lpId, action.enrollment_id, action.basic_id);
      }
      return null;
    case 'enrollment_add': {
      const created = await enrollmentService.create(userId, { title: action.name });
      if (action.step) await setSteps(userId, created.id, action.step, true);
      if (action.basic_id) {
        await enrollmentService.setBasic(userId, lpId, created.id, action.basic_id);
      }
      return created;
    }
    case 'enrollment_basic':
      return enrollmentService.setBasic(userId, lpId, action.enrollment_id, action.basic_id);
    default:
      throw ApiError.badRequest('Aksi tidak dikenal');
  }
}

/**
 * Applies a stored proposal. Actions come from the database, never from the
 * client; the client may only pick a Basic (validated against the user's LP)
 * for an enrollment that becomes complete: `basics` = { [previewIndex]: basicId }.
 */
async function apply(userId, proposalId, basics = {}) {
  const id = Number.parseInt(String(proposalId), 10);
  if (!Number.isInteger(id) || id <= 0) throw ApiError.badRequest('Proposal tidak valid');
  const log = await assistantLogs.findForUser(id, userId);
  if (!log) throw ApiError.notFound('Proposal tidak ditemukan');
  if (log.applied_at) throw ApiError.badRequest('Update ini sudah disimpan');
  if (Date.now() - new Date(log.created_at).getTime() > 30 * 60 * 1000) {
    throw ApiError.badRequest('Proposal sudah kedaluwarsa, kirim ulang update-nya');
  }
  if (!(await assistantLogs.markApplied(id))) {
    throw ApiError.badRequest('Update ini sudah disimpan');
  }

  const stored = JSON.parse(log.actions_json || '[]');
  const applied = [];
  const failed = [];
  for (const [index, storedAction] of stored.entries()) {
    // Refresh between actions so several updates to one pillar build on each other.
    const overview = await overviewService.forUser(userId);
    const choice = Number(basics && typeof basics === 'object' ? basics[index] : NaN);
    // Only a Basic offered for this participant's LP may override the stored action.
    const validChoice = overview.basics.some((b) => b.id === choice);
    const raw =
      validChoice && String(storedAction.type).startsWith('enrollment')
        ? { ...storedAction, basic_id: choice }
        : storedAction;
    const { action, preview, error } = normalise(raw, overview);
    if (error) {
      failed.push(error);
      continue;
    }
    try {
      await execute(userId, action, overview.lpId);
      applied.push(preview);
    } catch (err) {
      failed.push(err.expose ? err.message : 'Gagal menyimpan salah satu update');
    }
  }
  return { applied, failed };
}

module.exports = { propose, apply, normalise };
