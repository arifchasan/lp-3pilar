import { describe, expect, it } from 'vitest';
import leaderboard from '../../src/services/leaderboardService.js';

const base = { id: 1, name: 'Ana', lp_id: 1, sg_id: 1, enroll_target: 4, ls_target_books: 1 };
const done = { office_ok_at: 1 };

function ppg(title, type, start, target, current) {
  return {
    user_id: 1,
    title,
    metric_type: type,
    start_value: start,
    target_value: target,
    current_value: current,
  };
}

describe('skor pencapaian', () => {
  it('averages PPG, Enrollment, Partisipasi and Team player; CS and LS are left out', () => {
    const user = { ...base, participation_pct: 80, team_player_pct: 86 };
    const data = {
      ppgs: [
        ppg('Hubungan dengan pasangan', 'increase', 4, 10, 8), // relationship: 8/10 = 80
        ppg('Klien baru', 'increase', 0, 13, 3), // 3/13 of 13, week 6: 3/6 = 50
        ppg('Proyek kantor', 'percent', 0, 100, 46.2), // 46.2% at week 6 = 100
      ],
      enrollments: [
        { user_id: 1, ...done, basic_id: 1, basic_starts_on: '2026-11-01' }, // counted: 1 of 4 = 25%, week 6 => 54.2
        { user_id: 1, ...done, basic_id: 2, basic_starts_on: '2027-01-01' }, // Basic not started yet
        { user_id: 1, ...done }, // no Basic yet
      ],
      cs: [{ user_id: 1, total: 13, recent: 0 }],
      books: [{ user_id: 1, title: 'Buku', total_pages: 100, pages_read: 100, finished_at: 1 }],
    };
    const [ana] = leaderboard.scoreParticipants(
      [user],
      data,
      new Map([[1, 6 / 13]]),
      new Date('2026-12-14T05:00:00Z'),
    );
    expect(ana.detail.enrollment.counted).toBe(1);
    expect(ana.detail.ppg.map((p) => p.score)).toEqual([80, 50, 100]);
    expect(ana.breakdown).toMatchObject({
      ppg: 76.7,
      enrollment: 54.2,
      participation: 80,
      teamPlayer: 86,
      cs: 100,
      ls: 100,
    });
    expect(ana.score).toBeCloseTo((76.7 + 54.2 + 80 + 86) / 4, 1);
  });

  it('caps at 100% and treats empty self scores as 0', () => {
    const user = { ...base, participation_pct: null, team_player_pct: null };
    const data = {
      ppgs: [ppg('Turun berat badan', 'decrease', 78, 68, 70)], // 80% done at week 2 => 100
      enrollments: [],
      cs: [],
      books: [],
    };
    const [ana] = leaderboard.scoreParticipants([user], data, new Map([[1, 2 / 13]]));
    expect(ana.breakdown.ppg).toBe(100);
    expect(ana.score).toBe(25);
  });
});
