'use strict';

/**
 * Small validation toolkit shared by all validators.
 * Returns a stable { valid, errors, data } shape so controllers and API
 * responses can treat HTML forms and JSON requests identically.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EARLIEST_DATE = new Date('1900-01-01T00:00:00.000Z');

function isEmpty(value) {
  return (
    value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
  );
}

function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;
  return Number(value.trim().replace(',', '.'));
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

class FieldValidator {
  constructor() {
    this.errors = {};
    this.data = {};
  }

  get valid() {
    return Object.keys(this.errors).length === 0;
  }

  fail(field, message) {
    if (!this.errors[field]) this.errors[field] = message;
    return this;
  }

  result() {
    return { valid: this.valid, errors: this.errors, data: this.data };
  }

  string(
    field,
    value,
    {
      label = field,
      required = true,
      min = 1,
      max = 255,
      pattern,
      patternMessage,
      lowercase = false,
    } = {},
  ) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    let text = String(value).trim();
    if (lowercase) text = text.toLowerCase();
    if (text.length < min) this.fail(field, `${label} must be at least ${min} characters`);
    if (text.length > max) this.fail(field, `${label} must be at most ${max} characters`);
    if (pattern && !pattern.test(text)) {
      this.fail(field, patternMessage || `${label} is not valid`);
    }
    this.data[field] = text;
    return text;
  }

  email(field, value, { required = true, label = 'Email address' } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    const text = String(value).trim().toLowerCase();
    if (text.length > 191) this.fail(field, `${label} must be at most 191 characters`);
    else if (!EMAIL_PATTERN.test(text)) this.fail(field, `Enter a valid ${label.toLowerCase()}`);
    this.data[field] = text;
    return text;
  }

  password(field, value, { label = 'Password', required = true } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    const text = String(value);
    if (text.length < 10) this.fail(field, `${label} must be at least 10 characters`);
    if (text.length > 128) this.fail(field, `${label} must be at most 128 characters`);
    if (!/[A-Za-z]/.test(text) || !/\d/.test(text)) {
      this.fail(field, `${label} must contain at least one letter and one number`);
    }
    this.data[field] = text;
    return text;
  }

  match(field, value, expected, message = 'Values do not match', { required = true } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, 'Please confirm the value');
      return false;
    }
    if (String(value) !== String(expected ?? '')) {
      this.fail(field, message);
      return false;
    }
    return true;
  }

  number(
    field,
    value,
    {
      label = field,
      required = true,
      min = Number.NEGATIVE_INFINITY,
      max = Number.POSITIVE_INFINITY,
      decimals = 2,
    } = {},
  ) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    const number = toNumber(value);
    if (!Number.isFinite(number)) {
      this.fail(field, `${label} must be a number`);
      return null;
    }
    if (number < min || number > max) {
      this.fail(field, `${label} must be between ${min} and ${max}`);
      return null;
    }
    const rounded = round(number, decimals);
    this.data[field] = rounded;
    return rounded;
  }

  date(field, value, { label = field, required = false, dateOnly = false } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    const text = String(value).trim();
    const date = new Date(dateOnly ? `${text.slice(0, 10)}T00:00:00.000Z` : text);
    if (Number.isNaN(date.getTime())) {
      this.fail(field, `${label} is not a valid date`);
      return null;
    }
    if (date < EARLIEST_DATE) {
      this.fail(field, `${label} must be after 1 January 1900`);
      return null;
    }
    const today = new Date();
    if (dateOnly && date > today) {
      this.fail(field, `${label} cannot be in the future`);
      return null;
    }
    this.data[field] = dateOnly ? text.slice(0, 10) : date;
    return dateOnly ? text.slice(0, 10) : date;
  }

  dateTime(field, value, { label = field, required = false, allowFutureMinutes = 5 } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      return null;
    }
    const date = new Date(String(value).trim());
    if (Number.isNaN(date.getTime())) {
      this.fail(field, `${label} is not a valid date and time`);
      return null;
    }
    if (date < EARLIEST_DATE) {
      this.fail(field, `${label} must be after 1 January 1900`);
      return null;
    }
    if (date.getTime() > Date.now() + allowFutureMinutes * 60 * 1000) {
      this.fail(field, `${label} cannot be in the future`);
      return null;
    }
    this.data[field] = date;
    return date;
  }

  enum(field, value, { allowed, label = field, required = true, fallback = null } = {}) {
    if (isEmpty(value)) {
      if (required) this.fail(field, `${label} is required`);
      else if (fallback !== null) this.data[field] = fallback;
      return null;
    }
    const text = String(value);
    if (!allowed.includes(text)) {
      this.fail(field, `${label} must be one of: ${allowed.join(', ')}`);
      return null;
    }
    this.data[field] = text;
    return text;
  }

  boolean(field, value) {
    const normalized = ['true', '1', 'on', 'yes'].includes(String(value).toLowerCase());
    this.data[field] = normalized;
    return normalized;
  }
}

module.exports = { FieldValidator, isEmpty, EMAIL_PATTERN };
