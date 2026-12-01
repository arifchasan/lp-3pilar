import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const progress = require('../../src/utils/progress.js');
const { programWeek, expectedProgress } = progress;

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

describe('weekly target (13-week program)', () => {
  const at = (date) => new Date(`${date}T12:00:00`);

  it('counts program weeks from the start date', () => {
    expect(programWeek('2026-10-23', 13, at('2026-10-22'))).toEqual({
      week: 0,
      total: 13,
      left: 13,
    });
    expect(programWeek('2026-10-23', 13, at('2026-10-23')).week).toBe(1);
    expect(programWeek('2026-10-23', 13, at('2026-10-29')).week).toBe(1);
    expect(programWeek('2026-10-23', 13, at('2026-10-30')).week).toBe(2);
    expect(programWeek('2026-10-23', 13, at('2026-12-01'))).toEqual({
      week: 6,
      total: 13,
      left: 7,
    });
    expect(programWeek('2026-10-23', 13, at('2027-06-01')).week).toBe(13);
    expect(programWeek(null, 13)).toBeNull();
  });

  it('expects week / 13 of the target', () => {
    expect(expectedProgress('2026-10-23', 13, at('2026-10-22'))).toBe(0);
    expect(expectedProgress('2026-10-23', 13, at('2026-10-23'))).toBe(7.7);
    expect(expectedProgress('2026-10-23', 13, at('2026-12-01'))).toBe(46.2);
    expect(expectedProgress('2026-10-23', 13, at('2027-02-01'))).toBe(100);
    expect(expectedProgress(null, 13)).toBeNull();
  });
});
