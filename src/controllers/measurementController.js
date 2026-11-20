'use strict';

const measurementService = require('../services/measurementService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/pagination');
const { parseId } = require('../utils/params');
const { safeRedirect } = require('../utils/url');
const format = require('../utils/format');
const { validateMeasurement, validateDateRange } = require('../validators/measurementValidators');

function buildFilters(query = {}) {
  const { valid, errors, data } = validateDateRange(query);
  return {
    valid,
    errors,
    from: data.from ? `${data.from} 00:00:00` : undefined,
    to: data.to ? `${data.to} 23:59:59` : undefined,
    display: { from: query.from || '', to: query.to || '' },
  };
}

async function loadList(req, overrides = {}) {
  const filters = buildFilters(req.query);
  const { page, perPage } = parsePagination(req.query);
  const { items, pagination } = await measurementService.listForUser(req.user, {
    page,
    perPage,
    from: filters.from,
    to: filters.to,
  });

  return {
    title: 'Measurements',
    pageTitle: 'Measurements',
    items,
    pagination,
    filters: filters.display,
    filterErrors: filters.errors,
    errors: {},
    values: { measuredAt: format.toDateTimeInput(new Date()) },
    ...overrides,
  };
}

const index = asyncHandler(async (req, res) => {
  res.render('measurements/index', await loadList(req));
});

const create = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateMeasurement(req.body);

  if (!valid) {
    res.status(422).render(
      'measurements/index',
      await loadList(req, {
        errors,
        values: {
          weightKg: req.body.weightKg || '',
          heightCm: req.body.heightCm || '',
          notes: req.body.notes || '',
          measuredAt: req.body.measuredAt || '',
        },
      }),
    );
    return;
  }

  await measurementService.createForUser(req.user, data);
  req.setFlash('success', 'Measurement saved and your BMI recalculated.');
  const target = safeRedirect(req.body.returnTo, '/measurements');
  res.redirect(target === '/dashboard' ? '/dashboard' : '/measurements');
});

const showEdit = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  const measurement = await measurementService.getForUser(req.user, id);

  res.render('measurements/edit', {
    title: 'Edit measurement',
    pageTitle: 'Edit measurement',
    measurement,
    errors: {},
    values: {
      weightKg: measurement.weightKg,
      heightCm: measurement.heightCm,
      notes: measurement.notes,
      measuredAt: format.toDateTimeInput(measurement.measuredAt),
    },
  });
});

const update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  const measurement = await measurementService.getForUser(req.user, id);
  const { valid, errors, data } = validateMeasurement(req.body);

  if (!valid) {
    res.status(422).render('measurements/edit', {
      title: 'Edit measurement',
      pageTitle: 'Edit measurement',
      measurement,
      errors,
      values: {
        weightKg: req.body.weightKg || '',
        heightCm: req.body.heightCm || '',
        notes: req.body.notes || '',
        measuredAt: req.body.measuredAt || '',
      },
    });
    return;
  }

  await measurementService.updateForUser(req.user, id, data);
  req.setFlash('success', 'Measurement updated.');
  res.redirect('/measurements');
});

const destroy = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'Measurement');
  await measurementService.deleteForUser(req.user, id);
  req.setFlash('success', 'Measurement deleted.');
  res.redirect('/measurements');
});

const exportCsv = asyncHandler(async (req, res) => {
  const filters = buildFilters(req.query);
  const measurements = await measurementService.exportForUser(req.user, {
    from: filters.from,
    to: filters.to,
  });
  const filename = `bmi-measurements-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(`\uFEFF${measurementService.toCsv(measurements)}`);
});

module.exports = { index, create, showEdit, update, destroy, exportCsv };
