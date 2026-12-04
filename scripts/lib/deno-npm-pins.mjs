/**
 * Read the exact `npm:<name>@<x.y.z>` imports of the Edge Functions, the packages Deno fetches when a function boots.
 *
 * Node built-ins only, no build step: `scripts/assert-dependency-audit.mjs` imports it before anything is built, and
 * `scripts/tests/denoNpmPinsAudit.test.ts` unit-tests it.
 *
 * Every module specifier of every source file is read across the whole source, comments excluded, so a specifier on
 * the line after its `from` or its `import(` counts as much as one on the same line. The read fails closed: a specifier
 * this audit cannot resolve to one exact npm release -- a range or tag after `npm:`, a `jsr:` or `http(s):` import, a
 * bare name an import map could point anywhere, a template literal with an interpolation, a dynamic `import()` of
 * anything but a string literal, `npm:` anywhere in code outside a specifier it read, or `npm:` in a span read as a comment that may be code -- makes the whole read
 * `did-not-run`, named by file and line, rather than a tree with one pin fewer. `*.test.ts` files are skipped:
 * `deno.json` excludes them and they never ship in a function.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { commentSpans, FAMILY_BY_EXT } from './comment-spans.mjs';

const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TEST_FILE = /\.test\.(?:[cm]?[jt]s|[jt]sx)$/;

/**
 * The module specifier of a static `import`/`export ... from`, a side-effect `import '...'` or a dynamic `import('...')`,
 * with any whitespace, line breaks included, between the keyword and the quoted specifier.
 */
const SPECIFIER = /(?:\bfrom\s*|^\s*import\s*|(\bimport\s*\(\s*))(['"`])([^'"`\n]+)\2/gm;

/** A dynamic `import(`, whose argument must be one of the string literals `SPECIFIER` reads. */
const DYNAMIC_IMPORT = /\bimport\s*\(/g;

/** `npm:` anywhere in code, which must fall inside a specifier `SPECIFIER` read. */
const NPM_SCHEME = /npm:/g;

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
 * `source` with every comment character replaced by a space, so offsets and line breaks are those of the source, and
 * the blanked spans that may not be comments at all.
 *
 * The comment classifier does not know regex literals, so a `/*` inside one (`/[/*]/`) opens a block that blanks real
 * code up to the block close that follows, and a `//` inside one blanks the rest of its line. A comment whose opener starts
 * its line is taken as a comment; every blanked span whose opener follows code on its line is returned in `uncertain`, so a
 * caller can fail closed on what it hides.
 *
 * @param {string} source - A JavaScript or TypeScript source.
 * @returns {{ code: string, uncertain: Array<[number, number]> }} `uncertain` holds [start, end) offsets into `source`.
 */
function withoutComments(source) {
  const state = { inBlockC: false, inBlockHtml: false, inTemplate: false, lineIndex: 0 };
  /** @type {Array<[number, number]>} */
  const uncertain = [];
  let blockIsComment = true;
  let lineOffset = 0;
  const code = source
    .split('\n')
    .map((line, lineIndex) => {
      state.lineIndex = lineIndex;
      const continuesBlock = state.inBlockC && !state.inTemplate;
      const chars = line.split('');
      commentSpans(line, FAMILY_BY_EXT.ts, state).forEach(([start, end], index) => {
        let isComment;
        if (index === 0 && continuesBlock) isComment = blockIsComment;
        else {
          isComment = line.slice(0, start).trim() === '';
          if (line.startsWith('/*', start)) blockIsComment = isComment;
        }
        if (!isComment) uncertain.push([lineOffset + start, lineOffset + end]);
        for (let i = start; i < end; i++) chars[i] = ' ';
      });
      lineOffset += line.length + 1;
      return chars.join('');
    })
    .join('\n');
  return { code, uncertain };
}

/**
 * The 1-based line of `offset` in `text`.
 *
 * @param {string} text - The source.
 * @param {number} offset - A character offset into it.
 * @returns {number}
 */
function lineAt(text, offset) {
  let line = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < offset; i = text.indexOf('\n', i + 1)) line++;
  return line;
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
    const source = readFileSync(path, 'utf8');
    const { code, uncertain } = withoutComments(source);
    for (const match of source.matchAll(NPM_SCHEME)) {
      if (!uncertain.some(([start, end]) => match.index >= start && match.index < end)) continue;
      return {
        kind: 'did-not-run',
        reason: `${file}:${lineAt(source, match.index)} names npm: in text read as a comment that may be code (a comment opener after code on its line, as in a regex literal), so the imports it hides are not known.`
      };
    }
    /** @type {Array<[number, number]>} */
    const specifierSpans = [];
    const dynamicImportsRead = new Set();
    for (const match of code.matchAll(SPECIFIER)) {
      const [whole, dynamicImport, quote, specifier] = match;
      const start = match.index + whole.length - specifier.length - 1;
      const line = lineAt(code, start);
      const where = `${file}:${line}`;
      specifierSpans.push([start, start + specifier.length]);
      if (dynamicImport) dynamicImportsRead.add(match.index);
      if (quote === '`' && specifier.includes('${')) {
        return {
          kind: 'did-not-run',
          reason: `${where} imports the template literal \`${specifier}\`, whose module is only known at run time.`
        };
      }
      if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('node:')) continue;
      if (specifier.startsWith('npm:')) {
        const pin = EXACT_NPM_PIN.exec(specifier);
        if (!pin) {
          return {
            kind: 'did-not-run',
            reason: `${where} imports '${specifier}', which is not an exact npm:<name>@<x.y.z> pin, so the release Deno fetches is not known.`
          };
        }
        pins.push({ name: pin[1], version: pin[2], file, line });
        continue;
      }
      return {
        kind: 'did-not-run',
        reason: `${where} imports '${specifier}', which this audit cannot see: only relative, node: and exact npm: imports are audited.`
      };
    }
    for (const match of code.matchAll(DYNAMIC_IMPORT)) {
      if (dynamicImportsRead.has(match.index)) continue;
      return {
        kind: 'did-not-run',
        reason: `${file}:${lineAt(code, match.index)} has a dynamic import() of something other than a string literal, so the module it loads is not known.`
      };
    }
    for (const match of code.matchAll(NPM_SCHEME)) {
      if (specifierSpans.some(([start, end]) => match.index >= start && match.index < end)) continue;
      return {
        kind: 'did-not-run',
        reason: `${file}:${lineAt(code, match.index)} names npm: outside an import specifier this audit can read, so the release Deno fetches is not known.`
      };
    }
  }

  if (pins.length === 0) {
    return { kind: 'did-not-run', reason: `${functionsDir} holds no npm: import.` };
  }
  return { kind: 'pins', pins };
}
