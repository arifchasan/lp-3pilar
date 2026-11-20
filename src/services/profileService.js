'use strict';

const userRepository = require('../repositories/userRepository');
const { toPublicUser } = require('../models/user');
const ApiError = require('../utils/apiError');

async function updateProfile(userId, { name, heightCm, targetWeightKg, birthDate }) {
  const existing = await userRepository.findById(userId);
  if (!existing) throw ApiError.notFound('Account not found');

  await userRepository.updateProfile(userId, {
    name: name.trim(),
    heightCm,
    targetWeightKg,
    birthDate,
  });

  return toPublicUser(await userRepository.findById(userId));
}

async function getProfile(userId) {
  const row = await userRepository.findById(userId);
  if (!row) throw ApiError.notFound('Account not found');
  return toPublicUser(row);
}

module.exports = { updateProfile, getProfile };
