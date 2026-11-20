'use strict';

const profileService = require('../services/profileService');
const authService = require('../services/authService');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateProfile } = require('../validators/profileValidators');
const { validateChangePassword } = require('../validators/authValidators');

function profileValues(user) {
  return {
    name: user.name,
    heightCm: user.heightCm ?? '',
    targetWeightKg: user.targetWeightKg ?? '',
    birthDate: user.birthDate ?? '',
  };
}

function renderProfile(res, user, overrides = {}) {
  return res.render('profile', {
    title: 'Profile',
    pageTitle: 'Profile',
    account: user,
    values: profileValues(user),
    errors: {},
    passwordErrors: {},
    ...overrides,
  });
}

const show = asyncHandler(async (req, res) => {
  renderProfile(res, req.user);
});

const update = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateProfile(req.body);

  if (!valid) {
    res.status(422).render('profile', {
      title: 'Profile',
      pageTitle: 'Profile',
      account: req.user,
      values: {
        name: req.body.name || '',
        heightCm: req.body.heightCm || '',
        targetWeightKg: req.body.targetWeightKg || '',
        birthDate: req.body.birthDate || '',
      },
      errors,
      passwordErrors: {},
    });
    return;
  }

  const updated = await profileService.updateProfile(req.user.id, data);
  req.setFlash('success', 'Profile updated.');
  renderProfile(res, { ...req.user, ...updated });
});

const changePassword = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateChangePassword(req.body);

  if (!valid) {
    res.status(422).render('profile', {
      title: 'Profile',
      pageTitle: 'Profile',
      account: req.user,
      values: profileValues(req.user),
      errors: {},
      passwordErrors: errors,
    });
    return;
  }

  try {
    await authService.changePassword(req.user.id, {
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    });
    res.redirect('/login?changed=1');
  } catch (error) {
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    res.status(error.status).render('profile', {
      title: 'Profile',
      pageTitle: 'Profile',
      account: req.user,
      values: profileValues(req.user),
      errors: {},
      passwordErrors: error.details || { currentPassword: error.message },
    });
  }
});

module.exports = { show, update, changePassword };
