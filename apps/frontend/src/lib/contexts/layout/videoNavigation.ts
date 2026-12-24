/**
 * What the layout's video player does on a navigation: keep playing, pause but keep its content and stay shown, or pause and clear as on any other page change.
 */
export type VideoNavigationAction = 'keep' | 'pause' | 'clear';

/**
 * The part of a SvelteKit `NavigationTarget` the decision reads.
 */
export interface VideoNavigationEnd {
  route: { id: string | null };
  params: Record<string, string | undefined> | null;
}

/**
 * Decide what the layout's video player does on a navigation, for a video loaded with a `retainWithin` route-id prefix.
 *
 * - `'clear'` when there is no prefix, or the target route is outside it: the player pauses and, unless the next page loads a video, hides, as on any page change.
 * - `'pause'` when the navigation opens the results entity drawer (the target has `entity` and `id` params, the origin does not). The page under the modal drawer is inert, so a playing clip could not be paused there; the player keeps its content and stays shown.
 * - `'keep'` for every other navigation inside the prefix, such as a tab switch or closing the drawer.
 *
 * The decision runs in the layout's client navigation hooks and reads only the navigation's route ids and params, never a `load`'s `url`.
 * @param retainWithin - The route-id prefix of the loaded video, if any.
 * @param from - Where the navigation starts.
 * @param to - Where the navigation goes.
 */
export function videoNavigationAction(
  retainWithin: string | undefined,
  from: VideoNavigationEnd | null,
  to: VideoNavigationEnd | null
): VideoNavigationAction {
  if (!retainWithin || !to?.route.id?.startsWith(retainWithin)) return 'clear';
  if (hasDrawer(to) && !hasDrawer(from)) return 'pause';
  return 'keep';
}

function hasDrawer(end: VideoNavigationEnd | null): boolean {
  return !!(end?.params?.entity && end.params.id);
}
