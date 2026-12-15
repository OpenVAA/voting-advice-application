/**
 * The contrast pair table and its checker, on the default light and dark palettes and on palettes that break a pair.
 */

import { describe, expect, it } from 'vitest';
import {
  checkThemeContrast,
  formatContrastFailure,
  measureThemeContrast,
  NON_TEXT_CONTRAST_MINIMUM,
  TEXT_CONTRAST_MINIMUM,
  THEME_CONTRAST_PAIRS
} from './contrastPairs';
import { calcContrast } from '../../utils/color/adjustContrast';
import { parseColorString } from '../../utils/color/parseColorString';
import type { ResolvedPalette } from './themeKeys';

/** The light palette of the default theme as hand-written before derivation. */
const LIGHT: ResolvedPalette = {
  primary: '#2546a8',
  'primary-content': '#ffffff',
  secondary: '#666666',
  'secondary-content': '#ffffff',
  accent: '#0a716b',
  'accent-content': '#ffffff',
  neutral: '#333333',
  'neutral-content': '#ffffff',
  'base-100': '#ffffff',
  'base-200': '#e8f5f6',
  'base-300': '#d1ebee',
  'base-content': '#333333',
  info: '#0a716b',
  'info-content': '#ffffff',
  success: '#2546a8',
  'success-content': '#ffffff',
  warning: '#a82525',
  'warning-content': '#ffffff',
  error: '#a82525',
  'error-content': '#ffffff',
  'line-color': '#d9d9d9',
  'progress-color': '#333333',
  'progress-label-color': '#333333'
};

/** The dark palette of the default theme as hand-written before derivation. */
const DARK: ResolvedPalette = {
  primary: '#6887e3',
  'primary-content': '#000000',
  secondary: '#8c8c8c',
  'secondary-content': '#000000',
  accent: '#11a8a0',
  'accent-content': '#000000',
  neutral: '#cccccc',
  'neutral-content': '#000000',
  'base-100': '#000000',
  'base-200': '#101212',
  'base-300': '#1f2324',
  'base-content': '#cccccc',
  info: '#11a8a0',
  'info-content': '#000000',
  success: '#6887e3',
  'success-content': '#000000',
  warning: '#e16060',
  'warning-content': '#000000',
  error: '#e16060',
  'error-content': '#000000',
  'line-color': '#262626',
  'progress-color': '#cccccc',
  'progress-label-color': '#cccccc'
};

function ratio(foreground: string, background: string): number {
  return calcContrast(parseColorString(foreground)!, parseColorString(background)!).contrast;
}

describe('THEME_CONTRAST_PAIRS', () => {
  it('holds the text and non-text pairs and leaves line-color out', () => {
    expect(THEME_CONTRAST_PAIRS.filter(({ kind }) => kind === 'text')).toHaveLength(8 + 3 + 24 + 1);
    expect(THEME_CONTRAST_PAIRS.filter(({ kind }) => kind === 'non-text')).toHaveLength(6);
    expect(THEME_CONTRAST_PAIRS.every(({ kind, minimum }) => minimum === (kind === 'text' ? 4.5 : 3))).toBe(true);
    expect(
      THEME_CONTRAST_PAIRS.some(({ foreground, background }) => [foreground, background].includes('line-color'))
    ).toBe(false);
  });
});

describe('checkThemeContrast', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK]
  ] as const)('passes the default %s palette', (scheme, palette) => {
    expect(checkThemeContrast(palette, scheme)).toEqual([]);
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
    const failure = checkThemeContrast(palette, scheme).find(
      (f) => f.foreground === foreground && f.background === background
    );
    expect(failure).toEqual({
      scheme,
      foreground,
      background,
      kind: 'text',
      minimum: TEXT_CONTRAST_MINIMUM,
      ratio: ratio(palette[foreground], palette[background])
    });
  });

  it('checks a control edge at 3:1', () => {
    const failures = checkThemeContrast({ ...LIGHT, 'progress-color': '#bbbbbb' }, 'light');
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
    expect(checkThemeContrast({ ...LIGHT, 'line-color': '#ffffff' }, 'light')).toEqual([]);
  });

  it('names an overridden key of a failing pair', () => {
    const [failure] = checkThemeContrast({ ...LIGHT, warning: '#e07070' }, 'light', new Set(['warning']));
    expect(failure.override).toBe('warning');
    expect(checkThemeContrast({ ...LIGHT, warning: '#e07070' }, 'light')[0]).not.toHaveProperty('override');
  });

  it('compares the ratio unrounded: exactly the minimum passes, 0.001 below fails', () => {
    const measured = ratio(LIGHT.secondary, LIGHT['base-300']);
    const pair = { foreground: 'secondary', background: 'base-300', kind: 'text' } as const;
    expect(checkThemeContrast(LIGHT, 'light', new Set(), [{ ...pair, minimum: measured }])).toEqual([]);
    expect(checkThemeContrast(LIGHT, 'light', new Set(), [{ ...pair, minimum: measured + 0.001 }])).toHaveLength(1);
  });

  it('carries the scheme label of a derived dark palette', () => {
    const [failure] = checkThemeContrast({ ...DARK, warning: '#802020' }, 'dark (derived)');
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

  it('marks exactly the failing pair, which checkThemeContrast returns without passes', () => {
    const palette = { ...LIGHT, 'progress-color': '#bbbbbb' };
    const results = measureThemeContrast(palette, 'light');
    const failing = results.filter(({ passes }) => !passes);
    expect(failing).toHaveLength(1);
    const { passes: _passes, ...failure } = failing[0];
    expect(checkThemeContrast(palette, 'light')).toEqual([failure]);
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
