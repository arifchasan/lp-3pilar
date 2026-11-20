'use strict';

const measurementService = require('../../services/measurementService');
const ApiError = require('../../utils/apiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePagination } = require('../../utils/pagination');
const { parseId } = require('../../utils/params');
const {
  validateMeasurement,
  validateDateRange,
} = require('../../validators/measurementValidators');

function dateBounds(query = {}) {
  const { valid, errors, data } = validateDateRange(query);
  if (!valid) throw ApiError.validation(errors);
  return {
    from: data.from ? `${data.from} 00:00:00` : undefined,
    to: data.to ? `${data.to} 23:59:59` : undefined,
  };
}

const list = asyncHandler(async (req, res) => {
  const { page, perPage } = parsePagination(req.query);
  const { items, pagination } = await measurementService.listForUser(req.user, {
    page,
    perPage,
    ...dateBounds(req.query),
  });
  res.json({ data: items, meta: { pagination } });
});

const summary = asyncHandler(async (req, res) => {
  const dashboard = await measurementService.getDashboard(req.user);
  res.json({
    data: {
      latest: dashboard.latest,
      previous: dashboard.previous,
      series: dashboard.series,
      averageBmi: dashboard.averageBmi,
      totalMeasurements: dashboard.totalMeasurements,
      healthyRange: dashboard.healthyRange,
      rangeProgress: dashboard.rangeProgress,
      goal: dashboard.goal,
    },
  });
});

const show = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  const measurement = await measurementService.getForUser(req.user, id);
  res.json({ data: measurement });
});

const create = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateMeasurement(req.body);
  if (!valid) throw ApiError.validation(errors);

  const measurement = await measurementService.createForUser(req.user, data);
  res.status(201).location(`/api/v1/measurements/${measurement.id}`).json({ data: measurement });
});

const update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  const existing = await measurementService.getForUser(req.user, id);

  const merged = {
    weightKg: req.body.weightKg ?? existing.weightKg,
    heightCm: req.body.heightCm ?? existing.heightCm,
    notes: req.body.notes ?? existing.notes,
    measuredAt: req.body.measuredAt ?? existing.measuredAt,
  };
  const { valid, errors, data } = validateMeasurement(merged);
  if (!valid) throw ApiError.validation(errors);

  const measurement = await measurementService.updateForUser(req.user, id, data);
  res.json({ data: measurement });
});

const destroy = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  await measurementService.deleteForUser(req.user, id);
  res.status(204).end();
});

module.exports = { list, summary, show, create, update, destroy };
