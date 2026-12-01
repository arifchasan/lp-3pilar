'use strict';

const env = require('../config/env');
const format = require('../utils/format');
const userRepository = require('../repositories/userRepository');
const leaderboardRepository = require('../repositories/leaderboardRepository');
const {
  ppgProgress,
  enrollmentProgress,
  hoursProgress,
  bookProgress,
  round1,
  enrollmentOverall,
  lsOverall,
  expectedProgress,
  progressStatus,
} = require('../utils/progress');

// LS is still tracked and shown, but does not count towards the overall score.
const PILLARS = Object.freeze([
  { key: 'ppg', label: 'PPG', tone: 'ppg', inScore: true },
  { key: 'enrollment', label: 'Enrollment', tone: 'enroll', inScore: true },
  { key: 'cs', label: 'CS', tone: 'cs', inScore: true },
  { key: 'ls', label: 'LS', tone: 'ls', inScore: false },
]);
const SCORED_KEYS = PILLARS.filter((p) => p.inScore).map((p) => p.key);

const TYPE_LABELS = { percent: 'Persentase', increase: 'Nilai naik', decrease: 'Nilai turun' };

function average(values) {
  return values.length ? round1(values.reduce((sum, v) => sum + v, 0) / values.length) : 0;
}

function groupBy(rows, key = 'user_id') {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row[key])) map.set(row[key], []);
    map.get(row[key]).push(row);
  }
  return map;
}

/**
 * Overall score = average of PPG, Enrollment and CS (each 0–100):
 *   PPG        average of active PPGs
 *   Enrollment completed enrollments (fractional) / enroll target
 *   CS         hours / target
 * LS ((finished books + current book fraction) / target books) is reported
 * alongside but excluded from the score.
 *
 * Each participant also gets a detailed report: starting point ("sebelumnya"),
 * declaration ("deklarasi"), current state ("sekarang") and progress per item,
 * compared with the progress expected by today for their LP's period.
 */
function scoreParticipants(users, data, expectedByLp = new Map()) {
  const ppgs = groupBy(data.ppgs);
  const enrollments = groupBy(data.enrollments);
  const books = groupBy(data.books);
  const cs = new Map(data.cs.map((row) => [row.user_id, row]));

  return users.map((user) => {
    const userPpgs = ppgs.get(user.id) || [];
    const userEnrollments = enrollments.get(user.id) || [];
    const userBooks = books.get(user.id) || [];
    const csRow = cs.get(user.id);
    const csTotal = Number(csRow?.total || 0);
    const activeBook = userBooks.find((b) => !b.finished_at) || null;

    const breakdown = {
      ppg: average(userPpgs.map(ppgProgress)),
      enrollment: enrollmentOverall(userEnrollments, user.enroll_target),
      cs: hoursProgress(csTotal, env.program.csTargetHours),
      ls: lsOverall(userBooks, user.ls_target_books),
    };
    const score = average(SCORED_KEYS.map((key) => breakdown[key]));
    const expected = expectedByLp.get(user.lp_id) ?? null;
    const enrollmentItems = userEnrollments.map((e) => ({
      title: e.title,
      progress: enrollmentProgress(e),
      basic: e.basic_name || null,
    }));

    return {
      id: user.id,
      name: user.name,
      initials: format.initials(user.name),
      lpId: user.lp_id,
      lpCode: user.lp_code,
      sgId: user.sg_id,
      sgName: user.sg_name,
      breakdown,
      score,
      expected,
      status: progressStatus(score, expected),
      detail: {
        ppg: userPpgs.map((ppg) => ({
          title: ppg.title,
          type: TYPE_LABELS[ppg.metric_type] || ppg.metric_type,
          unit: ppg.metric_type === 'percent' ? '%' : ppg.unit || '',
          before: Number(ppg.start_value),
          declared: Number(ppg.target_value),
          now: Number(ppg.current_value),
          progress: ppgProgress(ppg),
        })),
        enrollment: {
          declared: user.enroll_target || null,
          completed: enrollmentItems.filter((e) => e.progress >= 100).length,
          inProgress: enrollmentItems.filter((e) => e.progress > 0 && e.progress < 100).length,
          items: enrollmentItems,
        },
        cs: {
          declared: env.program.csTargetHours,
          now: csTotal,
          lastWeek: Number(csRow?.recent || 0),
        },
        ls: {
          declared: user.ls_target_books || null,
          finished: userBooks.filter((b) => b.finished_at).length,
          active: activeBook
            ? {
                title: activeBook.title,
                pagesRead: activeBook.pages_read,
                totalPages: activeBook.total_pages,
                progress: bookProgress(activeBook),
              }
            : null,
        },
      },
    };
  });
}

/**
 * Standard competition ranking (1, 2, 2, 4) on `score`, ties shown by name.
 * Groups/LPs without members are listed last without a rank.
 */
function rank(items, label = 'name') {
  // Copy so ranking one list (e.g. SG) never overwrites another list's rank (e.g. LP).
  const copies = items.map((item) => ({ ...item }));
  const isEmpty = (item) => item.members === 0;
  const sorted = copies
    .filter((item) => !isEmpty(item))
    .sort((a, b) => b.score - a.score || String(a[label]).localeCompare(String(b[label]), 'id'));
  let previous = null;
  sorted.forEach((item, index) => {
    item.rank = previous && previous.score === item.score ? previous.rank : index + 1;
    previous = item;
  });
  const empty = copies.filter(isEmpty).map((item) => ({ ...item, rank: null }));
  return [...sorted, ...empty];
}

function position(list, predicate) {
  const item = list.find(predicate);
  return item && item.rank ? { rank: item.rank, total: list.filter((i) => i.rank).length } : null;
}

/** Averages and status counts for a set of participants (an SG, an LP, …). */
function aggregate(members, expected) {
  const pillars = Object.fromEntries(
    PILLARS.map((p) => [p.key, average(members.map((m) => m.breakdown[p.key]))]),
  );
  const score = average(members.map((m) => m.score));
  const counts = { 'on-track': 0, warning: 0, behind: 0 };
  members.forEach((m) => {
    if (m.status) counts[m.status.key] += 1;
  });
  return {
    members: members.length,
    score,
    pillars,
    expected,
    status: members.length ? progressStatus(score, expected) : null,
    counts,
  };
}

function daysBetween(from, to) {
  return Math.ceil((new Date(`${to}T23:59:59`) - from) / (24 * 60 * 60 * 1000));
}

/**
 * Builds the full board for one LP. `viewer` is the signed-in participant
 * ({ id, lpId, sgId }) or, for the coordinator report, just `{ lpId }`.
 */
async function buildBoard(user, today = new Date()) {
  const [users, data, lps] = await Promise.all([
    userRepository.listWithGroups(),
    leaderboardRepository.loadPillarData(),
    leaderboardRepository.listLps(),
  ]);
  const expectedByLp = new Map(
    lps.map((lp) => [lp.id, expectedProgress(lp.start_date, lp.end_date, today)]),
  );
  const everyone = scoreParticipants(users, data, expectedByLp);
  const me = everyone.find((p) => p.id === user.id) || null;
  const myLp = lps.find((lp) => lp.id === user.lpId) || null;
  const expected = myLp ? expectedByLp.get(myLp.id) : null;

  const lpParticipants = rank(everyone.filter((p) => p.lpId === user.lpId));
  const sgParticipants = rank(everyone.filter((p) => p.sgId === user.sgId));

  const groupRows = user.lpId ? await leaderboardRepository.listGroups(user.lpId) : [];
  const groups = rank(
    groupRows.map((group) => {
      const members = lpParticipants.filter((p) => p.sgId === group.id);
      return {
        id: group.id,
        name: group.name,
        isMine: group.id === user.sgId,
        ...aggregate(members, expected),
      };
    }),
  );

  const lpList = rank(
    lps.map((lp) => {
      const members = everyone.filter((p) => p.lpId === lp.id);
      return {
        id: lp.id,
        name: `LP ${lp.code}`,
        code: lp.code,
        startDate: lp.start_date,
        endDate: lp.end_date,
        groups: new Set(members.map((m) => m.sgId)).size,
        isMine: lp.id === user.lpId,
        ...aggregate(members, expectedByLp.get(lp.id)),
      };
    }),
  );

  const lpSummary = aggregate(lpParticipants, expected);
  const ranked = lpParticipants.map((p) => ({ ...p, isMe: p.id === user.id }));
  const withStatus = ranked.filter((p) => p.status);

  return {
    me,
    pillars: PILLARS,
    individuals: ranked,
    groups,
    lps: lpList,
    summary: {
      lp: myLp
        ? {
            code: myLp.code,
            startDate: myLp.start_date,
            endDate: myLp.end_date,
            expected,
            daysLeft: myLp.end_date ? Math.max(0, daysBetween(today, myLp.end_date)) : null,
          }
        : null,
      ...lpSummary,
      top: ranked.filter((p) => p.rank).slice(0, 3),
      // Furthest behind the expected progress first.
      attention: withStatus
        .filter((p) => p.status.key !== 'on-track')
        .sort((a, b) => a.status.gap - b.status.gap)
        .slice(0, 5),
    },
    positions: {
      sg: position(sgParticipants, (p) => p.id === user.id),
      lp: position(lpParticipants, (p) => p.id === user.id),
      group: position(groups, (g) => g.isMine),
      lpRank: position(lpList, (l) => l.isMine),
    },
  };
}

async function forUser(user, today = new Date()) {
  return buildBoard({ id: user.id, lpId: user.lpId, sgId: user.sgId }, today);
}

/** Coordinator view of an LP: nobody is "me". */
async function forLp(lpId, today = new Date()) {
  return buildBoard({ id: null, lpId, sgId: null }, today);
}

async function listLps() {
  return leaderboardRepository.listLps();
}

module.exports = { forUser, forLp, listLps, scoreParticipants, rank, PILLARS };
