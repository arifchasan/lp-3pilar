'use strict';

const ApiError = require('./apiError');

/** Parses user-typed numbers, accepting Indonesian decimal commas ("74,5"). */
function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function requireNumber(value, label, { min = -1e9, max = 1e9, integer = false } = {}) {
  const parsed = parseNumber(value);
  if (parsed === null) throw ApiError.badRequest(`${label} harus berupa angka`);
  if (integer && !Number.isInteger(parsed)) {
    throw ApiError.badRequest(`${label} harus bilangan bulat`);
  }
  if (parsed < min || parsed > max) {
    throw ApiError.badRequest(`${label} harus di antara ${min} dan ${max}`);
  }
  return parsed;
}

function requireText(value, label, { min = 1, max = 160 } = {}) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (text.length < min) throw ApiError.badRequest(`${label} wajib diisi`);
  if (text.length > max) throw ApiError.badRequest(`${label} maksimal ${max} karakter`);
  return text;
}

function optionalText(value, max = 500) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, max) : null;
}

function parseId(value) {
  const id = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isInteger(id) || id <= 0 || String(id) !== String(value).trim()) {
    throw ApiError.notFound('Data tidak ditemukan');
  }
  return id;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normaliseEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!email || email.length > 191 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

module.exports = { parseNumber, requireNumber, requireText, optionalText, parseId, normaliseEmail };
