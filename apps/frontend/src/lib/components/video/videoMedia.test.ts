import { describe, expect, it } from 'vitest';
import { getVideoType, isAtEnd } from './videoMedia';

/**
 * Specification for the media type and end-position helpers.
 */

describe('getVideoType', () => {
  it.each<[string, string | undefined]>([
    ['/a/b.webm', 'video/webm'],
    ['/a/b.mp4', 'video/mp4'],
    ['/a/b', undefined]
  ])('%s → %s', (src, expected) => {
    expect(getVideoType(src)).toBe(expected);
  });
});

describe('isAtEnd', () => {
  it.each<[number, number, boolean]>([
    [9.99, 10, true],
    [10, 10, true],
    [9.96, 10, true],
    [9.9, 10, false],
    [0, 10, false]
  ])('%s of %s → %s', (timepoint, duration, expected) => {
    expect(isAtEnd(timepoint, duration), 'within END_EPS of the duration counts as the end').toBe(expected);
  });
});
