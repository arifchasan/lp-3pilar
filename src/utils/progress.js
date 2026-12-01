'use strict';

/**
 * Pure progress calculations shared by the dashboard, services and the AI
 * assistant. Every function returns a percentage between 0 and 100.
 */

function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * PPG progress. Works for all three metric types because percent PPGs are
 * stored with start 0 and target 100:
 *   decrease 78 -> 68, current 74  => (74-78)/(68-78) = 40%
 *   increase  0 -> 18, current 9   => 50%
 */
function ppgProgress({ start_value: start, target_value: target, current_value: current }) {
  const span = Number(target) - Number(start);
  if (span === 0) return Number(current) === Number(target) ? 100 : 0;
  return round1(clampPercent(((Number(current) - Number(start)) / span) * 100));
}

const ENROLLMENT_STEPS = Object.freeze([
  { key: 'form', column: 'form_at', label: 'Isi Form' },
  { key: 'dp', column: 'dp_at', label: 'DP' },
  { key: 'pr', column: 'pr_at', label: 'PR' },
  { key: 'pelunasan', column: 'pelunasan_at', label: 'Pelunasan' },
]);

function enrollmentProgress(enrollment) {
  const done = ENROLLMENT_STEPS.filter((step) => Boolean(enrollment[step.column])).length;
  return round1((done / ENROLLMENT_STEPS.length) * 100);
}

function hoursProgress(totalHours, targetHours) {
  if (!targetHours) return 0;
  return round1(clampPercent((Number(totalHours) / Number(targetHours)) * 100));
}

function bookProgress({ pages_read: read, total_pages: total }) {
  if (!total) return 0;
  return round1(clampPercent((Number(read) / Number(total)) * 100));
}

/**
 * Enrollment pillar: each enrollment (person) is worth 1 when all four steps
 * are done. With a target of N people, progress = sum / N. Without a target
 * it falls back to the average of the existing enrollments.
 */
function enrollmentOverall(enrollments, target) {
  const values = enrollments.map((e) =>
    e.progress !== undefined ? e.progress : enrollmentProgress(e),
  );
  if (target > 0) {
    return round1(clampPercent(values.reduce((sum, v) => sum + v, 0) / target));
  }
  return values.length ? round1(values.reduce((sum, v) => sum + v, 0) / values.length) : 0;
}

/**
 * Leadership study pillar: finished books + fraction of the current book,
 * divided by the target number of books. Without a target: the current
 * book's progress, or 100 when only finished books remain.
 */
function lsOverall(books, target) {
  const finished = books.filter((b) => b.finished_at).length;
  const active = books.find((b) => !b.finished_at);
  const activeProgress = active ? bookProgress(active) : 0;
  if (target > 0) {
    return round1(clampPercent(((finished + activeProgress / 100) / target) * 100));
  }
  if (active) return activeProgress;
  return finished ? 100 : 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Which program week `today` falls in, counted in whole weeks from the LP's
 * start date (week 1 = its first 7 days), capped at `totalWeeks`.
 * Returns null when no start date is set; week 0 means not started yet.
 */
function programWeek(startDate, totalWeeks, today = new Date()) {
  if (!startDate || !(totalWeeks > 0)) return null;
  const start = new Date(`${startDate}T00:00:00`).getTime();
  if (Number.isNaN(start)) return null;
  const days = Math.floor((today.getTime() - start) / DAY_MS);
  const week = days < 0 ? 0 : Math.min(totalWeeks, Math.floor(days / 7) + 1);
  return { week, total: totalWeeks, left: totalWeeks - week };
}

/**
 * The progress that should be reached by the end of the current program
 * week: week / totalWeeks (e.g. week 6 of 13 => 46%). Null without a start date.
 */
function expectedProgress(startDate, totalWeeks, today = new Date()) {
  const position = programWeek(startDate, totalWeeks, today);
  if (!position) return null;
  return round1((position.week / position.total) * 100);
}

/** on-track / warning (≤10 points behind) / behind, or null without a period. */
function progressStatus(actual, expected) {
  if (expected === null || expected === undefined) return null;
  const gap = round1(actual - expected);
  if (gap >= 0) return { key: 'on-track', label: 'On track', gap };
  if (gap >= -10) return { key: 'warning', label: 'Sedikit tertinggal', gap };
  return { key: 'behind', label: 'Tertinggal', gap };
}

/** Monday (UTC date string YYYY-MM-DD) of the week that contains `date`. */
function weekStart(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7; // Sunday => 7
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d.toISOString().slice(0, 10);
}

const jakartaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in Jakarta as YYYY-MM-DD (the server may run in UTC). */
function todayIso(now = new Date()) {
  return jakartaDay.format(now);
}

module.exports = {
  todayIso,
  programWeek,
  clampPercent,
  round1,
  ppgProgress,
  enrollmentProgress,
  hoursProgress,
  bookProgress,
  enrollmentOverall,
  lsOverall,
  expectedProgress,
  progressStatus,
  weekStart,
  ENROLLMENT_STEPS,
};
