'use strict';

const asyncHandler = require('../utils/asyncHandler');
const onboardingService = require('../services/onboardingService');
const ppgService = require('../services/ppgService');
const userRepository = require('../repositories/userRepository');
const { formAction, takeFormValues } = require('./formHelpers');

const show = asyncHandler(async (req, res) => {
  if (req.user.onboarded) return res.redirect('/');
  const state = await onboardingService.state(req.user.id);
  if (!state.step) {
    await userRepository.markOnboarded(req.user.id);
    return res.redirect('/');
  }
  return res.render('onboarding', {
    pageTitle: 'Mulai',
    bodyClass: 'is-wizard',
    state,
    values: takeFormValues(req),
    metricTypes: ppgService.METRIC_TYPES,
  });
});

const submit = formAction(async (req) => {
  const next = await onboardingService.submit(req.user.id, req.body);
  if (!next.step) {
    return {
      message: `Siap, ${req.user.firstName}! Semua target sudah terisi. Selamat berproses 🚀`,
      redirect: '/',
    };
  }
  return { redirect: '/mulai' };
}, '/mulai');

module.exports = { show, submit };
