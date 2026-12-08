'use strict';

const crypto = require('node:crypto');
const env = require('../config/env');
const userRepository = require('../repositories/userRepository');
const asyncHandler = require('../utils/asyncHandler');
const { normaliseEmail } = require('../utils/input');
const { hashPassword } = require('../utils/password');
const { saveSession } = require('../middlewares/auth');
const { logger } = require('../utils/logger');

// Once the PIN is entered, several participants can be reset without retyping it.
const UNLOCK_MS = 30 * 60 * 1000;

/**
 * Coordinator page at /dapur-lp201: resets a participant's password to the
 * temporary one (12345678); they must choose a new one at their next sign-in.
 * Guarded by DAPUR_PIN from .env (the repository is public, so the URL is not
 * a secret). Without a PIN the page does not exist.
 */
function dapurHeaders(req, res, next) {
  if (!env.dapur.enabled) return next('route');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'private, no-store');
  return next();
}

function pinMatches(value) {
  const digest = (text) => crypto.createHash('sha256').update(String(text)).digest();
  return crypto.timingSafeEqual(digest(value ?? ''), digest(env.dapur.pin));
}

function isUnlocked(req) {
  return Number(req.session.dapurUnlockedUntil || 0) > Date.now();
}

function render(req, res, { values = {}, formError = null, status = 200 } = {}) {
  res.status(status).render('dapur', {
    pageTitle: 'Dapur LP',
    bodyClass: 'is-auth',
    unlocked: isUnlocked(req),
    resetPassword: env.dapur.resetPassword,
    values,
    formError,
  });
}

function show(req, res) {
  render(req, res);
}

const submit = asyncHandler(async (req, res) => {
  const values = { email: req.body.email || '' };
  if (!isUnlocked(req)) {
    if (!pinMatches(req.body.pin)) {
      logger.warn('Dapur: wrong PIN', { ip: req.ip });
      return render(req, res, { values, formError: 'PIN salah.', status: 422 });
    }
    req.session.dapurUnlockedUntil = Date.now() + UNLOCK_MS;
  }

  const email = normaliseEmail(req.body.email);
  const user = email ? await userRepository.findByEmail(email) : null;
  if (!user) {
    await saveSession(req);
    return render(req, res, {
      values,
      formError: email ? `Email ${email} tidak terdaftar.` : 'Masukkan alamat email yang valid.',
      status: 422,
    });
  }

  await userRepository.resetPasswordHash(user.id, await hashPassword(env.dapur.resetPassword));
  logger.warn('Dapur: password reset', { userId: user.id, email: user.email, ip: req.ip });
  req.setFlash(
    'success',
    `Password ${user.name} (${user.email}) sekarang ${env.dapur.resetPassword}. Ia wajib membuat password baru saat masuk.`,
  );
  await saveSession(req);
  return res.redirect('/dapur-lp201');
});

module.exports = { dapurHeaders, show, submit };
