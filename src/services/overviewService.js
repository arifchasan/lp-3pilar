'use strict';

const ppgService = require('./ppgService');
const enrollmentService = require('./enrollmentService');
const csService = require('./csService');
const lsService = require('./lsService');
const userRepository = require('../repositories/userRepository');
const { round1, enrollmentOverall, lsOverall } = require('../utils/progress');

/** Everything the dashboard (and the AI assistant context) needs in one call. */
async function forUser(userId) {
  const [user, ppgs, canCreatePpg, enrollments, cs, book, finishedBooks] = await Promise.all([
    userRepository.findById(userId),
    ppgService.listActive(userId),
    ppgService.canCreate(userId),
    enrollmentService.list(userId),
    csService.summary(userId),
    lsService.active(userId),
    lsService.finished(userId),
  ]);

  const basics = await enrollmentService.basicsFor(user?.lp_id);
  const enrollTarget = user?.enroll_target || null;
  const lsTarget = user?.ls_target_books || null;
  const ppgAverage = ppgs.length
    ? round1(ppgs.reduce((sum, ppg) => sum + ppg.progress, 0) / ppgs.length)
    : 0;

  return {
    lpId: user?.lp_id || null,
    ppgs,
    canCreatePpg,
    ppgAverage,
    enrollments,
    enrollTarget,
    basics,
    needsBasic: enrollments.filter((e) => e.needsBasic),
    enrollCompleted: enrollments.filter((e) => e.progress >= 100).length,
    // Kept under the old name: the Enrollment pillar's overall progress.
    enrollmentAverage: enrollmentOverall(enrollments, enrollTarget),
    cs,
    book,
    finishedBooks,
    lsTarget,
    lsProgress: lsOverall([...finishedBooks, ...(book ? [book] : [])], lsTarget),
  };
}

module.exports = { forUser };
