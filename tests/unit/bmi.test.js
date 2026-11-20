import { describe, expect, it } from 'vitest';
import bmiModule from '../../src/models/bmi.js';

const { computeBmi, categoryFor, healthyWeightRange, healthyRangeProgress, targetProgress } =
  bmiModule;

describe('computeBmi', () => {
  it('calculates BMI to two decimals', () => {
    expect(computeBmi(70, 175)).toBe(22.86);
    expect(computeBmi(100, 180)).toBe(30.86);
    expect(computeBmi(55.5, 160)).toBe(21.68);
  });

  it('rejects invalid input', () => {
    expect(computeBmi(0, 175)).toBeNull();
    expect(computeBmi(70, 0)).toBeNull();
    expect(computeBmi('abc', 175)).toBeNull();
    expect(computeBmi(70, null)).toBeNull();
  });
});

describe('categoryFor', () => {
  it.each([
    [18.49, 'underweight'],
    [18.5, 'normal'],
    [24.99, 'normal'],
    [25, 'overweight'],
    [29.99, 'overweight'],
    [30, 'obese'],
    [42, 'obese'],
  ])('maps BMI %s to %s', (value, expected) => {
    expect(categoryFor(value).key).toBe(expected);
  });

  it('returns null for invalid values', () => {
    expect(categoryFor(0)).toBeNull();
    expect(categoryFor('nope')).toBeNull();
  });

  it('exposes presentation metadata', () => {
    const category = categoryFor(22);
    expect(category.label).toBe('Healthy weight');
    expect(category.tone).toBe('success');
    expect(category.advice).toBeTruthy();
  });
});

describe('healthyWeightRange', () => {
  it('computes the WHO healthy band for a height', () => {
    expect(healthyWeightRange(180)).toEqual({ minKg: 59.9, maxKg: 80.7 });
  });

  it('returns null for invalid height', () => {
    expect(healthyWeightRange(0)).toBeNull();
  });
});

describe('healthyRangeProgress', () => {
  it('reports in-range weights', () => {
    const progress = healthyRangeProgress(70, 175);
    expect(progress.inRange).toBe(true);
    expect(progress.progress).toBe(100);
  });

  it('reports distance and direction outside the range', () => {
    const progress = healthyRangeProgress(95, 175);
    expect(progress.inRange).toBe(false);
    expect(progress.direction).toBe('lose');
    expect(progress.distance).toBeGreaterThan(0);
  });
});

describe('targetProgress', () => {
  it('measures progress between start and target weight', () => {
    expect(targetProgress(78, 76, 82).percent).toBe(66.7);
    expect(targetProgress(76, 76, 82).percent).toBe(100);
    expect(targetProgress(82, 76, 82).percent).toBe(0);
  });

  it('handles missing start weight', () => {
    expect(targetProgress(78, 76, null).percent).toBe(0);
    expect(targetProgress(76, 76, null).percent).toBe(100);
  });

  it('returns null without a target', () => {
    expect(targetProgress(78, null, 82)).toBeNull();
  });
});
