'use strict';

const asyncHandler = require('../utils/asyncHandler');
const overviewService = require('../services/overviewService');
const ppgService = require('../services/ppgService');
const enrollmentService = require('../services/enrollmentService');
const csService = require('../services/csService');
const lsService = require('../services/lsService');
const userRepository = require('../repositories/userRepository');
const leaderboardService = require('../services/leaderboardService');
const groupService = require('../services/groupService');
const commentService = require('../services/commentService');
const { formAction, takeFormValues } = require('./formHelpers');
const { parseId, requireText } = require('../utils/input');
const { todayIso, enrollmentOverall, lsOverall } = require('../utils/progress');
const { requireNumber } = require('../utils/input');
const ApiError = require('../utils/apiError');
const { hashPassword, verifyPassword, requireNewPassword } = require('../utils/password');

// ----------------------------------------------------------------- dashboard
const dashboard = asyncHandler(async (req, res) => {
  const [overview, board] = await Promise.all([
    overviewService.forUser(req.user.id),
    leaderboardService.forUser(req.user),
  ]);
  res.render('dashboard', { pageTitle: 'Beranda', overview, board });
});

/** Partisipasi & Team player: percentages the participant fills in (empty = not yet). */
function selfPercent(value, label) {
  if (value === undefined || String(value).trim() === '') return null;
  return requireNumber(String(value).replace('%', ''), label, { min: 0, max: 100 });
}

const selfScoresUpdate = formAction(async (req) => {
  const participation = selfPercent(req.body.participation, 'Partisipasi');
  const teamPlayer = selfPercent(req.body.team_player, 'Team player');
  await userRepository.updateSelfScores(req.user.id, { participation, teamPlayer });
  return { message: 'Partisipasi & Team player disimpan.' };
}, '/');

// ------------------------------------------------------------------- Ranking
const RANKING_TABS = ['ringkasan', 'individu', 'sg', 'lp'];

const ranking = asyncHandler(async (req, res) => {
  const board = await leaderboardService.forUser(req.user);
  const tab = RANKING_TABS.includes(req.query.tab) ? req.query.tab : 'ringkasan';
  const sgFilter = Number.parseInt(String(req.query.sg || ''), 10);
  const individuals = Number.isInteger(sgFilter)
    ? board.individuals.filter((p) => p.sgId === sgFilter)
    : board.individuals;
  const threads =
    tab === 'individu'
      ? await commentService.threadsFor(
          individuals.map((p) => p.id),
          req.user.id,
        )
      : new Map();
  res.render('ranking', {
    pageTitle: 'Peringkat',
    board,
    tab,
    sgFilter: Number.isInteger(sgFilter) ? sgFilter : null,
    openId: Number.parseInt(String(req.query.buka || ''), 10) || null,
    individuals,
    threads,
    commentMax: commentService.MAX_LENGTH,
  });
});

/** Back to the Individu tab with the participant's chat window open. */
function threadUrl(req, subjectId) {
  const sg = Number.parseInt(String(req.body.sg || ''), 10);
  const query = `tab=individu${Number.isInteger(sg) ? `&sg=${sg}` : ''}`;
  return `/peringkat?${query}#chat-${subjectId}`;
}

const commentCreate = formAction(async (req) => {
  const subject = await commentService.add(req.user, parseId(req.params.id), req.body.body);
  return { redirect: threadUrl(req, subject.id) };
}, '/peringkat?tab=individu');

const commentDelete = formAction(async (req) => {
  const comment = await commentService.remove(req.user, parseId(req.params.id));
  return { message: 'Komentar dihapus.', redirect: threadUrl(req, comment.subject_user_id) };
}, '/peringkat?tab=individu');

// ----------------------------------------------------------------------- PPG
const ppgIndex = asyncHandler(async (req, res) => {
  const [ppgs, archived, canCreate] = await Promise.all([
    ppgService.listActive(req.user.id),
    ppgService.listArchived(req.user.id),
    ppgService.canCreate(req.user.id),
  ]);
  res.render('ppg/index', { pageTitle: 'PPG', ppgs, archived, canCreate });
});

const ppgNew = asyncHandler(async (req, res) => {
  const canCreate = await ppgService.canCreate(req.user.id);
  if (!canCreate) {
    req.setFlash('warning', 'Kamu sudah punya 3 PPG aktif. Selesaikan salah satu dulu (100%).');
    return res.redirect('/ppg');
  }
  return res.render('ppg/new', {
    pageTitle: 'PPG baru',
    values: takeFormValues(req),
    metricTypes: ppgService.METRIC_TYPES,
  });
});

const ppgCreate = formAction(async (req) => {
  const ppg = await ppgService.create(req.user.id, req.body);
  return { message: `PPG "${ppg.title}" dibuat.`, redirect: '/ppg' };
}, '/ppg/baru');

const ppgShow = asyncHandler(async (req, res) => {
  const ppg = await ppgService.getForUser(req.user.id, parseId(req.params.id));
  const history = await ppgService.history(ppg.id);
  res.render('ppg/show', {
    pageTitle: ppg.title,
    ppg,
    history,
    values: takeFormValues(req),
    metricTypes: ppgService.METRIC_TYPES,
  });
});

const ppgProgress = formAction(async (req) => {
  const { after } = await ppgService.recordValue(
    req.user.id,
    parseId(req.params.id),
    req.body.value,
    { note: req.body.note },
  );
  return {
    message: after.achieved
      ? `🎉 PPG "${after.title}" tercapai 100%! Kamu bisa membuat PPG baru.`
      : `Progres "${after.title}" sekarang ${Math.round(after.progress)}%.`,
  };
}, '/ppg');

const ppgUpdate = formAction(async (req) => {
  const ppg = await ppgService.updateDetails(req.user.id, parseId(req.params.id), req.body);
  return { message: 'PPG diperbarui.', redirect: `/ppg/${ppg.id}` };
}, '/ppg');

const ppgComplete = formAction(async (req) => {
  const ppg = await ppgService.complete(req.user.id, parseId(req.params.id));
  return { message: `PPG "${ppg.title}" diselesaikan. Saatnya PPG baru!`, redirect: '/ppg/baru' };
}, '/ppg');

const ppgDelete = formAction(async (req) => {
  const ppg = await ppgService.remove(req.user.id, parseId(req.params.id));
  return { message: `PPG "${ppg.title}" dihapus.`, redirect: '/ppg' };
}, '/ppg');

// ---------------------------------------------------------------- Enrollment
const enrollmentIndex = asyncHandler(async (req, res) => {
  const [enrollments, basics] = await Promise.all([
    enrollmentService.list(req.user.id),
    enrollmentService.basicsFor(req.user.lpId),
  ]);
  const target = req.user.enrollTarget;
  res.render('enrollment/index', {
    pageTitle: 'Enrollment',
    enrollments,
    basics,
    target,
    completed: enrollments.filter((e) => e.progress >= 100).length,
    overall: enrollmentOverall(enrollments, target),
  });
});

const enrollmentTarget = formAction(async (req) => {
  const enrollTarget = requireNumber(req.body.enroll_target, 'Target enroll', {
    min: 1,
    max: 100,
    integer: true,
  });
  await userRepository.updateTargets(req.user.id, { enrollTarget });
  return { message: `Target enroll: ${enrollTarget} orang.` };
}, '/enrollment');

const enrollmentCreate = formAction(async (req) => {
  const enrollment = await enrollmentService.create(req.user.id, req.body);
  return { message: `Enrollment "${enrollment.title}" ditambahkan.` };
}, '/enrollment');

const enrollmentStep = formAction(async (req) => {
  const { after } = await enrollmentService.setStep(
    req.user.id,
    parseId(req.params.id),
    String(req.body.step || ''),
    req.body.done === '1',
  );
  if (after.needsBasic) {
    return {
      message: `🎉 ${after.title} lengkap! Sekarang pilih Basic-nya.`,
      redirect: `/enrollment#enrollment-${after.id}`,
    };
  }
  return { redirect: `/enrollment#enrollment-${after.id}` };
}, '/enrollment');

const enrollmentBasic = formAction(async (req) => {
  const { enrollment, basic } = await enrollmentService.setBasic(
    req.user.id,
    req.user.lpId,
    parseId(req.params.id),
    req.body.basic_id,
  );
  return {
    message: `${enrollment.title} ikut Basic ${basic.name}.`,
    redirect: `/enrollment#enrollment-${enrollment.id}`,
  };
}, '/enrollment');

const enrollmentDelete = formAction(async (req) => {
  await enrollmentService.remove(req.user.id, parseId(req.params.id));
  return { message: 'Enrollment dihapus.' };
}, '/enrollment');

// --------------------------------------------------------- Community Service
const csIndex = asyncHandler(async (req, res) => {
  const [summary, logs, weekly] = await Promise.all([
    csService.summary(req.user.id),
    csService.logs(req.user.id),
    csService.weekly(req.user.id),
  ]);
  res.render('cs/index', {
    pageTitle: 'Community Service',
    summary,
    logs,
    weekly,
    today: todayIso(),
  });
});

const csCreate = formAction(async (req) => {
  const { hours, after } = await csService.addHours(req.user.id, req.body);
  return {
    message:
      after.progress >= 100
        ? `🎉 +${hours} jam. Target ${after.target} jam Community Service tercapai!`
        : `+${hours} jam dicatat. Sisa ${after.remaining} jam lagi.`,
  };
}, '/cs');

const csDelete = formAction(async (req) => {
  await csService.removeLog(req.user.id, parseId(req.params.id));
  return { message: 'Catatan dihapus.' };
}, '/cs');

// -------------------------------------------------------- Leadership Study
const lsIndex = asyncHandler(async (req, res) => {
  const [book, finished] = await Promise.all([
    lsService.active(req.user.id),
    lsService.finished(req.user.id),
  ]);
  const logs = book ? await lsService.logs(book.id) : [];
  res.render('ls/index', {
    pageTitle: 'Leadership Study',
    book,
    finished,
    target: req.user.lsTargetBooks,
    overall: lsOverall([...finished, ...(book ? [book] : [])], req.user.lsTargetBooks),
    logs,
    values: takeFormValues(req),
  });
});

const lsTarget = formAction(async (req) => {
  const lsTargetBooks = requireNumber(req.body.ls_target_books, 'Target jumlah buku', {
    min: 1,
    max: 100,
    integer: true,
  });
  await userRepository.updateTargets(req.user.id, { lsTargetBooks });
  return { message: `Target LS: ${lsTargetBooks} buku.` };
}, '/ls');

const lsCreate = formAction(async (req) => {
  const book = await lsService.create(req.user.id, req.body);
  return { message: `Selamat membaca "${book.title}"!` };
}, '/ls');

const lsProgress = formAction(async (req) => {
  const { after } = await lsService.recordPages(
    req.user.id,
    parseId(req.params.id),
    req.body.pages,
    {
      mode: req.body.mode === 'add' ? 'add' : 'set',
    },
  );
  return {
    message: after.finished
      ? `🎉 "${after.title}" selesai dibaca! Kamu bisa mulai buku baru.`
      : `Halaman ${after.pages_read}/${after.total_pages} (${Math.round(after.progress)}%).`,
  };
}, '/ls');

const lsUpdate = formAction(async (req) => {
  await lsService.updateDetails(req.user.id, parseId(req.params.id), req.body);
  return { message: 'Buku diperbarui.' };
}, '/ls');

const lsDelete = formAction(async (req) => {
  await lsService.remove(req.user.id, parseId(req.params.id));
  return { message: 'Buku dihapus.' };
}, '/ls');

// ------------------------------------------------------------------- Profile
const profile = asyncHandler(async (req, res) => {
  res.render('profile', {
    pageTitle: 'Profil',
    lps: await groupService.listLpsWithGroups(),
    hasPassword: Boolean(await userRepository.findPasswordHash(req.user.id)),
  });
});

const profileGroup = formAction(async (req) => {
  const { lpId, sgId, group } = await groupService.resolveChoice(req.body);
  await userRepository.updateGroup(req.user.id, { lpId, sgId });
  return { message: `Pindah ke LP ${group.lp_code} · SG ${group.name}.` };
}, '/profil');

const profileUpdate = formAction(async (req) => {
  const name = requireText(req.body.name, 'Nama', { min: 2, max: 120 });
  await userRepository.updateName(req.user.id, name);
  return { message: 'Nama diperbarui.' };
}, '/profil');

const profilePassword = formAction(async (req) => {
  const stored = await userRepository.findPasswordHash(req.user.id);
  if (stored && !(await verifyPassword(req.body.current_password, stored))) {
    throw ApiError.badRequest('Password lama salah');
  }
  const password = requireNewPassword(req.body.password, req.body.password_confirm);
  await userRepository.setPasswordHash(req.user.id, await hashPassword(password));
  return { message: 'Password diperbarui.' };
}, '/profil');

module.exports = {
  selfScoresUpdate,
  commentCreate,
  commentDelete,
  profilePassword,
  dashboard,
  ranking,
  ppgIndex,
  ppgNew,
  ppgCreate,
  ppgShow,
  ppgProgress,
  ppgUpdate,
  ppgComplete,
  ppgDelete,
  enrollmentIndex,
  enrollmentCreate,
  enrollmentTarget,
  enrollmentStep,
  enrollmentBasic,
  enrollmentDelete,
  csIndex,
  csCreate,
  csDelete,
  lsIndex,
  lsCreate,
  lsTarget,
  lsProgress,
  lsUpdate,
  lsDelete,
  profile,
  profileUpdate,
  profileGroup,
};
