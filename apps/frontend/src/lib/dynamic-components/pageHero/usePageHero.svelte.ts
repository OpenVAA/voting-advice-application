import { untrack } from 'svelte';
import { getLayoutContext } from '#lib/contexts/layout/index.ts';
import { pageHeroInFigure, pageHeroVideo } from './pageHero';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * A content page's hero: loads a video hero into the layout's video player, and tells the page what to show in its hero figure. Call during component initialisation.
 *
 * Creates one effect that loads the hero's video whenever the getter returns a video hero; any other hero loads nothing. A video equal to the one last loaded is not loaded again while the player still holds content, so a re-resolved customization object does not restart the clip.
 * @param getHero - Returns the page's resolved hero. Read inside the effect and by the returned getters, so a reactive source is tracked.
 * @param options - `retainWithin` is the route-id prefix inside which the video is kept through navigations, passed on to the layout's `video.load`.
 * @returns The hero as `current`, and as `inFigure` whether it is shown in the page's hero figure (see `pageHeroInFigure`). Both are reactive getters: read them in place, never destructured.
 */
export function usePageHero(
  getHero: () => ResolvedPageHero | undefined,
  options?: { retainWithin?: string }
): { readonly current: ResolvedPageHero | undefined; readonly inFigure: boolean } {
  const { video } = getLayoutContext();
  let loadedKey: string | undefined;
  $effect(() => {
    const stored = pageHeroVideo(getHero());
    if (!stored) return;
    const key = JSON.stringify(stored);
    untrack(() => {
      if (key === loadedKey && video.hasContent) return;
      loadedKey = key;
      void video.load(stored, options);
    });
  });
  return {
    get current() {
      return getHero();
    },
    get inFigure() {
      return pageHeroInFigure(getHero());
    }
  };
}
