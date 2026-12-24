/**
 * `validateStoredCustomization`: the write-side guard of a project's customization.
 *
 * Covers a valid branded customization returned unchanged, `{}`, a palette refused for contrast with the scheme, the pair and the ratio named, a font refused for its weights, an unknown root key, two failures reported in one message, the structured `issues`, and `reportThemeContrastFailures` on its own.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  CustomizationValidationError,
  reportThemeContrastFailures,
  StoredCustomizationWriteSchema,
  validateStoredCustomization
} from './validateCustomization';
import type { ThemeColorInput } from './themeInput.schema';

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

/** A light primary that fails 'primary' on 'base-100' at 4.09:1. */
const FAILING_PRIMARY = '#5a7ad0';

const PROJECT = '00000000-0000-0000-0000-000000000001';

const FONT = {
  source: 'upload' as const,
  family: 'Brand Sans',
  style: 'sans' as const,
  faces: [
    { path: `${PROJECT}/project/branding/1b4e28ba-2fa1-11d2-883f-0016d3cca427.woff2`, weight: 400 as const },
    { path: `${PROJECT}/project/branding/6fa459ea-ee8a-3ca4-894e-db77e160355e.woff2`, weight: 700 as const }
  ],
  metrics: { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 984 }
};

const BRANDED = {
  publisherName: { en: 'The Publisher' },
  theme: { light: LIGHT, dark: DARK },
  font: FONT,
  favicon: { path: `${PROJECT}/project/branding/favicon.png` }
};

/** The error `validateStoredCustomization` throws for `value`. */
function refusalOf(value: unknown): CustomizationValidationError {
  try {
    validateStoredCustomization(value);
  } catch (error) {
    if (error instanceof CustomizationValidationError) return error;
    throw error;
  }
  throw new Error('validateStoredCustomization did not throw');
}

describe('validateStoredCustomization', () => {
  it('refuses a partner logo link that is not an http(s) URL, at `partnerLogos.0.href`', () => {
    const error = refusalOf({
      partnerLogos: [
        {
          id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
          path: `${PROJECT}/project/branding/partner.png`,
          href: 'javascript:alert(1)'
        }
      ]
    });
    expect(error.issues.map(({ path }) => path)).toEqual(['partnerLogos.0.href']);
  });

  it('returns a valid branded customization equal to its input', () => {
    expect(validateStoredCustomization(BRANDED)).toEqual(BRANDED);
  });

  it('returns `{}` for `{}`', () => {
    expect(validateStoredCustomization({})).toEqual({});
  });

  it('refuses a light palette that fails contrast, naming the scheme, the pair and the ratio', () => {
    const error = refusalOf({ theme: { light: { ...LIGHT, primary: FAILING_PRIMARY }, dark: DARK } });
    expect(error.message).toMatch(/^Refused branding: /);
    expect(error.message).toMatch(/theme\.light.*\d+\.\d{2}:1/);
    expect(error.message).toContain("theme.light: the light scheme fails 'primary' on 'base-100': 4.09:1, below 4.5:1");
  });

  it('refuses an upload font with 400 only, naming `font.faces`', () => {
    const error = refusalOf({ font: { ...FONT, faces: [FONT.faces[0]] } });
    expect(error.message).toMatch(/font\.faces: Expected normal-style faces of weights 400 and 700/);
  });

  it('refuses an unknown root key, naming it', () => {
    const error = refusalOf({ bogusRootKey: 1 });
    expect(error.message).toContain('bogusRootKey');
  });

  it('names both failures of one value in one message', () => {
    const error = refusalOf({
      theme: { light: { ...LIGHT, primary: FAILING_PRIMARY } },
      font: { ...FONT, family: 'Brand;Sans' }
    });
    expect(error.message).toMatch(/theme\.light: /);
    expect(error.message).toMatch(/font\.family: /);
    expect(error.message.split('; ').length).toBeGreaterThanOrEqual(2);
  });

  it('exposes the refusals as `{ path, message }` issues', () => {
    const error = refusalOf({ theme: { light: { ...LIGHT, primary: FAILING_PRIMARY } }, bogusRootKey: 1 });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('CustomizationValidationError');
    expect(error.issues.every((issue) => typeof issue.path === 'string' && typeof issue.message === 'string')).toBe(
      true
    );
    expect(error.issues.map((issue) => issue.path)).toContain('theme.light');
  });

  it('refuses a plain-string poster alt, naming `poster.alt`', () => {
    const error = refusalOf({ poster: { path: `${PROJECT}/project/branding/poster.png`, alt: 'A poster' } });
    expect(error.issues.map((issue) => issue.path)).toEqual(['poster.alt']);
  });

  it('refuses a malformed colour by its shape, without a contrast message', () => {
    const error = refusalOf({ theme: { light: { ...LIGHT, primary: 'red' } } });
    expect(error.issues.map((issue) => issue.path)).toEqual(['theme.light.primary']);
  });
});

describe('StoredCustomizationWriteSchema', () => {
  it('adds the contrast check to the theme member and nothing else', () => {
    expect(StoredCustomizationWriteSchema.safeParse(BRANDED).success).toBe(true);
    expect(
      StoredCustomizationWriteSchema.safeParse({ theme: { light: { ...LIGHT, primary: FAILING_PRIMARY } } }).success
    ).toBe(false);
  });
});

describe('reportThemeContrastFailures', () => {
  const schema = z.object({ colors: z.any().superRefine(reportThemeContrastFailures) });

  it('adds one issue per failing pair at the failing scheme', () => {
    const result = schema.safeParse({ colors: { light: { ...LIGHT, primary: FAILING_PRIMARY } } });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
    expect(paths.length).toBeGreaterThan(1);
    expect(paths.every((path) => path === 'colors.light')).toBe(true);
  });

  it('adds nothing for input that fails the shape check', () => {
    expect(schema.safeParse({ colors: { light: { ...LIGHT, primary: 'red' } } }).success).toBe(true);
  });
});
