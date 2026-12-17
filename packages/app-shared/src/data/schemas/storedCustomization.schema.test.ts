/**
 * `StoredCustomizationSchema` — the stored shape of the `app_settings.customization` JSONB column.
 *
 * Covers the `{}` case both the column default and the provider's `PGRST116` branch produce, the measured stored-vs-application divergences, the branding members (`theme`, `font`, `favicon`), and one unknown-key rejection per nesting level: top level, inside an image, inside a `contestantAppFAQ` entry, and inside each branding member.
 */

import { describe, expect, it } from 'vitest';
import { StoredCustomizationSchema } from './storedCustomization.schema';

const PROJECT = '00000000-0000-0000-0000-000000000001';
function brandingPath(file: string): string {
  return `${PROJECT}/project/branding/${file}.woff2`;
}

const THEME = {
  light: {
    primary: '#2546a8',
    secondary: '#666666',
    accent: '#0a716b',
    neutral: '#333333',
    'base-100': '#ffffff',
    warning: '#a82525'
  }
};

const FONT = {
  source: 'upload',
  family: 'Brand Sans',
  style: 'sans',
  faces: [
    { path: brandingPath('1b4e28ba-2fa1-11d2-883f-0016d3cca427'), weight: 400 },
    { path: brandingPath('6fa459ea-ee8a-3ca4-894e-db77e160355e'), weight: 700 }
  ],
  metrics: { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 984 }
};

describe('StoredCustomizationSchema', () => {
  it("accepts `{}` — the column defaults to `'{}'::jsonb` and the provider returns `{}` on PGRST116", () => {
    expect(StoredCustomizationSchema.safeParse({}).success).toBe(true);
  });

  it('accepts a representative full payload with every measured stored-shape divergence', () => {
    const input = {
      publisherName: { en: 'The Publisher', fi: 'Julkaisija' },
      publisherLogo: { path: 'brand/logo.png', pathDark: 'brand/logo-dark.png', alt: 'Logo' },
      poster: { path: 'brand/poster.png', alt: { en: 'The poster', fi: 'Juliste' } },
      contestantPoster: { path: 'brand/cand-poster.png', focalPoint: { x: 0.5, y: 0.25 } },
      translationOverrides: { 'common.next': { en: 'Onwards', fi: 'Eteenpäin' } },
      contestantAppFAQ: [{ question: { en: 'How?' }, answer: { en: 'Like this.' } }],
      theme: THEME,
      font: FONT,
      favicon: {
        path: `${PROJECT}/project/branding/favicon.png`,
        pathDark: `${PROJECT}/project/branding/favicon-dark.png`
      }
    };
    const result = StoredCustomizationSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('LEVEL 1: rejects an unknown key at the top level', () => {
    const result = StoredCustomizationSchema.safeParse({ bogusTopLevel: 1 });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && JSON.stringify(result.error.issues)).toMatch(/bogusTopLevel/);
  });

  it('LEVEL 2: rejects an unknown key inside `publisherLogo`, which reuses `StoredImageSchema`', () => {
    // The image member is the shared `StoredImageSchema`, so this case also proves the reuse is by reference rather than by a re-declared, laxer copy.
    const result = StoredCustomizationSchema.safeParse({ publisherLogo: { path: 'a.png', bogusImageKey: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['publisherLogo']);
  });

  it('LEVEL 2: rejects an unknown key inside a `contestantAppFAQ` entry', () => {
    // Top-level strictness alone does NOT reach into an array element: measured at zod 4.3.6, a top-level-only strict schema parses this input with SUCCESS and silently strips `bogusFaqKey`.
    const result = StoredCustomizationSchema.safeParse({
      contestantAppFAQ: [{ question: { en: 'How?' }, answer: { en: 'Like this.' }, bogusFaqKey: 1 }]
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['contestantAppFAQ', 0]);
  });

  it('rejects a plain-string `publisherName` — the stored form is a locale object', () => {
    const result = StoredCustomizationSchema.safeParse({ publisherName: 'The Publisher' });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['publisherName']);
  });

  it('rejects an image given as a resolved URL — the stored form is a storage path', () => {
    expect(StoredCustomizationSchema.safeParse({ poster: { url: 'https://example.test/p.png' } }).success).toBe(false);
  });

  it.each(['poster', 'contestantPoster'])(
    'refuses a plain-string `%s.alt` — the stored form is a locale object',
    (key) => {
      const result = StoredCustomizationSchema.safeParse({ [key]: { path: 'brand/poster.png', alt: 'The poster' } });
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues[0]?.path).toEqual([key, 'alt']);
    }
  );

  it.each(['poster', 'contestantPoster'])('accepts a locale-object `%s.alt`', (key) => {
    const result = StoredCustomizationSchema.safeParse({
      [key]: { path: 'brand/poster.png', alt: { en: 'The poster' } }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('keeps a plain-string `publisherLogo.alt`, as every image but the posters does', () => {
    expect(
      StoredCustomizationSchema.safeParse({ publisherLogo: { path: 'brand/logo.png', alt: 'Logo' } }).success
    ).toBe(true);
  });

  it('accepts a `null` favicon, as the other image members do', () => {
    expect(StoredCustomizationSchema.safeParse({ favicon: null }).success).toBe(true);
  });

  it('keeps a theme that fails contrast parseable — the contrast check belongs to the write-side validator', () => {
    const result = StoredCustomizationSchema.safeParse({ theme: { light: { ...THEME.light, secondary: '#a0a0a0' } } });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('refuses a font that breaks the upload weight rule, at `font.faces`', () => {
    const result = StoredCustomizationSchema.safeParse({ font: { ...FONT, faces: [FONT.faces[0]] } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues.map((issue) => issue.path)).toEqual([['font', 'faces']]);
  });

  describe('rejects an unknown key inside each branding member', () => {
    it.each([
      ['theme', { theme: { ...THEME, bogus: 1 } }, ['theme']],
      ['theme.light', { theme: { light: { ...THEME.light, bogus: 1 } } }, ['theme', 'light']],
      ['font', { font: { ...FONT, bogus: 1 } }, ['font']],
      [
        'a font face',
        { font: { ...FONT, faces: [{ ...FONT.faces[0], bogus: 1 }, FONT.faces[1]] } },
        ['font', 'faces', 0]
      ],
      ['font.metrics', { font: { ...FONT, metrics: { ...FONT.metrics, bogus: 1 } } }, ['font', 'metrics']],
      ['favicon', { favicon: { path: 'a.png', bogus: 1 } }, ['favicon']]
    ])('inside %s', (_level, value, path) => {
      const result = StoredCustomizationSchema.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues.map((issue) => issue.message).join('\n')).toMatch(
        /Unrecognized key/
      );
      expect(result.success === false && result.error.issues.map((issue) => issue.path)).toContainEqual(path);
    });
  });
});
