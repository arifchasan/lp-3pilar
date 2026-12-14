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
  enrollmentCounts,
  todayIso,
  lsOverall,
  programWeek,
  paceRatio,
  paceScore,
  ppgScore,
  isRelationshipPpg,
} = require('../utils/progress');

// CS and LS are still tracked and shown, but do not count towards the score.
const PILLARS = Object.freeze([
  { key: 'ppg', label: 'PPG', tone: 'ppg', inScore: true },
  { key: 'enrollment', label: 'Enrollment', tone: 'enroll', inScore: true },
  { key: 'participation', label: 'Partisipasi', tone: 'part', inScore: true },
  { key: 'teamPlayer', label: 'Team player', tone: 'team', inScore: true },
  { key: 'cs', label: 'CS', tone: 'cs', inScore: false },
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

function selfScore(value) {
  return value === null || value === undefined ? 0 : round1(Number(value));
}

/**
 * Pencapaian = (PPG + Enrollment + Partisipasi + Team player) / 4, each 0–100.
 * "Due this week" is the declaration × week/13 of the participant's LP:
 *   PPG          average of the active PPGs. Relationship PPGs count as their
 *                plain percentage; the others as result / declaration due this
 *                week, capped at 100%.
 *   Enrollment   completed enrollments (fractional) / enroll target due this week,
 *                capped at 100%.
 *   Partisipasi, Team player   percentages the participant fills in.
 * CS (hours / target) and LS (books / target) are reported but not scored.
 */
function scoreParticipants(users, data, ratioByLp = new Map(), today = new Date()) {
  const day = todayIso(today);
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
    const ratio = ratioByLp.get(user.lp_id) ?? 1;

    const breakdown = {
      ppg: average(userPpgs.map((ppg) => ppgScore(ppg, ratio))),
      enrollment: paceScore(enrollmentOverall(userEnrollments, user.enroll_target, day), ratio),
      participation: selfScore(user.participation_pct),
      teamPlayer: selfScore(user.team_player_pct),
      cs: hoursProgress(csTotal, env.program.csTargetHours),
      ls: lsOverall(userBooks, user.ls_target_books),
    };
    const score = average(SCORED_KEYS.map((key) => breakdown[key]));
    const enrollmentItems = userEnrollments.map((e) => ({
      title: e.title,
      progress: enrollmentProgress(e),
      basic: e.basic_name || null,
      counted: enrollmentCounts(e, day),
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
      detail: {
        ppg: userPpgs.map((ppg) => ({
          title: ppg.title,
          type: TYPE_LABELS[ppg.metric_type] || ppg.metric_type,
          relationship: isRelationshipPpg(ppg.title),
          unit: ppg.metric_type === 'percent' ? '%' : ppg.unit || '',
          before: Number(ppg.start_value),
          declared: Number(ppg.target_value),
          now: Number(ppg.current_value),
          progress: ppgProgress(ppg),
          score: ppgScore(ppg, ratio),
        })),
        selfFilled: {
          participation: user.participation_pct === null ? null : Number(user.participation_pct),
          teamPlayer: user.team_player_pct === null ? null : Number(user.team_player_pct),
        },
        enrollment: {
          declared: user.enroll_target || null,
          completed: enrollmentItems.filter((e) => e.progress >= 100).length,
          inProgress: enrollmentItems.filter((e) => e.progress > 0 && e.progress < 100).length,
          counted: enrollmentItems.filter((e) => e.counted).length,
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

/** Averages for a set of participants (an SG, an LP, …). */
function aggregate(members) {
  const pillars = Object.fromEntries(
    PILLARS.map((p) => [p.key, average(members.map((m) => m.breakdown[p.key]))]),
  );
  return { members: members.length, score: average(members.map((m) => m.score)), pillars };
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
  const ratioByLp = new Map(
    lps.map((lp) => [lp.id, paceRatio(lp.start_date, env.program.weeks, today)]),
  );
  const everyone = scoreParticipants(users, data, ratioByLp, today);
  const me = everyone.find((p) => p.id === user.id) || null;
  const myLp = lps.find((lp) => lp.id === user.lpId) || null;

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
        ...aggregate(members),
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
        ...aggregate(members),
      };
    }),
  );

  const lpSummary = aggregate(lpParticipants);
  const ranked = lpParticipants.map((p) => ({ ...p, isMe: p.id === user.id }));
  const week = myLp ? programWeek(myLp.start_date, env.program.weeks, today) : null;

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
            week,
            // Share of each declaration due by this week (week / 13).
            pace: week ? round1(ratioByLp.get(myLp.id) * 100) : null,
          }
        : null,
      ...lpSummary,
      top: ranked.filter((p) => p.rank).slice(0, 3),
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
