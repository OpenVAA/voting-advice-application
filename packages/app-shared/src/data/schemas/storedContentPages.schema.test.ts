/**
 * `StoredContentPagesSchema`: the `pages` member of the stored customization, each content page's hero.
 *
 * Covers every hero type on every page (results included), the per-locale image and both video forms, and one unknown-key rejection per level: the pages object, a page, each hero variant and a `byLocale` entry.
 */

import { describe, expect, it } from 'vitest';
import { StoredContentPagesSchema } from './storedContentPages.schema';
import { StoredCustomizationSchema } from './storedCustomization.schema';
import { CustomizationValidationError, validateStoredCustomization } from '../../settings/theme/validateCustomization';

const VIDEO = {
  title: { en: 'Title' },
  sources: ['/media/intro.webm'],
  poster: '/media/intro.jpg',
  captions: { en: '/media/intro.en.vtt' },
  aspectRatio: 0.8
};
const IMAGE = { path: 'p/hero.png', alt: { en: 'A hero' }, byLocale: { fi: { path: 'p/hero-fi.png' } } };

function issuePaths(input: unknown): Array<string> {
  const result = StoredContentPagesSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('StoredContentPagesSchema', () => {
  it('accepts an empty pages object', () => {
    expect(StoredContentPagesSchema.safeParse({}).success).toBe(true);
  });

  it('accepts every hero type and keeps the value unchanged', () => {
    const input = {
      about: { hero: { type: 'none' } },
      info: { hero: { type: 'emoji' } },
      privacy: { hero: { type: 'image', image: IMAGE } },
      intro: { hero: { type: 'video', video: VIDEO } },
      results: { hero: { type: 'video', video: VIDEO } }
    };
    const result = StoredContentPagesSchema.safeParse(input);
    expect(result.success && result.data).toEqual(input);
  });

  it('accepts a results image hero and a page without a hero', () => {
    const result = StoredContentPagesSchema.safeParse({
      about: {},
      results: { hero: { type: 'image', image: { path: 'p/r.png' } } }
    });
    expect(result.success).toBe(true);
  });

  it('accepts an intro video in the per-locale map form', () => {
    const result = StoredContentPagesSchema.safeParse({
      intro: { hero: { type: 'video', video: { en: VIDEO, fi: { ...VIDEO, sources: ['/media/intro-fi.webm'] } } } }
    });
    expect(result.success).toBe(true);
  });

  it('LEVEL 1: refuses an unknown page', () => {
    expect(issuePaths({ contact: { hero: { type: 'none' } } })).toEqual(['']);
  });

  it('LEVEL 2: refuses an unknown key on a page', () => {
    expect(issuePaths({ about: { blocks: [] } })).toEqual(['about']);
  });

  it.each([
    ['emoji', { type: 'emoji', emoji: 'x' }],
    ['image', { type: 'image', image: IMAGE, bogus: 1 }],
    ['video', { type: 'video', video: VIDEO, bogus: 1 }],
    ['none', { type: 'none', bogus: 1 }]
  ])('LEVEL 3: refuses an unknown key on the %s variant', (_type, hero) => {
    expect(issuePaths({ about: { hero } }).some((path) => path.startsWith('about.hero'))).toBe(true);
  });

  it('refuses an unknown hero type', () => {
    expect(issuePaths({ info: { hero: { type: 'gallery' } } }).some((path) => path.startsWith('info.hero'))).toBe(true);
  });

  it('refuses an unknown hero type on results', () => {
    expect(issuePaths({ results: { hero: { type: 'gallery' } } }).some((path) => path.startsWith('results.hero'))).toBe(
      true
    );
  });

  it('refuses an image hero without its image', () => {
    expect(issuePaths({ about: { hero: { type: 'image' } } })).toContain('about.hero.image');
  });

  it('refuses a video hero whose video has neither captions nor noSpeech', () => {
    const { captions: _captions, ...withoutCaptions } = VIDEO;
    expect(
      issuePaths({ intro: { hero: { type: 'video', video: withoutCaptions } } }).some((path) =>
        path.startsWith('intro.hero.video')
      )
    ).toBe(true);
  });

  it('LEVEL 4: refuses an unknown key inside a `byLocale` entry', () => {
    const image = { path: 'p/a.png', byLocale: { fi: { path: 'p/b.png', bogus: 1 } } };
    expect(issuePaths({ about: { hero: { type: 'image', image } } })).toContain('about.hero.image.byLocale.fi');
  });
});

describe('StoredCustomizationSchema `pages`', () => {
  it('still parses `{}`', () => {
    expect(StoredCustomizationSchema.safeParse({}).success).toBe(true);
  });

  it('accepts `pages`', () => {
    expect(StoredCustomizationSchema.safeParse({ pages: { about: { hero: { type: 'none' } } } }).success).toBe(true);
  });

  it('validateStoredCustomization names the path of a bad results hero', () => {
    expect.assertions(2);
    try {
      validateStoredCustomization({ pages: { results: { hero: { type: 'gallery' } } } });
    } catch (error) {
      expect(error).toBeInstanceOf(CustomizationValidationError);
      expect(
        (error as CustomizationValidationError).issues.some(({ path }) => path.startsWith('pages.results.hero'))
      ).toBe(true);
    }
  });
});
