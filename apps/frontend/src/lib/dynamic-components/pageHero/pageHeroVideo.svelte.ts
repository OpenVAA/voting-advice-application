import { untrack } from 'svelte';
import { getLayoutContext } from '#lib/contexts/layout/index.ts';
import { pageHeroVideo } from './pageHero';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * Options of {@link loadPageHeroVideo}.
 */
export interface PageHeroVideoOptions {
  /**
   * A route-id prefix inside which the video is kept through navigations, passed to the layout's `video.load`.
   */
  retainWithin?: string;
}

/**
 * Load a content page's video hero into the layout's video player. Call during component initialisation.
 *
 * Creates one effect that loads the hero's video whenever the getter returns a video hero; any other hero loads nothing.
 * @param getHero - Returns the page's resolved hero. Read inside the effect, so a reactive source is tracked.
 * @param _options - See {@link PageHeroVideoOptions}.
 */
export function loadPageHeroVideo(
  getHero: () => ResolvedPageHero | undefined,
  _options: PageHeroVideoOptions = {}
): void {
  const { video } = getLayoutContext();
  $effect(() => {
    const stored = pageHeroVideo(getHero());
    if (!stored) return;
    untrack(() => void video.load(stored));
  });
}
