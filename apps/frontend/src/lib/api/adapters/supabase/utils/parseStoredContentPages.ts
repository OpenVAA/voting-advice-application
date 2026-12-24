import { CONTENT_PAGES, pickLocaleImage } from '@openvaa/app-shared';
import { parseStoredImageWithAlt } from './storageUrl';
import type { StoredContentPages, StoredPageHero } from '@openvaa/app-shared';
import type { AppCustomization, ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';
import type { StoredAssetContext } from './storageUrl';

/**
 * Resolve the stored content page heroes for one locale.
 *
 * An image hero takes the locale's replacement files through `pickLocaleImage`, or its default files, as public URLs, and its alt in the locale with the fallback to the default locale; without a stored alt the image is decorative. `emoji` and `none` heroes are copied. A video is left in its stored form, because `VideoController.load` resolves it per locale. A page without a hero is left out.
 * @param stored - The schema-validated stored pages, if any.
 * @param context - The API URL and the locales to resolve with.
 * @returns The resolved pages, or `undefined` when no page has a hero.
 */
export function parseStoredContentPages(
  stored: StoredContentPages | undefined,
  context: StoredAssetContext
): AppCustomization['pages'] {
  if (!stored) return undefined;
  const pages: NonNullable<AppCustomization['pages']> = {};
  for (const page of CONTENT_PAGES) {
    const hero = stored[page]?.hero;
    if (hero) pages[page] = { hero: resolveHero(hero, context) };
  }
  return Object.keys(pages).length ? pages : undefined;
}

function resolveHero(hero: StoredPageHero, context: StoredAssetContext): ResolvedPageHero {
  switch (hero.type) {
    case 'image': {
      const image = parseStoredImageWithAlt(
        { ...pickLocaleImage(hero.image, context.locale), alt: hero.image.alt },
        context
      );
      return image ? { type: 'image', image } : { type: 'emoji' };
    }
    case 'video':
      return { type: 'video', video: hero.video };
    default:
      return { type: hero.type };
  }
}
