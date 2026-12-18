#!/usr/bin/env node

/**
 * PROJECT-ID-READS GUARD.
 *
 * The rule: outside the resolution module, no frontend source reads `PUBLIC_PROJECT_ID`. A request's
 * project is resolved once, by `apps/frontend/src/lib/server/project/resolution.ts`, and every other
 * module reads it from the request: `event.locals.projectId` on the server, `page.data.projectId` in
 * the browser, or the data adapter's own `projectId`. A module that read the environment's project
 * instead would serve that one pinned project on every host, whatever the request resolved to, and
 * nothing else in the tree would object: no type error, no failing test.
 *
 * FOUR checks, the vacuity precondition first:
 *
 *   Check 0 — the corpus is real. `apps/frontend/src` is walked for `.ts`, `.svelte`, `.js` and
 *     `.mjs` files, excluding test files (`*.test.*`, `*.spec.*`), `__mocks__` directories,
 *     `src/lib/testing/**` and the generated `src/lib/paraglide/**`. The corpus must hold at least
 *     CORPUS_FLOOR files and every file of ANCHOR_FILES, or no zero below means anything.
 *   Check 1 — every line of a corpus file other than ALLOWED_FILES on which the token
 *     `PUBLIC_PROJECT_ID` appears in CODE: identifiers, property accesses and string or template
 *     literal contents all count. Comment text is masked first through the shared classifier in
 *     `scripts/lib/comment-spans.mjs` (line, block and JSDoc comments, and `<!-- -->` in `.svelte`),
 *     so a docstring explaining the rule is not a violation.
 *   Check 2 — the self-test. The same scanner reads `scripts/fixtures/assert-project-id-reads.input.ts`
 *     on every invocation and its flagged `path:line` list must equal the committed
 *     `.expected.ts.violations` sibling. It is not behind a flag: a clean zero is reported only in a
 *     run where the scanner has been seen to flag something.
 *   Check 3 — chain membership. The root manifest defines `assert:project-id-reads` and the
 *     `lint:check` chain, split on `&&`, contains `yarn assert:project-id-reads`. Membership, never
 *     position: guards are appended to the chain freely.
 *
 * WHAT THIS GUARD DOES NOT SEE, stated so its green is not read as more than it is:
 *
 *   - A computed name, such as `env['PUBLIC_' + 'PROJECT_ID']`, has no token to match. The code
 *     review checklist is the check for it.
 *   - Files outside `apps/frontend/src` are out of scope on purpose:
 *     `apps/frontend/vite.projectIdEnv.ts` copies `PUBLIC_PROJECT_ID` and `E2E_PROJECT_ID` from the
 *     root `.env` into the Vite process environment before SvelteKit loads it. It is a build-time
 *     bridge that feeds `src/env.ts`, which request code reads only through
 *     `#lib/server/project/resolution.ts`. `apps/frontend/kit.config.js` names the variable only in
 *     a comment about that bridge. `tests/` seeds and drives a project of its own, and the Edge
 *     Functions under `apps/supabase` are a different runtime with their own environment.
 *
 * Node built-ins only, no build step, so the guard can gate the build itself.
 *
 * Usage:
 *   node scripts/assert-project-id-reads.mjs
 *
 * Exit codes:
 *   0 - the corpus is real and clean, the fixture was flagged exactly as committed, and the guard is
 *       in the `lint:check` chain
 *   1 - at least one violation, or a named precondition failure
 */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commentSpans, familyFor } from './lib/comment-spans.mjs';

const SELF = 'scripts/assert-project-id-reads.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

/** The guarded token. */
const TOKEN = 'PUBLIC_PROJECT_ID';
const TOKEN_PATTERN = new RegExp(`(?<![\\w$])${TOKEN}(?![\\w$])`);

/** The frontend's source tree, the guard's whole corpus. */
const SRC_DIR_REL = path.join('apps', 'frontend', 'src');

const SCANNED_EXTENSIONS = new Set(['.ts', '.svelte', '.js', '.mjs']);

/** Directories under `SRC_DIR_REL` that are not walked: test support and generated messages. */
const EXCLUDED_DIRS_REL = [path.join('lib', 'testing'), path.join('lib', 'paraglide')];
const EXCLUDED_DIR_NAMES = new Set(['__mocks__', 'node_modules']);
const TEST_FILE_PATTERN = /\.(test|spec)\.[^/]+$/;

/** The two files that may name the variable, relative to `SRC_DIR_REL`: its declaration and its one reader. */
const ALLOWED_FILES = new Set(['env.ts', path.join('lib', 'server', 'project', 'resolution.ts')]);

/** Files that must be in the corpus, relative to `SRC_DIR_REL`. */
const ANCHOR_FILES = [
  'hooks.server.ts',
  path.join('lib', 'api', 'dataProvider.ts'),
  path.join('lib', 'server', 'project', 'resolution.ts'),
  'env.ts'
];

/**
 * The corpus floor: about 80% of the 1103 files the walk yielded when the guard was written. Growth passes; a corpus that shrinks below it means the walk is missing part of the tree.
 */
const CORPUS_FLOOR = 880;

const FIXTURE_DIR_REL = path.join('scripts', 'fixtures');
const FIXTURE_INPUT_REL = path.join(FIXTURE_DIR_REL, 'assert-project-id-reads.input.ts');
const FIXTURE_EXPECTED_REL = path.join(FIXTURE_DIR_REL, 'assert-project-id-reads.expected.ts.violations');

const ROOT_MANIFEST_REL = 'package.json';
const SCRIPT_NAME = 'assert:project-id-reads';
const CHAIN_LINK = `yarn ${SCRIPT_NAME}`;

const RULE =
  'Read the project from the request: `event.locals.projectId`, `page.data.projectId` or the ' +
  "adapter's own `projectId`. Only `apps/frontend/src/env.ts` and " +
  '`apps/frontend/src/lib/server/project/resolution.ts` may name the variable.';

/**
 * A named precondition failure, thrown rather than exited on, so queued writes to a piped stream are flushed before the process ends.
 */
class GuardFailure extends Error {
  constructor(message) {
    super(message);
    this.name = 'GuardFailure';
  }
}

let violations = 0;

function violate(message) {
  violations += 1;
  console.error(`[ERROR] ${SELF}: ${message}`);
}

function readSource(relPath) {
  try {
    return readFileSync(path.resolve(REPO_ROOT, relPath), 'utf8');
  } catch (error) {
    throw new GuardFailure(`could not read '${relPath}' (${error.message}). This fails closed.`);
  }
}

/** Every scanned file under `relDir`, relative to the repository root, in a deterministic order. */
function collectSources(relDir) {
  let entries;
  try {
    entries = readdirSync(path.resolve(REPO_ROOT, relDir), { withFileTypes: true });
  } catch (error) {
    throw new GuardFailure(`could not read directory '${relDir}' (${error.message}). This fails closed.`);
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const found = [];
  for (const entry of entries) {
    const relPath = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIR_NAMES.has(entry.name)) continue;
      if (EXCLUDED_DIRS_REL.includes(path.relative(SRC_DIR_REL, relPath))) continue;
      found.push(...collectSources(relPath));
      continue;
    }
    if (!entry.isFile()) continue;
    if (!SCANNED_EXTENSIONS.has(path.extname(entry.name))) continue;
    if (TEST_FILE_PATTERN.test(entry.name)) continue;
    found.push(relPath);
  }
  return found;
}

/** Blank out comment text, keeping every line break, so a finding's line is the line the reader opens. */
function maskComments(source, relPath) {
  const family = familyFor(relPath);
  if (!family) return source;
  const state = { inBlockC: false, inBlockHtml: false, inTemplate: false, lineIndex: 0 };
  return source
    .split('\n')
    .map((line, index) => {
      state.lineIndex = index;
      const spans = commentSpans(line, family, state);
      if (spans.length === 0) return line;
      const chars = [...line];
      for (const [start, end] of spans) {
        for (let i = start; i < end && i < chars.length; i++) chars[i] = ' ';
      }
      return chars.join('');
    })
    .join('\n');
}

/**
 * The 1-based lines of `rawSource` that name the token in code. The same function scans the corpus and the fixture, so the self-test proves the scanner that runs.
 */
function scanFile(relPath, rawSource) {
  const lines = [];
  maskComments(rawSource, relPath)
    .split('\n')
    .forEach((line, index) => {
      if (TOKEN_PATTERN.test(line)) lines.push(index + 1);
    });
  return lines;
}

function main() {
  // Check 0: the corpus is real.
  const corpus = collectSources(SRC_DIR_REL);
  const corpusRelToSrc = new Set(corpus.map((file) => path.relative(SRC_DIR_REL, file)));
  console.log(`Project-id-reads guard — corpus: ${corpus.length} files under ${SRC_DIR_REL} (floor ${CORPUS_FLOOR}).`);

  let corpusIsReal = true;
  if (corpus.length < CORPUS_FLOOR) {
    corpusIsReal = false;
    violate(
      `'${SRC_DIR_REL}' yields ${corpus.length} file(s), below the floor of ${CORPUS_FLOOR}. Either the ` +
        `walk is missing part of the tree or the tree moved; a scan of a partial corpus is not evidence. ` +
        `Lower CORPUS_FLOOR in the same commit that deliberately shrinks the tree.`
    );
  }
  for (const anchor of ANCHOR_FILES) {
    if (!corpusRelToSrc.has(anchor)) {
      corpusIsReal = false;
      violate(
        `the anchor '${path.join(SRC_DIR_REL, anchor)}' is not in the scanned corpus, so this guard is ` +
          `scanning something other than the tree it was written for. Update ANCHOR_FILES when the tree ` +
          `is deliberately restructured.`
      );
    }
  }
  if (!corpusIsReal) {
    console.error(`\n${SELF}: CHECK 0 FAILED — the corpus is not the one this guard was written for.\n`);
    process.exitCode = 1;
    return;
  }

  // Check 1: no code line outside the allowed files names the token.
  let corpusViolations = 0;
  for (const relPath of corpus) {
    if (ALLOWED_FILES.has(path.relative(SRC_DIR_REL, relPath))) continue;
    const source = readSource(relPath);
    const sourceLines = source.split('\n');
    for (const line of scanFile(relPath, source)) {
      corpusViolations += 1;
      violate(`${relPath}:${line} reads ${TOKEN}. ${RULE}\n    ${sourceLines[line - 1].trim()}`);
    }
  }

  // Check 2: the self-test, in this same invocation.
  const observed = scanFile(FIXTURE_INPUT_REL, readSource(FIXTURE_INPUT_REL)).map(
    (line) => `${FIXTURE_INPUT_REL}:${line}`
  );
  const expected = readSource(FIXTURE_EXPECTED_REL)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
  const selfTestMatched = observed.length > 0 && observed.join('\n') === expected.join('\n');
  if (!selfTestMatched) {
    violate(
      `the fixture's flagged lines do not match '${FIXTURE_EXPECTED_REL}', so the scanner cannot be shown ` +
        `to work and the clean result above means nothing.\n` +
        `    expected: ${expected.join(', ') || '(none)'}\n` +
        `    observed: ${observed.join(', ') || '(none)'}`
    );
  }

  // Check 3: chain membership, as a set operation.
  let manifest = null;
  try {
    manifest = JSON.parse(readSource(ROOT_MANIFEST_REL));
  } catch (error) {
    if (error instanceof GuardFailure) throw error;
    violate(`the root 'package.json' is not valid JSON (${error.message}). This fails closed.`);
  }
  if (manifest) {
    const scripts = manifest.scripts ?? {};
    if (typeof scripts[SCRIPT_NAME] !== 'string') {
      violate(`the root 'package.json' no longer defines '${SCRIPT_NAME}'. Restore "${SCRIPT_NAME}": "node ${SELF}".`);
    }
    const lintCheck = scripts['lint:check'];
    const links = typeof lintCheck === 'string' ? lintCheck.split('&&').map((link) => link.trim()) : [];
    if (!links.includes(CHAIN_LINK)) {
      violate(
        `'${CHAIN_LINK}' is not one of the '&&' links of the root 'lint:check' chain, so this guard runs ` +
          `nowhere. Append it back; its position in the chain does not matter.`
      );
    }
  }

  console.log(
    `Project-id-reads guard — ${corpus.length} files scanned; ${corpusViolations} violation(s) in the corpus; ` +
      `self-test flagged ${observed.length} line(s) in ${FIXTURE_INPUT_REL} ` +
      `(${selfTestMatched ? 'matching' : 'NOT matching'} the committed expectation); ${violations} violation(s) in total.`
  );
  process.exitCode = violations > 0 ? 1 : 0;
}

try {
  main();
} catch (error) {
  if (!(error instanceof GuardFailure)) throw error;
  console.error(`\nProject-id-reads guard: ${error.message}\n`);
  process.exitCode = 1;
}
