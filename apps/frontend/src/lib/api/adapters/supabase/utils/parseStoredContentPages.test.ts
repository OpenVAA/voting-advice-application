import { describe, expect, it } from 'vitest';
import { parseStoredContentPages } from './parseStoredContentPages';
import { toPublicAssetUrl } from './storageUrl';
import type { StoredContentPages } from '@openvaa/app-shared';

const SUPABASE_URL = 'http://localhost:54321';
const VIDEO = {
  title: { en: 'Title' },
  sources: ['/media/intro.webm'],
  poster: '/media/intro.jpg',
  captions: { en: '/media/intro.en.vtt' }
};

function url(path: string): string {
  return toPublicAssetUrl(path, SUPABASE_URL);
}

const IMAGE_PAGES: StoredContentPages = {
  about: {
    hero: {
      type: 'image',
      image: {
        path: 'p/en.png',
        pathDark: 'p/en-dark.png',
        alt: { en: 'A', fi: 'B' },
        byLocale: { fi: { path: 'p/fi.png' } }
      }
    }
  }
};

/** The locales the project offers. */
const LOCALES = ['en', 'fi', 'sv'];

describe('parseStoredContentPages', () => {
  it('returns undefined when nothing is stored', () => {
    expect(
      parseStoredContentPages(undefined, {
        supabaseUrl: SUPABASE_URL,
        locale: 'en',
        defaultLocale: 'en',
        locales: LOCALES
      })
    ).toBeUndefined();
    expect(
      parseStoredContentPages({}, { supabaseUrl: SUPABASE_URL, locale: 'en', defaultLocale: 'en', locales: LOCALES })
    ).toBeUndefined();
    expect(
      parseStoredContentPages(
        { about: {} },
        { supabaseUrl: SUPABASE_URL, locale: 'en', defaultLocale: 'en', locales: LOCALES }
      )
    ).toBeUndefined();
  });

  it("resolves an image hero to the locale's replacement files and alt", () => {
    const hero = parseStoredContentPages(IMAGE_PAGES, {
      supabaseUrl: SUPABASE_URL,
      locale: 'fi',
      defaultLocale: 'en',
      locales: LOCALES
    })?.about?.hero;
    expect(hero?.type).toBe('image');
    expect(hero?.type === 'image' && hero.image.url).toBe(url('p/fi.png'));
    expect(hero?.type === 'image' && hero.image.urlDark).toBeUndefined();
    expect(hero?.type === 'image' && hero.image.alt).toBe('B');
  });

  it('resolves an image hero to the default files for a locale without a replacement, the alt falling back to the default locale', () => {
    const hero = parseStoredContentPages(IMAGE_PAGES, {
      supabaseUrl: SUPABASE_URL,
      locale: 'sv',
      defaultLocale: 'en',
      locales: LOCALES
    })?.about?.hero;
    expect(hero?.type === 'image' && hero.image.url).toBe(url('p/en.png'));
    expect(hero?.type === 'image' && hero.image.urlDark).toBe(url('p/en-dark.png'));
    expect(hero?.type === 'image' && hero.image.alt).toBe('A');
  });

  it('leaves out the alt when none is stored', () => {
    const pages: StoredContentPages = { results: { hero: { type: 'image', image: { path: 'p/r.png' } } } };
    const hero = parseStoredContentPages(pages, {
      supabaseUrl: SUPABASE_URL,
      locale: 'en',
      defaultLocale: 'en',
      locales: LOCALES
    })?.results?.hero;
    expect(hero?.type === 'image' && hero.image.url).toBe(url('p/r.png'));
    expect(hero?.type === 'image' && 'alt' in hero.image).toBe(false);
  });

  it('copies emoji and none heroes, keeps a video in its stored form and leaves out a page without a hero', () => {
    const pages: StoredContentPages = {
      info: { hero: { type: 'emoji' } },
      privacy: { hero: { type: 'none' } },
      intro: { hero: { type: 'video', video: VIDEO } },
      results: { hero: { type: 'video', video: VIDEO } },
      about: {}
    };
    expect(
      parseStoredContentPages(pages, { supabaseUrl: SUPABASE_URL, locale: 'en', defaultLocale: 'en', locales: LOCALES })
    ).toEqual({
      info: { hero: { type: 'emoji' } },
      privacy: { hero: { type: 'none' } },
      intro: { hero: { type: 'video', video: VIDEO } },
      results: { hero: { type: 'video', video: VIDEO } }
    });
  });
});
