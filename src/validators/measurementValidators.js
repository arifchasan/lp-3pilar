'use strict';

const { FieldValidator } = require('../utils/validation');
const {
  MIN_WEIGHT_KG,
  MAX_WEIGHT_KG,
  MIN_HEIGHT_CM,
  MAX_HEIGHT_CM,
} = require('../services/measurementService');

function validateMeasurement(body = {}) {
  const validator = new FieldValidator();
  validator.number('weightKg', body.weightKg, {
    label: 'Weight',
    min: MIN_WEIGHT_KG,
    max: MAX_WEIGHT_KG,
    decimals: 1,
  });
  validator.number('heightCm', body.heightCm, {
    label: 'Height',
    required: false,
    min: MIN_HEIGHT_CM,
    max: MAX_HEIGHT_CM,
    decimals: 1,
  });
  validator.string('notes', body.notes, {
    label: 'Notes',
    required: false,
    max: 500,
  });
  validator.dateTime('measuredAt', body.measuredAt, {
    label: 'Measurement date and time',
    required: false,
  });

  if (!body.measuredAt) {
    validator.data.measuredAt = new Date();
  }
  if (!body.heightCm) {
    delete validator.data.heightCm;
  }

  return validator.result();
}

function validateDateRange(query = {}) {
  const validator = new FieldValidator();
  validator.date('from', query.from, { label: 'From date', dateOnly: true });
  validator.date('to', query.to, { label: 'To date', dateOnly: true });

  if (validator.valid && query.from && query.to) {
    const from = new Date(`${query.from}T00:00:00.000Z`);
    const to = new Date(`${query.to}T23:59:59.999Z`);
    if (from > to) validator.fail('from', 'The start date must be before the end date');
  }

  return validator.result();
}

module.exports = { validateMeasurement, validateDateRange };
