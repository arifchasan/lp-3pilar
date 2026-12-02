import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseNumber } = require('../../src/utils/input');

describe('parseNumber', () => {
  it.each([
    ['74,5', 74.5],
    ['74.5', 74.5],
    ['0.125', 0.125],
    ['1.500', 1500],
    ['1.000.000.000.000', 1e12],
    ['Rp 2.500.000.000.000', 2.5e12],
    ['1.250.000,50', 1250000.5],
    ['1,250,000.50', 1250000.5],
    ['2,500', 2.5],
    ['-3', -3],
    ['5 000 000', 5e6],
  ])('%s → %d', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.00.0', '1..2', '1,2,3'])('rejects %s', (input) => {
    expect(parseNumber(input)).toBeNull();
  });
});
