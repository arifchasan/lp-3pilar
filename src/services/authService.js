'use strict';

const ApiError = require('../utils/apiError');
const { hashPassword, verifyPassword, needsRehash } = require('../utils/password');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const { toPublicUser } = require('../models/user');

async function register({ name, email, password, heightCm = null }) {
  const normalisedEmail = email.toLowerCase().trim();
  const existing = await userRepository.findByEmailWithHash(normalisedEmail);
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists', 'EMAIL_TAKEN', {
      email: 'An account with this email already exists',
    });
  }

  const passwordHash = await hashPassword(password);
  let userId;
  try {
    userId = await userRepository.create({
      name: name.trim(),
      email: normalisedEmail,
      passwordHash,
      role: 'user',
      heightCm,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'An account with this email already exists', 'EMAIL_TAKEN', {
        email: 'An account with this email already exists',
      });
    }
    throw error;
  }

  const row = await userRepository.findById(userId);
  return toPublicUser(row);
}

async function authenticate({ email, password }) {
  const normalisedEmail = email.toLowerCase().trim();
  const row = await userRepository.findByEmailWithHash(normalisedEmail);

  // verifyPassword always performs a hash comparison to equalise timing.
  const passwordValid = await verifyPassword(password, row?.password_hash);
  if (!row || !passwordValid) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (!row.is_active) {
    throw new ApiError(
      403,
      'This account has been deactivated. Contact an administrator for access.',
      'ACCOUNT_DISABLED',
    );
  }

  await userRepository.recordLogin(row.id);

  // Transparently upgrade hashes when the configured cost factor increases.
  if (needsRehash(row.password_hash)) {
    userRepository.updatePassword(row.id, await hashPassword(password)).catch(() => {});
  }

  const fresh = await userRepository.findById(row.id);
  return toPublicUser(fresh);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const row = await userRepository.findByIdWithHash(userId);
  if (!row) throw ApiError.notFound('Account not found');

  const valid = await verifyPassword(currentPassword, row.password_hash);
  if (!valid) {
    throw ApiError.validation({ currentPassword: 'Current password is incorrect' });
  }

  const passwordHash = await hashPassword(newPassword);
  await userRepository.updatePassword(userId, passwordHash);
  await sessionRepository.destroyAllForUser(userId);
}

module.exports = { register, authenticate, changePassword };
