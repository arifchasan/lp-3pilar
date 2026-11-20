'use strict';

const authService = require('../services/authService');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { safeRedirect } = require('../utils/url');
const { validateLogin, validateRegister } = require('../validators/authValidators');
const { establishSession, destroySession } = require('../middlewares/auth');

function showLogin(req, res) {
  res.render('auth/login', {
    title: 'Sign in',
    pageTitle: 'Sign in',
    errors: {},
    values: {},
    formError: null,
    next: safeRedirect(req.query.next, ''),
    notice:
      req.query.changed === '1'
        ? 'Your password was updated. Sign in again with your new password.'
        : null,
  });
}

function showRegister(req, res) {
  res.render('auth/register', {
    title: 'Create account',
    pageTitle: 'Create account',
    errors: {},
    values: {},
    formError: null,
  });
}

const login = asyncHandler(async (req, res) => {
  const nextPath = safeRedirect(req.body.next, '') || safeRedirect(req.query.next, '');
  const { valid, errors, data } = validateLogin(req.body);

  if (!valid) {
    res.status(422).render('auth/login', {
      title: 'Sign in',
      pageTitle: 'Sign in',
      errors,
      values: { email: req.body.email || '' },
      formError: null,
      next: nextPath,
      notice: null,
    });
    return;
  }

  try {
    const user = await authService.authenticate({ email: data.email, password: data.password });
    await establishSession(req, user);
    req.setFlash('success', `Welcome back, ${user.name.split(/\s+/)[0]}.`);
    res.redirect(nextPath || '/dashboard');
  } catch (error) {
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    res.status(error.status).render('auth/login', {
      title: 'Sign in',
      pageTitle: 'Sign in',
      errors: {},
      values: { email: req.body.email || '' },
      formError: error.message,
      next: nextPath,
      notice: null,
    });
  }
});

const register = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateRegister(req.body);

  if (!valid) {
    res.status(422).render('auth/register', {
      title: 'Create account',
      pageTitle: 'Create account',
      errors,
      values: {
        name: req.body.name || '',
        email: req.body.email || '',
        heightCm: req.body.heightCm || '',
      },
      formError: null,
    });
    return;
  }

  try {
    const user = await authService.register({
      name: data.name,
      email: data.email,
      password: data.password,
      heightCm: data.heightCm ?? null,
    });
    await establishSession(req, user);
    req.setFlash(
      'success',
      'Your account is ready. Add your first measurement to start tracking your BMI.',
    );
    res.redirect('/dashboard');
  } catch (error) {
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    res.status(error.status).render('auth/register', {
      title: 'Create account',
      pageTitle: 'Create account',
      errors: error.details || {},
      values: {
        name: req.body.name || '',
        email: req.body.email || '',
        heightCm: req.body.heightCm || '',
      },
      formError: error.details ? null : error.message,
    });
  }
});

const logout = asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.redirect('/login');
});

module.exports = { showLogin, showRegister, login, register, logout };
