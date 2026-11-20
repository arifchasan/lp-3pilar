'use strict';

const { FieldValidator } = require('../utils/validation');

function validateStatus(body = {}) {
  const validator = new FieldValidator();
  validator.enum('status', body.status, { label: 'Status', allowed: ['active', 'inactive'] });
  return validator.result();
}

function validateRole(body = {}) {
  const validator = new FieldValidator();
  validator.enum('role', body.role, { label: 'Role', allowed: ['user', 'admin'] });
  return validator.result();
}

function validateUserFilters(query = {}) {
  const validator = new FieldValidator();
  validator.string('search', query.search, {
    label: 'Search term',
    required: false,
    max: 120,
  });
  validator.enum('role', query.role, {
    label: 'Role filter',
    required: false,
    allowed: ['user', 'admin'],
  });
  validator.enum('status', query.status, {
    label: 'Status filter',
    required: false,
    allowed: ['active', 'inactive'],
  });
  return validator.result();
}

module.exports = { validateStatus, validateRole, validateUserFilters };
