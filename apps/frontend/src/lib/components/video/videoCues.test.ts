import { describe, expect, it } from 'vitest';
import { END_EPS, getVideoType, isAtEnd, stripQueryAndFragment } from './videoCues';

/**
 * Specification for the media URL and end-position helpers.
 */

describe('stripQueryAndFragment', () => {
  it.each<[string | undefined, string | undefined]>([
    ['https://x/v.webm?token=a#t=1', 'https://x/v.webm'],
    ['https://x/v.webm#t=1', 'https://x/v.webm'],
    ['https://x/v.webm', 'https://x/v.webm'],
    [undefined, undefined]
  ])('%s → %s', (url, expected) => {
    expect(stripQueryAndFragment(url)).toBe(expected);
  });
});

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
  it('uses the same margin as the player', () => {
    expect(END_EPS).toBe(0.05);
  });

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
