import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { basicStartsOn } = require('../../src/utils/basics');

describe('basicStartsOn', () => {
  it('finds the month on or after the LP start', () => {
    expect(basicStartsOn('November', '2026-10-23')).toBe('2026-11-01');
    expect(basicStartsOn('Desember', '2026-10-23')).toBe('2026-12-01');
    expect(basicStartsOn('Januari', '2026-10-23')).toBe('2027-01-01');
    expect(basicStartsOn('Basic Okt', '2026-10-23')).toBe('2026-10-01');
    expect(basicStartsOn('Maret 2028', '2026-10-23')).toBe('2028-03-01');
    expect(basicStartsOn('Batch A', '2026-10-23')).toBeNull();
  });
});
