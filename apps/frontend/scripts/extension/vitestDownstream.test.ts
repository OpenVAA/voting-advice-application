import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { extensionAliases } from '../../vite.extensionAliases';
import { plugins, resolve, setupFiles } from '../../vitest.downstream';

describe('vitest.downstream.ts', () => {
  test('offers the plugins, the aliases of the two public modules and a set-up file that exists', () => {
    expect(plugins).not.toHaveLength(0);
    expect(resolve?.alias).toEqual(
      expect.arrayContaining(extensionAliases(fileURLToPath(new URL('../../', import.meta.url))))
    );
    expect(setupFiles.map((file) => [file, existsSync(file)])).toEqual([
      [fileURLToPath(new URL('../../src/lib/testing/downstreamSetup.ts', import.meta.url)), true]
    ]);
  });

  test('has every package of the frontend that ships Svelte components compiled', () => {
    const shipsSvelte = [...dependenciesOf('../../')].flatMap((name) => [name, ...dependenciesOf(moduleDir(name))]);
    expect(resolve.noExternal).toEqual([...new Set(shipsSvelte.filter(isSvelteSource))].sort());
  });
});

/** The directory of an installed package, relative to this file. */
function moduleDir(name: string): string {
  return `../../../../node_modules/${name}/`;
}

/** What `package.json` of a directory says, or an empty object when there is none. */
function manifestOf(dir: string): { dependencies?: Record<string, string>; exports?: unknown } {
  const file = new URL(`${dir}package.json`, import.meta.url);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

function dependenciesOf(dir: string): Array<string> {
  return Object.keys(manifestOf(dir).dependencies ?? {});
}

/** Whether a package offers its source under the `svelte` condition. */
function isSvelteSource(name: string): boolean {
  return JSON.stringify(manifestOf(moduleDir(name)).exports ?? null).includes('"svelte":');
}
