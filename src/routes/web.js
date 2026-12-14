'use strict';

const express = require('express');
const authController = require('../controllers/authController');
const page = require('../controllers/pageController');
const onboarding = require('../controllers/onboardingController');
const report = require('../controllers/reportController');
const dapur = require('../controllers/dapurController');
const game = require('../controllers/gameController');
const {
  requireAuth,
  requireGuest,
  requireGroup,
  requireOnboarded,
  requirePasswordChange,
} = require('../middlewares/auth');
const { authLimiter, writeLimiter } = require('../middlewares/rateLimiters');

const router = express.Router();

// Laporan senior & koordinator: terbuka, tanpa login.
router.get('/laporan', report.reportHeaders, report.show);
router.get('/100-hour-game/laporan', report.reportHeaders, game.publicShow);

// Masuk: email dulu, lalu password (peserta lama) atau data diri + password (peserta baru).
router.get('/masuk', requireGuest, authController.showEmail);
router.post('/masuk', authLimiter, requireGuest, authController.submitEmail);
router.get('/masuk/sandi', requireGuest, authController.showPassword);
router.post('/masuk/sandi', authLimiter, requireGuest, authController.submitPassword);
router.get('/masuk/nama', requireGuest, authController.showName);
router.post('/masuk/nama', authLimiter, requireGuest, authController.submitName);
router.post('/keluar', requireAuth, authController.logout);

// Koordinator: reset password peserta. Butuh DAPUR_PIN di .env; tanpa PIN tidak ada.
router.get('/dapur-lp201', dapur.dapurHeaders, dapur.show);
router.post('/dapur-lp201', authLimiter, dapur.dapurHeaders, dapur.submit);

// Everything below needs a signed-in participant (unknown /api paths fall through to a JSON 404).
router.use((req, res, next) =>
  req.originalUrl.startsWith('/api/') ? next() : requireAuth(req, res, next),
);

// Password yang direset koordinator wajib diganti dulu.
router.get('/ganti-sandi', authController.showChangePassword);
router.post('/ganti-sandi', authLimiter, authController.submitChangePassword);
router.use((req, res, next) =>
  req.originalUrl.startsWith('/api/') ? next() : requirePasswordChange(req, res, next),
);

// Peserta lama yang belum punya LP/SG wajib melengkapinya dulu.
router.get('/lengkapi', authController.showSetup);
router.post('/lengkapi', writeLimiter, authController.submitSetup);
router.use((req, res, next) =>
  req.originalUrl.startsWith('/api/') ? next() : requireGroup(req, res, next),
);

// Wizard pertama kali: PPG 1-3, target enroll, target buku LS.
router.get('/mulai', onboarding.show);
router.post('/mulai', writeLimiter, onboarding.submit);
router.use((req, res, next) =>
  req.originalUrl.startsWith('/api/') ? next() : requireOnboarded(req, res, next),
);

router.get('/', page.dashboard);
router.post('/nilai-diri', writeLimiter, page.selfScoresUpdate);
router.get('/peringkat', page.ranking);
router.post('/peringkat/peserta/:id/komentar', writeLimiter, page.commentCreate);
router.post('/peringkat/komentar/:id/hapus', writeLimiter, page.commentDelete);

router.get('/ppg', page.ppgIndex);
router.get('/ppg/baru', page.ppgNew);
router.post('/ppg', writeLimiter, page.ppgCreate);
router.get('/ppg/:id', page.ppgShow);
router.post('/ppg/:id', writeLimiter, page.ppgUpdate);
router.post('/ppg/:id/progress', writeLimiter, page.ppgProgress);
router.post('/ppg/:id/selesai', writeLimiter, page.ppgComplete);
router.post('/ppg/:id/hapus', writeLimiter, page.ppgDelete);

router.get('/enrollment', page.enrollmentIndex);
router.post('/enrollment', writeLimiter, page.enrollmentCreate);
router.post('/enrollment/target', writeLimiter, page.enrollmentTarget);
router.post('/enrollment/:id/step', writeLimiter, page.enrollmentStep);
router.post('/enrollment/:id/basic', writeLimiter, page.enrollmentBasic);
router.post('/enrollment/:id/hapus', writeLimiter, page.enrollmentDelete);

router.get('/cs', page.csIndex);
router.post('/cs', writeLimiter, page.csCreate);
router.post('/cs/:id/hapus', writeLimiter, page.csDelete);

router.get('/ls', page.lsIndex);
router.post('/ls', writeLimiter, page.lsCreate);
router.post('/ls/target', writeLimiter, page.lsTarget);
router.post('/ls/:id', writeLimiter, page.lsUpdate);
router.post('/ls/:id/progress', writeLimiter, page.lsProgress);
router.post('/ls/:id/hapus', writeLimiter, page.lsDelete);

router.get('/100-hour-game', game.show);
router.post('/100-hour-game/target', writeLimiter, game.targets);
router.post('/100-hour-game/isi', writeLimiter, game.itemCreate);
router.post('/100-hour-game/isi/:id/selesai', writeLimiter, game.itemDone);
router.post('/100-hour-game/isi/:id/hapus', writeLimiter, game.itemDelete);
router.post('/100-hour-game/ceklis', writeLimiter, game.check);

router.get('/profil', page.profile);
router.post('/profil', writeLimiter, page.profileUpdate);
router.post('/profil/grup', writeLimiter, page.profileGroup);
router.post('/profil/sandi', authLimiter, page.profilePassword);

module.exports = router;
