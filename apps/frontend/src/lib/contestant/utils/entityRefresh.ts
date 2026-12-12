/**
 * The refresh of the entity's data that the Contestant App's entity layout offers to the pages below it.
 *
 * The layout provides it with `setEntityRefresh`, and a page reads it with `getEntityRefresh` during its initialisation. A refresh run through it counts as the layout's own, so a failed one keeps the last good data on screen as a refresh on a move between sections does, and one that applies fresh data stands in for the layout's refresh on the first navigation that completes after it starts.
 */

import { error } from '@sveltejs/kit';
import { getContext, hasContext, setContext } from 'svelte';

const ENTITY_REFRESH_KEY: unique symbol = Symbol('contestant-entity-refresh');

/**
 * Run the load of the entity on screen again. The returned promise settles once the refreshed data is applied, or once the load has redirected elsewhere, and never rejects: a failure is logged by the layout.
 */
export type EntityRefresh = () => Promise<void>;

/**
 * Provide the refresh to the components below the caller. Called by the entity layout during its initialisation.
 * @param refresh - The refresh to provide.
 */
export function setEntityRefresh(refresh: EntityRefresh): void {
  setContext(ENTITY_REFRESH_KEY, refresh);
}

/**
 * The refresh the entity layout provides. Must be called during a component's initialisation, below the entity layout.
 * @returns The refresh.
 */
export function getEntityRefresh(): EntityRefresh {
  if (!hasContext(ENTITY_REFRESH_KEY)) error(500, 'getEntityRefresh() called outside the entity layout');
  return getContext<EntityRefresh>(ENTITY_REFRESH_KEY);
}
