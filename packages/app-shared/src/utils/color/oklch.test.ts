/**
 * Hex ⇄ OKLCH conversion.
 *
 * Covers published reference values, the round trip of every colour of the default palette and of seeded random colours, the chroma clamp that brings an out-of-gamut colour into sRGB while keeping its hue and lightness, and the rejected inputs.
 */

import { describe, expect, it } from 'vitest';
import { hexToOklch, oklchToHex } from './oklch';
import { parseColorString } from './parseColorString';
import { staticSettings } from '../../settings/staticSettings';
import { deriveTheme } from '../../settings/theme/deriveTheme';

const theme = deriveTheme(staticSettings.colors);

/** Every distinct hex literal of the default light and dark palettes. */
const PALETTE_HEXES = [...new Set([...Object.values(theme.light), ...Object.values(theme.dark)])];

/** A small deterministic generator (mulberry32) so the random round trip is reproducible. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('hexToOklch', () => {
  it.each([
    ['#ffffff', { l: 1, c: 0 }],
    ['#000000', { l: 0, c: 0 }]
  ])('%s is achromatic', (hex, expected) => {
    const oklch = hexToOklch(hex)!;
    expect(oklch.l).toBeCloseTo(expected.l, 4);
    expect(oklch.c).toBeCloseTo(expected.c, 4);
  });

  it.each([
    ['#2546a8', { l: 0.4326, c: 0.1624, h: 265.7 }],
    ['#d1ebee', { l: 0.922, c: 0.0277, h: 205.1 }]
  ])('%s matches the reference value', (hex, expected) => {
    const oklch = hexToOklch(hex)!;
    expect(oklch.l).toBeCloseTo(expected.l, 4);
    expect(oklch.c).toBeCloseTo(expected.c, 4);
    expect(oklch.h).toBeCloseTo(expected.h, 1);
  });

  it.each(['nope', 'rgb(1, 2, 3)', '#12345', ''])('returns undefined for %j', (input) => {
    expect(hexToOklch(input)).toBeUndefined();
  });
});

describe('oklchToHex', () => {
  it.each(PALETTE_HEXES)('round-trips %s exactly', (hex) => {
    expect(oklchToHex(hexToOklch(hex)!)).toBe(hex);
  });

  it('round-trips 200 random colours within one step per channel', () => {
    const random = seededRandom(217);
    for (let i = 0; i < 200; i++) {
      const hex =
        '#' +
        Array.from({ length: 3 }, () =>
          Math.floor(random() * 256)
            .toString(16)
            .padStart(2, '0')
        ).join('');
      const back = parseColorString(oklchToHex(hexToOklch(hex)!))!;
      const original = parseColorString(hex)!;
      for (let channel = 0; channel < 3; channel++) {
        expect(Math.abs(back[channel] - original[channel]), hex).toBeLessThanOrEqual(1);
      }
    }
  });

  it('reduces the chroma of an out-of-gamut colour, keeping its hue and lightness', () => {
    const hex = oklchToHex({ l: 0.7, c: 0.4, h: 30 });
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    const back = hexToOklch(hex)!;
    expect(Math.abs(back.h - 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(back.l - 0.7)).toBeLessThanOrEqual(0.01);
    expect(back.c).toBeLessThan(0.4);
  });

  it('writes lowercase six-digit hex', () => {
    expect(oklchToHex(hexToOklch('#ABCDEF')!)).toBe('#abcdef');
  });
});
