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

// Relationship PPGs (hubungan, relasi, keluarga, …) are a plain percentage.
const RELATIONSHIP_PATTERN =
  /\b(hubungan|relasi|relationship|keluarga|pasangan|suami|istri|pernikahan|rumah\s*tangga|pacar(an)?|persahabatan|pertemanan|silaturah?mi|orang\s*tua|marriage|family|friendship)\b/i;

function isRelationshipPpg(title) {
  return RELATIONSHIP_PATTERN.test(String(title || ''));
}

/**
 * Progress of a PPG towards its declaration. Percent PPGs are stored with
 * start 0 and target 100.
 *   Relationship: a plain percentage of the declaration, ignoring the start
 *     value: 80% => 80%; 4 -> 10, now 8 => 8/10 = 80%.
 *   Others: the change achieved over the change declared:
 *     decrease 78 -> 68, now 74 => (74-78)/(68-78) = 40%
 *     increase  0 -> 18, now 9  => 50%
 */
function rawPpgProgress({
  title,
  metric_type: type,
  start_value: start,
  target_value: target,
  current_value: current,
}) {
  const now = Number(current);
  if (isRelationshipPpg(title)) {
    if (type === 'decrease') {
      return now <= 0 ? 100 : clampPercent((Number(target) / now) * 100);
    }
    if (!Number(target)) return 0;
    return clampPercent((now / Number(target)) * 100);
  }
  const span = Number(target) - Number(start);
  if (span === 0) return now === Number(target) ? 100 : 0;
  return clampPercent(((now - Number(start)) / span) * 100);
}

function ppgProgress(ppg) {
  return round1(rawPpgProgress(ppg));
}

// One check per enrollment: the office has confirmed it.
const ENROLLMENT_STEPS = Object.freeze([
  { key: 'office', column: 'office_ok_at', label: 'Sudah konfirmasi office OK' },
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
 * An enrollment counts once the month of its Basic has arrived (Basic
 * Desember counts from 1 December). Without a Basic it does not count yet;
 * a Basic without a known month counts as soon as it is chosen.
 */
function enrollmentCounts(enrollment, today = todayIso()) {
  if (!enrollment.basic_id && !enrollment.basic_name) return false;
  const startsOn = enrollment.basic_starts_on;
  return !startsOn || String(startsOn).slice(0, 10) <= today;
}

/**
 * Enrollment pillar: each counted enrollment (person) is worth 1 when all
 * four steps are done. With a target of N people, progress = sum / N.
 * Without a target it falls back to the average of the existing enrollments.
 */
function enrollmentOverall(enrollments, target, today = todayIso()) {
  const values = enrollments.map((e) => {
    if (!enrollmentCounts(e, today)) return 0;
    return e.progress !== undefined ? e.progress : enrollmentProgress(e);
  });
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
 * Share of the declaration that should be reached by now: week / totalWeeks
 * (week 6 of 13 => 6/13). Before the start it counts as week 1; without a
 * start date it is 1 (the whole declaration).
 */
function paceRatio(startDate, totalWeeks, today = new Date()) {
  const position = programWeek(startDate, totalWeeks, today);
  if (!position) return 1;
  return Math.max(1, position.week) / position.total;
}

/**
 * Result against the declaration due by this week, capped at 100%:
 * progress% / (week / totalWeeks). Declared 13, week 6 of 13 => 6 due;
 * 6 done => 100%, 3 done => 50%.
 */
function paceScore(progressPercent, ratio) {
  if (!(ratio > 0)) return round1(clampPercent(progressPercent));
  return round1(clampPercent(Number(progressPercent) / ratio));
}

/** A PPG's value in the score: relationship PPGs as they are, others against the pace. */
function ppgScore(ppg, ratio) {
  const progress = rawPpgProgress(ppg);
  return isRelationshipPpg(ppg.title) ? round1(progress) : paceScore(progress, ratio);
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
  enrollmentCounts,
  lsOverall,
  isRelationshipPpg,
  paceRatio,
  paceScore,
  ppgScore,
  weekStart,
  ENROLLMENT_STEPS,
};
