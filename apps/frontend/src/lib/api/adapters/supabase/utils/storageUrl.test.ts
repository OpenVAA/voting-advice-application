import { describe, expect, it } from 'vitest';
import { getImageUrl } from '#lib/utils/image.ts';
import { parseStoredImage } from '../utils/storageUrl';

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
