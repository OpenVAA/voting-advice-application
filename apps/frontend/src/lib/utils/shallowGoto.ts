import type { NavigationBase } from '$app/navigation';

/**
 * Test whether a navigation passed to `beforeNavigate`, `onNavigate` or `afterNavigate` is a shallow `goto`, that is a `goto(url, { shallow: true })`. Such a call changes the URL and `page.state` and writes a history entry, but loads no data, renders no new page and leaves scroll and focus alone. SvelteKit still runs all three hooks for it, with `type` `'goto'` and `shallow` true.
 *
 * The hooks return early on it because they act on a page being left or entered: the unsaved-changes question, the sign-out hold and the logout modal's close, the video player's hide, the analytics flush and pageview, the document view transition, the focus reset and the reload on a new version. A shallow `goto` leaves no page and enters none.
 *
 * A shallow `popstate` is not skipped. Going back or forward between history entries of one page never reaches these hooks, because SvelteKit restores `page.state` itself. A `popstate` reaches them with `shallow` true only when it crosses to an entry that a shallow `goto` wrote on another page, and SvelteKit then loads and renders that page, so for the hooks it is a real page change like any other.
 *
 * @param navigation - The navigation a hook received, as far as its type and shallowness.
 * @returns Whether the navigation is a shallow `goto`.
 */
export function isShallowGoto(navigation: Pick<NavigationBase, 'shallow' | 'type'>): boolean {
  return navigation.shallow && navigation.type === 'goto';
}
