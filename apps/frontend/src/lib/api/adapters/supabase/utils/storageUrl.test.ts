import { fontFallbackFace } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { getImageUrl } from '#lib/utils/image.ts';
import {
  parseStoredBrandingImage,
  parseStoredFont,
  parseStoredImage,
  parseStoredPoster,
  pickLocaleImage,
  toPublicAssetUrl
} from '../utils/storageUrl';
import type { FontMetrics, StoredFont } from '@openvaa/app-shared';

describe('pickLocaleImage', () => {
  const stored = {
    path: 'p/default.png',
    pathDark: 'p/default-dark.png',
    width: 400,
    height: 100,
    focalPoint: { x: 0.2, y: 0.3 },
    alt: 'Kept',
    byLocale: {
      fi: { path: 'p/fi.png', width: 500 },
      sv: { path: 'p/sv.png', pathDark: 'p/sv-dark.png', height: 120, focalPoint: { x: 0.5, y: 0.5 } }
    }
  };

  it("takes the locale's replacement paths and drops the default's dark file when the replacement has none", () => {
    expect(pickLocaleImage(stored, 'fi')).toEqual({
      path: 'p/fi.png',
      width: 500,
      height: 100,
      focalPoint: { x: 0.2, y: 0.3 },
      alt: 'Kept'
    });
  });

  it("takes the replacement's dark file, size and focal point when it has them", () => {
    expect(pickLocaleImage(stored, 'sv')).toEqual({
      path: 'p/sv.png',
      pathDark: 'p/sv-dark.png',
      width: 400,
      height: 120,
      focalPoint: { x: 0.5, y: 0.5 },
      alt: 'Kept'
    });
  });

  it('keeps the default image, without byLocale, for a locale with no replacement', () => {
    const { byLocale: _byLocale, ...withoutReplacements } = stored;
    expect(pickLocaleImage(stored, 'en')).toEqual(withoutReplacements);
  });
});

describe('parseStoredBrandingImage', () => {
  const supabaseUrl = 'http://localhost:54321';
  const stored = { path: 'p/logo.png', alt: 'Publisher', byLocale: { sv: { path: 'p/logo-sv.png' } } };

  it("resolves the locale's replacement to its public URL", () => {
    const logo = parseStoredBrandingImage(stored, supabaseUrl, 'sv');
    expect(logo?.url).toBe(toPublicAssetUrl('p/logo-sv.png', supabaseUrl));
    expect(logo?.alt).toBe('Publisher');
  });

  it('resolves the default image for another locale', () => {
    expect(parseStoredBrandingImage(stored, supabaseUrl, 'fi')?.url).toBe(toPublicAssetUrl('p/logo.png', supabaseUrl));
  });

  it('is undefined when nothing is stored', () => {
    expect(parseStoredBrandingImage(null, supabaseUrl, 'fi')).toBeUndefined();
  });
});

describe('parseStoredPoster', () => {
  const supabaseUrl = 'http://localhost:54321';
  const stored = { path: 'proj/poster.png', pathDark: 'proj/poster-dark.png', alt: { en: 'A', fi: 'B' } };

  it('takes the alt of the requested locale', () => {
    expect(parseStoredPoster(stored, supabaseUrl, 'fi', 'en')?.alt).toBe('B');
  });

  it("falls back to the default locale's alt", () => {
    expect(parseStoredPoster(stored, supabaseUrl, 'sv', 'en')?.alt).toBe('A');
  });

  it("takes the locale's replacement image with the locale's alt", () => {
    const poster = parseStoredPoster(
      { ...stored, byLocale: { fi: { path: 'proj/juliste.png' } } },
      supabaseUrl,
      'fi',
      'en'
    );
    expect(poster?.url).toBe(toPublicAssetUrl('proj/juliste.png', supabaseUrl));
    expect(poster?.urlDark).toBeUndefined();
    expect(poster?.alt).toBe('B');
  });

  it('has no alt when none is stored', () => {
    expect(parseStoredPoster({ path: 'proj/poster.png' }, supabaseUrl, 'fi', 'en')).not.toHaveProperty('alt');
  });

  it('has no alt when the stored one is empty in every locale', () => {
    expect(parseStoredPoster({ path: 'proj/poster.png', alt: { en: '' } }, supabaseUrl, 'en', 'en')).not.toHaveProperty(
      'alt'
    );
  });

  it('resolves the same URLs as `parseStoredImage`', () => {
    const { alt: _alt, ...image } = stored;
    expect(parseStoredPoster(stored, supabaseUrl, 'fi', 'en')).toEqual({
      ...parseStoredImage(image, supabaseUrl),
      alt: 'B'
    });
  });

  it('returns undefined for an absent poster', () => {
    expect(parseStoredPoster(null, supabaseUrl, 'fi', 'en')).toBeUndefined();
    expect(parseStoredPoster(undefined, supabaseUrl, 'fi', 'en')).toBeUndefined();
  });
});

describe('parseStoredImage', () => {
  const supabaseUrl = 'http://localhost:54321';

  it('converts path to full URL', () => {
    const result = parseStoredImage({ path: 'proj/candidate/id/photo.jpg' }, supabaseUrl);
    expect(result).toEqual({
      url: 'http://localhost:54321/storage/v1/object/public/public-assets/proj/candidate/id/photo.jpg',
      formats: {
        thumbnail: {
          url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/proj/candidate/id/photo.jpg?width=100&height=100&resize=cover'
        }
      }
    });
    expect(result?.formats?.thumbnail).not.toHaveProperty('urlDark');
  });

  it('converts pathDark to urlDark', () => {
    const result = parseStoredImage({ path: 'img.jpg', pathDark: 'img-dark.jpg' }, supabaseUrl);
    expect(result).toEqual({
      url: 'http://localhost:54321/storage/v1/object/public/public-assets/img.jpg',
      urlDark: 'http://localhost:54321/storage/v1/object/public/public-assets/img-dark.jpg',
      formats: {
        thumbnail: {
          url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/img.jpg?width=100&height=100&resize=cover',
          urlDark:
            'http://localhost:54321/storage/v1/render/image/public/public-assets/img-dark.jpg?width=100&height=100&resize=cover'
        }
      }
    });
  });

  it('includes alt text', () => {
    const result = parseStoredImage({ path: 'img.jpg', alt: 'Photo' }, supabaseUrl);
    expect(result).toEqual({
      url: 'http://localhost:54321/storage/v1/object/public/public-assets/img.jpg',
      formats: {
        thumbnail: {
          url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/img.jpg?width=100&height=100&resize=cover'
        }
      },
      alt: 'Photo'
    });
  });

  it('returns undefined for null input', () => {
    const result = parseStoredImage(null, supabaseUrl);
    expect(result).toBeUndefined();
  });

  it('returns undefined for an empty path', () => {
    // An absent `path` key can no longer reach this function from the adapter: `parseImageColumn` rejects it against the schema first, which `parseJsonbColumn.test.ts` asserts. The falsy-path guard is the same branch either way, so the fixture is a legal `StoredImage` rather than a cast around one.
    const result = parseStoredImage({ path: '' }, supabaseUrl);
    expect(result).toBeUndefined();
  });

  it('returns undefined for undefined input', () => {
    const result = parseStoredImage(undefined, supabaseUrl);
    expect(result).toBeUndefined();
  });

  it('includes both pathDark and alt when provided', () => {
    const result = parseStoredImage({ path: 'img.jpg', pathDark: 'img-dark.jpg', alt: 'A photo' }, supabaseUrl);
    expect(result).toEqual({
      url: 'http://localhost:54321/storage/v1/object/public/public-assets/img.jpg',
      urlDark: 'http://localhost:54321/storage/v1/object/public/public-assets/img-dark.jpg',
      formats: {
        thumbnail: {
          url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/img.jpg?width=100&height=100&resize=cover',
          urlDark:
            'http://localhost:54321/storage/v1/render/image/public/public-assets/img-dark.jpg?width=100&height=100&resize=cover'
        }
      },
      alt: 'A photo'
    });
  });

  it('serves the thumbnail rendition through getImageUrl and keeps the original as the default format', () => {
    const image = parseStoredImage({ path: 'img.jpg', pathDark: 'img-dark.jpg' }, supabaseUrl);
    expect(image).toBeDefined();
    if (!image) return;
    expect(getImageUrl({ image, format: 'thumbnail' })).toBe(
      'http://localhost:54321/storage/v1/render/image/public/public-assets/img.jpg?width=100&height=100&resize=cover'
    );
    expect(getImageUrl({ image, format: 'thumbnail', dark: true })).toBe(
      'http://localhost:54321/storage/v1/render/image/public/public-assets/img-dark.jpg?width=100&height=100&resize=cover'
    );
    expect(getImageUrl({ image })).toBe('http://localhost:54321/storage/v1/object/public/public-assets/img.jpg');
  });
});

describe('toPublicAssetUrl', () => {
  it('builds the public-assets object URL of a storage path', () => {
    expect(toPublicAssetUrl('p/x.woff2', 'https://s.example')).toBe(
      'https://s.example/storage/v1/object/public/public-assets/p/x.woff2'
    );
  });
});

describe('parseStoredFont', () => {
  const supabaseUrl = 'https://s.example';
  const projectId = '11111111-2222-4333-8444-555555555555';
  const regularPath = `${projectId}/project/branding/aaaaaaaa-0000-4000-8000-000000000001.woff2`;
  const boldPath = `${projectId}/project/branding/aaaaaaaa-0000-4000-8000-000000000002.woff2`;
  const italicPath = `${projectId}/project/branding/aaaaaaaa-0000-4000-8000-000000000003.woff2`;
  const variablePath = `${projectId}/project/branding/aaaaaaaa-0000-4000-8000-000000000004.woff2`;
  const metrics: FontMetrics = { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 1000 };

  function urlOf(path: string): string {
    return `${supabaseUrl}/storage/v1/object/public/public-assets/${path}`;
  }

  it('resolves a static 400 and 700 upload into two faces, the regular face preloaded and the fallback computed', () => {
    const stored: StoredFont = {
      source: 'upload',
      family: 'Brand Sans',
      style: 'sans',
      faces: [
        { path: boldPath, weight: 700 },
        { path: regularPath, weight: 400 }
      ],
      metrics
    };
    expect(parseStoredFont(stored, supabaseUrl)).toEqual({
      source: 'upload',
      family: 'Brand Sans',
      style: 'sans',
      faces: [
        { url: urlOf(boldPath), weight: 700, italic: false },
        { url: urlOf(regularPath), weight: 400, italic: false }
      ],
      preloadUrl: urlOf(regularPath),
      fallback: fontFallbackFace(metrics, 'sans', 'Brand Sans')
    });
  });

  it('preloads the normal-style regular face, not an italic 400', () => {
    const stored: StoredFont = {
      source: 'upload',
      family: 'Brand Serif',
      style: 'serif',
      faces: [
        { path: italicPath, weight: 400, italic: true },
        { path: regularPath, weight: 400 },
        { path: boldPath, weight: 700 }
      ],
      metrics
    };
    const resolved = parseStoredFont(stored, supabaseUrl);
    expect(resolved?.source).toBe('upload');
    if (resolved?.source !== 'upload') return;
    expect(resolved.faces[0]).toEqual({ url: urlOf(italicPath), weight: 400, italic: true });
    expect(resolved.preloadUrl).toBe(urlOf(regularPath));
    expect(resolved.fallback).toEqual(fontFallbackFace(metrics, 'serif', 'Brand Serif'));
  });

  it('resolves a variable upload into one face with its weight range, preloaded', () => {
    const stored: StoredFont = {
      source: 'upload',
      family: 'Brand Variable',
      style: 'sans',
      faces: [{ path: variablePath, weight: { min: 100, max: 900 } }],
      metrics
    };
    expect(parseStoredFont(stored, supabaseUrl)).toEqual({
      source: 'upload',
      family: 'Brand Variable',
      style: 'sans',
      faces: [{ url: urlOf(variablePath), weight: { min: 100, max: 900 }, italic: false }],
      preloadUrl: urlOf(variablePath),
      fallback: fontFallbackFace(metrics, 'sans', 'Brand Variable')
    });
  });

  it('passes a stylesheet font through unchanged', () => {
    const stored: StoredFont = {
      source: 'stylesheet',
      family: 'Hosted Sans',
      style: 'sans',
      stylesheetUrl: 'https://fonts.example/css?family=Hosted+Sans'
    };
    expect(parseStoredFont(stored, supabaseUrl)).toEqual({
      source: 'stylesheet',
      family: 'Hosted Sans',
      style: 'sans',
      stylesheetUrl: 'https://fonts.example/css?family=Hosted+Sans'
    });
  });

  it('returns undefined when no font is stored', () => {
    expect(parseStoredFont(undefined, supabaseUrl)).toBeUndefined();
  });
});
