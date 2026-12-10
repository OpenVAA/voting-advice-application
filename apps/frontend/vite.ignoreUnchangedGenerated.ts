import { resolve } from 'node:path';
import { normalizePath } from 'vite';
import type { Plugin } from 'vite';

/**
 * A dev-server plugin that drops the hot update of a SvelteKit-generated file whose content is still the content the dev server served.
 *
 * SvelteKit rewrites a file under `.svelte-kit/generated` only when its content changes, so a watcher event that finds the served content unchanged is a late or repeated notice, never a change. On macOS a busy host delivers such notices seconds after the write: the files a cold start writes reach the watcher after the first pages have loaded them, and Vite would answer each with a full reload of every open page, discarding the state those pages hold. An event whose content differs from what was served, such as the regenerated manifest after a route is added, passes through unchanged.
 *
 * Only a module that has been transformed can make Vite reload a page, and its content is recorded in the same `transform` hook, so every module this plugin could act on has a recorded content.
 * @param generatedDir - SvelteKit's generated-code directory, `<outDir>/generated`.
 * @returns The Vite plugin.
 */
export function ignoreUnchangedGenerated(generatedDir: string): Plugin {
  const dir = `${normalizePath(resolve(generatedDir))}/`;
  const servedContent = new Map<string, string>();
  return {
    name: 'openvaa:ignore-unchanged-generated',
    apply: 'serve',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?', 1)[0];
      if (file.startsWith(dir)) servedContent.set(file, code);
    },
    async hotUpdate({ type, file, modules, read }) {
      if (type === 'delete' || !file.startsWith(dir)) return;
      const served = servedContent.get(file);
      if (served === undefined || (await read()) !== served) return;
      return modules.filter((module) => module.file !== file);
    }
  };
}
