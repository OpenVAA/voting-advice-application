import { describe, expect, it } from 'vitest';
import { activeCues, findCueIndex } from './activeCues';
import type { Cue } from './cue.type';

/**
 * Specification for the active-cue lookup. The result depends on the time alone, so captions follow `currentTime` at any playback rate.
 */
function cue(start: number, end: number): Cue {
  return { start, end, nodes: [{ type: 'text', text: `${start}-${end}` }], placement: 'bottom' };
}

const CUES = [cue(0, 2), cue(1, 3), cue(5, 6)];

describe('activeCues', () => {
  it.each([
    [1.5, [0, 1]],
    [2, [1]],
    [0, [0]],
    [3, []],
    [4, []],
    [5, [2]],
    [6, []],
    [-1, []]
  ])('at %s s shows the cues %j', (t, expected) => {
    expect(activeCues(CUES, t)).toEqual(expected.map((i) => CUES[i]));
  });

  it('returns nothing for no cues', () => {
    expect(activeCues([], 1)).toEqual([]);
  });

  it.each([0.25, 1, 2])('at the rate %s always equals a brute-force filter', (rate) => {
    const step = 0.05 * rate;
    for (let t = -0.5; t < 7; t += step) {
      expect(activeCues(CUES, t)).toEqual(CUES.filter((c) => c.start <= t && t < c.end));
    }
  });
});

describe('findCueIndex', () => {
  it.each([
    ['before the first cue', -1, -1],
    ['at the first cue', 0, 0],
    ['inside cue 1', 1.5, 1],
    ['between cues', 4, 1],
    ['inside the last cue', 5.5, 2],
    ['after the last cue', 10, 2]
  ])('%s', (_label, t, expected) => {
    expect(findCueIndex(CUES, t)).toBe(expected);
  });

  it('returns -1 for no cues', () => {
    expect(findCueIndex([], 3)).toBe(-1);
  });
});
