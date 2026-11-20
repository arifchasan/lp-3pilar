'use strict';

const database = require('../config/database');
const ApiError = require('../utils/apiError');
const measurementRepository = require('../repositories/measurementRepository');
const userRepository = require('../repositories/userRepository');
const {
  computeBmi,
  categoryFor,
  healthyWeightRange,
  healthyRangeProgress,
  targetProgress,
} = require('../models/bmi');
const { mapMeasurement } = require('../models/measurement');
const { buildPagination } = require('../utils/pagination');

const MIN_WEIGHT_KG = 20;
const MAX_WEIGHT_KG = 400;
const MIN_HEIGHT_CM = 80;
const MAX_HEIGHT_CM = 260;
const TREND_LIMIT = 30;

function shortDateLabel(isoDate) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(isoDate));
}

function resolveHeight(user, providedHeight) {
  const height = providedHeight ?? user.heightCm;
  if (!height) {
    throw ApiError.validation(
      { heightCm: 'Add your height so BMI can be calculated' },
      'A height is required to calculate BMI',
    );
  }
  return Number(height);
}

function buildMeasurementPayload(user, input) {
  const heightCm = resolveHeight(user, input.heightCm);
  const weightKg = Number(input.weightKg);
  const bmi = computeBmi(weightKg, heightCm);
  if (bmi === null) {
    throw ApiError.validation({ weightKg: 'Enter a valid weight' });
  }
  const category = categoryFor(bmi);
  const measuredAt = input.measuredAt ? new Date(input.measuredAt) : new Date();
  if (Number.isNaN(measuredAt.getTime())) {
    throw ApiError.validation({ measuredAt: 'Enter a valid date and time' });
  }

  return {
    userId: user.id,
    weightKg,
    heightCm,
    bmi,
    category: category.key,
    notes: input.notes?.trim() || null,
    measuredAt,
  };
}

async function createForUser(user, input) {
  const payload = buildMeasurementPayload(user, input);

  const measurementId = await database.withTransaction(async (connection) => {
    // Adapter so repositories can reuse the transaction connection.
    const executor = {
      execute: async (sql, params) => {
        const [result] = await connection.execute(sql, params);
        return result;
      },
    };
    const id = await measurementRepository.create(payload, executor);
    if (Number(user.heightCm) !== payload.heightCm) {
      await userRepository.updateHeight(user.id, payload.heightCm, executor);
    }
    return id;
  });

  const row = await measurementRepository.findById(measurementId, user.id);
  return mapMeasurement(row);
}

async function updateForUser(user, measurementId, input) {
  const existing = await measurementRepository.findById(measurementId, user.id);
  if (!existing) throw ApiError.notFound('Measurement not found');

  const payload = buildMeasurementPayload(
    { ...user, heightCm: user.heightCm ?? existing.height_cm },
    {
      weightKg: input.weightKg ?? existing.weight_kg,
      heightCm: input.heightCm ?? existing.height_cm,
      notes: input.notes ?? existing.notes,
      measuredAt: input.measuredAt ?? existing.measured_at,
    },
  );

  await measurementRepository.update(measurementId, payload);
  if (Number(user.heightCm) !== payload.heightCm) {
    await userRepository.updateHeight(user.id, payload.heightCm);
  }
  const row = await measurementRepository.findById(measurementId, user.id);
  return mapMeasurement(row);
}

async function deleteForUser(user, measurementId) {
  const removed = await measurementRepository.remove(measurementId, user.id);
  if (removed === 0) throw ApiError.notFound('Measurement not found');
}

async function listForUser(user, { page, perPage, from, to }) {
  const offset = (page - 1) * perPage;
  const [rows, total] = await Promise.all([
    measurementRepository.listForUser(user.id, { limit: perPage, offset, from, to }),
    measurementRepository.countForUser(user.id, { from, to }),
  ]);

  return {
    items: rows.map(mapMeasurement),
    pagination: buildPagination({ page, perPage, total }),
  };
}

async function getForUser(user, measurementId) {
  const row = await measurementRepository.findById(measurementId, user.id);
  if (!row) throw ApiError.notFound('Measurement not found');
  return mapMeasurement(row);
}

async function getDashboard(user) {
  const [rows, stats, trendRows] = await Promise.all([
    measurementRepository.listForUser(user.id, { limit: 8, offset: 0 }),
    measurementRepository.statsForUser(user.id),
    measurementRepository.trendForUser(user.id, TREND_LIMIT),
  ]);

  const recent = rows.map(mapMeasurement);
  const latest = recent[0] || null;
  const previous = recent[1] || null;
  const series = trendRows.map((row) => {
    const measurement = mapMeasurement(row);
    return { ...measurement, label: shortDateLabel(measurement.measuredAt) };
  });

  const last30 = series.slice(-30);
  const averageBmi =
    last30.length > 0 ? last30.reduce((sum, item) => sum + item.bmi, 0) / last30.length : null;

  const weightChange = latest && previous ? latest.weightKg - previous.weightKg : null;
  const bmiChange = latest && previous ? latest.bmi - previous.bmi : null;
  const healthyRange = latest ? healthyWeightRange(latest.heightCm) : null;
  const rangeProgress = latest ? healthyRangeProgress(latest.weightKg, latest.heightCm) : null;
  const goal =
    latest && user.targetWeightKg
      ? targetProgress(latest.weightKg, user.targetWeightKg, Number(stats?.first_weight))
      : null;

  return {
    latest,
    previous,
    recent,
    series,
    weightChange,
    bmiChange,
    averageBmi,
    healthyRange,
    rangeProgress,
    goal,
    totalMeasurements: Number(stats?.total ?? 0),
    firstMeasurementAt: stats?.first_at ? new Date(stats.first_at).toISOString() : null,
  };
}

async function exportForUser(user, { from, to } = {}) {
  const rows = await measurementRepository.listForUser(user.id, {
    limit: 10000,
    offset: 0,
    from,
    to,
  });
  return rows.map(mapMeasurement);
}

function toCsv(measurements) {
  const header = ['Date (UTC)', 'Weight (kg)', 'Height (cm)', 'BMI', 'Category', 'Notes'];
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  };
  const lines = measurements.map((item) =>
    [
      new Date(item.measuredAt).toISOString().slice(0, 16).replace('T', ' '),
      item.weightKg.toFixed(1),
      item.heightCm.toFixed(1),
      item.bmi.toFixed(1),
      item.categoryLabel,
      item.notes,
    ]
      .map(escape)
      .join(','),
  );
  return [header.map(escape).join(','), ...lines].join('\r\n');
}

module.exports = {
  createForUser,
  updateForUser,
  deleteForUser,
  listForUser,
  getForUser,
  getDashboard,
  exportForUser,
  toCsv,
  MIN_WEIGHT_KG,
  MAX_WEIGHT_KG,
  MIN_HEIGHT_CM,
  MAX_HEIGHT_CM,
};
