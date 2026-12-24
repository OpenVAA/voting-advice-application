/**
 * The contrast pair table and its measurement, on the default light and dark palettes and on palettes that break a pair.
 */

import { describe, expect, it } from 'vitest';
import {
  formatContrastFailure,
  measureThemeContrast,
  NON_TEXT_CONTRAST_MINIMUM,
  TEXT_CONTRAST_MINIMUM,
  THEME_CONTRAST_PAIRS
} from './contrastPairs';
import { evaluateTheme } from './deriveTheme';
import { BASE_SHADE_KEYS, PALETTE_KEYS } from './themeKeys';
import { calcContrast } from '../../utils/color/adjustContrast';
import { parseColorString } from '../../utils/color/parseColorString';
import { staticSettings } from '../staticSettings';
import type { ContrastResult } from './contrastPairs';

/** The shipped palettes, evaluated without throwing so that a failing pair is reported by the cases below. */
const { light: LIGHT, dark: DARK } = evaluateTheme(staticSettings.colors).theme;

function ratio(foreground: string, background: string): number {
  return calcContrast(parseColorString(foreground)!, parseColorString(background)!).contrast;
}

/** The results of `measureThemeContrast` that fall below their minimum. */
function failingResults(...args: Parameters<typeof measureThemeContrast>): Array<ContrastResult> {
  return measureThemeContrast(...args).filter(({ passes }) => !passes);
}

describe('THEME_CONTRAST_PAIRS', () => {
  /** Whether the table holds a text pair of `foreground` on `background`. */
  function hasTextPair(foreground: string, background: string): boolean {
    return THEME_CONTRAST_PAIRS.some(
      (pair) => pair.kind === 'text' && pair.foreground === foreground && pair.background === background
    );
  }

  it.each(PALETTE_KEYS.filter((key) => (PALETTE_KEYS as ReadonlyArray<string>).includes(`${key}-content`)))(
    'holds the content of %s on it, and it as text on each base shade',
    (key) => {
      expect(hasTextPair(`${key}-content`, key)).toBe(true);
      expect(BASE_SHADE_KEYS.filter((base) => !hasTextPair(key, base))).toEqual([]);
    }
  );

  it('holds base-content on each base shade', () => {
    expect(BASE_SHADE_KEYS.filter((base) => !hasTextPair('base-content', base))).toEqual([]);
  });

  it('checks text at 4.5:1 and the rest at 3:1, and leaves line-color out', () => {
    expect(THEME_CONTRAST_PAIRS.every(({ kind, minimum }) => minimum === (kind === 'text' ? 4.5 : 3))).toBe(true);
    expect(
      THEME_CONTRAST_PAIRS.some(({ foreground, background }) => [foreground, background].includes('line-color'))
    ).toBe(false);
  });
});

describe('the failing results of measureThemeContrast', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK]
  ] as const)('passes the default %s palette', (scheme, palette) => {
    expect(failingResults(palette, scheme)).toEqual([]);
  });

  it.each([
    ['light', 'warning', '#e07070', 'warning', 'base-300', LIGHT],
    ['light', 'primary-content', '#7a8fd0', 'primary-content', 'primary', LIGHT],
    ['light', 'base-200', '#909090', 'base-content', 'base-200', LIGHT],
    ['dark', 'warning', '#802020', 'warning', 'base-100', DARK],
    ['dark', 'progress-label-color', '#303030', 'progress-label-color', 'base-100', DARK],
    ['dark', 'info', '#0a4040', 'info', 'base-300', DARK]
  ] as const)('%s: %s set to %s fails %s on %s', (scheme, key, value, foreground, background, defaults) => {
    const palette = { ...defaults, [key]: value };
    const failure = failingResults(palette, scheme).find(
      (f) => f.foreground === foreground && f.background === background
    );
    expect(failure).toEqual({
      scheme,
      foreground,
      background,
      kind: 'text',
      minimum: TEXT_CONTRAST_MINIMUM,
      ratio: ratio(palette[foreground], palette[background]),
      passes: false
    });
  });

  it('checks a control edge at 3:1', () => {
    const failures = failingResults({ ...LIGHT, 'progress-color': '#bbbbbb' }, 'light');
    expect(failures).toEqual([
      expect.objectContaining({
        foreground: 'progress-color',
        background: 'base-100',
        kind: 'non-text',
        minimum: NON_TEXT_CONTRAST_MINIMUM
      })
    ]);
  });

  it('never checks line-color', () => {
    expect(failingResults({ ...LIGHT, 'line-color': '#ffffff' }, 'light')).toEqual([]);
  });

  it('names an overridden key of a failing pair', () => {
    const [failure] = failingResults({ ...LIGHT, warning: '#e07070' }, 'light', new Set(['warning']));
    expect(failure.override).toBe('warning');
    expect(failingResults({ ...LIGHT, warning: '#e07070' }, 'light')[0]).not.toHaveProperty('override');
  });

  it('compares the ratio unrounded: exactly the minimum passes, 0.001 below fails', () => {
    const measured = ratio(LIGHT.secondary, LIGHT['base-300']);
    const pair = { foreground: 'secondary', background: 'base-300', kind: 'text' } as const;
    expect(failingResults(LIGHT, 'light', new Set(), [{ ...pair, minimum: measured }])).toEqual([]);
    expect(failingResults(LIGHT, 'light', new Set(), [{ ...pair, minimum: measured + 0.001 }])).toHaveLength(1);
  });

  it('carries the scheme label of a derived dark palette', () => {
    const [failure] = failingResults({ ...DARK, warning: '#802020' }, 'dark (derived)');
    expect(failure.scheme).toBe('dark (derived)');
  });
});

describe('measureThemeContrast', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK]
  ] as const)('measures every pair of the default %s palette, in table order, all passing', (scheme, palette) => {
    const results = measureThemeContrast(palette, scheme);
    expect(results).toHaveLength(THEME_CONTRAST_PAIRS.length);
    expect(
      results.map(({ foreground, background, kind, minimum }) => ({ foreground, background, kind, minimum }))
    ).toEqual(THEME_CONTRAST_PAIRS);
    expect(results.every(({ passes, scheme: label }) => passes && label === scheme)).toBe(true);
    expect(results[0].ratio).toBe(ratio(palette[results[0].foreground], palette[results[0].background]));
  });

  it('marks exactly the failing pair', () => {
    const results = measureThemeContrast({ ...LIGHT, 'progress-color': '#bbbbbb' }, 'light');
    expect(results.filter(({ passes }) => !passes)).toEqual([
      expect.objectContaining({ foreground: 'progress-color', background: 'base-100' })
    ]);
  });

  it('names the overridden key on every pair that includes it, passing or failing', () => {
    const results = measureThemeContrast({ ...LIGHT, warning: '#e07070' }, 'light', new Set(['warning']));
    const withWarning = results.filter(({ foreground, background }) => [foreground, background].includes('warning'));
    expect(withWarning.some(({ passes }) => passes)).toBe(true);
    expect(withWarning.some(({ passes }) => !passes)).toBe(true);
    expect(withWarning.every(({ override }) => override === 'warning')).toBe(true);
    expect(results.filter(({ override }) => override !== undefined)).toHaveLength(withWarning.length);
  });
});

describe('formatContrastFailure', () => {
  it('names the scheme, the pair, the ratio and the minimum', () => {
    expect(
      formatContrastFailure({
        scheme: 'light',
        foreground: 'warning',
        background: 'base-300',
        ratio: 4.1234,
        minimum: 4.5,
        kind: 'text'
      })
    ).toBe("the light scheme fails 'warning' on 'base-300': 4.12:1, below 4.5:1");
  });

  it('names an override', () => {
    expect(
      formatContrastFailure({
        scheme: 'dark (derived)',
        foreground: 'primary',
        background: 'base-300',
        ratio: 3,
        minimum: 4.5,
        kind: 'text',
        override: 'base-300'
      })
    ).toBe("the dark (derived) scheme fails 'primary' on 'base-300': 3.00:1, below 4.5:1 (override 'base-300')");
  });
});
