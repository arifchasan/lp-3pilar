import { describe, expect, it } from 'vitest';
import leaderboard from '../../src/services/leaderboardService.js';

describe('overall score', () => {
  it('averages PPG, Enrollment and CS but leaves LS out', () => {
    const user = { id: 1, name: 'Ana', lp_id: 1, sg_id: 1, enroll_target: 1, ls_target_books: 1 };
    const data = {
      ppgs: [],
      enrollments: [],
      cs: [{ user_id: 1, total: 13, recent: 0 }],
      books: [
        {
          user_id: 1,
          title: 'Buku',
          total_pages: 100,
          pages_read: 100,
          finished_at: new Date(),
        },
      ],
    };
    const [ana] = leaderboard.scoreParticipants([user], data);
    expect(ana.breakdown.ls).toBe(100);
    expect(ana.breakdown.cs).toBe(100);
    expect(ana.score).toBeCloseTo(33.3, 1);
  });
});
