import { staysOnOverlayPage } from '#lib/utils/viewTransition.ts';
import { afterNavigate, beforeNavigate } from '$app/navigation';
import { drawerHost } from './drawerHostState.svelte';

/**
 * Closes an unrouted drawer on any navigation. Call it once, at component init.
 *
 * A drawer over the page closes before the navigation, since the new page's heading cannot take focus behind a modal dialog. One in a column goes with the page beside it, after the navigation, and stays when the navigation only opens or closes the page's routed drawer, which may have taken its place or left it.
 * @param close - Closes the drawer at once, when it is open.
 */
export function closeOnNavigation(close: () => void): void {
  beforeNavigate(() => {
    if (!drawerHost.hasRoom) close();
  });
  afterNavigate(({ from, to }) => {
    if (drawerHost.hasRoom && !staysOnOverlayPage(from, to)) close();
  });
}
