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
 * Creates one effect that loads the hero's video whenever the getter returns a video hero; any other hero loads nothing. A video equal to the one last loaded is not loaded again while the player still holds content, so a re-resolved customization object does not restart the clip.
 * @param getHero - Returns the page's resolved hero. Read inside the effect, so a reactive source is tracked.
 * @param options - See {@link PageHeroVideoOptions}.
 */
export function loadPageHeroVideo(
  getHero: () => ResolvedPageHero | undefined,
  { retainWithin }: PageHeroVideoOptions = {}
): void {
  const { video } = getLayoutContext();
  let loadedKey: string | undefined;
  $effect(() => {
    const stored = pageHeroVideo(getHero());
    if (!stored) return;
    const key = JSON.stringify(stored);
    untrack(() => {
      if (key === loadedKey && video.hasContent) return;
      loadedKey = key;
      void video.load(stored, retainWithin ? { retainWithin } : undefined);
    });
  });
}
