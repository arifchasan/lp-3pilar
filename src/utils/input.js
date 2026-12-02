'use strict';

const ApiError = require('./apiError');
const format = require('./format');

/**
 * Normalises separators in a typed number to a plain "1234.5":
 *   "74,5" / "74.5"                 decimal
 *   "1.000.000" / "1.500"           Indonesian thousands (dots)
 *   "1.250.000,50" / "1,250,000.50" thousands + decimal (the last separator is the decimal)
 * A single comma is always a decimal comma ("2,500" = 2,5), as in Indonesian.
 */
function normaliseSeparators(text) {
  const hasDot = text.includes('.');
  const hasComma = text.includes(',');
  if (hasDot && hasComma) {
    const decimal = text.lastIndexOf(',') > text.lastIndexOf('.') ? ',' : '.';
    const thousands = decimal === ',' ? /\./g : /,/g;
    return text.replace(thousands, '').replace(decimal, '.');
  }
  if (!hasDot && !hasComma) return text;
  const sep = hasDot ? '.' : ',';
  const parts = text.split(sep);
  const grouped =
    /^-?[1-9]\d{0,2}$/.test(parts[0]) && parts.slice(1).every((p) => /^\d{3}$/.test(p));
  if (parts.length > 2) return grouped ? parts.join('') : text; // "1.000.000"
  if (sep === '.' && grouped) return parts.join(''); // "1.500" = 1500
  return parts.join('.');
}

/** Parses user-typed numbers, accepting "Rp", spaces, decimal commas and thousand dots. */
function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const stripped = value
    .trim()
    .replace(/^rp\.?/i, '')
    .replace(/[\s_]/g, '');
  const cleaned = normaliseSeparators(stripped);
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
    throw ApiError.badRequest(
      `${label} harus di antara ${format.number(min)} dan ${format.number(max)}`,
    );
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
