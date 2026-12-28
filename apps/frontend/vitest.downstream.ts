import { fileURLToPath } from 'node:url';
import frontend from './vitest.config.ts';

/**
 * What a downstream repository's own Vitest configuration, in `instance/`, imports from upstream to test its Admin App pages and modules. The downstream contract page names this module as the one unit-test helper a downstream relies on, so an export is not renamed or removed without a change there.
 */

/** The plugins that compile the pages' components. */
export const plugins = frontend.plugins;

/** The import aliases, `$extension` and `$extension-server` among them, the conditions that let a component mount, and the packages that ship Svelte components, which must be compiled: the plugins find those by the root's `package.json`, and a downstream's root has none. */
export const resolve = { ...frontend.resolve, noExternal: ['bits-ui', 'runed', 'svelte-toolbelt'] };

/** The set-up files: the contexts the Admin App's components read, faked with every text as its key, and a `matchMedia` for jsdom. */
export const setupFiles = [fileURLToPath(new URL('./src/lib/testing/downstreamSetup.ts', import.meta.url))];
