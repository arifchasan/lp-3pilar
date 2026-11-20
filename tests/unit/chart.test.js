import { describe, expect, it } from 'vitest';
import chartModule from '../../src/utils/chart.js';

const { buildLineChart } = chartModule;

const series = [
  { bmi: 27.2, label: '01 Jan' },
  { bmi: 26.8, label: '08 Jan' },
  { bmi: 26.1, label: '15 Jan' },
];

describe('buildLineChart', () => {
  it('reports no data for an empty series', () => {
    const chart = buildLineChart([]);
    expect(chart.hasData).toBe(false);
    expect(chart.points).toEqual([]);
  });

  it('builds an ascending SVG path inside the plot area', () => {
    const chart = buildLineChart(series, { width: 600, height: 240 });
    expect(chart.hasData).toBe(true);
    expect(chart.points).toHaveLength(3);
    expect(chart.path.startsWith('M')).toBe(true);
    expect(chart.areaPath.endsWith('Z')).toBe(true);

    for (const point of chart.points) {
      expect(point.x).toBeGreaterThanOrEqual(chart.plot.left);
      expect(point.x).toBeLessThanOrEqual(chart.plot.left + chart.plot.width);
      expect(point.y).toBeGreaterThanOrEqual(chart.plot.top);
      expect(point.y).toBeLessThanOrEqual(chart.plot.top + chart.plot.height);
    }
  });

  it('places a single point in the horizontal centre', () => {
    const chart = buildLineChart([{ bmi: 24 }], { width: 600 });
    expect(chart.points).toHaveLength(1);
    expect(chart.points[0].x).toBeCloseTo(chart.plot.left + chart.plot.width / 2, 0);
    expect(chart.areaPath).toBe('');
  });

  it('pads the value axis for readability', () => {
    const chart = buildLineChart(series);
    expect(chart.min).toBeLessThan(26.1);
    expect(chart.max).toBeGreaterThan(27.2);
    expect(chart.yTicks).toHaveLength(5);
  });

  it('ignores malformed points', () => {
    const chart = buildLineChart([{ bmi: null }, { bmi: 'x' }]);
    expect(chart.hasData).toBe(false);
  });
});
