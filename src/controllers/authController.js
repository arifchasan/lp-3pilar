'use strict';

const userRepository = require('../repositories/userRepository');
const groupService = require('../services/groupService');
const asyncHandler = require('../utils/asyncHandler');
const { normaliseEmail, requireText } = require('../utils/input');
const { establishSession, destroySession, saveSession } = require('../middlewares/auth');
const ApiError = require('../utils/apiError');

function showEmail(req, res) {
  res.render('auth/email', {
    pageTitle: 'Masuk',
    bodyClass: 'is-auth',
    values: { email: req.session.pendingEmail || '' },
    formError: null,
  });
}

/** Step 1: email only. Existing participant => straight in; new => ask for a name. */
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
  if (user) {
    await userRepository.touchLogin(user.id);
    await establishSession(req, user);
    req.setFlash('success', `Selamat datang kembali, ${user.name.split(' ')[0]}!`);
    return res.redirect('/');
  }

  req.session.pendingEmail = email;
  await saveSession(req);
  return res.redirect('/masuk/nama');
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

/** Step 2 (new participants only): fill in a name, then create the account. */
const submitName = asyncHandler(async (req, res) => {
  const email = req.session.pendingEmail;
  if (!email) return res.redirect('/masuk');

  let name;
  let choice;
  try {
    name = requireText(req.body.name, 'Nama', { min: 2, max: 120 });
    choice = await groupService.resolveChoice(req.body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return renderName(res, {
      email,
      values: req.body,
      formError: error.message,
      status: 422,
    });
  }

  // Another tab may have registered the same email meanwhile.
  const existing = await userRepository.findByEmail(email);
  const id = existing
    ? existing.id
    : await userRepository.create({ email, name, lpId: choice.lpId, sgId: choice.sgId });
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

const logout = asyncHandler(async (req, res) => {
  await destroySession(req, res);
  res.redirect('/masuk');
});

module.exports = {
  showEmail,
  submitEmail,
  showName,
  submitName,
  showSetup,
  submitSetup,
  logout,
};
