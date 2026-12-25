import { goto } from '$app/navigation';
import { page } from '$app/state';
import { OUTCOMES } from '../withOutcome';
import type { Outcome } from '../withOutcome';

/**
 * Read what a page was opened after, as `withOutcome` wrote it into the address, and take the parameter out of the address, so that a reload does not tell it again. Call it when the page is mounted.
 * @returns What was done, or undefined.
 */
export function takeOutcome(): Outcome | undefined {
  const url = new URL(page.url.href);
  const outcome = OUTCOMES.find((name) => url.searchParams.has(name));
  if (!outcome) return undefined;
  for (const name of OUTCOMES) url.searchParams.delete(name);
  // A task, not a microtask: on a page loaded with the parameter, the router starts only after the first mount.
  setTimeout(() => goto(url, { replace: true, shallow: true, state: page.state }));
  return outcome;
}
