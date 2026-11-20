'use strict';

const express = require('express');
const authController = require('../controllers/authController');
const dashboardController = require('../controllers/dashboardController');
const measurementController = require('../controllers/measurementController');
const profileController = require('../controllers/profileController');
const adminController = require('../controllers/adminController');
const { requireAuth, requireGuest, requireAdmin } = require('../middlewares/auth');
const { authLimiter, writeLimiter } = require('../middlewares/rateLimiters');

const router = express.Router();

router.get('/', (req, res) => {
  res.redirect(req.user ? '/dashboard' : '/login');
});

// Authentication
router.get('/login', requireGuest, authController.showLogin);
router.post('/login', authLimiter, requireGuest, authController.login);
router.get('/register', requireGuest, authController.showRegister);
router.post('/register', authLimiter, requireGuest, authController.register);
router.post('/logout', requireAuth, authController.logout);

// Dashboard
router.get('/dashboard', requireAuth, dashboardController.index);

// Measurements
router.get('/measurements', requireAuth, measurementController.index);
router.get('/measurements/export', requireAuth, measurementController.exportCsv);
router.post('/measurements', requireAuth, writeLimiter, measurementController.create);
router.get('/measurements/:id/edit', requireAuth, measurementController.showEdit);
router.post('/measurements/:id', requireAuth, writeLimiter, measurementController.update);
router.post('/measurements/:id/delete', requireAuth, writeLimiter, measurementController.destroy);

// Profile
router.get('/profile', requireAuth, profileController.show);
router.post('/profile', requireAuth, writeLimiter, profileController.update);
router.post('/profile/password', authLimiter, requireAuth, profileController.changePassword);

// Administration
router.get('/admin', requireAuth, requireAdmin, adminController.index);
router.get('/admin/users', requireAuth, requireAdmin, adminController.users);
router.post(
  '/admin/users/:id/status',
  requireAuth,
  requireAdmin,
  writeLimiter,
  adminController.updateStatus,
);
router.post(
  '/admin/users/:id/role',
  requireAuth,
  requireAdmin,
  writeLimiter,
  adminController.updateRole,
);

module.exports = router;
