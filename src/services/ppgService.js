'use strict';

const env = require('../config/env');
const ApiError = require('../utils/apiError');
const ppgRepository = require('../repositories/ppgRepository');
const { ppgProgress } = require('../utils/progress');
const { requireNumber, requireText, optionalText } = require('../utils/input');

// Up to 1.000 triliun (e.g. revenue in rupiah); the columns are DECIMAL(18, 2).
const VALUE_LIMIT = { min: -1e15, max: 1e15 };

const METRIC_TYPES = Object.freeze({
  percent: { label: 'Persentase', hint: 'Isi langsung 0–100%' },
  increase: { label: 'Nilai naik', hint: 'Mis. menulis buku bab 0 → 18' },
  decrease: { label: 'Nilai turun', hint: 'Mis. berat badan 78 → 68 kg' },
});

function decorate(ppg) {
  if (!ppg) return null;
  const progress = ppgProgress(ppg);
  return {
    ...ppg,
    progress,
    achieved: progress >= 100,
    unitLabel: ppg.metric_type === 'percent' ? '%' : ppg.unit || '',
    typeLabel: METRIC_TYPES[ppg.metric_type]?.label || ppg.metric_type,
  };
}

async function listActive(userId) {
  return (await ppgRepository.listActive(userId)).map(decorate);
}

async function listArchived(userId) {
  return (await ppgRepository.listArchived(userId)).map(decorate);
}

async function getForUser(userId, id) {
  const ppg = await ppgRepository.findForUser(id, userId);
  if (!ppg) throw ApiError.notFound('PPG tidak ditemukan');
  return decorate(ppg);
}

async function canCreate(userId) {
  return (await ppgRepository.countActive(userId)) < env.program.maxActivePpg;
}

function parseDefinition(input) {
  const title = requireText(input.title, 'Judul PPG', { min: 3, max: 160 });
  const metricType = String(input.metric_type || '');
  if (!METRIC_TYPES[metricType]) throw ApiError.badRequest('Pilih jenis PPG');

  if (metricType === 'percent') {
    return { title, metricType, unit: '%', startValue: 0, targetValue: 100 };
  }

  const unit = optionalText(input.unit, 30);
  const startValue = requireNumber(input.start_value, 'Nilai awal', VALUE_LIMIT);
  const targetValue = requireNumber(input.target_value, 'Target', VALUE_LIMIT);
  if (metricType === 'increase' && targetValue <= startValue) {
    throw ApiError.badRequest('Untuk PPG naik, target harus lebih besar dari nilai awal');
  }
  if (metricType === 'decrease' && targetValue >= startValue) {
    throw ApiError.badRequest('Untuk PPG turun, target harus lebih kecil dari nilai awal');
  }
  return { title, metricType, unit, startValue, targetValue };
}

async function create(userId, input) {
  if (!(await canCreate(userId))) {
    throw ApiError.badRequest(
      `Kamu sudah punya ${env.program.maxActivePpg} PPG aktif. Selesaikan salah satu (100%) untuk membuat PPG baru.`,
    );
  }
  const definition = parseDefinition(input);
  const id = await ppgRepository.create({ userId, ...definition });
  return getForUser(userId, id);
}

async function updateDetails(userId, id, input) {
  const ppg = await getForUser(userId, id);
  const title = requireText(input.title, 'Judul PPG', { min: 3, max: 160 });
  let unit = ppg.unit;
  let startValue = Number(ppg.start_value);
  let targetValue = Number(ppg.target_value);
  if (ppg.metric_type !== 'percent') {
    unit = optionalText(input.unit, 30);
    if (input.start_value !== undefined) {
      startValue = requireNumber(input.start_value, 'Nilai awal', VALUE_LIMIT);
    }
    targetValue = requireNumber(input.target_value, 'Target', VALUE_LIMIT);
    if (ppg.metric_type === 'increase' && targetValue <= startValue) {
      throw ApiError.badRequest('Target harus lebih besar dari nilai awal');
    }
    if (ppg.metric_type === 'decrease' && targetValue >= startValue) {
      throw ApiError.badRequest('Target harus lebih kecil dari nilai awal');
    }
  }
  const achieved =
    ppgProgress({ ...ppg, start_value: startValue, target_value: targetValue }) >= 100;
  await ppgRepository.updateDetails(id, {
    title,
    unit,
    startValue,
    targetValue,
    achievedAt: achieved ? ppg.achieved_at || new Date() : null,
  });
  return getForUser(userId, id);
}

function validateValue(ppg, rawValue) {
  if (ppg.metric_type === 'percent') {
    return requireNumber(rawValue, 'Persentase', { min: 0, max: 100 });
  }
  return requireNumber(rawValue, 'Nilai', VALUE_LIMIT);
}

async function recordValue(userId, id, rawValue, { note = null, source = 'manual' } = {}) {
  const ppg = await getForUser(userId, id);
  if (ppg.archived_at) throw ApiError.badRequest('PPG ini sudah diarsipkan');
  const value = validateValue(ppg, rawValue);
  const progress = ppgProgress({ ...ppg, current_value: value });
  const achievedAt = progress >= 100 ? ppg.achieved_at || new Date() : null;
  await ppgRepository.setValue(id, value, achievedAt);
  await ppgRepository.addUpdate({ ppgId: id, value, note: optionalText(note), source });
  return { before: ppg, after: await getForUser(userId, id) };
}

/** Archive an achieved PPG so its slot frees up for a new one. */
async function complete(userId, id) {
  const ppg = await getForUser(userId, id);
  if (!ppg.achieved) {
    throw ApiError.badRequest('PPG baru bisa diselesaikan setelah mencapai 100%');
  }
  if (!ppg.archived_at) await ppgRepository.archive(id);
  return ppg;
}

async function remove(userId, id) {
  const ppg = await getForUser(userId, id);
  await ppgRepository.remove(ppg.id);
  return ppg;
}

async function history(ppgId) {
  return ppgRepository.listUpdates(ppgId);
}

module.exports = {
  METRIC_TYPES,
  decorate,
  listActive,
  listArchived,
  getForUser,
  canCreate,
  create,
  updateDetails,
  recordValue,
  complete,
  remove,
  history,
  validateValue,
};
