/**
 * `StoredImageSchema` — the stored shape of the `image` JSONB column on the seven content tables — and `StoredPosterSchema`, the posters' variant with a localized alt.
 *
 * Covers the `{ path }`-only minimum, every optional member, the top-level unknown-key rejection and the NESTED `focalPoint` unknown-key rejection, which is the case a top-level-only `.strict()` would silently strip.
 */

import { describe, expect, it } from 'vitest';
import {
  StoredBrandingImageSchema,
  StoredImageSchema,
  StoredLocalizedImageSchema,
  StoredLocalizedPosterSchema,
  StoredPosterSchema
} from './storedImage.schema';

describe('StoredImageSchema', () => {
  it('accepts the minimum stored payload — a bare `path`', () => {
    const result = StoredImageSchema.safeParse({ path: 'a/b.png' });
    expect(result.success).toBe(true);
  });

  it('accepts every optional member together', () => {
    const input = {
      path: 'a/b.png',
      pathDark: 'a/b-dark.png',
      alt: 'An image.',
      width: 640,
      height: 480,
      focalPoint: { x: 1, y: 2 }
    };
    const result = StoredImageSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('rejects a missing `path` — it is the one required member', () => {
    const result = StoredImageSchema.safeParse({ alt: 'No path here.' });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['path']);
  });

  it('LEVEL 1: rejects an unknown key at the top level', () => {
    const result = StoredImageSchema.safeParse({ path: 'a/b.png', bogus: 1 });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && JSON.stringify(result.error.issues)).toMatch(/bogus/);
  });

  it('LEVEL 2: rejects an unknown key INSIDE `focalPoint`', () => {
    // Top-level strictness alone does NOT reach here: measured at zod 4.3.6, a top-level-only strict schema parses this input with SUCCESS and silently strips `bogus`. This case is why `focalPoint` carries its own strict setting.
    const result = StoredImageSchema.safeParse({ path: 'a/b.png', focalPoint: { x: 1, y: 2, bogus: 3 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['focalPoint']);
  });

  it('`.nullable()` accepts `null`, because every image column is nullable', () => {
    expect(StoredImageSchema.nullable().safeParse(null).success).toBe(true);
  });

  it('rejects a non-string `path`', () => {
    expect(StoredImageSchema.safeParse({ path: 42 }).success).toBe(false);
  });

  it('rejects `byLocale`, which only the branding images have', () => {
    const result = StoredImageSchema.safeParse({ path: 'a/b.png', byLocale: { fi: { path: 'a/fi.png' } } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
  });
});

describe('StoredBrandingImageSchema', () => {
  it('accepts replacement images per locale', () => {
    const input = {
      path: 'a/logo.png',
      pathDark: 'a/logo-dark.png',
      alt: 'Publisher',
      byLocale: {
        fi: { path: 'a/logo-fi.png', pathDark: 'a/logo-fi-dark.png', width: 320, height: 80 },
        sv: { path: 'a/logo-sv.png', focalPoint: { x: 0.5, y: 0.5 } }
      }
    };
    const result = StoredBrandingImageSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('LEVEL 2: rejects an unknown key INSIDE a `byLocale` image', () => {
    const result = StoredBrandingImageSchema.safeParse({
      path: 'a/logo.png',
      byLocale: { fi: { path: 'a/fi.png', alt: 'x' } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['byLocale', 'fi']);
  });

  it('LEVEL 3: rejects an unknown key INSIDE a `byLocale` image `focalPoint`', () => {
    const result = StoredBrandingImageSchema.safeParse({
      path: 'a/logo.png',
      byLocale: { fi: { path: 'a/fi.png', focalPoint: { x: 1, y: 2, bogus: 3 } } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['byLocale', 'fi', 'focalPoint']);
  });

  it('rejects a `byLocale` image without a `path`', () => {
    expect(
      StoredBrandingImageSchema.safeParse({ path: 'a/logo.png', byLocale: { fi: { pathDark: 'a/d.png' } } }).success
    ).toBe(false);
  });
});

describe('StoredPosterSchema', () => {
  it('accepts a localized `alt`', () => {
    const input = { path: 'a/poster.png', alt: { en: 'A poster', fi: 'Juliste' } };
    const result = StoredPosterSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('refuses a plain-string `alt`', () => {
    const result = StoredPosterSchema.safeParse({ path: 'a/poster.png', alt: 'A poster' });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['alt']);
  });

  it('refuses a non-string locale value in `alt`', () => {
    expect(StoredPosterSchema.safeParse({ path: 'a/poster.png', alt: { en: 1 } }).success).toBe(false);
  });

  it('LEVEL 1: rejects an unknown key at the top level', () => {
    const result = StoredPosterSchema.safeParse({ path: 'a/poster.png', bogus: 1 });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.message).toMatch(/Unrecognized key/);
  });

  it('LEVEL 2: rejects an unknown key INSIDE `focalPoint`', () => {
    const result = StoredPosterSchema.safeParse({ path: 'a/poster.png', focalPoint: { x: 1, y: 2, bogus: 3 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['focalPoint']);
  });

  it('accepts replacement images per locale beside a localized `alt`', () => {
    const input = { path: 'a/poster.png', alt: { en: 'A poster' }, byLocale: { fi: { path: 'a/juliste.png' } } };
    const result = StoredPosterSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('LEVEL 2: rejects an unknown key INSIDE a `byLocale` image', () => {
    const result = StoredPosterSchema.safeParse({
      path: 'a/poster.png',
      byLocale: { fi: { path: 'a/fi.png', bogus: 1 } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['byLocale', 'fi']);
  });
});

describe('StoredLocalizedImageSchema', () => {
  const FULL = { path: 'p/fi.png', pathDark: 'p/fi-dark.png', width: 10, height: 5, focalPoint: { x: 0.5, y: 0.5 } };

  it('accepts every member and keeps them unchanged', () => {
    const result = StoredLocalizedImageSchema.safeParse(FULL);
    expect(result.success && result.data).toEqual(FULL);
  });

  it('LEVEL 1: rejects an unknown key at the top level', () => {
    const result = StoredLocalizedImageSchema.safeParse({ ...FULL, bogus: 1 });
    expect(result.success).toBe(false);
  });

  it('LEVEL 2: rejects an unknown key INSIDE `focalPoint`', () => {
    const result = StoredLocalizedImageSchema.safeParse({ ...FULL, focalPoint: { x: 0, y: 0, bogus: 1 } });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['focalPoint']);
  });

  it('rejects a missing `path`', () => {
    const result = StoredLocalizedImageSchema.safeParse({ pathDark: 'p/d.png' });
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['path']);
  });

  it('rejects an `alt`: the alt is not part of a locale entry', () => {
    expect(StoredLocalizedImageSchema.safeParse({ path: 'p/a.png', alt: 'x' }).success).toBe(false);
  });
});

describe('StoredLocalizedPosterSchema', () => {
  it('accepts a localized alt and per-locale replacements', () => {
    const input = {
      path: 'p/en.png',
      alt: { en: 'A', fi: 'B' },
      byLocale: { fi: { path: 'p/fi.png' }, sv: { path: 'p/sv.png', pathDark: 'p/sv-dark.png' } }
    };
    const result = StoredLocalizedPosterSchema.safeParse(input);
    expect(result.success && result.data).toEqual(input);
  });

  it('rejects an unknown key inside a `byLocale` entry', () => {
    const result = StoredLocalizedPosterSchema.safeParse({
      path: 'p/en.png',
      byLocale: { fi: { path: 'p/fi.png', bogus: 1 } }
    });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['byLocale', 'fi']);
  });

  it('refuses a plain-string `alt`', () => {
    expect(StoredLocalizedPosterSchema.safeParse({ path: 'p/en.png', alt: 'x' }).success).toBe(false);
  });

  it('rejects an unknown key at the top level', () => {
    expect(StoredLocalizedPosterSchema.safeParse({ path: 'p/en.png', bogus: 1 }).success).toBe(false);
  });
});
