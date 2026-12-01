'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const ApiError = require('./apiError');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const COST = { N: 16384, r: 8, p: 1 };
const MIN_LENGTH = 8;
const MAX_LENGTH = 200;

/** Returns "scrypt$N$r$p$salt$hash" (base64 parts). */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEY_LENGTH, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join(
    '$',
  );
}

async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [scheme, n, r, p, saltB64, keyB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return crypto.timingSafeEqual(actual, expected);
}

/** Validates a new password (and its confirmation when given). */
function requireNewPassword(password, confirmation) {
  const value = typeof password === 'string' ? password : '';
  if (value.length < MIN_LENGTH) {
    throw ApiError.badRequest(`Password minimal ${MIN_LENGTH} karakter`);
  }
  if (value.length > MAX_LENGTH) {
    throw ApiError.badRequest(`Password maksimal ${MAX_LENGTH} karakter`);
  }
  if (confirmation !== undefined && value !== confirmation) {
    throw ApiError.badRequest('Konfirmasi password tidak sama');
  }
  return value;
}

module.exports = { hashPassword, verifyPassword, requireNewPassword, MIN_LENGTH };
