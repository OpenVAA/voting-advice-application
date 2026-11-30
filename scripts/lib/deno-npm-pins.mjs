/**
 * Read the exact `npm:<name>@<x.y.z>` imports of the Edge Functions, the packages Deno fetches when a function boots.
 *
 * Node built-ins only, no build step: `scripts/assert-dependency-audit.mjs` imports it before anything is built, and
 * `scripts/tests/denoNpmPinsAudit.test.ts` unit-tests it.
 *
 * Every module specifier of every source file is read, and the read fails closed: a specifier this audit cannot
 * resolve to one exact npm release -- a range or tag after `npm:`, a `jsr:` or `http(s):` import, a bare name an import
 * map could point anywhere -- makes the whole read `did-not-run`, named by file and line, rather than a tree with one
 * pin fewer. `*.test.ts` files are skipped: `deno.json` excludes them and they never ship in a function.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TEST_FILE = /\.test\.(?:[cm]?[jt]s|[jt]sx)$/;

/** The module specifier of a static `import`/`export ... from`, a side-effect `import '...'` or a dynamic `import('...')`. */
const SPECIFIER = /(?:\bfrom\s*|^\s*import\s*|\bimport\s*\(\s*)(['"])([^'"]+)\1/g;

/** `npm:<name>@<x.y.z>`, optionally followed by a subpath of that same release. */
const EXACT_NPM_PIN = /^npm:((?:@[^/@]+\/)?[^/@]+)@(\d+\.\d+\.\d+)(?:\/.*)?$/;

/**
 * Every source file under `dir`, recursively, as absolute paths in a stable order.
 *
 * @param {string} dir - The directory to walk.
 * @returns {Array<string>}
 */
function sourceFiles(dir) {
  /** @type {Array<string>} */
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (entry.isFile() && SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) files.push(path);
  }
  return files;
}

/**
 * Read every exact npm pin of the functions tree.
 *
 * @param {string} functionsDir - The functions directory, `apps/supabase/supabase/functions` in the repository.
 * @returns {{ kind: 'pins', pins: Array<{ name: string, version: string, file: string, line: number }> } | { kind: 'did-not-run', reason: string }}
 *   `file` is relative to `functionsDir` with `/` separators, `line` is 1-based. A tree with no source file or no
 *   pin is `did-not-run`: the functions always import an npm package, so an empty read means the wrong directory.
 */
export function readDenoNpmPins(functionsDir) {
  try {
    if (!statSync(functionsDir).isDirectory()) {
      return { kind: 'did-not-run', reason: `${functionsDir} is not a directory.` };
    }
  } catch (error) {
    return {
      kind: 'did-not-run',
      reason: `${functionsDir} could not be read (${error instanceof Error ? error.message : String(error)}).`
    };
  }

  const files = sourceFiles(functionsDir);
  if (files.length === 0) {
    return { kind: 'did-not-run', reason: `${functionsDir} holds no non-test source file.` };
  }

  const pins = [];
  for (const path of files) {
    const file = relative(functionsDir, path).split(sep).join('/');
    const lines = readFileSync(path, 'utf8').split('\n');
    for (const [index, text] of lines.entries()) {
      for (const [, , specifier] of text.matchAll(SPECIFIER)) {
        const where = `${file}:${index + 1}`;
        if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('node:')) continue;
        if (specifier.startsWith('npm:')) {
          const pin = EXACT_NPM_PIN.exec(specifier);
          if (!pin) {
            return {
              kind: 'did-not-run',
              reason: `${where} imports '${specifier}', which is not an exact npm:<name>@<x.y.z> pin, so the release Deno fetches is not known.`
            };
          }
          pins.push({ name: pin[1], version: pin[2], file, line: index + 1 });
          continue;
        }
        return {
          kind: 'did-not-run',
          reason: `${where} imports '${specifier}', which this audit cannot see: only relative, node: and exact npm: imports are audited.`
        };
      }
    }
  }

  if (pins.length === 0) {
    return { kind: 'did-not-run', reason: `${functionsDir} holds no npm: import.` };
  }
  return { kind: 'pins', pins };
}
