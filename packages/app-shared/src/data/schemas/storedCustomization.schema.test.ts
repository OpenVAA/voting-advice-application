/**
 * `StoredCustomizationSchema` — the stored shape of the `app_settings.customization` JSONB column.
 *
 * Covers the `{}` case both the column default and the provider's `PGRST116` branch produce, the measured stored-vs-application divergences, the branding members (`theme`, `font`, `favicon`), the front-page members (`adminPoster`, `shareImage`, `partnerLogos`), and one unknown-key rejection per nesting level: top level, inside an image, inside a `contestantAppFAQ` entry, and inside each branding and front-page member.
 */

import { describe, expect, it } from 'vitest';
import { StoredCustomizationSchema } from './storedCustomization.schema';
import { PARTNER_LOGOS_MAX } from './storedPartnerLogo.schema';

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

const PARTNER_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const PARTNER_B = '6fa459ea-ee8a-4ca4-894e-db77e160355e';

const FRONT_PAGE = {
  adminPoster: {
    path: `${PROJECT}/project/branding/admin-poster.png`,
    pathDark: `${PROJECT}/project/branding/admin-poster-dark.png`,
    alt: { en: 'The admin poster', fi: 'Ylläpidon juliste' }
  },
  shareImage: {
    path: `${PROJECT}/project/branding/share.png`,
    pathDark: `${PROJECT}/project/branding/share-dark.png`,
    alt: { en: 'The share image', fi: 'Jakokuva' }
  },
  partnerLogos: [
    {
      id: PARTNER_A,
      path: `${PROJECT}/project/branding/eu-en.png`,
      byLocale: { fi: { path: `${PROJECT}/project/branding/eu-fi.png` } },
      alt: { en: 'Co-funded by the European Union', fi: 'Euroopan unionin osarahoittama' },
      href: 'https://european-union.europa.eu/'
    },
    { id: PARTNER_B, path: `${PROJECT}/project/branding/partner.svg` }
  ]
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
      publisherLogo: { path: 'brand/logo.png', pathDark: 'brand/logo-dark.png' },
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

  it('LEVEL 2: rejects an unknown key inside `publisherLogo`, which reuses `StoredLocalizedImageSchema`', () => {
    // The image member is the shared `StoredLocalizedImageSchema`, so this case also proves the reuse is by reference rather than by a re-declared, laxer copy.
    const result = StoredCustomizationSchema.safeParse({ publisherLogo: { path: 'a.png', bogusImageKey: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['publisherLogo']);
  });

  it.each(['publisherLogo', 'poster', 'contestantPoster', 'adminPoster', 'shareImage'])(
    'LEVEL 3: rejects an unknown key inside a `%s.byLocale` image',
    (key) => {
      const result = StoredCustomizationSchema.safeParse({
        [key]: { path: 'a.png', byLocale: { fi: { path: 'fi.png', bogusLocaleImageKey: 1 } } }
      });
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues[0]?.path).toEqual([key, 'byLocale', 'fi']);
    }
  );

  it('rejects `byLocale` on the favicon, which has one image for every locale', () => {
    const result = StoredCustomizationSchema.safeParse({
      favicon: { path: 'a.png', byLocale: { fi: { path: 'fi.png' } } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['favicon']);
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

  it.each(['publisherLogo', 'favicon'])('refuses an `alt` on `%s`, which has none', (key) => {
    const result = StoredCustomizationSchema.safeParse({ [key]: { path: 'brand/image.png', alt: 'Logo' } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual([key]);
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

  it('accepts the admin poster, the share image and two partner logos unchanged', () => {
    const result = StoredCustomizationSchema.safeParse(FRONT_PAGE);
    expect(result.success === false ? result.error.issues : result.data).toEqual(FRONT_PAGE);
  });

  it('accepts a `null` admin poster and share image, as the other posters do', () => {
    expect(StoredCustomizationSchema.safeParse({ adminPoster: null, shareImage: null }).success).toBe(true);
  });

  describe('refuses a malformed front-page member', () => {
    const [logoA, logoB] = FRONT_PAGE.partnerLogos;
    it.each([
      [
        'a plain-string partner logo `alt`',
        { partnerLogos: [{ ...logoB, alt: 'Partner' }] },
        ['partnerLogos', 0, 'alt']
      ],
      [
        'a `javascript:` partner logo `href`',
        { partnerLogos: [{ ...logoB, href: 'javascript:alert(1)' }] },
        ['partnerLogos', 0, 'href']
      ],
      [
        'one partner logo too many',
        {
          partnerLogos: Array.from({ length: PARTNER_LOGOS_MAX + 1 }, (_, index) => ({
            id: `00000000-0000-4000-8000-${index.toString().padStart(12, '0')}`,
            path: `p${index}.png`
          }))
        },
        ['partnerLogos']
      ],
      [
        'two partner logos with the same id',
        { partnerLogos: [logoA, { ...logoB, id: PARTNER_A }] },
        ['partnerLogos', 1, 'id']
      ],
      ['a partner logo without `path`', { partnerLogos: [{ id: PARTNER_B }] }, ['partnerLogos', 0, 'path']],
      ['a partner logo `id` that is not a UUID', { partnerLogos: [{ ...logoB, id: 'eu' }] }, ['partnerLogos', 0, 'id']]
    ])('%s', (_case, value, path) => {
      const result = StoredCustomizationSchema.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues.map((issue) => issue.path)).toContainEqual(path);
    });
  });

  describe('rejects an unknown key inside each front-page member', () => {
    const [logoA] = FRONT_PAGE.partnerLogos;
    it.each([
      ['adminPoster', { adminPoster: { ...FRONT_PAGE.adminPoster, bogus: 1 } }, ['adminPoster']],
      ['shareImage', { shareImage: { ...FRONT_PAGE.shareImage, bogus: 1 } }, ['shareImage']],
      ['a partner logo', { partnerLogos: [{ ...logoA, bogus: 1 }] }, ['partnerLogos', 0]],
      [
        'a partner logo `byLocale` image',
        { partnerLogos: [{ ...logoA, byLocale: { fi: { path: 'a.png', bogus: 1 } } }] },
        ['partnerLogos', 0, 'byLocale', 'fi']
      ]
    ])('inside %s', (_level, value, path) => {
      const result = StoredCustomizationSchema.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.success === false && result.error.issues.map((issue) => issue.message).join('\n')).toMatch(
        /Unrecognized key/
      );
      expect(result.success === false && result.error.issues.map((issue) => issue.path)).toContainEqual(path);
    });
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
