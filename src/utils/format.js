'use strict';

const DEFAULT_LOCALE = 'en-GB';

/**
 * Formatting helpers exposed to EJS views. Timestamps are stored and displayed
 * as UTC wall-clock time so every environment renders identical values.
 */
function formatNumber(value, decimals = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat(DEFAULT_LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(number);
}

function formatBmi(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(1) : '—';
}

function formatWeight(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(1)} kg` : '—';
}

function formatHeight(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(0)} cm` : '—';
}

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value, style = 'medium') {
  const date = toDate(value);
  if (!date) return '—';
  const options =
    style === 'long'
      ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, options).format(date);
}

function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return `${new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)} · ${new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date)} UTC`;
}

function toDateTimeInput(value) {
  const date = toDate(value) || new Date();
  return date.toISOString().slice(0, 16);
}

function toDateInput(value) {
  const date = toDate(value);
  return date ? date.toISOString().slice(0, 10) : '';
}

function percent(value, decimals = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(decimals)}%` : '—';
}

function signed(value, decimals = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const formatted = Math.abs(number).toFixed(decimals);
  if (number === 0) return `0.${'0'.repeat(decimals)}`;
  return `${number > 0 ? '+' : '−'}${formatted}`;
}

module.exports = {
  formatNumber,
  formatBmi,
  formatWeight,
  formatHeight,
  formatDate,
  formatDateTime,
  toDateInput,
  toDateTimeInput,
  percent,
  signed,
};
