import path from 'node:path';
import { PUBLIC_MODULE_FILES, PUBLIC_MODULES } from './extensionContract.js';
import { escapeRegExp } from './src/lib/utils/regexp.ts';

/**
 * One Vite alias entry: an import id matched by `find` resolves to the absolute file `replacement`.
 */
export interface ExtensionAlias {
  find: RegExp;
  replacement: string;
}

/**
 * The aliases of the downstream contract's two public import modules, `$extension` and `$extension-server`, for `resolve.alias` of the Vite and vitest configurations.
 *
 * They are Vite aliases rather than SvelteKit's `alias` option, which SvelteKit deprecates, and rather than subpath imports of `apps/frontend/package.json`, which resolve only for files inside the frontend workspace, and a downstream's files live in the overlay directory outside it. Each name is matched exactly, so neither alias shadows the other and no path below a module resolves.
 *
 * Type checking a downstream's files needs the same two names as `paths` in their own tsconfig.
 * @param frontendDir - The absolute path of `apps/frontend`.
 * @returns The two aliases, server first.
 */
export function extensionAliases(frontendDir: string): Array<ExtensionAlias> {
  return [
    { find: exactly(PUBLIC_MODULES.server), replacement: path.join(frontendDir, PUBLIC_MODULE_FILES.server) },
    { find: exactly(PUBLIC_MODULES.client), replacement: path.join(frontendDir, PUBLIC_MODULE_FILES.client) }
  ];
}

/**
 * A pattern matching one import id and nothing else, for an alias entry's `find`.
 * @param id - The import id.
 * @returns The anchored pattern.
 */
export function exactly(id: string): RegExp {
  return new RegExp(`^${escapeRegExp(id)}$`);
}
