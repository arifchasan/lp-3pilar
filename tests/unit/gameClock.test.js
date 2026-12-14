import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { clock } = require('../../src/services/gameService.js');

describe('100 Hours Game clock', () => {
  it('counts down to Kamis 19.00 WIB with seconds', () => {
    // Senin 14 Des 2026, 13.15.30 WIB.
    const c = clock(new Date('2026-12-14T06:15:30Z'));
    expect(c.over).toBe(false);
    expect(c.left).toEqual({ hours: 77, minutes: 44, seconds: 30 });
    expect(c.elapsed).toEqual({ hours: 22, minutes: 15, seconds: 30 });
  });

  it('stops at zero after the deadline', () => {
    const c = clock(new Date('2026-12-17T12:00:01Z'));
    expect(c.over).toBe(true);
    expect(c.left).toEqual({ hours: 0, minutes: 0, seconds: 0 });
  });
});
