'use strict';

const express = require('express');
const healthController = require('../controllers/healthController');
const apiRoutes = require('./api');
const webRoutes = require('./web');

const router = express.Router();

router.get('/health', healthController.liveness);
router.get('/health/ready', healthController.readiness);

router.use('/api/v1', apiRoutes);
router.use('/', webRoutes);

module.exports = router;
