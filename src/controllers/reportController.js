'use strict';

const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const leaderboardService = require('../services/leaderboardService');

const TABS = ['ringkasan', 'individu', 'sg', 'lp'];

/**
 * Read-only report for seniors and coordinators at /laporan. Public: no login.
 */
function reportHeaders(req, res, next) {
  // Keep participant data out of search engines and shared caches.
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'private, no-store');
  return next();
}

const show = asyncHandler(async (req, res) => {
  const lps = await leaderboardService.listLps();
  if (lps.length === 0) throw ApiError.notFound('Belum ada LP');
  const lp = lps.find((l) => l.code === String(req.query.lp || '')) || lps[0];
  const board = await leaderboardService.forLp(lp.id);

  const tab = TABS.includes(req.query.tab) ? req.query.tab : 'ringkasan';
  const sgFilter = Number.parseInt(String(req.query.sg || ''), 10);
  const individuals = Number.isInteger(sgFilter)
    ? board.individuals.filter((p) => p.sgId === sgFilter)
    : board.individuals;

  const base = '/laporan';
  res.render('report', {
    pageTitle: `Laporan LP ${lp.code}`,
    bodyClass: 'is-report',
    base,
    lps,
    lp,
    board,
    tab,
    sgFilter: Number.isInteger(sgFilter) ? sgFilter : null,
    individuals,
    generatedAt: new Date(),
  });
});

module.exports = { reportHeaders, show };
