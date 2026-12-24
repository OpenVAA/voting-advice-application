import { goto } from '$app/navigation';
import { page } from '$app/state';

/**
 * Read what a page was opened after, as `?created` or `?deleted` tells it, and take the parameter out of the address, so that a reload does not tell it again. Call it when the page is mounted.
 * @returns What was done, or undefined.
 */
export function takeOutcome(): 'created' | 'deleted' | undefined {
  const url = new URL(page.url.href);
  const outcome = (['created', 'deleted'] as const).find((name) => url.searchParams.has(name));
  if (!outcome) return undefined;
  url.searchParams.delete('created');
  url.searchParams.delete('deleted');
  // A task, not a microtask: on a page loaded with the parameter, the router starts only after the first mount.
  setTimeout(() => goto(url, { replace: true, shallow: true, state: page.state }));
  return outcome;
}

/**
 * The address of a page that is to tell what was done.
 * @param href - The page's address, with or without a query.
 */
export function withOutcome(href: string, outcome: 'created' | 'deleted'): string {
  return `${href}${href.includes('?') ? '&' : '?'}${outcome}`;
}
