'use strict';

const { FieldValidator } = require('../utils/validation');
const {
  MIN_HEIGHT_CM,
  MAX_HEIGHT_CM,
  MIN_WEIGHT_KG,
  MAX_WEIGHT_KG,
} = require('../services/measurementService');

function validateProfile(body = {}) {
  const validator = new FieldValidator();
  validator.string('name', body.name, { label: 'Full name', min: 2, max: 120 });
  validator.number('heightCm', body.heightCm, {
    label: 'Height',
    min: MIN_HEIGHT_CM,
    max: MAX_HEIGHT_CM,
    decimals: 1,
  });
  validator.number('targetWeightKg', body.targetWeightKg, {
    label: 'Target weight',
    required: false,
    min: MIN_WEIGHT_KG,
    max: MAX_WEIGHT_KG,
    decimals: 1,
  });
  validator.date('birthDate', body.birthDate, { label: 'Date of birth', dateOnly: true });

  if (!body.targetWeightKg) delete validator.data.targetWeightKg;
  if (!body.birthDate) delete validator.data.birthDate;

  return validator.result();
}

module.exports = { validateProfile };
