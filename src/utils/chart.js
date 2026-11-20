'use strict';

/**
 * Server-side line chart geometry for BMI trends, rendered as SVG in EJS.
 * Keeping it server-side means the chart works without JavaScript and the
 * same data is available through the JSON API.
 */
function buildLineChart(series, options = {}) {
  const {
    width = 760,
    height = 260,
    padding = { top: 22, right: 18, bottom: 34, left: 44 },
    valueKey = 'bmi',
    minSpan = 2,
  } = options;

  const items = Array.isArray(series)
    ? series.filter((point) => {
        const raw = point?.[valueKey];
        if (raw === null || raw === undefined || raw === '') return false;
        return Number.isFinite(Number(raw));
      })
    : [];
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  if (items.length === 0) {
    return {
      hasData: false,
      width,
      height,
      points: [],
      path: '',
      areaPath: '',
      yTicks: [],
      xTicks: [],
    };
  }

  const values = items.map((point) => Number(point[valueKey]));
  let min = Math.floor(Math.min(...values) - 1);
  let max = Math.ceil(Math.max(...values) + 1);
  if (max - min < minSpan) {
    const centre = (max + min) / 2;
    min = Math.floor(centre - minSpan / 2);
    max = Math.ceil(centre + minSpan / 2);
  }
  min = Math.max(0, min);

  const xFor = (index) => {
    if (items.length === 1) return padding.left + plotWidth / 2;
    return padding.left + (index / (items.length - 1)) * plotWidth;
  };
  const yFor = (value) => padding.top + plotHeight - ((value - min) / (max - min)) * plotHeight;

  const points = items.map((item, index) => ({
    x: Number(xFor(index).toFixed(2)),
    y: Number(yFor(Number(item[valueKey])).toFixed(2)),
    value: Number(item[valueKey]),
    label: item.label || '',
    date: item.measuredAt || item.date || null,
    category: item.category || null,
  }));

  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`)
    .join(' ');

  const baseline = padding.top + plotHeight;
  const areaPath =
    points.length > 1
      ? `${path} L${points[points.length - 1].x} ${baseline} L${points[0].x} ${baseline} Z`
      : '';

  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, index) => {
    const value = min + ((max - min) / tickCount) * index;
    return {
      value: Number(value.toFixed(1)),
      y: Number(yFor(value).toFixed(2)),
      label: value.toFixed(1),
    };
  }).reverse();

  const labelIndexes =
    items.length === 1 ? [0] : [0, Math.floor((items.length - 1) / 2), items.length - 1];

  return {
    hasData: true,
    width,
    height,
    plot: { left: padding.left, top: padding.top, width: plotWidth, height: plotHeight },
    points,
    path,
    areaPath,
    yTicks,
    xTicks: labelIndexes
      .filter((value, index, array) => array.indexOf(value) === index)
      .map((index) => ({ x: points[index].x, label: points[index].label })),
    min,
    max,
  };
}

module.exports = { buildLineChart };
