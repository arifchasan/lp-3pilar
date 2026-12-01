'use strict';

const env = require('../config/env');
const ApiError = require('../utils/apiError');
const userRepository = require('../repositories/userRepository');
const ppgRepository = require('../repositories/ppgRepository');
const lsRepository = require('../repositories/lsRepository');
const ppgService = require('./ppgService');
const lsService = require('./lsService');
const { requireNumber } = require('../utils/input');

/**
 * Wizard steps, in order. The current step is derived from the data, so the
 * wizard can be resumed after closing the browser.
 */
const STEPS = Object.freeze(['ppg1', 'ppg2', 'ppg3', 'enroll', 'ls']);

async function state(userId) {
  const [user, ppgCount, activeBook] = await Promise.all([
    userRepository.findById(userId),
    ppgRepository.countActive(userId),
    lsRepository.findActive(userId),
  ]);
  let step = null;
  if (ppgCount < env.program.maxActivePpg) step = `ppg${ppgCount + 1}`;
  else if (!user.enroll_target) step = 'enroll';
  else if (!user.ls_target_books) step = 'ls';
  return {
    step,
    index: step ? STEPS.indexOf(step) : STEPS.length,
    total: STEPS.length,
    user,
    hasActiveBook: Boolean(activeBook),
  };
}

async function submit(userId, input) {
  const current = await state(userId);
  if (!current.step) return current;
  if (input.step !== current.step) return current; // stale form (e.g. back button)

  if (current.step.startsWith('ppg')) {
    await ppgService.create(userId, input);
  } else if (current.step === 'enroll') {
    const enrollTarget = requireNumber(input.enroll_target, 'Target enroll', {
      min: 1,
      max: 100,
      integer: true,
    });
    await userRepository.updateTargets(userId, { enrollTarget });
  } else if (current.step === 'ls') {
    const lsTargetBooks = requireNumber(input.ls_target_books, 'Target jumlah buku', {
      min: 1,
      max: 100,
      integer: true,
    });
    const hasTitle = typeof input.title === 'string' && input.title.trim();
    if (hasTitle && !current.hasActiveBook) {
      await lsService.create(userId, input);
    } else if (!hasTitle && input.total_pages) {
      throw ApiError.badRequest('Isi judul buku pertama, atau kosongkan total halaman');
    }
    await userRepository.updateTargets(userId, { lsTargetBooks });
  }

  const next = await state(userId);
  if (!next.step) await userRepository.markOnboarded(userId);
  return next;
}

module.exports = { STEPS, state, submit };
