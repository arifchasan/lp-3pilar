'use strict';

const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const gameService = require('../services/gameService');
const leaderboardService = require('../services/leaderboardService');
const { formAction } = require('./formHelpers');
const { parseId } = require('../utils/input');

const BASE = '/100-hour-game';

/** Participant page: SG targets, own items to tick off, shared SG boxes, LP dashboard. */
const show = asyncHandler(async (req, res) => {
  const user = req.user;
  const [board, kinds, members] = await Promise.all([
    gameService.board(user.lpId),
    gameService.itemsFor(user.id),
    gameService.membersOf(user.sgId, user.lpId),
  ]);
  const now = new Date();
  res.render('game/index', {
    pageTitle: '100 Hours Game',
    bodyClass: 'is-game',
    board,
    mySg: board.sgs.find((s) => s.id === user.sgId) || null,
    kinds,
    members,
    clock: gameService.clock(now),
    whatsapp: gameService.whatsappText(user.lpCode, board, now),
    title: gameService.lpTitle(user.lpCode),
    targetFields: gameService.TARGET_FIELDS,
    checkKinds: gameService.CHECK_KINDS,
  });
});

/** Read-only dashboard for seniors and coordinators. Public: no login. */
const publicShow = asyncHandler(async (req, res) => {
  const lps = await leaderboardService.listLps();
  if (lps.length === 0) throw ApiError.notFound('Belum ada LP');
  const lp = lps.find((l) => l.code === String(req.query.lp || '')) || lps[0];
  const board = await gameService.board(lp.id);
  const now = new Date();
  res.render('game/public', {
    pageTitle: `100 Hours Game LP ${lp.code}`,
    bodyClass: 'is-report',
    lps,
    lp,
    board,
    clock: gameService.clock(now),
    whatsapp: gameService.whatsappText(lp.code, board, now),
    title: gameService.lpTitle(lp.code),
    targetFields: gameService.TARGET_FIELDS,
    generatedAt: now,
  });
});

const targets = formAction(async (req) => {
  await gameService.saveTargets(req.user, req.body);
  return { message: `Target SG ${req.user.sgName} disimpan.`, redirect: `${BASE}#target` };
}, BASE);

const itemCreate = formAction(async (req) => {
  const { kind, titles } = await gameService.addItem(req.user.id, req.body);
  const message =
    titles.length === 1
      ? `${kind.short} "${titles[0]}" ditambahkan.`
      : `${titles.length} ${kind.short} ditambahkan.`;
  return { message, redirect: `${BASE}#isi-${kind.key}` };
}, BASE);

const itemDone = formAction(async (req) => {
  const item = await gameService.setItemDone(
    req.user.id,
    parseId(req.params.id),
    req.body.done === '1',
  );
  return { redirect: `${BASE}#isi-${item.kind}` };
}, BASE);

const itemDelete = formAction(async (req) => {
  const item = await gameService.removeItem(req.user.id, parseId(req.params.id));
  return { message: `"${item.title}" dihapus.`, redirect: `${BASE}#isi-${item.kind}` };
}, BASE);

const check = formAction(async (req) => {
  await gameService.setCheck(req.user, req.body);
  return { redirect: `${BASE}#ceklis-sg` };
}, BASE);

module.exports = { show, publicShow, targets, itemCreate, itemDone, itemDelete, check };
