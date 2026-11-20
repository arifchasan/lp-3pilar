'use strict';

const { FieldValidator } = require('../utils/validation');
const { MIN_HEIGHT_CM, MAX_HEIGHT_CM } = require('../services/measurementService');

function validateLogin(body = {}) {
  const validator = new FieldValidator();
  validator.email('email', body.email, { label: 'Email address' });
  validator.string('password', body.password, {
    label: 'Password',
    required: true,
    min: 1,
    max: 128,
  });
  return validator.result();
}

function validateRegister(body = {}) {
  const validator = new FieldValidator();
  validator.string('name', body.name, { label: 'Full name', min: 2, max: 120 });
  validator.email('email', body.email, { label: 'Email address' });
  validator.password('password', body.password, { label: 'Password' });
  validator.match('confirmPassword', body.confirmPassword, body.password, 'Passwords do not match');
  validator.number('heightCm', body.heightCm, {
    label: 'Height',
    required: false,
    min: MIN_HEIGHT_CM,
    max: MAX_HEIGHT_CM,
    decimals: 1,
  });
  return validator.result();
}

function validateChangePassword(body = {}) {
  const validator = new FieldValidator();
  validator.string('currentPassword', body.currentPassword, {
    label: 'Current password',
    required: true,
    min: 1,
    max: 128,
  });
  validator.password('newPassword', body.newPassword, { label: 'New password' });
  validator.match(
    'confirmPassword',
    body.confirmPassword,
    body.newPassword,
    'Passwords do not match',
  );
  if (body.currentPassword && body.newPassword && body.currentPassword === body.newPassword) {
    validator.fail('newPassword', 'Choose a password different from your current one');
  }
  return validator.result();
}

module.exports = { validateLogin, validateRegister, validateChangePassword };
