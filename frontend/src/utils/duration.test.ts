import { describe, expect, it } from 'vitest';
import { formatCollectionDuration, formatDuration } from './duration';

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [-5, '0:00'],
    [Number.NaN, '0:00'],
    [5, '0:05'],
    [65.9, '1:05'],
    [3599, '59:59'],
    [3661, '1:01:01'],
  ])('formats %s seconds as %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe('formatCollectionDuration', () => {
  it.each([
    [0, '0 хв'],
    [Number.POSITIVE_INFINITY, '0 хв'],
    [59, '0 хв'],
    [600, '10 хв'],
    [3720, '1 год 2 хв'],
  ])('formats %s seconds as %s', (seconds, expected) => {
    expect(formatCollectionDuration(seconds)).toBe(expected);
  });
});
