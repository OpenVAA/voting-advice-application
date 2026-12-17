/**
 * The WCAG 2.x colour maths — relative luminance, contrast ratio, contrast adjustment and colour string parsing.
 *
 * Covers the reference ratios (black on white and pairs of the default palette), the luminance bounds, the accepted and rejected colour string forms, and `adjustContrast` both lifting a failing colour and returning a passing one unchanged.
 */

import { describe, expect, it } from 'vitest';
import { adjustContrast, calcContrast } from './adjustContrast';
import { luminance } from './luminance';
import { parseColorString } from './parseColorString';
import { rgbToHex } from './rgbToHex';
import type { RGB } from './rgb';

function contrastOf(color: string, bgColor: string): number {
  return calcContrast(parseColorString(color)!, parseColorString(bgColor)!).contrast;
}

describe('calcContrast', () => {
  it.each([
    ['#ffffff', '#000000', 21],
    ['#2546a8', '#ffffff', 8.33],
    ['#666666', '#d1ebee', 4.6],
    ['#e16060', '#1f2324', 4.56]
  ])('%s on %s is %d:1', (color, bgColor, expected) => {
    expect(contrastOf(color, bgColor)).toBeCloseTo(expected, 2);
  });

  it('is symmetric', () => {
    expect(contrastOf('#2546a8', '#ffffff')).toBe(contrastOf('#ffffff', '#2546a8'));
  });
});

describe('luminance', () => {
  it.each<[RGB, number]>([
    [[255, 255, 255], 1],
    [[0, 0, 0], 0]
  ])('of %j is %d', (color, expected) => {
    expect(luminance(color)).toBeCloseTo(expected, 10);
  });
});

describe('parseColorString', () => {
  it.each<[string, RGB]>([
    ['#abc', [170, 187, 204]],
    ['abc', [170, 187, 204]],
    ['#aabbcc', [170, 187, 204]],
    ['rgb(1, 2, 3)', [1, 2, 3]]
  ])('reads %s', (input, expected) => {
    expect(parseColorString(input)).toEqual(expected);
  });

  it.each(['red', '#12345', 'url(x)', ''])('returns undefined for %j', (input) => {
    expect(parseColorString(input)).toBeUndefined();
  });
});

describe('rgbToHex', () => {
  it('writes six lowercase hex digits', () => {
    expect(rgbToHex([10, 171, 255])).toBe('#0aabff');
  });
});

describe('adjustContrast', () => {
  it('lifts a failing colour to at least 4.5:1', () => {
    const adjusted = adjustContrast('#888888', '#ffffff');
    expect(adjusted).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastOf(adjusted!, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });

  it('returns a passing colour unchanged, as hex', () => {
    expect(adjustContrast('#2546a8', '#ffffff')).toBe('#2546a8');
    expect(adjustContrast([37, 70, 168], [255, 255, 255])).toBe('#2546a8');
  });

  it('returns undefined for an unparsable colour', () => {
    expect(adjustContrast('nope', '#ffffff')).toBeUndefined();
  });
});
