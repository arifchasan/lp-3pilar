'use strict';

const env = require('../config/env');
const ApiError = require('../utils/apiError');
const csRepository = require('../repositories/csRepository');
const { hoursProgress, weekStart } = require('../utils/progress');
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

function parseWeek(value) {
  if (!value) return weekStart();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) throw ApiError.badRequest('Format minggu tidak valid');
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest('Tanggal tidak valid');
  return weekStart(date);
}

async function addHours(userId, input, source = 'manual') {
  const hours = requireNumber(input.hours, 'Jam', { min: 0.25, max: 168 });
  const before = await summary(userId);
  await csRepository.add({
    userId,
    hours,
    weekStart: parseWeek(input.week_start),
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

module.exports = { summary, addHours, removeLog, logs, weekly, parseWeek };
