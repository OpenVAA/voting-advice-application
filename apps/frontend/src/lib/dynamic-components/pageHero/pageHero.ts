import type { StoredVideoField } from '@openvaa/app-shared';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * Whether a page hero is shown in the page's hero figure: the emoji (also for an absent hero) or an image. A video plays in the layout's player instead, and `none` shows nothing.
 * @param hero - The resolved hero, if any.
 */
export function pageHeroInFigure(hero: ResolvedPageHero | undefined): boolean {
  return !hero || hero.type === 'emoji' || hero.type === 'image';
}

/**
 * The stored video of a video hero.
 * @param hero - The resolved hero, if any.
 * @returns The video, or `undefined` for any other hero.
 */
export function pageHeroVideo(hero: ResolvedPageHero | undefined): StoredVideoField | undefined {
  return hero?.type === 'video' ? hero.video : undefined;
}
