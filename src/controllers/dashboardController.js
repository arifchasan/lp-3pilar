'use strict';

const measurementService = require('../services/measurementService');
const asyncHandler = require('../utils/asyncHandler');
const { buildLineChart } = require('../utils/chart');
const format = require('../utils/format');

const index = asyncHandler(async (req, res) => {
  const data = await measurementService.getDashboard(req.user);
  const chart = buildLineChart(data.series, { height: 280 });

  res.render('dashboard', {
    title: 'Dashboard',
    pageTitle: 'Dashboard',
    data,
    chart,
    values: { measuredAt: format.toDateTimeInput(new Date()) },
    errors: {},
  });
});

module.exports = { index };
