import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const progress = require('../../src/utils/progress.js');
const { programWeek, paceRatio, paceScore, ppgProgress, isRelationshipPpg } = progress;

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
    expect(progress.enrollmentProgress({ office_ok_at: null })).toBe(0);
    expect(progress.enrollmentProgress({ office_ok_at: new Date() })).toBe(100);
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

  it('expects week / 13 of the declaration by now', () => {
    expect(paceRatio('2026-10-23', 13, at('2026-10-22'))).toBeCloseTo(1 / 13); // before: week 1
    expect(paceRatio('2026-10-23', 13, at('2026-12-01'))).toBeCloseTo(6 / 13);
    expect(paceRatio('2026-10-23', 13, at('2027-02-01'))).toBe(1);
    expect(paceRatio(null, 13)).toBe(1);
    // Declared 13, week 6: 6 due. 6 done => 100%, 3 done => 50%, more => capped.
    expect(paceScore((6 / 13) * 100, 6 / 13)).toBe(100);
    expect(paceScore((3 / 13) * 100, 6 / 13)).toBe(50);
    expect(paceScore(90, 6 / 13)).toBe(100);
  });
});

describe('relationship PPG', () => {
  it('recognises relationship phrases', () => {
    expect(isRelationshipPpg('Hubungan dengan istri')).toBe(true);
    expect(isRelationshipPpg('Relationship with team')).toBe(true);
    expect(isRelationshipPpg('Quality time keluarga')).toBe(true);
    expect(isRelationshipPpg('Omzet usaha')).toBe(false);
  });

  it('is a plain percentage of the declaration', () => {
    const rel = { title: 'Hubungan', metric_type: 'increase', start_value: 4, target_value: 10 };
    expect(ppgProgress({ ...rel, current_value: 8 })).toBe(80);
    expect(
      ppgProgress({
        ...rel,
        metric_type: 'percent',
        start_value: 0,
        target_value: 100,
        current_value: 80,
      }),
    ).toBe(80);
    // Not a relationship PPG: the change achieved, (8-4)/(10-4).
    expect(ppgProgress({ ...rel, title: 'Klien', current_value: 8 })).toBe(66.7);
  });
});

describe('enrollment counts from its Basic month', () => {
  const { enrollmentCounts, enrollmentOverall } = progress;
  const done = { office_ok_at: 1 };
  const desember = { ...done, basic_id: 2, basic_starts_on: '2026-12-01' };

  it('counts once the month of the Basic has arrived', () => {
    expect(enrollmentCounts(desember, '2026-11-30')).toBe(false);
    expect(enrollmentCounts(desember, '2026-12-01')).toBe(true);
    expect(enrollmentCounts(done, '2026-12-01')).toBe(false); // no Basic yet
    expect(enrollmentCounts({ ...done, basic_id: 9, basic_starts_on: null }, '2026-12-01')).toBe(
      true,
    );
    expect(enrollmentOverall([desember, done], 2, '2026-11-15')).toBe(0);
    expect(enrollmentOverall([desember, done], 2, '2026-12-15')).toBe(50);
  });
});
