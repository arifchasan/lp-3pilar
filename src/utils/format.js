'use strict';

const numberFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});

function number(value) {
  if (value === null || value === undefined || value === '') return '–';
  return numberFormatter.format(Number(value));
}

function percent(value) {
  return `${numberFormatter.format(Math.round(Number(value) || 0))}%`;
}

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function date(value) {
  const d = toDate(value);
  return d ? dateFormatter.format(d) : '–';
}

function dateTime(value) {
  const d = toDate(value);
  return d ? dateTimeFormatter.format(d) : '–';
}

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function firstName(name = '') {
  return String(name).trim().split(/\s+/)[0] || '';
}

/** Escapes characters that would break out of a JSON blob embedded in HTML. */
function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

const dayMonthFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const monthYearFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Desember 2026" for a YYYY-MM-DD date. */
function monthYear(iso) {
  const d = new Date(`${String(iso || '').slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '–' : monthYearFormatter.format(d);
}

/** "26 Okt – 1 Nov 2026" for the Monday–Sunday week starting at `mondayIso`. */
function weekRange(mondayIso) {
  const start = new Date(`${mondayIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return '–';
  const end = new Date(start.getTime() + 6 * 86400000);
  return `${dayMonthFormatter.format(start)} – ${dayMonthFormatter.format(end)} ${end.getUTCFullYear()}`;
}

module.exports = {
  number,
  percent,
  date,
  dateTime,
  weekRange,
  monthYear,
  initials,
  firstName,
  safeJson,
};
