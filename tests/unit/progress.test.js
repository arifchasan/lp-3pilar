import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const progress = require('../../src/utils/progress.js');

describe('progress calculations', () => {
  it('handles decreasing goals (78 -> 68 kg)', () => {
    const ppg = { start_value: 78, target_value: 68 };
    expect(progress.ppgProgress({ ...ppg, current_value: 78 })).toBe(0);
    expect(progress.ppgProgress({ ...ppg, current_value: 74 })).toBe(40);
    expect(progress.ppgProgress({ ...ppg, current_value: 68 })).toBe(100);
    expect(progress.ppgProgress({ ...ppg, current_value: 66 })).toBe(100);
    expect(progress.ppgProgress({ ...ppg, current_value: 80 })).toBe(0);
  });

  it('handles increasing goals (chapters 0 -> 18)', () => {
    const ppg = { start_value: 0, target_value: 18 };
    expect(progress.ppgProgress({ ...ppg, current_value: 9 })).toBe(50);
    expect(progress.ppgProgress({ ...ppg, current_value: 18 })).toBe(100);
  });

  it('computes enrollment, CS and book progress', () => {
    expect(progress.enrollmentProgress({ form_at: new Date(), dp_at: new Date() })).toBe(50);
    expect(progress.hoursProgress(6.5, 13)).toBe(50);
    expect(progress.bookProgress({ pages_read: 18, total_pages: 180 })).toBe(10);
  });

  it('returns the Monday of the week', () => {
    expect(progress.weekStart(new Date(2026, 11, 3))).toBe('2026-11-30');
    expect(progress.weekStart(new Date(2026, 11, 6))).toBe('2026-11-30');
    expect(progress.weekStart(new Date(2026, 10, 30))).toBe('2026-11-30');
  });
});
