/**
 * The Edge Functions import their npm packages as `npm:<name>@<version>` literals, which Deno resolves when a function boots, outside `yarn.lock`. These cases read every npm release each function's module graph loads, as `deno info` resolves it, and hold the releases to each other and, for a package a function imports and this workspace also installs, to the installed version, so a lockfile refresh that moves the installed package cannot leave a function on another version unnoticed.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { readDenoNpmPins } from '../../../scripts/lib/deno-npm-pins.mjs';

const FUNCTIONS_DIR = fileURLToPath(new URL('../supabase/functions', import.meta.url));

/**
 * Generous limit for the one read: it runs `deno info` once per function, and under a parallel `yarn test:unit` those subprocesses compete for the CPU with every other package's suite.
 */
const READ_TIMEOUT_MS = 60_000;

/**
 * Every npm release every function loads, by package name, with `fn` the function directory that loads it and `direct` true when that function imports the release itself rather than through another package.
 */
function readPinsByPackage(): Map<string, Array<{ fn: string; version: string; direct: boolean }>> {
  const read = readDenoNpmPins(FUNCTIONS_DIR);
  if (read.kind !== 'pins') throw new Error(`the npm pins could not be read: ${read.reason}`);
  const pins = new Map<string, Array<{ fn: string; version: string; direct: boolean }>>();
  for (const { name, version, file, direct } of read.pins) {
    pins.set(name, [...(pins.get(name) ?? []), { fn: file.split('/')[0], version, direct }]);
  }
  return pins;
}

/**
 * The version of a package this workspace installs, or `undefined` when it installs none.
 * @param name - The package name.
 */
function installedVersion(name: string): string | undefined {
  try {
    return createRequire(import.meta.url)(`${name}/package.json`).version;
  } catch {
    return undefined;
  }
}

describe('the npm pins of the Edge Functions', () => {
  let pinsByPackage: Map<string, Array<{ fn: string; version: string; direct: boolean }>>;

  beforeAll(() => {
    pinsByPackage = readPinsByPackage();
  }, READ_TIMEOUT_MS);

  it('pin supabase-js in every function', () => {
    const functions = readdirSync(FUNCTIONS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => {
        try {
          readFileSync(path.join(FUNCTIONS_DIR, name, 'index.ts'));
          return true;
        } catch {
          return false;
        }
      });

    const pinnedIn = new Set((pinsByPackage.get('@supabase/supabase-js') ?? []).map((pin) => pin.fn));

    expect(functions.length).toBeGreaterThan(0);
    expect([...pinnedIn].filter((fn) => functions.includes(fn)).sort()).toEqual(functions.sort());
  });

  it('pin one version of each package across the functions', () => {
    for (const [name, pins] of pinsByPackage) {
      expect(new Set(pins.map((pin) => pin.version)), name).toHaveProperty('size', 1);
    }
  });

  it('pin the version this workspace installs, for each package a function imports and the workspace installs', () => {
    const checked = [...pinsByPackage]
      .map(([name, pins]) => [name, pins.filter((pin) => pin.direct)] as const)
      .filter(([name, pins]) => pins.length > 0 && installedVersion(name) !== undefined);

    expect(checked.map(([name]) => name)).toContain('@supabase/supabase-js');
    for (const [name, pins] of checked) {
      for (const pin of pins)
        expect(`${pin.fn}: ${name}@${pin.version}`).toBe(`${pin.fn}: ${name}@${installedVersion(name)}`);
    }
  });
});
