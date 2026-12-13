import { describe, expect, it } from 'vitest';
import {
  FITTED_HEIGHT,
  OBJECT_POSITION,
  objectPosition,
  RATIO_MAX_HEIGHT,
  RATIO_MIN_WIDTH,
  sizingMode
} from './videoSizing';
import type { VideoSizingMode } from './videoSizing';

/**
 * Specification for the video sizing helpers.
 *
 * `objectPosition` feeds an inline `style`, so the rows that matter most are the unknown ones: any value outside the nine alignments, including one shaped like a CSS declaration, must come back as `center` and never as itself.
 */
const KNOWN_ALIGNMENTS: Array<[string, string]> = [
  ['center', 'center'],
  ['top', 'center top'],
  ['bottom', 'center bottom'],
  ['left', 'left center'],
  ['right', 'right center'],
  ['top-left', 'left top'],
  ['top-right', 'right top'],
  ['bottom-left', 'left bottom'],
  ['bottom-right', 'right bottom']
];

const UNKNOWN_ALIGNMENTS: Array<[string, unknown]> = [
  ['a near-miss word', 'middle'],
  ['an empty string', ''],
  ['undefined, the unconfigured case', undefined],
  ['null', null],
  ['a number', 42],
  ['a CSS-injection-shaped string', 'center; background:url(x)'],
  ['an inherited object key', 'toString']
];

const MODES: Array<[string, number | undefined, VideoSizingMode]> = [
  ['a landscape ratio', 16 / 9, 'ratio'],
  ['a portrait ratio', 0.8, 'ratio'],
  ['no configured ratio', undefined, 'fitted'],
  ['zero, which would divide by zero', 0, 'fitted'],
  ['a negative ratio', -1, 'fitted'],
  ['NaN', NaN, 'fitted'],
  ['Infinity', Infinity, 'fitted']
];

describe('objectPosition', () => {
  it.each(KNOWN_ALIGNMENTS)('maps %s to %s', (alignment, expected) => {
    expect(objectPosition(alignment), `the table entry for ${alignment}`).toBe(expected);
    expect(OBJECT_POSITION[alignment as keyof typeof OBJECT_POSITION]).toBe(expected);
  });

  it.each(UNKNOWN_ALIGNMENTS)('falls back to center for %s', (_label, value) => {
    expect(objectPosition(value), 'an unknown alignment must never reach the style').toBe('center');
  });

  it('has exactly the nine alignments', () => {
    expect(Object.keys(OBJECT_POSITION)).toHaveLength(9);
  });
});

describe('sizingMode', () => {
  it.each(MODES)('sizes %s in the expected mode', (_label, ratio, expected) => {
    expect(sizingMode(ratio), 'only a positive finite ratio may size the box').toBe(expected);
  });
});

describe('size expressions', () => {
  it.each([
    ['FITTED_HEIGHT', FITTED_HEIGHT],
    ['RATIO_MAX_HEIGHT', RATIO_MAX_HEIGHT],
    ['RATIO_MIN_WIDTH', RATIO_MIN_WIDTH]
  ])('%s uses container units, not viewport units', (_name, value) => {
    expect(value, 'the box must size against its container').not.toMatch(/\d+vw/);
    if (value !== RATIO_MIN_WIDTH) expect(value).toContain('cqw');
  });

  it('pins the exact expressions', () => {
    expect(FITTED_HEIGHT).toBe('min(36rem, 100cqw)');
    expect(RATIO_MAX_HEIGHT).toBe('min(36rem, calc(100cqw / var(--video-aspectRatio)))');
    expect(RATIO_MIN_WIDTH).toBe('min(100%, calc(36rem * var(--video-aspectRatio)))');
  });
});
