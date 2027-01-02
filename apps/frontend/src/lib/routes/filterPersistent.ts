import { isRouteParam } from './params';
import type { Params } from './params';

/**
 * Keep the params that persist between route changes: the route params. Used to take them from the `current` route when building another address. No search parameter persists.
 *
 * @param params - Combined params.
 * @returns A new object with the route params.
 */
export function filterPersistent(params: Partial<Params>): Partial<Params> {
  return Object.fromEntries(Object.entries(params).filter(([key]) => isRouteParam(key)));
}
