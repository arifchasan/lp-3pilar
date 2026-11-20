'use strict';

const ApiError = require('../utils/apiError');
const userRepository = require('../repositories/userRepository');
const adminRepository = require('../repositories/adminRepository');
const { toPublicUser } = require('../models/user');
const { buildPagination } = require('../utils/pagination');

async function getOverview() {
  const data = await adminRepository.overview();
  return {
    ...data,
    recentUsers: data.recentUsers.map(toPublicUser),
  };
}

async function listUsers({ page, perPage, search, role, status }) {
  const offset = (page - 1) * perPage;
  const filters = { search, role, status };
  const [rows, total] = await Promise.all([
    userRepository.list({ ...filters, limit: perPage, offset }),
    userRepository.count(filters),
  ]);

  return {
    items: rows.map(toPublicUser),
    pagination: buildPagination({ page, perPage, total }),
  };
}

async function setUserStatus(actor, userId, isActive) {
  if (actor.id === userId) {
    throw ApiError.badRequest('You cannot change the status of your own account', 'SELF_ACTION');
  }
  const target = await userRepository.findById(userId);
  if (!target) throw ApiError.notFound('User not found');

  if (!isActive && target.role === 'admin') {
    await assertOtherActiveAdminExists();
  }

  await userRepository.setActive(userId, isActive);
  return toPublicUser(await userRepository.findById(userId));
}

async function setUserRole(actor, userId, role) {
  if (actor.id === userId) {
    throw ApiError.badRequest('You cannot change your own role', 'SELF_ACTION');
  }
  const target = await userRepository.findById(userId);
  if (!target) throw ApiError.notFound('User not found');
  if (target.role === 'admin' && role !== 'admin') {
    await assertOtherActiveAdminExists();
  }

  await userRepository.setRole(userId, role);
  return toPublicUser(await userRepository.findById(userId));
}

async function assertOtherActiveAdminExists() {
  const activeAdmins = await userRepository.countActiveAdmins();
  if (activeAdmins <= 1) {
    throw ApiError.badRequest('At least one active administrator must remain', 'LAST_ADMIN');
  }
}

module.exports = { getOverview, listUsers, setUserStatus, setUserRole };
