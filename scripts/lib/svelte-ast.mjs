/**
 * The `parse` function of the frontend's own `svelte/compiler`, for guards that read Svelte markup as a tree. Resolved
 * from the frontend workspace, so the guards parse with the compiler version the app builds with.
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** `svelte/compiler`'s `parse`, called as `parseSvelte(text, { modern: true })`. A file that does not parse throws. */
export const parseSvelte = await loadSvelteParser();

async function loadSvelteParser() {
  const resolved = createRequire(path.join(REPO_ROOT, 'apps/frontend/package.json')).resolve('svelte/compiler');
  const mod = await import(pathToFileURL(resolved).href);
  const parse = mod.parse ?? mod.default?.parse;
  if (typeof parse !== 'function') {
    console.error(`scripts/lib/svelte-ast.mjs: svelte/compiler at ${resolved} exports no parse function`);
    process.exit(1);
  }
  return parse;
}
