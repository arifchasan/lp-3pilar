'use strict';

const env = require('../config/env');
const ApiError = require('../utils/apiError');
const csRepository = require('../repositories/csRepository');
const { hoursProgress, weekStart, todayIso } = require('../utils/progress');
const { requireNumber, optionalText } = require('../utils/input');

async function summary(userId) {
  const total = await csRepository.totalHours(userId);
  const target = env.program.csTargetHours;
  return {
    total,
    target,
    remaining: Math.max(0, Math.round((target - total) * 100) / 100),
    progress: hoursProgress(total, target),
  };
}

/**
 * The day the service happened (YYYY-MM-DD, today in Jakarta by default) and
 * the Monday of its week, which the weekly list groups by.
 */
function parseDate(value) {
  const iso = value ? String(value).trim() : todayIso();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw ApiError.badRequest('Format tanggal tidak valid');
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime()) || date.getDate() !== Number(match[3])) {
    throw ApiError.badRequest('Tanggal tidak valid');
  }
  return { activityDate: iso, weekStart: weekStart(date) };
}

async function addHours(userId, input, source = 'manual') {
  const hours = requireNumber(input.hours, 'Jam', { min: 0.25, max: 168 });
  const before = await summary(userId);
  await csRepository.add({
    userId,
    hours,
    ...parseDate(input.date || input.week_start),
    note: optionalText(input.note),
    source,
  });
  return { hours, before, after: await summary(userId) };
}

async function removeLog(userId, id) {
  const removed = await csRepository.removeForUser(id, userId);
  if (!removed) throw ApiError.notFound('Catatan CS tidak ditemukan');
}

async function logs(userId) {
  return csRepository.listLogs(userId);
}

async function weekly(userId) {
  return csRepository.weeklyTotals(userId);
}

module.exports = { summary, addHours, removeLog, logs, weekly, parseDate };
