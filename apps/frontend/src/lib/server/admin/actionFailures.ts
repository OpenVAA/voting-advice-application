import { log } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';

/** A 400 for form input an Admin App form action does not accept. */
export function badInput() {
  return fail(400, { type: 'error' as const, error: 'Invalid input' });
}

/** A 403 for a caller without the administrator access an Admin App form action needs. */
export function forbidden() {
  return fail(403, { type: 'error' as const, error: 'Administrator access required' });
}

/**
 * A 500 for an Admin App form action that did not complete. The call is logged; the answer names nothing internal.
 * @param logPrefix - The prefix of the page's log records.
 * @param call - The call that did not complete.
 */
export function internalError(logPrefix: string, call: string) {
  log.error(`${logPrefix} An action did not complete.`, { call });
  return fail(500, { type: 'error' as const, error: 'Internal server error' });
}

/**
 * A 500 for an Admin App form action that did not complete, for a page whose replies carry a `type` code alone. The call is logged as {@link internalError} logs it.
 * @param logPrefix - The prefix of the page's log records.
 * @param call - The call that did not complete.
 */
export function failed(logPrefix: string, call: string) {
  log.error(`${logPrefix} An action did not complete.`, { call });
  return fail(500, { type: 'failed' as const });
}
