#!/usr/bin/env node

/**
 * CROSS-RUNTIME ENV-PAIR REGISTRY GUARD (phase 153, plan 10 — operator-requested).
 *
 * WHICH OF THE TWO SCRIPTS THIS IS, STATED FIRST BECAUSE CONFUSING THEM WOULD BE THE WHOLE
 * FAILURE. This file is the STATIC one. It proves the PAIRING CONTRACT: that every cross-runtime
 * twin discoverable in source is documented as a pair in the co-located block of `.env.example`.
 * It reads SOURCE and a checked-in template, never an operator's environment, so it runs inside
 * `lint:check` where there are no secrets and no values to compare. IT CANNOT SEE VALUES AND
 * THEREFORE CANNOT DETECT DRIFT. Its sibling `scripts/assert-env-pairs-agree.mjs` is the RUNTIME
 * one: handed an env file, it compares the two members' VALUES. Shipping only this file while
 * calling it a drift guard would be a gate that examines nothing and reports green — the exact
 * shape this milestone kept finding. See `153-ENV-PAIRS.md` for what NEITHER can see.
 *
 * The incident this file exists for: some variables exist twice, once per runtime. The tree
 * derives three such PREFIXED pairs:
 *
 *   Deno Edge Function          Frontend
 *   SUPABASE_URL                PUBLIC_SUPABASE_URL
 *   IDENTITY_PROVIDER_CLIENT_ID PUBLIC_IDENTITY_PROVIDER_CLIENT_ID
 *   IDENTITY_PROVIDER_TYPE      PUBLIC_IDENTITY_PROVIDER_TYPE
 *
 * There is no key pair. The functions read the API keys from the platform's key dictionaries,
 * `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS`, which have no frontend twin; the injected
 * legacy names they fall back to have none either, because the frontend reads
 * `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, whose un-prefixed name no function reads.
 *
 * The guard derives four more that are read under ONE name by both the Edge Functions and the
 * frontend SERVER, which takes them from `#lib/server/privateEnv.ts`: IDENTITY_CALLBACK_SERVER_SECRET, IDENTITY_PROVIDER_DECRYPTION_JWKS,
 * IDENTITY_PROVIDER_ISSUER and IDENTITY_PROVIDER_JWKS_URI. Locally the frontend reads them from the
 * root `.env` and the functions from `apps/supabase/supabase/functions/.env`, so each is two values
 * that must agree, kept in two files. These are SAME-NAME pairs; the three above are PREFIXED pairs.
 *
 * The frontend and Deno copies of the identity-provider configuration have drifted apart TWICE,
 * both times undetected, caught once by a code review and once by a plan that happened to
 * re-measure. Phase 155's verifier recorded the missing drift guard as the residual risk that
 * survived that phase. A class that has reopened twice gets a standing check, not a third fix.
 *
 * THE PAIRS ARE DERIVED, NEVER ENUMERATED. There is deliberately no list of the pairs in
 * this file — the table above is prose in a comment and is not read by anything. A hand-kept list
 * would rot in exactly the way the two configurations it guards already drifted twice, and the
 * next pair would be discovered the way the existing ones were. A PAIR is any `NAME` such that the
 * Deno side contains a `Deno.env.get('NAME')` read in CODE under `apps/supabase/supabase/functions`
 * and the frontend side, in CODE under `apps/frontend/src`, either contains the identifier
 * `PUBLIC_NAME` (a prefixed pair) or reads `NAME` as a member of the binding a file imports as
 * `env` from `#lib/server/privateEnv.ts` (a same-name pair).
 *
 * WHY THE FRONTEND PREDICATE IS THE BARE IDENTIFIER RATHER THAN A READ SHAPE. Today every public
 * variable enters the frontend through one line of `apps/frontend/src/lib/utils/constants.ts`
 * (`env.PUBLIC_X` off `#lib/utils/publicEnv.ts`) and reaches its consumers as `constants.PUBLIC_X`.
 * Matching only `env.PUBLIC_X` would make the guard evadable by anyone who reads the variable a
 * different way — `import.meta.env`, `process.env`, a `$env/static/public` named import, a
 * `vi.mock` fixture — and an evadable guard is the failure mode, not the false positive. The
 * over-breadth is bounded by the CONJUNCTION: an identifier only becomes a pair when the Deno side
 * independently reads the same name from its own environment.
 *
 * THE SAME-NAME PREDICATE IS A READ SHAPE, because a bare identifier cannot tell the frontend
 * server's read of `NAME` from any other use of the same word. It is the member access `X.NAME` on
 * the local binding `X` of `env` in an `import { env } from '#lib/server/privateEnv.ts'` (renamed with
 * `as` or not), in a file that holds that import. A `PUBLIC_` name is never a same-name pair: the
 * private module does not expose it. A read through a copy of that binding is NOT seen:
 * `apps/frontend/src/lib/server/project/resolution.ts` spreads it into an object and reads
 * PROJECT_RESOLUTION from there, so that name, which the functions read too, is no derived pair and
 * its agreement is checked by nobody here.
 *
 * COMMENTS ARE EXCLUDED STRUCTURALLY, AND THAT IS LOAD-BEARING IN BOTH DIRECTIONS. Phase 155 wrote
 * four docstrings that quote `Deno.env.get('X')` in prose to explain the shape it abolished; a
 * naive scan reads those as four environment reads of a variable named `X`. A guard that reddened
 * on the documentation explaining it would be unkeepable, and one that counted prose as code would
 * report pairs that do not exist. So this file imports the repository's shared, quote-aware and
 * template-literal-aware comment-span classifier (`scripts/lib/comment-spans.mjs`, extracted by
 * phase 155 plan 05 precisely so a fourth hand-rolled copy would not be written) and discards any
 * match whose start index falls inside a comment span. Matching on raw text and excluding by index
 * keeps line numbers exact by construction, with no text mutation to keep in step.
 *
 * WHAT IS ASSERTED ABOUT `.env.example`, in four parts:
 *
 *   1. Both members of every derived pair are ASSIGNED there, outside comments. A comment that
 *      merely names a variable documents nothing a reader can copy. A same-name pair has one name,
 *      and so one assignment: its second member lives in `apps/supabase/supabase/functions/.env`.
 *   2. Each member is assigned exactly ONCE. Two assignments of one name make the effective value
 *      depend on file order, which is not a contract anyone can read off the page.
 *   3. The pair members are CONTIGUOUS: taken in file order, the assignments belonging to pairs
 *      form one unbroken run with no unrelated assignment inside it, and each prefixed pair's two
 *      members are adjacent to each other. Scattering a pair across three sections is how the twins
 *      became invisible to review in the first place.
 *   4. The block is introduced by a comment that states the agreement contract (`same value`) and
 *      names BOTH scan roots, so the reader learns which runtime reads which spelling from the
 *      file itself rather than from this script.
 *
 * NO OPT-OUT, BY CONSTRUCTION. No flag, no ignore file, no per-path exception roster, no warn-only
 * tier. Excusing a case requires editing this file, which is then reviewed as the decision it is.
 *
 * THIS FILE IS NOT ITSELF SCANNED, AND THAT IS DELIBERATE. The scan roots are two named constants
 * pointing at `apps/`; `scripts/`, `packages/`, `tests/` and `.planning/` are outside them. The
 * guard, its test, and the phase record all NAME these variables in prose, and a guard whose own
 * artefacts trip it is a guard nobody can commit — a failure this phase has now seen three times.
 *
 * Report order is pair name ascending, then check, so two runs over an unchanged tree emit
 * byte-identical stderr and a diff of two captures is evidence rather than noise.
 *
 * Node built-ins only, no build step, no dependency: this runs before anything is built.
 *
 * Usage:
 *   node scripts/assert-env-pair-registry.mjs
 *
 * Exit codes:
 *   0 - every derived pair is registered in the co-located `.env.example` block
 *   1 - at least one unregistered, duplicated, scattered or unexplained pair, or a named
 *       precondition failure (a scan root or template this guard could not read). An input this
 *       guard cannot read is a property it cannot verify — this fails closed.
 */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { commentMapOf, familyFor, inSpans, lineNumberOf } from './lib/comment-spans.mjs';

const SELF = 'scripts/assert-env-pair-registry.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

/** Hard-coded. Not configurable, not overridable — see NO OPT-OUT in the docblock. */
export const DENO_ROOT = path.join('apps', 'supabase', 'supabase', 'functions');
const FRONTEND_ROOT = path.join('apps', 'frontend', 'src');
const ENV_EXAMPLE = '.env.example';

export const DENO_EXTENSIONS = ['.ts'];
const FRONTEND_EXTENSIONS = ['.ts', '.js', '.svelte'];
/**
 * The Paraglide compiler's output: generated, git-ignored, reads no environment variable, and is
 * rewritten while the frontend's own tasks run, so a scan of it can race a file away mid-read.
 */
const FRONTEND_GENERATED = path.join(FRONTEND_ROOT, 'lib', 'paraglide');

/** The prefix Vite requires before it will expose a variable to the client bundle. */
const PUBLIC_PREFIX = 'PUBLIC_';

/** `.env.example` has no extension the shared classifier knows; its comments are `#` to EOL. */
const ENV_FAMILY = { hash: true };

/**
 * A Deno environment read. Anchored on `Deno.env.get(` and capturing the quoted name; the
 * surrounding expression is irrelevant here, unlike in `assert-edge-env-defaults.mjs` where the
 * defaulting operator after the read is the whole predicate.
 */
const DENO_READ_RE = /Deno\.env\.get\(\s*['"`]([A-Za-z_][A-Za-z0-9_]*)['"`]\s*\)/g;

/**
 * An import of `env` from `#lib/server/privateEnv.ts`, capturing the braces' contents so the local name
 * of `env` can be read from them.
 */
const PRIVATE_ENV_IMPORT_RE = /import\s*\{([^}]*)\}\s*from\s*['"]#lib\/server\/privateEnv\.ts['"]/g;

/** The `env` specifier inside the braces of an import, capturing the local name when it is renamed. */
const ENV_SPECIFIER_RE = /(?:^|,)\s*env(?:\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*))?\s*(?=,|$)/;

/**
 * A whole `PUBLIC_…` identifier. The lookbehind stops `MY_PUBLIC_THING` from being read as a
 * public variable named `THING`; the lookahead stops `PUBLIC_FOOish` from being read as `FOO`.
 *
 * The capture is the FULL identifier including the prefix, not the suffix. Capturing the suffix is
 * the first thing this file got wrong, and the census line is what said so: with `PUBLIC_` stripped
 * from the keys the intersection against the Deno names could never match, and the guard printed
 * `pairs derived: 0 … 0 violation(s)` and exited 0 over a tree with four live pairs. A bare zero
 * would have read as success; the census is why it read as a bug.
 */
const PUBLIC_TOKEN_RE = /(?<![A-Za-z0-9_$])(PUBLIC_[A-Z0-9_]*[A-Z0-9])(?![A-Za-z0-9_$])/g;

/** An assignment line in an env file, applied to the CODE portion of the line only. */
const ASSIGNMENT_RE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/;

/**
 * The phrases the `.env.example` block header must contain. Each is the machine-checkable residue
 * of one clause of the contract: that the members must agree, and which runtime reads which. They
 * are checked against `.env.example` ALONE — this file and the phase record contain them too, and
 * a check that scanned itself would be the self-invalidating shape this phase has hit three times.
 */
const HEADER_PHRASES = ['same value', DENO_ROOT.split(path.sep).join('/'), FRONTEND_ROOT.split(path.sep).join('/')].map(
  (phrase) => phrase.toLowerCase()
);

let violations = 0;

function fail(message) {
  console.error(`[ERROR] ${SELF}: ${message}`);
}

function violate(message) {
  violations++;
  fail(message);
}

/**
 * Every file with one of `extensions` under `rootRel`, as repo-relative paths, sorted. A directory
 * named in `excludedDirs` (repo-relative) is not entered, so nothing below it is read.
 *
 * Sorted because directory iteration order is a filesystem property this guard may not inherit:
 * unsorted, two runs over an unchanged tree could report the same findings in different orders and
 * a diff of two captures would be noise instead of evidence.
 *
 * The scan root itself must be readable, or this fails closed. Below it, a directory that is gone
 * by the time it is listed (ENOENT) is skipped: build tools regenerate parts of these trees while a
 * test run walks them, and a directory that no longer exists holds no read to verify. Any other
 * error below the root still fails closed. `readdir` lists one directory; a test passes its own.
 */
export function enumerateFiles(rootRel, extensions, excludedDirs = [], readdir = readdirSync) {
  const excluded = new Set(excludedDirs.map((dir) => path.normalize(dir)));
  const root = path.normalize(rootRel);
  const files = [];
  const pending = [root];
  while (pending.length > 0) {
    const dirRel = pending.pop();
    let entries;
    try {
      entries = readdir(path.resolve(REPO_ROOT, dirRel), { withFileTypes: true });
    } catch (error) {
      if (dirRel !== root && error.code === 'ENOENT') continue;
      const where = dirRel === root ? `the scan root '${rootRel}'` : `'${dirRel}' under the scan root '${rootRel}'`;
      fail(
        `could not read ${where} (${error.message}). A tree this guard cannot ` +
          'enumerate is a tree it cannot verify — this fails closed.'
      );
      return null;
    }
    for (const entry of entries) {
      const rel = path.join(dirRel, entry.name);
      if (entry.isDirectory()) {
        if (!excluded.has(rel)) pending.push(rel);
      } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
        files.push(rel);
      }
    }
  }
  return files.sort();
}

/** The frontend's source files, as {@link enumerateFiles} returns them, without the generated Paraglide output. */
export function enumerateFrontendFiles() {
  return enumerateFiles(FRONTEND_ROOT, FRONTEND_EXTENSIONS, [FRONTEND_GENERATED]);
}

/**
 * Read a file, or fail closed. A file this guard cannot read is a property it cannot verify.
 * With `vanished` given, a file that is gone by the time it is read (ENOENT) answers `vanished`
 * instead: a walked file a build tool removed after the walk listed it holds no read.
 */
function readSource(relPath, vanished) {
  try {
    return readFileSync(path.resolve(REPO_ROOT, relPath), 'utf8');
  } catch (error) {
    if (vanished !== undefined && error.code === 'ENOENT') return vanished;
    fail(
      `could not read '${relPath}' (${error.message}). A file this guard cannot read is a ` +
        'property it cannot verify — this fails closed.'
    );
    return null;
  }
}

/**
 * Every match of `re` in `text` that is NOT inside a comment, in ascending index order.
 *
 * The whole file is scanned rather than each line separately: Prettier keeps these expressions on
 * one line today, but a longer name would wrap them, and a line-scoped scan would then miss the
 * very thing it exists to find.
 */
function codeMatches(text, re, map) {
  const found = [];
  re.lastIndex = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (inSpans(match.index, map.spans)) continue;
    found.push({ index: match.index, line: lineNumberOf(map.lineStarts, match.index), captured: match[1] });
  }
  return found;
}

/** What `readSource` answers for a walked file that was removed before it was read. */
const VANISHED = Symbol('vanished');

/**
 * Collect every name `matchesOf(text, map)` finds across `files`, outside comments, with the first
 * site each was seen at. Returns `null` if any file could not be read, so the caller fails closed
 * rather than treating an unreadable tree as an empty one.
 */
function collectNames(files, matchesOf) {
  const names = new Map();
  let reads = 0;
  for (const rel of files) {
    const text = readSource(rel, VANISHED);
    if (text === VANISHED) continue;
    if (text === null) return null;
    const family = familyFor(rel);
    if (!family) {
      fail(
        `no comment family is registered for '${rel}'. Without one this guard cannot tell code ` +
          'from prose in that file, and would count a docblock as an environment read — this fails closed.'
      );
      return null;
    }
    const map = commentMapOf(text, family);
    for (const hit of matchesOf(text, map)) {
      reads++;
      if (!names.has(hit.captured)) names.set(hit.captured, `${rel}:${hit.line}`);
    }
  }
  return { names, reads };
}

/**
 * The assignments in an env file, in file order, outside comments.
 *
 * Exported because `scripts/assert-env-pairs-agree.mjs` must read an env file the same way this
 * guard reads the template: two parsers would eventually disagree about what an assignment is,
 * and the pair of scripts would then disagree about the tree they both describe.
 *
 * The returned `value` is the raw right-hand side with one layer of matching surrounding quotes
 * removed. IT IS A SECRET IN THE CALLER'S HANDS: no caller may print it, and neither script does.
 */
export function parseEnvAssignments(text) {
  const map = commentMapOf(text, ENV_FAMILY);
  const entries = [];

  for (let i = 0; i < map.lines.length; i++) {
    const line = map.lines[i];
    const lineStart = map.lineStarts[i];
    // The code portion of the line is everything before the first comment span that starts on it.
    let codeEnd = line.length;
    for (const [start] of map.spans) {
      if (start >= lineStart && start - lineStart < codeEnd) codeEnd = start - lineStart;
    }
    const code = line.slice(0, codeEnd);
    const match = ASSIGNMENT_RE.exec(code);
    if (!match) continue;

    let value = code.slice(match[0].length).trim();
    if (value.length >= 2 && (value[0] === "'" || value[0] === '"') && value[value.length - 1] === value[0]) {
      value = value.slice(1, -1);
    }
    entries.push({ name: match[1], value, line: i + 1 });
  }

  return entries;
}

/** A regular expression source that matches `text` literally. */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The names a frontend file reads from `#lib/server/privateEnv.ts` as a member of its local binding of
 * `env`, outside comments and in ascending index order, leaving out the `PUBLIC_` names.
 */
function privateEnvReads(text, map) {
  const bindings = new Set();
  for (const hit of codeMatches(text, PRIVATE_ENV_IMPORT_RE, map)) {
    const specifier = ENV_SPECIFIER_RE.exec(hit.captured);
    if (specifier) bindings.add(specifier[1] ?? 'env');
  }
  const reads = [];
  for (const binding of bindings) {
    const readRe = new RegExp(
      `(?<![A-Za-z0-9_$.])${escapeRegExp(binding)}\\s*\\.\\s*([A-Z][A-Z0-9_]*)(?![A-Za-z0-9_$])`,
      'g'
    );
    for (const read of codeMatches(text, readRe, map)) {
      if (!read.captured.startsWith(PUBLIC_PREFIX)) reads.push(read);
    }
  }
  return reads.sort((a, b) => a.index - b.index);
}

/**
 * The cross-runtime pairs, derived from source.
 *
 * Each pair has a `kind`: `prefixed` when the frontend reads `PUBLIC_NAME`, and `same-name` when the
 * frontend server reads `NAME` itself from `#lib/server/privateEnv.ts`. In a same-name pair `deno` and
 * `frontend` are the same name. A name that is both is reported once, as the prefixed pair.
 *
 * Exported so the runtime agreement checker consumes the SAME derivation rather than a second
 * opinion about what a pair is. Returns `null` when a scan root could not be read.
 */
export function derivePairs() {
  const denoFiles = enumerateFiles(DENO_ROOT, DENO_EXTENSIONS);
  const frontendFiles = enumerateFrontendFiles();
  if (denoFiles === null || frontendFiles === null) return null;

  const deno = collectNames(denoFiles, (text, map) => codeMatches(text, DENO_READ_RE, map));
  const frontend = collectNames(frontendFiles, (text, map) => codeMatches(text, PUBLIC_TOKEN_RE, map));
  const frontendPrivate = collectNames(frontendFiles, privateEnvReads);
  if (deno === null || frontend === null || frontendPrivate === null) return null;

  const pairs = [];
  for (const name of [...deno.names.keys()].sort()) {
    if (frontend.names.has(PUBLIC_PREFIX + name)) {
      pairs.push({
        name,
        kind: 'prefixed',
        deno: name,
        frontend: PUBLIC_PREFIX + name,
        denoSite: deno.names.get(name),
        frontendSite: frontend.names.get(PUBLIC_PREFIX + name)
      });
    } else if (frontendPrivate.names.has(name)) {
      pairs.push({
        name,
        kind: 'same-name',
        deno: name,
        frontend: name,
        denoSite: deno.names.get(name),
        frontendSite: frontendPrivate.names.get(name)
      });
    }
  }

  return {
    pairs,
    census: {
      denoFiles: denoFiles.length,
      frontendFiles: frontendFiles.length,
      denoReads: deno.reads,
      frontendReads: frontend.reads,
      frontendPrivateReads: frontendPrivate.reads
    }
  };
}

/**
 * The comment lines that introduce the block, read upwards from its first assignment across blank
 * and wholly-comment lines. A header separated from the block by another assignment introduces
 * that assignment, not this block.
 */
function headerAbove(lines, firstAssignmentLine) {
  const collected = [];
  for (let i = firstAssignmentLine - 2; i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (trimmed === '') continue;
    if (!trimmed.startsWith('#')) break;
    collected.push(trimmed.replace(/^#+/, ''));
  }
  // Normalised before matching — comment markers stripped, every run of whitespace including the
  // line breaks collapsed to one space, lowercased. The contract is about what the header SAYS;
  // matching raw text would make it about where Prettier happened to wrap the sentence, and a
  // reflow that changed no meaning would redden the guard.
  return collected.reverse().join(' ').replace(/\s+/g, ' ').toLowerCase();
}

function main() {
  const derived = derivePairs();
  if (derived === null) {
    process.exitCode = 1;
    return;
  }
  const { pairs, census } = derived;

  const templateText = readSource(ENV_EXAMPLE);
  if (templateText === null) {
    process.exitCode = 1;
    return;
  }
  const assignments = parseEnvAssignments(templateText);
  const templateLines = templateText.split('\n');

  // Positions in the assignment SEQUENCE, not line numbers: contiguity is about what sits between
  // two assignments, and blank lines and comments between them are formatting, not separation.
  const positionsByName = new Map();
  for (let i = 0; i < assignments.length; i++) {
    const { name } = assignments[i];
    if (!positionsByName.has(name)) positionsByName.set(name, []);
    positionsByName.get(name).push(i);
  }

  // A same-name pair's two members are one name, assigned once in this template.
  const membersOf = (pair) =>
    pair.kind === 'same-name'
      ? [[pair.deno, pair.denoSite]]
      : [
          [pair.frontend, pair.frontendSite],
          [pair.deno, pair.denoSite]
        ];
  const memberNames = [...new Set(pairs.flatMap((pair) => membersOf(pair).map(([member]) => member)))];

  // --- Check 1: both members of every pair are assigned, exactly once ---
  for (const pair of pairs) {
    for (const [member, site] of membersOf(pair)) {
      const positions = positionsByName.get(member) ?? [];
      if (positions.length === 0) {
        violate(
          `the cross-runtime pair '${pair.name}' is read by both runtimes — '${pair.deno}' at ` +
            `${pair.denoSite} and '${pair.frontend}' at ${pair.frontendSite} — but '${member}' is ` +
            `not assigned anywhere in '${ENV_EXAMPLE}'. A twin nobody documented is a twin nobody ` +
            'sets, and the two spellings have already drifted apart twice undetected. Add it to ' +
            `the cross-runtime pair block, adjacent to its partner (site of the unregistered read: ${site}).`
        );
      } else if (positions.length > 1) {
        violate(
          `'${member}' is assigned ${positions.length} times in '${ENV_EXAMPLE}' (lines ` +
            `${positions.map((p) => assignments[p].line).join(', ')}). Which assignment wins then ` +
            'depends on file order rather than on anything a reader can see, so the pair contract ' +
            'for this variable is unreadable. Keep exactly one assignment, in the pair block.'
        );
      }
    }
  }

  // --- Check 2: the pair members form one contiguous run, each pair adjacent ---
  const memberPositions = memberNames.flatMap((name) => positionsByName.get(name) ?? []).sort((a, b) => a - b);

  if (memberPositions.length > 1) {
    const span = memberPositions[memberPositions.length - 1] - memberPositions[0] + 1;
    if (span !== memberPositions.length) {
      const intruders = [];
      for (let i = memberPositions[0]; i <= memberPositions[memberPositions.length - 1]; i++) {
        if (!memberPositions.includes(i)) intruders.push(`${assignments[i].name} (line ${assignments[i].line})`);
      }
      violate(
        `the cross-runtime pair members in '${ENV_EXAMPLE}' are not contiguous: ${intruders.join(', ')} ` +
          'sit between them. The pairs were invisible to review for as long as they were scattered ' +
          'across three sections; one block is what makes the twin relationship legible on the page.'
      );
    }
  }

  for (const pair of pairs) {
    if (pair.kind === 'same-name') continue;
    const a = (positionsByName.get(pair.frontend) ?? [])[0];
    const b = (positionsByName.get(pair.deno) ?? [])[0];
    if (a === undefined || b === undefined) continue; // already reported by check 1
    if (Math.abs(a - b) !== 1) {
      violate(
        `'${pair.frontend}' and '${pair.deno}' are two spellings of the same value but are not ` +
          `adjacent in '${ENV_EXAMPLE}' (lines ${assignments[a].line} and ${assignments[b].line}). ` +
          'Adjacency is what lets a reader see, without searching, that editing one means editing ' +
          'the other.'
      );
    }
  }

  // --- Check 3: the block says what the contract is ---
  if (memberPositions.length > 0) {
    const header = headerAbove(templateLines, assignments[memberPositions[0]].line);
    const missing = HEADER_PHRASES.filter((phrase) => !header.includes(phrase));
    if (missing.length > 0) {
      violate(
        `the comment introducing the cross-runtime pair block in '${ENV_EXAMPLE}' does not mention ` +
          `${missing.map((phrase) => `'${phrase}'`).join(' or ')}. The block header is where a ` +
          'reader learns that the two members must hold the same value and which runtime reads ' +
          'which spelling; without that the block is a run of unrelated-looking variables.'
      );
    }
  } else if (pairs.length > 0) {
    violate(
      `${pairs.length} cross-runtime pair(s) were derived from source but not one member is ` +
        `assigned in '${ENV_EXAMPLE}'. Either the template lost its pair block or this guard is ` +
        'reading the wrong file — both are reasons to fail closed rather than report a clean run.'
    );
  }

  console.log(
    `Cross-runtime env-pair registry guard (phase 153, plan 10) — ` +
      `source scanned: ${census.denoFiles} Deno file(s) under ${DENO_ROOT.split(path.sep).join('/')}, ` +
      `${census.frontendFiles} frontend file(s) under ${FRONTEND_ROOT.split(path.sep).join('/')}; ` +
      `env reads found in code: ${census.denoReads} Deno, ${census.frontendReads} PUBLIC_, ` +
      `${census.frontendPrivateReads} #lib/server/privateEnv.ts; ` +
      `pairs derived: ${pairs.length} (${pairs.map((pair) => `${pair.name} [${pair.kind}]`).join(', ') || 'none'}); ` +
      `${ENV_EXAMPLE} assignments: ${assignments.length}. ${violations} violation(s).`
  );

  process.exitCode = violations > 0 ? 1 : 0;
}

// Only run when invoked directly. `assert-env-pairs-agree.mjs` imports the derivation from this
// module, and an import that also executed a whole check would make the runtime script's exit code
// depend on the static guard's verdict — two different questions, one answer.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
