/**
 * `fontFallbackFace` and `fontFamilyStack`: the size-matched local fallback of a project font and the `--font-base` family list.
 *
 * Covers the measured Liberation constants, Inter's overrides against the sans and the serif fallback, the form of every number, and the family lists against the build-time `--font-base` in `app.css`.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EMOJI_FONT_STACK,
  FALLBACK_FONT_METRICS,
  fontFallbackFace,
  fontFamilyStack,
  SANS_FONT_STACK,
  SERIF_FONT_STACK
} from './fontFallback';
import type { FontMetrics } from '../../data/schemas/storedFont.schema';

/** Inter 400 (`inter-latin-400-normal.woff2`) as the in-house reader measures it. */
const INTER: FontMetrics = { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 984 };

describe('FALLBACK_FONT_METRICS', () => {
  it('holds the measured Liberation Sans Regular metrics: UPM 2048, hhea 1854 / -434 / 67, xWidthAvg 915', () => {
    expect(FALLBACK_FONT_METRICS.sans).toMatchObject({
      unitsPerEm: 2048,
      ascent: 1854,
      descent: -434,
      lineGap: 67,
      xWidthAvg: 915
    });
    expect(FALLBACK_FONT_METRICS.sans.localSources).toEqual(['Arial', 'Liberation Sans', 'Helvetica']);
  });

  it('holds the measured Liberation Serif Regular metrics: UPM 2048, hhea 1825 / -443 / 87, xWidthAvg 830', () => {
    expect(FALLBACK_FONT_METRICS.serif).toMatchObject({
      unitsPerEm: 2048,
      ascent: 1825,
      descent: -443,
      lineGap: 87,
      xWidthAvg: 830
    });
    expect(FALLBACK_FONT_METRICS.serif.localSources).toEqual(['Times New Roman', 'Liberation Serif', 'Times']);
  });
});

describe('fontFallbackFace', () => {
  it('matches the measured Inter-on-Liberation-Sans overrides (107.5410%, 90.0819%, 22.4297%, 0%) to 2 decimals', () => {
    const face = fontFallbackFace(INTER, 'sans', 'Inter');
    expect(face.family).toBe('Inter Fallback');
    expect(face.localSources).toEqual(['Arial', 'Liberation Sans', 'Helvetica']);
    expect(Math.abs(face.sizeAdjust - 107.541)).toBeLessThanOrEqual(0.01);
    expect(face.sizeAdjust).toBe(107.54);
    expect(face.ascentOverride).toBe(90.08);
    expect(face.descentOverride).toBe(22.43);
    expect(face.lineGapOverride).toBe(0);
  });

  it('uses the Liberation Serif constants and Times-class local sources for a serif', () => {
    const face = fontFallbackFace(INTER, 'serif', 'Brand Serif');
    const sizeAdjust = 984 / 2048 / (830 / 2048);
    expect(face.family).toBe('Brand Serif Fallback');
    expect(face.localSources).toEqual(['Times New Roman', 'Liberation Serif', 'Times']);
    expect(face.sizeAdjust).toBe(Math.round(sizeAdjust * 10000) / 100);
    expect(face.ascentOverride).toBe(Math.round((1984 / (2048 * sizeAdjust)) * 10000) / 100);
    expect(face.descentOverride).toBe(Math.round((494 / (2048 * sizeAdjust)) * 10000) / 100);
    expect(face.lineGapOverride).toBe(0);
  });

  it('scales a non-zero line gap and a different units-per-em', () => {
    const metrics: FontMetrics = { unitsPerEm: 1000, ascent: 900, descent: -250, lineGap: 100, xWidthAvg: 500 };
    const face = fontFallbackFace(metrics, 'sans', 'Brand');
    const sizeAdjust = 500 / 1000 / (915 / 2048);
    expect(face.sizeAdjust).toBe(Math.round(sizeAdjust * 10000) / 100);
    expect(face.lineGapOverride).toBe(Math.round((100 / (1000 * sizeAdjust)) * 10000) / 100);
  });

  it.each([
    ['Inter', INTER],
    ['a narrow font', { unitsPerEm: 1000, ascent: 750, descent: -250, lineGap: 0, xWidthAvg: 350 }],
    ['a positive descent', { unitsPerEm: 1000, ascent: 750, descent: 250, lineGap: 20, xWidthAvg: 480 }]
  ])('gives finite, positive numbers rounded to 2 decimals for %s', (_name, metrics) => {
    for (const style of ['sans', 'serif'] as const) {
      const face = fontFallbackFace(metrics, style, 'Brand');
      for (const value of [face.sizeAdjust, face.ascentOverride, face.descentOverride]) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
        expect(Math.round(value * 100) / 100).toBe(value);
      }
      expect(face.lineGapOverride).toBeGreaterThanOrEqual(0);
      expect(Math.round(face.lineGapOverride * 100) / 100).toBe(face.lineGapOverride);
    }
  });
});

describe('fontFamilyStack', () => {
  it("equals app.css's `--font-base` for the shipped sans font", () => {
    const css = readFileSync(new URL('../../../../../apps/frontend/src/app.css', import.meta.url), 'utf8');
    const declared = css
      .match(/(?<![\w-])--font-base:([^;]*);/)?.[1]
      .replace(/\s+/g, ' ')
      .trim();
    expect(fontFamilyStack('Inter', 'sans')).toBe(declared);
  });

  it('places the brand family, then its fallback face, then the sans list and the emoji families', () => {
    expect(fontFamilyStack('Brand Sans', 'sans', 'Brand Sans Fallback')).toBe(
      `'Brand Sans', 'Brand Sans Fallback', ${SANS_FONT_STACK}, ${EMOJI_FONT_STACK}`
    );
  });

  it('uses the serif list for a serif', () => {
    expect(fontFamilyStack('Brand Serif', 'serif', 'Brand Serif Fallback')).toBe(
      "'Brand Serif', 'Brand Serif Fallback', ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif, " +
        "'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'"
    );
    expect(SERIF_FONT_STACK).toBe("ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif");
  });
});
