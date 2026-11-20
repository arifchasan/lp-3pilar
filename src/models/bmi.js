'use strict';

/**
 * Body Mass Index domain rules (WHO adult classification).
 * Pure functions: no database or framework dependencies, easy to unit test.
 */

const CATEGORIES = {
  underweight: {
    key: 'underweight',
    label: 'Underweight',
    tone: 'info',
    range: '< 18.5',
    advice: 'Consider a balanced calorie surplus and speak with a clinician or dietitian.',
  },
  normal: {
    key: 'normal',
    label: 'Healthy weight',
    tone: 'success',
    range: '18.5 – 24.9',
    advice: 'Keep up the balanced routine you already have.',
  },
  overweight: {
    key: 'overweight',
    label: 'Overweight',
    tone: 'warning',
    range: '25.0 – 29.9',
    advice: 'Small, sustainable changes to activity and nutrition have the biggest impact.',
  },
  obese: {
    key: 'obese',
    label: 'Obesity',
    tone: 'danger',
    range: '≥ 30.0',
    advice: 'A clinical review is recommended to plan safe, supported progress.',
  },
};

function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function computeBmi(weightKg, heightCm) {
  const weight = Number(weightKg);
  const height = Number(heightCm);
  if (!Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0) {
    return null;
  }
  const heightM = height / 100;
  return round(weight / (heightM * heightM), 2);
}

function categoryFor(bmi) {
  const value = Number(bmi);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (value < 18.5) return CATEGORIES.underweight;
  if (value < 25) return CATEGORIES.normal;
  if (value < 30) return CATEGORIES.overweight;
  return CATEGORIES.obese;
}

/** Healthy weight band for a given height (BMI 18.5 – 24.9). */
function healthyWeightRange(heightCm) {
  const height = Number(heightCm);
  if (!Number.isFinite(height) || height <= 0) return null;
  const heightM = height / 100;
  return {
    minKg: round(18.5 * heightM * heightM, 1),
    maxKg: round(24.9 * heightM * heightM, 1),
  };
}

/**
 * Position of the current weight relative to the healthy band.
 * Returns progress (0–100) towards the healthy range.
 */
function healthyRangeProgress(weightKg, heightCm) {
  const range = healthyWeightRange(heightCm);
  const weight = Number(weightKg);
  if (!range || !Number.isFinite(weight)) return null;
  if (weight >= range.minKg && weight <= range.maxKg) {
    return { inRange: true, progress: 100, range, direction: 'maintain' };
  }
  const direction = weight < range.minKg ? 'gain' : 'lose';
  const target = direction === 'gain' ? range.minKg : range.maxKg;
  const distance = Math.abs(weight - target);
  const progress = round(Math.max(0, 100 - distance * 5), 1);
  return { inRange: false, progress, range, direction, distance: round(distance, 1), target };
}

function toOptionalNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function targetProgress(currentWeight, targetWeight, startWeight) {
  const current = toOptionalNumber(currentWeight);
  const target = toOptionalNumber(targetWeight);
  const start = toOptionalNumber(startWeight);
  if (current === null || target === null) return null;
  if (start === null || start === target) {
    return { percent: current === target ? 100 : 0, remainingKg: round(current - target, 1) };
  }
  const total = Math.abs(start - target);
  const done = Math.abs(start - current);
  const percent = round(Math.min(100, Math.max(0, (done / total) * 100)), 1);
  return { percent, remainingKg: round(current - target, 1) };
}

module.exports = {
  CATEGORIES,
  computeBmi,
  categoryFor,
  healthyWeightRange,
  healthyRangeProgress,
  targetProgress,
  round,
};
