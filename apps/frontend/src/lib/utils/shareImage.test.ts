import { describe, expect, it } from 'vitest';
import { absoluteUrl, SHARE_DEFAULT_IMAGE, shareImageOf } from './shareImage';

describe('shareImageOf', () => {
  it('picks the share image with its alt when one is set', () => {
    expect(
      shareImageOf({
        shareImage: { url: 'https://s/x.jpg', alt: 'A' },
        poster: { url: 'https://s/p.png', alt: 'P' }
      })
    ).toEqual({ url: 'https://s/x.jpg', alt: 'A' });
  });

  it('falls back to the voter poster with its alt', () => {
    expect(shareImageOf({ poster: { url: 'https://s/p.png', alt: 'P' } })).toEqual({
      url: 'https://s/p.png',
      alt: 'P'
    });
  });

  it('drops an empty or null alt', () => {
    expect(shareImageOf({ shareImage: { url: 'https://s/x.jpg', alt: null } })).toEqual({ url: 'https://s/x.jpg' });
    expect(shareImageOf({ poster: { url: 'https://s/p.png', alt: '' } })).toEqual({ url: 'https://s/p.png' });
  });

  it('skips a WebP poster, whatever the case of its extension and its query', () => {
    expect(shareImageOf({ poster: { url: 'https://s/p.WEBP?v=1', alt: 'P' } })).toEqual(SHARE_DEFAULT_IMAGE);
    expect(shareImageOf({ poster: { url: 'https://s/p.webp' } })).toEqual(SHARE_DEFAULT_IMAGE);
  });

  it('falls back to the shipped image, with its size, when neither is set', () => {
    const image = shareImageOf({});
    expect(image).toEqual(SHARE_DEFAULT_IMAGE);
    expect(image.url).toBe('/images/share-default.png');
    expect(image.width).toBe(1200);
    expect(image.height).toBe(630);
  });
});

describe('absoluteUrl', () => {
  it('resolves a root-relative URL against the origin', () => {
    expect(absoluteUrl('/images/share-default.png', 'https://vaa.example.org')).toBe(
      'https://vaa.example.org/images/share-default.png'
    );
  });

  it('returns an absolute URL unchanged', () => {
    expect(absoluteUrl('https://storage.example.org/a/b.png?v=2', 'https://vaa.example.org')).toBe(
      'https://storage.example.org/a/b.png?v=2'
    );
  });
});
