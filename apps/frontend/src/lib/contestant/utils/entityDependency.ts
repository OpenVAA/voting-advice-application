/**
 * The dependency key of the Contestant App's entity-level load.
 *
 * The entity-level server load registers the key with `depends`, and the entity layout invalidates it in the browser to run that load again. The key is a plain string, so the same module serves the server and the browser.
 */

/**
 * The key the entity-level load of the Contestant App depends on. Invalidating it with `invalidate` from `$app/navigation` reruns that load, and with it every load below it that awaits `parent()`, without running the loads above it.
 */
export const CONTESTANT_ENTITY_DEPENDENCY = 'app:contestant-entity';
