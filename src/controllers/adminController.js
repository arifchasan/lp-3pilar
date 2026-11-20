'use strict';

const adminService = require('../services/adminService');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/pagination');
const { parseId } = require('../utils/params');
const { safeRedirect } = require('../utils/url');
const {
  validateStatus,
  validateRole,
  validateUserFilters,
} = require('../validators/adminValidators');

const index = asyncHandler(async (req, res) => {
  const overview = await adminService.getOverview();
  res.render('admin/index', {
    title: 'Administration',
    pageTitle: 'Administration',
    overview,
  });
});

const users = asyncHandler(async (req, res) => {
  const filters = validateUserFilters(req.query);
  const { page, perPage } = parsePagination(req.query);
  const { items, pagination } = await adminService.listUsers({
    page,
    perPage,
    search: filters.data.search,
    role: filters.data.role,
    status: filters.data.status,
  });

  res.render('admin/users', {
    title: 'Users',
    pageTitle: 'User management',
    users: items,
    pagination,
    filters: {
      search: req.query.search || '',
      role: req.query.role || '',
      status: req.query.status || '',
    },
    filterErrors: filters.errors,
  });
});

function redirectTarget(body) {
  return safeRedirect(body.redirectTo, '/admin/users');
}

const updateStatus = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'User');
  const { valid, errors, data } = validateStatus(req.body);

  if (!valid) {
    req.setFlash('danger', Object.values(errors)[0]);
    res.redirect(redirectTarget(req.body));
    return;
  }

  try {
    await adminService.setUserStatus(req.user, id, data.status === 'active');
    req.setFlash('success', `Account ${data.status === 'active' ? 'activated' : 'deactivated'}.`);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    req.setFlash('danger', error.message);
  }
  res.redirect(redirectTarget(req.body));
});

const updateRole = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, 'User');
  const { valid, errors, data } = validateRole(req.body);

  if (!valid) {
    req.setFlash('danger', Object.values(errors)[0]);
    res.redirect(redirectTarget(req.body));
    return;
  }

  try {
    await adminService.setUserRole(req.user, id, data.role);
    req.setFlash('success', `Role updated to ${data.role}.`);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    req.setFlash('danger', error.message);
  }
  res.redirect(redirectTarget(req.body));
});

module.exports = { index, users, updateStatus, updateRole };
