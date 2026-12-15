#!/usr/bin/env node

/**
 * PLANNING-REFERENCE REPORT: rule 3 of the comment conventions, measured over comments only.
 *
 * WHAT IT CHECKS. A comment describes the code as it is now, so it carries no reference into the
 * planning record: no `.planning/` path, no plan or phase-plan number, no decision, requirement,
 * criterion or threat id, no section anchor into a planning document, no planning document's name,
 * and no phase or spike citation other than the bare `see phase N` / `see spike N` pointer. Each of
 * these shapes is one row of `ROWS` below. A row's match is a finding when it starts inside a
 * comment span of a tracked file under `apps/`, `packages/`, `tests/` or `infra/`.
 *
 * WHAT IT DOES NOT SEE, and why. Only comments are read, through the shared classifier
 * `scripts/lib/comment-spans.mjs`, so a string literal, a template literal, a test title, a pgTAP
 * description and markup text are never findings: those are runtime text and test identities, and
 * rewriting them changes behaviour or the names tests are tracked by. Markdown is not scanned at
 * all. Applied migrations, the files under `FROZEN_MIGRATIONS_PREFIX`, cannot be edited, and the
 * two vendored files are upstream text; both exclusions are the comment-hygiene guard's, and the
 * summary line counts them. Some id shapes are too ambiguous for a mechanical check (a lone `D4`, a
 * word followed by a number) and are left to reading. A regular expression cannot be exhaustive,
 * so a clean report is a floor, not a proof.
 *
 * REPORT-ONLY. The report prints every finding and its count, and exits 0 whatever it finds after a
 * complete scan. It is deliberately not a link of `yarn lint:check`: branches that predate the
 * sweep still carry references of their own, and a check they inherit must not turn them red
 * before they have restacked and swept them. It exits 2 on an unknown flag, on a tree it cannot
 * enumerate and on a tracked file it cannot read, because a file it did not read is not a clean
 * file. `--self-test` compares the committed fixtures with the scan and exits 1 on a mismatch.
 *
 * HASH-FAMILY COMMENTS. In shell, YAML, TOML and Terraform, a `#` opens a comment only at line start
 * or after whitespace or `;`. A `#` anywhere else (`$#`, `${x#y}`) is code. The shared classifier
 * opens a comment at any unquoted `#`, so `lineSpans` masks such a `#` and classifies the line
 * again. TOML is read as the hash family here; the shared extension map has no `toml` entry.
 *
 * EXCUSING A TOKEN. `ALLOWLIST` is a named map of a matched token to the reason it is not a
 * planning reference. There is no flag and no ignore file: widening it is an edit of this file,
 * reviewed as the decision it is.
 *
 * Node built-ins only, no build step: like the guards beside it, this runs before anything is built.
 *
 * Usage:
 *   node scripts/report-planning-refs.mjs                  scan apps/, packages/, tests/, infra/
 *   node scripts/report-planning-refs.mjs --self-test      compare the committed fixtures
 *   node scripts/report-planning-refs.mjs --emit-fixtures  rewrite the expected files from the scan
 *   node scripts/report-planning-refs.mjs --print-rows     print each row as name, source and flags
 */

import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAMILY_BY_EXT, commentSpans, extensionOf, inSpans } from './lib/comment-spans.mjs';

const SELF = 'scripts/report-planning-refs.mjs';
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const argv = process.argv.slice(2);
const KNOWN_FLAGS = new Set(['--self-test', '--emit-fixtures', '--print-rows', '-h', '--help']);

/** The comment families this report reads: the shared map, plus TOML as the hash family. */
const FAMILIES = { ...FAMILY_BY_EXT, toml: { hash: true } };
const SCAN_ROOTS = ['apps', 'packages', 'tests', 'infra'];
const GLOBS = SCAN_ROOTS.map((root) => `${root}/**/*.{${Object.keys(FAMILIES).join(',')}}`);

/** Generated and vendored trees, as the comment-hygiene guard skips them. */
const SKIP_PATH_RE =
  /(^|\/)(node_modules|\.svelte-kit|\.turbo|\.yarn|\.git|dist|build|coverage|playwright-report|playwright-results[\w-]*|test-results|e2e-runs|paraglide|project\.inlang|snippets)\//;

/** Upstream text excluded by name, as the comment-hygiene guard excludes it. */
const VENDORED_EXCLUSIONS = new Map([
  ['apps/frontend/static/fonts/inter.css', 'a verbatim OFL-licensed @fontsource/inter distribution header'],
  ['apps/docs/src/lib/layouts/prism-vs.css', 'an upstream author credit for the VS Prism theme'],
  [
    'apps/frontend/i18n-plugins/plugin-message-format.js',
    'a verbatim vendored build of @inlang/plugin-message-format (version and SHA-256 in apps/frontend/i18n-plugins/PROVENANCE.json)'
  ],
  [
    'apps/frontend/i18n-plugins/plugin-m-function-matcher.js',
    'a verbatim vendored build of @inlang/plugin-m-function-matcher (version and SHA-256 in apps/frontend/i18n-plugins/PROVENANCE.json)'
  ]
]);

/** Applied migrations, which cannot be edited, excluded by path prefix. */
const FROZEN_MIGRATIONS_PREFIX = 'apps/supabase/supabase/migrations/';

/**
 * The reference shapes, one row each. `id` and `name` identify the row in a finding; `re` runs with
 * `matchAll` over one line at a time.
 */
export const ROWS = [
  { id: 'G1', name: 'phase-ref', re: /(?<!see\s)\bphases?\s+\d+/gi },
  { id: 'G2', name: 'spike-ref', re: /(?<!see\s)\bspikes?[\s\-/]\d+/gi },
  { id: 'G3', name: 'decision-id-long', re: /\bD-\d{2,3}-\d{2}\b/g },
  { id: 'G4', name: 'decision-id-bare', re: /\bD-\d{2}\b(?!-\d{2})/g },
  { id: 'G5', name: 'section-anchor', re: /§/g },
  { id: 'G6', name: 'planning-path', re: /\.planning\//g },
  { id: 'G7', name: 'plan-number', re: /\bplans?\s+\d+[-.]\d+/gi },
  { id: 'G8', name: 'task-id', re: /\b[A-Z]{2,}-\d{2}\b/g },
  { id: 'G9', name: 'decision-id-alpha', re: /\bD-[A-Z]{1,2}\d+\b/g },
  { id: 'G10', name: 'phase-plan-id', re: /(?<![\w.\-/:#])\d{3}(?:\.\d+)?-\d{2}\b(?![-:\d])/g },
  { id: 'E1', name: 'doc-name', re: /\b\d{2,3}(?:\.\d+)*-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*\b(?:\.md)?/g },
  { id: 'E2', name: 'criterion-id', re: /\bD\d+-C\d+\b/g },
  { id: 'E3', name: 'decision-1digit', re: /\bD-\d\b/g },
  { id: 'E4', name: 'threat-id', re: /\bT-\d{3}(?:\.\d+)*-\d{2}\b/g }
];

/**
 * Tokens a row matches that are not planning references, each with its reason. A finding whose
 * matched text is a key here is reported as allowlisted, not counted.
 */
export const ALLOWLIST = new Map([['UTF-16', 'a character-encoding name the task-id pattern cannot tell from an id']]);

/**
 * The comment spans of one line, advancing `state` as `commentSpans` does. In a hash family, a span
 * the shared classifier opens at a `#` that is neither at line start nor after whitespace or `;` is
 * code, so that `#` is masked and the line classified again from the same state.
 *
 * @param {string} line - The line.
 * @param {object} family - The comment family.
 * @param {object} state - The per-file classifier state.
 * @returns {Array<[number, number]>} The comment ranges of the line.
 */
function lineSpans(line, family, state) {
  if (!family.hash) return commentSpans(line, family, state);
  let masked = line;
  for (;;) {
    const attempt = { ...state };
    const spans = commentSpans(masked, family, attempt);
    const code = spans.find(([start]) => masked[start] === '#' && start > 0 && !/[\s;]/.test(masked[start - 1]));
    if (!code) {
      Object.assign(state, attempt);
      return spans;
    }
    masked = `${masked.slice(0, code[0])}\u0001${masked.slice(code[0] + 1)}`;
  }
}

/**
 * Every row match that starts inside a comment span of one file's text.
 *
 * @param {string} rel - The file's path, whose extension selects the comment family.
 * @param {string} text - The file's contents.
 * @returns {{ findings: Array<Hit>, allowlisted: Array<Hit> }} The counted matches and the
 *   allowlisted ones, each in line order and, within a line, in row order.
 * @typedef {{ line: number, row: string, name: string, text: string }} Hit
 */
export function scanText(rel, text) {
  const family = FAMILIES[extensionOf(rel)];
  const findings = [];
  const allowlisted = [];
  if (!family) return { findings, allowlisted };
  const state = { inBlockC: false, inBlockHtml: false, inTemplate: false, lineIndex: 0 };
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    state.lineIndex = i;
    const spans = lineSpans(lines[i], family, state);
    if (spans.length === 0) continue;
    for (const row of ROWS) {
      for (const match of lines[i].matchAll(row.re)) {
        if (!inSpans(match.index, spans)) continue;
        const hit = { line: i + 1, row: row.id, name: row.name, text: match[0] };
        (ALLOWLIST.has(match[0]) ? allowlisted : findings).push(hit);
      }
    }
  }
  return { findings, allowlisted };
}

/** The committed fixtures: each input with the findings it must produce. */
const FIXTURE_DIR = 'fixtures/report-planning-refs';
const FIXTURE_EXTS = ['ts', 'svelte', 'sql', 'sh', 'toml', 'yaml', 'mjs'];

/**
 * Serialise findings the way an expected file holds them: row id, line and matched text,
 * tab-separated, one per line.
 *
 * @param {Array<{ line: number, row: string, text: string }>} findings - The findings.
 * @returns {string}
 */
function serialise(findings) {
  return findings.map((f) => `${f.row}\t${f.line}\t${f.text}\n`).join('');
}

/**
 * Compare every fixture's scan with its expected file, or rewrite the expected files.
 *
 * @param {boolean} emit - Rewrite the expected files instead of comparing.
 * @returns {number} The exit status: 0 when every fixture matches, 1 otherwise.
 */
function selfTest(emit) {
  let failures = 0;
  for (const ext of FIXTURE_EXTS) {
    const inRel = `${FIXTURE_DIR}/input.${ext}`;
    const expRel = `${FIXTURE_DIR}/expected.${ext}.findings`;
    const actual = serialise(scanText(inRel, readFileSync(path.resolve(SCRIPT_DIR, inRel), 'utf-8')).findings);
    if (emit) {
      writeFileSync(path.resolve(SCRIPT_DIR, expRel), actual, 'utf-8');
      console.log(`  ~ ${expRel} rewritten; read every line before keeping it`);
      continue;
    }
    const expected = readFileSync(path.resolve(SCRIPT_DIR, expRel), 'utf-8');
    if (actual === expected) {
      console.log(`  ok ${inRel} (${expected.split('\n').length - 1} findings)`);
      continue;
    }
    failures++;
    console.log(`  FAIL ${inRel}`);
    console.log(`    expected:\n${indent(expected)}`);
    console.log(`    actual:\n${indent(actual)}`);
  }
  console.log(`\nplanning-reference self-test: ${FIXTURE_EXTS.length} fixtures, ${failures} failing`);
  return emit || failures === 0 ? 0 : 1;
}

/** Indent a block of lines for the self-test's output. */
function indent(block) {
  return block === '' ? '      (none)' : block.trimEnd().replace(/^/gm, '      ');
}

/**
 * The tracked, scannable files under the scan roots, without the excluded ones. Throws when the
 * tree cannot be enumerated or an exclusion excuses no file, since either leaves a scan nobody can
 * read as complete.
 *
 * @returns {{ files: Array<string>, frozenMigrationCount: number }}
 */
function enumerateFiles() {
  const onDisk = globSync(GLOBS, { cwd: REPO_ROOT, exclude: (p) => SKIP_PATH_RE.test(`${p}/`) });
  const tracked = new Set(
    execFileSync('git', ['ls-files', '-z', '--', ...SCAN_ROOTS], { cwd: REPO_ROOT, maxBuffer: 64 * 1024 * 1024 })
      .toString('utf-8')
      .split('\u0000')
      .filter(Boolean)
  );
  const candidates = onDisk
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => Object.hasOwn(FAMILIES, extensionOf(f)) && tracked.has(f))
    .sort();
  for (const rel of VENDORED_EXCLUSIONS.keys()) {
    if (!candidates.includes(rel)) throw new Error(`the vendored exclusion '${rel}' names no tracked, scannable file`);
  }
  const frozen = candidates.filter((f) => f.startsWith(FROZEN_MIGRATIONS_PREFIX));
  if (frozen.length === 0) throw new Error(`the prefix '${FROZEN_MIGRATIONS_PREFIX}' matches no tracked file`);
  const files = candidates.filter((f) => !VENDORED_EXCLUSIONS.has(f) && !f.startsWith(FROZEN_MIGRATIONS_PREFIX));
  if (files.length === 0) throw new Error(`no tracked, scannable file matched ${GLOBS.join(' ')}`);
  return { files, frozenMigrationCount: frozen.length };
}

/** Print the usage text. */
function printUsage() {
  console.log(
    [
      'PLANNING-REFERENCE REPORT (report-only; not part of yarn lint:check)',
      '',
      'Usage:',
      `  node ${SELF}                  scan apps/, packages/, tests/, infra/; exits 0`,
      `  node ${SELF} --self-test      compare the committed fixtures; exits 1 on a mismatch`,
      `  node ${SELF} --emit-fixtures  rewrite the expected files from the scan`,
      `  node ${SELF} --print-rows     print each row as name, regex source and flags`
    ].join('\n')
  );
}

/** Parse the arguments and run the chosen mode. */
function main() {
  const unknown = argv.filter((a) => !KNOWN_FLAGS.has(a));
  if (unknown.length > 0) {
    console.error(`[ERROR] ${SELF}: unknown argument '${unknown[0]}'. Run it with --help for the flags it accepts.`);
    process.exitCode = 2;
    return;
  }
  if (argv.includes('-h') || argv.includes('--help')) {
    printUsage();
    return;
  }
  if (argv.includes('--print-rows')) {
    for (const row of ROWS) console.log(`${row.name}\t${row.re.source}\t${row.re.flags}`);
    return;
  }
  if (argv.includes('--self-test') || argv.includes('--emit-fixtures')) {
    process.exitCode = selfTest(argv.includes('--emit-fixtures'));
    return;
  }

  let enumerated;
  try {
    enumerated = enumerateFiles();
  } catch (error) {
    console.error(`[ERROR] ${SELF}: ${error.message}. A tree it cannot enumerate is not a clean tree.`);
    process.exitCode = 2;
    return;
  }

  const { files, frozenMigrationCount } = enumerated;
  const findings = [];
  const allowlisted = [];
  let unreadable = 0;
  for (const rel of files) {
    let text;
    try {
      text = readFileSync(path.resolve(REPO_ROOT, rel), 'utf-8');
    } catch (error) {
      unreadable++;
      console.error(`[ERROR] ${SELF}: could not read '${rel}' (${error.message}). An unread file is not a clean file.`);
      continue;
    }
    const result = scanText(rel, text);
    findings.push(...result.findings.map((hit) => ({ rel, ...hit })));
    allowlisted.push(...result.allowlisted.map((hit) => ({ rel, ...hit })));
  }

  for (const f of findings) console.log(`${f.rel}:${f.line} ${f.name} ${f.text}`);
  console.log(`planning-reference report: ${findings.length} findings`);
  console.log(`  files scanned: ${files.length - unreadable}`);
  for (const [token, reason] of ALLOWLIST) {
    const hits = allowlisted.filter((hit) => hit.text === token);
    console.log(`  allowlisted '${token}' (${reason}): ${hits.length}`);
    for (const hit of hits) console.log(`    ${hit.rel}:${hit.line} ${hit.name}`);
  }
  console.log(`  excluded by name: ${VENDORED_EXCLUSIONS.size} (${[...VENDORED_EXCLUSIONS.keys()].join(', ')})`);
  console.log(`  excluded by prefix: ${frozenMigrationCount} (${FROZEN_MIGRATIONS_PREFIX})`);
  process.exitCode = unreadable > 0 ? 2 : 0;
}

main();
