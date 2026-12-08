'use strict';

const env = require('../config/env');
const userRepository = require('../repositories/userRepository');
const groupService = require('../services/groupService');
const asyncHandler = require('../utils/asyncHandler');
const { normaliseEmail, requireText } = require('../utils/input');
const { establishSession, destroySession, saveSession } = require('../middlewares/auth');
const ApiError = require('../utils/apiError');
const { hashPassword, verifyPassword, requireNewPassword } = require('../utils/password');

function showEmail(req, res) {
  res.render('auth/email', {
    pageTitle: 'Masuk',
    bodyClass: 'is-auth',
    values: { email: req.session.pendingEmail || '' },
    formError: null,
  });
}

/** Step 1: email. Existing participant => password step; new => sign-up step. */
const submitEmail = asyncHandler(async (req, res) => {
  const email = normaliseEmail(req.body.email);
  if (!email) {
    return res.status(422).render('auth/email', {
      pageTitle: 'Masuk',
      bodyClass: 'is-auth',
      values: { email: req.body.email || '' },
      formError: 'Masukkan alamat email yang valid',
    });
  }

  const user = await userRepository.findByEmail(email);
  req.session.pendingEmail = email;
  await saveSession(req);
  return res.redirect(user ? '/masuk/sandi' : '/masuk/nama');
});

async function renderPassword(res, { user, formError = null, status = 200 }) {
  const hasPassword = Boolean(await userRepository.findPasswordHash(user.id));
  res.status(status).render('auth/password', {
    pageTitle: hasPassword ? 'Password' : 'Buat password',
    bodyClass: 'is-auth',
    email: user.email,
    firstName: user.name.split(' ')[0],
    hasPassword,
    formError,
  });
}

/** Loads the participant behind the pending email, or null. */
async function pendingUser(req) {
  const email = req.session.pendingEmail;
  return email ? userRepository.findByEmail(email) : null;
}

const showPassword = asyncHandler(async (req, res) => {
  const user = await pendingUser(req);
  if (!user) return res.redirect('/masuk');
  return renderPassword(res, { user });
});

/**
 * Step 2 (existing participants): enter the password. Participants from before
 * passwords existed create one here instead.
 */
const submitPassword = asyncHandler(async (req, res) => {
  const user = await pendingUser(req);
  if (!user) return res.redirect('/masuk');

  const stored = await userRepository.findPasswordHash(user.id);
  if (stored) {
    if (!(await verifyPassword(req.body.password, stored))) {
      return renderPassword(res, { user, formError: 'Password salah. Coba lagi.', status: 422 });
    }
  } else {
    let password;
    try {
      password = requireNewPassword(req.body.password, req.body.password_confirm);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return renderPassword(res, { user, formError: error.message, status: 422 });
    }
    await userRepository.setPasswordHash(user.id, await hashPassword(password));
  }

  await userRepository.touchLogin(user.id);
  await establishSession(req, user);
  if (user.must_change_password) return res.redirect('/ganti-sandi');
  req.setFlash('success', `Selamat datang kembali, ${user.name.split(' ')[0]}!`);
  return res.redirect('/');
});

async function renderName(res, { email, values = {}, formError = null, status = 200 }) {
  res.status(status).render('auth/name', {
    pageTitle: 'Kenalan dulu',
    bodyClass: 'is-auth',
    email,
    values,
    formError,
    lps: await groupService.listLpsWithGroups(),
  });
}

const showName = asyncHandler(async (req, res) => {
  if (!req.session.pendingEmail) return res.redirect('/masuk');
  return renderName(res, { email: req.session.pendingEmail });
});

/** Step 2 (new participants only): name, LP/SG and password, then create the account. */
const submitName = asyncHandler(async (req, res) => {
  const email = req.session.pendingEmail;
  if (!email) return res.redirect('/masuk');

  let name;
  let choice;
  let password;
  try {
    name = requireText(req.body.name, 'Nama', { min: 2, max: 120 });
    choice = await groupService.resolveChoice(req.body);
    password = requireNewPassword(req.body.password, req.body.password_confirm);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return renderName(res, {
      email,
      values: { name: req.body.name, lp_id: req.body.lp_id, sg_id: req.body.sg_id },
      formError: error.message,
      status: 422,
    });
  }

  // Another tab may have registered the same email meanwhile: never take it over.
  if (await userRepository.findByEmail(email)) return res.redirect('/masuk/sandi');
  const id = await userRepository.create({
    email,
    name,
    passwordHash: await hashPassword(password),
    lpId: choice.lpId,
    sgId: choice.sgId,
  });
  await establishSession(req, { id });
  req.setFlash('success', `Halo ${name.split(' ')[0]}! Yuk isi target kamu dulu.`);
  return res.redirect('/mulai');
});

async function renderSetup(res, { values = {}, formError = null, status = 200 }) {
  res.status(status).render('auth/setup', {
    pageTitle: 'LP & SG',
    bodyClass: 'is-auth',
    values,
    formError,
    lps: await groupService.listLpsWithGroups(),
  });
}

/** Existing participants without an LP/SG must choose one before continuing. */
const showSetup = asyncHandler(async (req, res) => {
  if (req.user.sgId) return res.redirect('/');
  return renderSetup(res, {});
});

const submitSetup = asyncHandler(async (req, res) => {
  try {
    const { lpId, sgId, group } = await groupService.resolveChoice(req.body);
    await userRepository.updateGroup(req.user.id, { lpId, sgId });
    req.setFlash('success', `Kamu tergabung di LP ${group.lp_code} · SG ${group.name}.`);
    return res.redirect('/');
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return renderSetup(res, { values: req.body, formError: error.message, status: 422 });
  }
});

function renderChangePassword(res, { formError = null, status = 200 } = {}) {
  res.status(status).render('auth/change-password', {
    pageTitle: 'Buat password baru',
    bodyClass: 'is-auth',
    formError,
  });
}

/** After a coordinator reset, the participant replaces the temporary password. */
function showChangePassword(req, res) {
  if (!req.user.mustChangePassword) return res.redirect('/');
  return renderChangePassword(res);
}

const submitChangePassword = asyncHandler(async (req, res) => {
  if (!req.user.mustChangePassword) return res.redirect('/');
  let password;
  try {
    password = requireNewPassword(req.body.password, req.body.password_confirm);
    if (password === env.dapur.resetPassword) {
      throw ApiError.badRequest('Pakai password lain, bukan password reset.');
    }
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return renderChangePassword(res, { formError: error.message, status: 422 });
  }
  await userRepository.setPasswordHash(req.user.id, await hashPassword(password));
  req.setFlash('success', `Password baru tersimpan. Selamat datang, ${req.user.firstName}!`);
  return res.redirect('/');
});

const logout = asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.redirect('/masuk');
});

module.exports = {
  showEmail,
  submitEmail,
  showPassword,
  submitPassword,
  showName,
  submitName,
  showSetup,
  submitSetup,
  showChangePassword,
  submitChangePassword,
  logout,
};
