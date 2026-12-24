/**
 * Paraglide's own URL functions answer against the compile-time base locale, so no application module may import them: every same-origin href is built by `#lib/i18n/routing.ts`, which routes by the project's default and offered locales.
 *
 * The guard scans every `.ts` and `.svelte` file under `src/`, except the generated `src/lib/paraglide/` and the test files, for an import or a re-export from a module path ending in `paraglide/runtime.js`. It fails when one names `localizeHref`, `localizeUrl`, `extractLocaleFromUrl` or `deLocalizeHref`, or names `deLocalizeUrl` outside the router's `src/hooks.ts` and the login target validator `src/lib/routes/loginRedirectTarget.ts`, which strip a prefix without adding one. A namespace import is held to the same rule through the members it reads, and a re-export of the whole module counts as naming every one of them.
 *
 * @vitest-environment node
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** The frontend's `src/`, two levels above this file's directory. */
const SRC_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The functions no application module imports. */
const FORBIDDEN = ['localizeHref', 'localizeUrl', 'extractLocaleFromUrl', 'deLocalizeHref'];

/** The one function only the listed files import, relative to `src/`. */
const RESTRICTED = { name: 'deLocalizeUrl', allowedIn: ['hooks.ts', 'lib/routes/loginRedirectTarget.ts'] };

/** A floor on the scanned file count: a handful means the walk broke rather than that the tree shrank. */
const MINIMUM_PLAUSIBLE_FILE_COUNT = 300;

/** An import or a re-export from the runtime: its keyword, clause and specifier. */
const RUNTIME_IMPORT = /(import|export)\s+(type\s+)?([^;]*?)\s+from\s+['"]([^'"]*paraglide\/runtime\.js)['"]/g;

/** One violation, as reported. */
interface Violation {
  file: string;
  symbol: string;
}

/**
 * Every `.ts` and `.svelte` file under a directory, outside the generated catalogue and the test files.
 * @param dir - The directory.
 * @returns The absolute paths.
 */
function sourceFiles(dir: string): Array<string> {
  const files: Array<string> = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (path === join(SRC_ROOT, 'lib', 'paraglide')) continue;
      files.push(...sourceFiles(path));
    } else if (/\.(ts|svelte)$/.test(entry) && !entry.includes('.test.')) {
      files.push(path);
    }
  }
  return files;
}

/**
 * The runtime functions a source text imports or re-exports, by name; for a namespace import, the members it reads, and for a re-export of the whole module, every guarded function.
 * @param text - The source text.
 * @returns The names.
 */
function importedRuntimeNames(text: string): Array<string> {
  const names: Array<string> = [];
  for (const [, keyword, , clause] of text.matchAll(RUNTIME_IMPORT)) {
    if (keyword === 'export' && clause.startsWith('*')) {
      names.push(...FORBIDDEN, RESTRICTED.name);
      continue;
    }
    const namespace = clause.match(/\*\s+as\s+(\w+)/);
    if (namespace) {
      for (const [, member] of text.matchAll(new RegExp(`\\b${namespace[1]}\\.(\\w+)`, 'g'))) names.push(member);
      continue;
    }
    const named = clause.match(/\{([^}]*)\}/);
    if (!named) continue;
    for (const part of named[1].split(',')) {
      const name = part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim();
      if (name) names.push(name);
    }
  }
  return names;
}

/**
 * The violations of one file.
 * @param file - The path relative to `src/`, with `/` separators.
 * @param text - The file's text.
 * @returns The violations.
 */
function violationsOf(file: string, text: string): Array<Violation> {
  return importedRuntimeNames(text)
    .filter(
      (symbol) => FORBIDDEN.includes(symbol) || (symbol === RESTRICTED.name && !RESTRICTED.allowedIn.includes(file))
    )
    .map((symbol) => ({ file, symbol }));
}

describe("the guard against Paraglide's compile-time URL functions", () => {
  it('finds none imported by an application module', () => {
    const files = sourceFiles(SRC_ROOT);
    expect(files.length, 'the walk of src/ found implausibly few files').toBeGreaterThan(MINIMUM_PLAUSIBLE_FILE_COUNT);
    const violations = files.flatMap((path) =>
      violationsOf(relative(SRC_ROOT, path).split(sep).join('/'), readFileSync(path, 'utf8'))
    );
    expect(
      violations.map(({ file, symbol }) => `${file} imports ${symbol} from the Paraglide runtime`),
      "build same-origin hrefs with `localizeHref` from `#lib/i18n/routing.ts`; Paraglide's URL functions ignore the project's default and offered locales"
    ).toEqual([]);
  });

  it('sees the allowed deLocalizeUrl imports, so the scan reads the files it allows', () => {
    for (const file of RESTRICTED.allowedIn) {
      const text = readFileSync(join(SRC_ROOT, file), 'utf8');
      expect(importedRuntimeNames(text), file).toContain(RESTRICTED.name);
    }
  });

  it.each([
    ["import { localizeHref } from '#lib/paraglide/runtime.js';", 'localizeHref'],
    ["import { getLocale, localizeUrl as lu } from '../paraglide/runtime.js';", 'localizeUrl'],
    ["import {\n  extractLocaleFromUrl\n} from '$lib/paraglide/runtime.js';", 'extractLocaleFromUrl'],
    ["import type { deLocalizeHref } from '#lib/paraglide/runtime.js';", 'deLocalizeHref'],
    ["import * as rt from '#lib/paraglide/runtime.js';\nrt.localizeHref('/');", 'localizeHref'],
    ["import { deLocalizeUrl } from '#lib/paraglide/runtime.js';", 'deLocalizeUrl'],
    ["export { localizeHref } from '#lib/paraglide/runtime.js';", 'localizeHref']
  ])('reports %j as importing %s', (text, symbol) => {
    expect(violationsOf('lib/somewhere.ts', text)).toEqual([{ file: 'lib/somewhere.ts', symbol }]);
  });

  it.each(["export * from '#lib/paraglide/runtime.js';", "export * as rt from '#lib/paraglide/runtime.js';"])(
    'reports %j as naming every guarded function',
    (text) => {
      expect(violationsOf('lib/somewhere.ts', text).map(({ symbol }) => symbol)).toEqual([
        ...FORBIDDEN,
        RESTRICTED.name
      ]);
    }
  );

  it('allows deLocalizeUrl in the router and the login target validator, and the other runtime functions anywhere', () => {
    expect(violationsOf('hooks.ts', "import { deLocalizeUrl } from '#lib/paraglide/runtime.js';")).toEqual([]);
    expect(
      violationsOf('lib/somewhere.ts', "import { getLocale, isLocale, locales } from '#lib/paraglide/runtime.js';")
    ).toEqual([]);
    expect(violationsOf('lib/somewhere.ts', "import { localizeHref } from '#lib/i18n/routing.ts';")).toEqual([]);
  });
});
