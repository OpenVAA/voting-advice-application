/**
 * `deriveTheme`: brand inputs to a checked light and dark palette.
 *
 * Covers the default theme (every value pinned), brand inputs passed through unchanged, the tint default, rejected brand colours in both schemes, overrides accepted and rejected by name, a dark scheme derived from the light inputs, malformed input, the output's form, and two adversarial palettes.
 */

import { describe, expect, it, vi } from 'vitest';
import * as contrastPairs from './contrastPairs';
import { deriveTheme, evaluateTheme, ThemeContrastError } from './deriveTheme';
import { THEME_INPUT_KEYS } from './themeKeys';
import { calcContrast } from '../../utils/color/adjustContrast';
import { luminance } from '../../utils/color/luminance';
import { hexToOklch } from '../../utils/color/oklch';
import { parseColorString } from '../../utils/color/parseColorString';
import type { ThemeColorInput, ThemeInput } from './themeKeys';

vi.mock('./contrastPairs', async (importOriginal) => {
  const original = await importOriginal<typeof contrastPairs>();
  return { ...original, checkThemeContrast: vi.fn(original.checkThemeContrast) };
});

const LIGHT: ThemeColorInput = {
  primary: '#2546a8',
  secondary: '#666666',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525',
  tint: '#d1ebee'
};

const DARK: ThemeColorInput = {
  primary: '#6887e3',
  secondary: '#8c8c8c',
  accent: '#11a8a0',
  neutral: '#cccccc',
  'base-100': '#000000',
  warning: '#e16060',
  tint: '#1f2324'
};

const DEFAULT_INPUT: ThemeInput = { light: LIGHT, dark: DARK };

/** Light inputs whose primary is the colour of `base-100`, written in upper case. */
const PRIMARY_ON_ITSELF: ThemeInput = { light: { ...LIGHT, primary: '#FFFFFF' } };

/** The derived shades of the default inputs. */
const LIGHT_BASE_200 = '#e8f6f7';
const LIGHT_BASE_300 = '#d1ebed';
const LIGHT_LINE = '#d9d9d9';
const DARK_BASE_200 = '#0f1111';
const DARK_BASE_300 = '#1a1e1f';
const DARK_LINE = '#272727';

function lum(hex: string): number {
  return luminance(parseColorString(hex)!);
}

function ratio(foreground: string, background: string): number {
  return calcContrast(parseColorString(foreground)!, parseColorString(background)!).contrast;
}

/** The error `deriveTheme` throws for `input`. */
function thrownBy(input: ThemeInput): unknown {
  try {
    deriveTheme(input);
  } catch (error) {
    return error;
  }
  throw new Error('deriveTheme did not throw');
}

describe('deriveTheme on the default inputs', () => {
  const theme = deriveTheme(DEFAULT_INPUT);

  it('derives the default light palette', () => {
    expect(theme.light).toEqual({
      primary: '#2546a8',
      'primary-content': '#ffffff',
      secondary: '#666666',
      'secondary-content': '#ffffff',
      accent: '#0a716b',
      'accent-content': '#ffffff',
      neutral: '#333333',
      'neutral-content': '#ffffff',
      'base-100': '#ffffff',
      'base-200': LIGHT_BASE_200,
      'base-300': LIGHT_BASE_300,
      'base-content': '#333333',
      info: '#0a716b',
      'info-content': '#ffffff',
      success: '#2546a8',
      'success-content': '#ffffff',
      warning: '#a82525',
      'warning-content': '#ffffff',
      error: '#a82525',
      'error-content': '#ffffff',
      'line-color': LIGHT_LINE,
      'progress-color': '#333333',
      'progress-label-color': '#333333'
    });
  });

  it('derives the default dark palette', () => {
    expect(theme.dark).toEqual({
      primary: '#6887e3',
      'primary-content': '#000000',
      secondary: '#8c8c8c',
      'secondary-content': '#000000',
      accent: '#11a8a0',
      'accent-content': '#000000',
      neutral: '#cccccc',
      'neutral-content': '#000000',
      'base-100': '#000000',
      'base-200': DARK_BASE_200,
      'base-300': DARK_BASE_300,
      'base-content': '#cccccc',
      info: '#11a8a0',
      'info-content': '#000000',
      success: '#6887e3',
      'success-content': '#000000',
      warning: '#e16060',
      'warning-content': '#000000',
      error: '#e16060',
      'error-content': '#000000',
      'line-color': DARK_LINE,
      'progress-color': '#cccccc',
      'progress-label-color': '#cccccc'
    });
  });

  it.each(['light', 'dark'] as const)('places the %s ladder at 1.11, 1.25 and 1.4 to base-100', (scheme) => {
    const palette = theme[scheme];
    expect(Math.abs(ratio(palette['base-200'], palette['base-100']) - 1.11)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(ratio(palette['base-300'], palette['base-100']) - 1.25)).toBeLessThanOrEqual(0.01);
    // A grey has only 256 levels, so the line colour lands within one level of its ratio rather than 0.01.
    expect(Math.abs(ratio(palette['line-color'], palette['base-100']) - 1.4)).toBeLessThanOrEqual(0.02);
  });

  it('writes lowercase six-digit hex, as plain data', () => {
    for (const palette of [theme.light, theme.dark])
      for (const value of Object.values(palette)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
  });
});

describe('brand inputs', () => {
  it.each([
    ['the default', DEFAULT_INPUT],
    ['a light-only input', { light: LIGHT }],
    ['an input with overrides', { light: { ...LIGHT, overrides: { 'primary-content': '#ffffff' } }, dark: DARK }]
  ])('appear unchanged in the output for %s', (_, input) => {
    const theme = deriveTheme(input);
    for (const key of THEME_INPUT_KEYS) expect(theme.light[key]).toBe(input.light[key]);
    if (input.dark) for (const key of THEME_INPUT_KEYS) expect(theme.dark[key]).toBe(input.dark[key]);
  });

  it('give the ladder the hue of primary when no tint is given', () => {
    const { tint: _, ...withoutTint } = LIGHT;
    const theme = deriveTheme({ light: withoutTint, dark: DARK });
    const hueDifference = Math.abs(hexToOklch(theme.light['base-300'])!.h - hexToOklch(LIGHT.primary)!.h);
    expect(Math.min(hueDifference, 360 - hueDifference)).toBeLessThanOrEqual(5);
  });
});

describe('rejection', () => {
  it('names the light scheme, the pair and the ratio of a failing brand colour', () => {
    const error = thrownBy({ light: { ...LIGHT, secondary: '#707070' }, dark: DARK });
    expect(error).toBeInstanceOf(ThemeContrastError);
    const { message, failures } = error as ThemeContrastError;
    expect(message).toMatch(/^deriveTheme: the light scheme fails 'secondary' on 'base-200': \d\.\d\d:1, below 4\.5:1/);
    expect(failures.map(({ foreground, background }) => `${foreground} on ${background}`)).toEqual([
      'secondary on base-200',
      'secondary on base-300'
    ]);
    expect(failures.every(({ scheme }) => scheme === 'light')).toBe(true);
    expect(failures[0].ratio).toBeLessThan(4.5);
  });

  it('names the dark scheme of a failing dark brand colour', () => {
    const error = thrownBy({ light: LIGHT, dark: { ...DARK, warning: '#802020' } });
    expect((error as ThemeContrastError).message).toMatch(/the dark scheme fails 'warning' on 'base-100'/);
  });

  it('counts the further failures in the message', () => {
    const { message, failures } = thrownBy({
      light: { ...LIGHT, secondary: '#707070' },
      dark: DARK
    }) as ThemeContrastError;
    expect(failures.length).toBeGreaterThan(1);
    expect(message).toMatch(new RegExp(` and ${failures.length - 1} more$`));
  });

  it('names a failing override', () => {
    const error = thrownBy({ light: { ...LIGHT, overrides: { 'base-300': '#a0a0a0' } }, dark: DARK });
    expect((error as ThemeContrastError).message).toMatch(/on 'base-300': .*\(override 'base-300'\)/);
  });

  it('accepts a passing override and writes it', () => {
    const theme = deriveTheme({ light: { ...LIGHT, overrides: { 'base-300': '#d6edf0' } }, dark: DARK });
    expect(theme.light['base-300']).toBe('#d6edf0');
  });

  it('carries an overridden content colour to its alias, unless the alias is overridden', () => {
    const theme = deriveTheme({ light: LIGHT, dark: { ...DARK, overrides: { 'primary-content': '#111111' } } });
    expect(theme.dark['primary-content']).toBe('#111111');
    expect(theme.dark['success-content']).toBe('#111111');
    const own = deriveTheme({
      light: LIGHT,
      dark: { ...DARK, overrides: { 'primary-content': '#111111', success: '#ffffff' } }
    });
    expect(own.dark['success-content']).toBe('#000000');
  });

  it('refuses malformed input before deriving, naming the key', () => {
    expect(() => deriveTheme({ light: { ...LIGHT, primary: 'red' }, dark: DARK })).toThrow(/light\.primary/);
    expect(() => deriveTheme({ light: { ...LIGHT, primary: 'red' }, dark: DARK })).not.toThrow(ThemeContrastError);
  });
});

describe('a dark scheme derived from the light inputs', () => {
  const theme = deriveTheme({ light: LIGHT });

  it('has a dark base', () => {
    expect(lum(theme.dark['base-100'])).toBeLessThan(0.18);
  });

  it('keeps the hue of each chromatic brand colour', () => {
    for (const key of THEME_INPUT_KEYS) {
      const light = hexToOklch(LIGHT[key])!;
      if (light.c < 0.02) continue;
      const dark = hexToOklch(theme.dark[key])!;
      const difference = Math.abs(light.h - dark.h);
      expect(Math.min(difference, 360 - difference), key).toBeLessThanOrEqual(3);
    }
  });

  it('passes the pair table', () => {
    expect(contrastPairs.checkThemeContrast(theme.dark, 'dark')).toEqual([]);
  });

  it('is checked under the label dark (derived)', () => {
    vi.mocked(contrastPairs.checkThemeContrast).mockClear();
    deriveTheme({ light: LIGHT });
    expect(vi.mocked(contrastPairs.checkThemeContrast).mock.calls.map(([, scheme]) => scheme)).toEqual([
      'light',
      'dark (derived)'
    ]);
    vi.mocked(contrastPairs.checkThemeContrast).mockClear();
    deriveTheme(DEFAULT_INPUT);
    expect(vi.mocked(contrastPairs.checkThemeContrast).mock.calls.map(([, scheme]) => scheme)).toEqual([
      'light',
      'dark'
    ]);
  });
});

describe('adversarial palettes', () => {
  it('rejects a very light yellow primary', () => {
    expect(thrownBy({ light: { ...LIGHT, primary: '#f5e663' } })).toBeInstanceOf(ThemeContrastError);
  });

  it('accepts a very dark navy base with light brand colours, its ladder lightening', () => {
    const light: ThemeColorInput = {
      primary: '#8fb0ff',
      secondary: '#b0b0b0',
      accent: '#5fd0c8',
      neutral: '#e0e0e0',
      'base-100': '#0a1030',
      warning: '#ff9090'
    };
    const theme = deriveTheme({ light });
    expect(lum(theme.light['base-200'])).toBeGreaterThan(lum(theme.light['base-100']));
    expect(lum(theme.light['base-300'])).toBeGreaterThan(lum(theme.light['base-200']));
  });
});

describe('the contrast error message', () => {
  it('is pinned for a primary equal to base-100', () => {
    const error = thrownBy(PRIMARY_ON_ITSELF);
    expect(error).toBeInstanceOf(ThemeContrastError);
    expect((error as ThemeContrastError).message).toBe(
      "deriveTheme: the light scheme fails 'primary' on 'base-100': 1.00:1, below 4.5:1 and 6 more"
    );
    expect((error as ThemeContrastError).failures).toHaveLength(7);
  });
});

describe('evaluateTheme', () => {
  it('returns the theme, every pair of both schemes and no failures for the default inputs', () => {
    const { theme, contrast, failures } = evaluateTheme(DEFAULT_INPUT);
    expect(theme).toEqual(deriveTheme(DEFAULT_INPUT));
    expect(contrast.light.scheme).toBe('light');
    expect(contrast.dark.scheme).toBe('dark');
    expect(contrast.light.results).toHaveLength(contrastPairs.THEME_CONTRAST_PAIRS.length);
    expect(contrast.dark.results).toHaveLength(contrastPairs.THEME_CONTRAST_PAIRS.length);
    expect(failures).toEqual([]);
  });

  it('does not throw on a contrast failure and reports it with the resolved theme', () => {
    const { theme, contrast, failures } = evaluateTheme(PRIMARY_ON_ITSELF);
    expect(failures.length).toBeGreaterThan(0);
    expect(contrast.light.scheme).toBe('light');
    expect(contrast.dark.scheme).toBe('dark (derived)');
    expect(theme.light.primary).toBe('#ffffff');
  });

  it('lists the failures in light-then-dark order, exactly those deriveTheme throws', () => {
    const input: ThemeInput = { light: { ...LIGHT, secondary: '#707070' }, dark: { ...DARK, warning: '#802020' } };
    const { contrast, failures } = evaluateTheme(input);
    const failing = [...contrast.light.results, ...contrast.dark.results]
      .filter(({ passes }) => !passes)
      .map(({ passes: _passes, ...failure }) => failure);
    expect(failures).toEqual(failing);
    expect(failures[0].scheme).toBe('light');
    expect(failures.at(-1)!.scheme).toBe('dark');
    expect((thrownBy(input) as ThemeContrastError).failures).toEqual(failures);
  });

  it('throws the schema error deriveTheme throws for malformed input', () => {
    const input = { light: { ...LIGHT, primary: 'red' } };
    expect(() => evaluateTheme(input)).toThrow(/^deriveTheme: invalid theme input:/);
    expect(() => evaluateTheme(input)).toThrow((thrownBy(input) as Error).message);
  });
});
