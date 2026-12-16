#!/usr/bin/env node
/**
 * Phase 255 census: every occurrence of the canonical gate, escape and report rows
 * (255-CONTEXT.md D-23, D-36) under apps/ packages/ tests/ infra/, classified as
 * `comment`, `non-comment`, `markdown`, `allowlisted` or `report-only`.
 *
 * Usage:
 *   census.mjs [--root <dir>] [--tsv <file>] [--by-tree] [-- <paths...>]   tables (default)
 *   census.mjs --list [-- <paths...>]          comment occurrences, one per line (the work queue)
 *   census.mjs --assert-zero [-- <paths...>]   exit 1 if any comment occurrence of a G or E row
 *   census.mjs --citations [--check <base>]    path:line / basename:line citations (D-26)
 *   census.mjs --self-test                     fixtures, canonical-table check, citation fixture
 *
 * Exit: 0 ok, 1 finding / self-test failure, 2 usage or environment error.
 *
 * Classifier: scripts/lib/comment-spans.mjs of the repository holding this file, with `toml`
 * read as the hash family and the D-25 opener rule (a hash-family comment opens only at a `#`
 * at line start or after whitespace or `;`, so `$#` and `${x#y}` are code).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS_DIR = dirname(fileURLToPath(import.meta.url));
const PHASE_DIR = dirname(TOOLS_DIR);
const TOOL_REPO = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: TOOLS_DIR, encoding: 'utf8' }).trim();
const spansLib = await import(pathToFileURL(join(TOOL_REPO, 'scripts/lib/comment-spans.mjs')).href);

// ── The canonical rows (CONTEXT D-23), byte for byte ─────────────────────────
export const ROWS = [
  { id: 'G1', name: 'phase-ref', scope: 'rule 3', re: /(?<!see\s)\bphases?\s+\d+/gi },
  { id: 'G2', name: 'spike-ref', scope: 'rule 3', re: /(?<!see\s)\bspikes?[\s\-/]\d+/gi },
  { id: 'G3', name: 'decision-id-long', scope: 'rule 3', re: /\bD-\d{2,3}-\d{2}\b/g },
  { id: 'G4', name: 'decision-id-bare', scope: 'rule 3', re: /\bD-\d{2}\b(?!-\d{2})/g },
  { id: 'G5', name: 'section-anchor', scope: 'rule 3', re: /§/g },
  { id: 'G6', name: 'planning-path', scope: 'rule 3', re: /\.planning\//g },
  { id: 'G7', name: 'plan-number', scope: 'rule 3', re: /\bplans?\s+\d+[-.]\d+/gi },
  { id: 'G8', name: 'task-id', scope: 'rule 3', re: /\b[A-Z]{2,}-\d{2}\b/g },
  { id: 'G9', name: 'decision-id-alpha', scope: 'rule 3', re: /\bD-[A-Z]{1,2}\d+\b/g },
  { id: 'G10', name: 'phase-plan-id', scope: 'rule 3', re: /(?<![\w.\-/:#])\d{3}(?:\.\d+)?-\d{2}\b(?![-:\d])/g },
  { id: 'R1', name: 'milestone-ver', scope: 'report only', re: /\bv\d+\.\d+\b/g },
  { id: 'E1', name: 'doc-name', scope: 'rule 3', re: /\b\d{2,3}(?:\.\d+)*-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*\b(?:\.md)?/g },
  { id: 'E2', name: 'criterion-id', scope: 'rule 3', re: /\bD\d+-C\d+\b/g },
  { id: 'E3', name: 'decision-1digit', scope: 'rule 3', re: /\bD-\d\b/g },
  { id: 'E4', name: 'threat-id', scope: 'rule 3', re: /\bT-\d{3}(?:\.\d+)*-\d{2}\b/g },
  {
    id: 'E5',
    name: 'ruling-word',
    scope: 'census only',
    re: /\b(?:ruling|decision|criterion|requirement|obligation|finding|correction|pitfall|pattern|item|question)s?(?:\s+|-)(?:\x60|\*\*)?[A-Z]{0,4}-?\d+\b|\bcriteri(?:on|a)\s+\d+/gi
  },
  { id: 'E6', name: 'decision-nodash', scope: 'census only', re: /\bD\d{1,2}[a-z]?\b/g },
  { id: 'E7', name: 'task-1digit', scope: 'census only', re: /\b[A-Z]{2,}-\d\b/g },
  { id: 'E8', name: 'lettered-id', scope: 'census only', re: /\b[A-Z]\d+\([a-z]\)/g }
];
const ROW_ORDER = new Map(ROWS.map((r, i) => [r.id, i]));
const isGate = (id) => id.startsWith('G');
const isEscape = (id) => id.startsWith('E');

// ── The escape allowlist (CONTEXT D-24) ──────────────────────────────────────
// `token` is tested against the matched text, `pre` against the line before the match,
// `path` (a file, or a tree when it ends with `/`) scopes the entry.
export const ALLOWLIST = [
  { token: /^UTF-(?:8|16)$/, reason: 'encoding name (UTF-8, UTF-16)' },
  { token: /^NET-[123]$/, pre: /TEST-$/, reason: 'RFC 5737 documentation range TEST-NET-n' },
  { token: /^(?:AA|EL|CG|MULTITEXT)-\d$/, reason: 'dev-seed fixture name (AA-n, EL-n, CG-n, MULTITEXT-n)' },
  {
    token: /^(?:BA|SW)-1$/,
    pre: /[A-Za-z]-$/,
    path: ['packages/dev-seed/src/templates/'],
    reason: 'part of a compound seed id (CA-BA-1, CO-Mun-SE-SW-1)'
  },
  { token: /^D3$/, path: ['packages/argument-condensation/tools/visualization/'], reason: 'd3.js' },
  { token: /^D8$/, path: ['packages/dev-seed/tests/assets.test.ts'], reason: 'JPEG magic number FF D8 FF' },
  { token: /^D5$/, path: ['apps/frontend/eslint.config.mjs'], reason: 'a guard fixture name' },
  {
    token: /^D[1-5]$/,
    path: ['apps/frontend/src/lib/_guards/eslint-adapter-singleton-guard.test.ts'],
    reason: 'clause-2 fixture names (D1..D5)'
  },
  {
    token: /^item 2$/i,
    path: [
      'apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte',
      'apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte',
      'apps/frontend/src/lib/components/input/parts/reorder.ts'
    ],
    reason: 'UI copy "item 2 of 3"'
  },
  {
    token: /^questions? 1$/i,
    path: [
      'packages/data/src/objects/questions/category/questionCategory.test.ts',
      'packages/question-info/src/core/infoGeneration.ts'
    ],
    reason: 'example data'
  },
  {
    token: /^question 294$/i,
    path: ['packages/dev-seed/src/templates/defaults/questions-override.ts'],
    reason: 'a measured count'
  },
  { token: /^QUESTIONS q1$/, path: ['tests/tests/specs/perm/perm-question-video.spec.ts'], reason: 'fixture id' },
  {
    token: /^question-10$/i,
    path: ['packages/data/src/objects/election/election.test.ts', 'packages/data/src/root/dataRoot.test.ts'],
    reason: 'fixture id'
  }
];

const EXCLUDED_SEGMENTS = new Set([
  'node_modules',
  '.svelte-kit',
  'dist',
  'build',
  'paraglide',
  'project.inlang',
  'e2e-runs',
  'test-results'
]);
const DEFAULT_PATHS = ['apps', 'packages', 'tests', 'infra'];

function pathMatches(path, entries) {
  return entries.some((e) => (e.endsWith('/') ? path.startsWith(e) : path === e));
}

function allowlistReason(path, line, index, text) {
  for (const e of ALLOWLIST) {
    if (!e.token.test(text)) continue;
    if (e.pre && !e.pre.test(line.slice(0, index))) continue;
    if (e.path && !pathMatches(path, e.path)) continue;
    return e.reason;
  }
  return null;
}

// ── Comment spans with the D-25 hash opener rule ─────────────────────────────
export function familyOf(path) {
  const ext = spansLib.extensionOf(path);
  if (ext === 'md') return 'markdown';
  if (ext === 'toml') return { hash: true };
  return spansLib.FAMILY_BY_EXT[ext] ?? null;
}

/**
 * The comment spans of one line, advancing `state`. For a hash family, a span the shared
 * classifier opens at a `#` that is neither at line start nor after whitespace or `;` is code
 * (`$#`, `${x#y}`): that `#` is masked and the line rescanned from the same state.
 */
export function lineSpans(line, fam, state) {
  if (!fam.hash) return spansLib.commentSpans(line, fam, state);
  let masked = line;
  for (;;) {
    const st = { ...state };
    const spans = spansLib.commentSpans(masked, fam, st);
    const bad = spans.find(([s]) => masked[s] === '#' && s > 0 && !/[\s;]/.test(masked[s - 1]));
    if (!bad) {
      Object.assign(state, st);
      return spans;
    }
    masked = masked.slice(0, bad[0]) + '\u0001' + masked.slice(bad[0] + 1);
  }
}

// ── Scanning ─────────────────────────────────────────────────────────────────
/** Every row match in one file, classified. */
export function scanText(path, text) {
  const fam = familyOf(path);
  const lines = text.split('\n');
  const state = { inBlockC: false, inBlockHtml: false, inTemplate: false, lineIndex: 0 };
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    state.lineIndex = i;
    const spans = fam && fam !== 'markdown' ? lineSpans(line, fam, state) : [];
    for (const row of ROWS) {
      for (const m of line.matchAll(row.re)) {
        let cls;
        let reason = null;
        if (fam === 'markdown') cls = 'markdown';
        else if (!spansLib.inSpans(m.index, spans)) cls = 'non-comment';
        else if (row.id === 'R1') cls = 'report-only';
        else if ((reason = allowlistReason(path, line, m.index, m[0]))) cls = 'allowlisted';
        else cls = 'comment';
        hits.push({
          path,
          line: i + 1,
          col: m.index + 1,
          row: row.id,
          name: row.name,
          scope: row.scope,
          cls,
          text: m[0],
          reason
        });
      }
    }
  }
  return hits;
}

function sortHits(hits) {
  return hits.sort(
    (a, b) =>
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      a.line - b.line ||
      a.col - b.col ||
      ROW_ORDER.get(a.row) - ROW_ORDER.get(b.row)
  );
}

function isExcluded(path) {
  return path.split('/').some((s) => EXCLUDED_SEGMENTS.has(s));
}

function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, base, out);
    else out.push(relative(base, full).split(sep).join('/'));
  }
  return out;
}

function listFiles(root, paths, fsWalk) {
  const scope = paths.length ? paths : DEFAULT_PATHS;
  let files;
  if (fsWalk) {
    files = walk(root).filter((f) => scope.some((p) => f === p || f.startsWith(p.replace(/\/$/, '') + '/')));
  } else {
    files = execFileSync('git', ['ls-files', '-z', '--', ...scope], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
      .split('\0')
      .filter(Boolean);
  }
  return files.filter((f) => !isExcluded(f)).sort();
}

export function scanTree(root, paths = [], { fsWalk = false } = {}) {
  const hits = [];
  for (const path of listFiles(root, paths, fsWalk)) {
    const full = join(root, path);
    if (!existsSync(full)) continue;
    const buf = readFileSync(full);
    if (buf.includes(0)) continue;
    hits.push(...scanText(path, buf.toString('utf8')));
  }
  return sortHits(hits);
}

// ── Output ───────────────────────────────────────────────────────────────────
const clean = (s) => s.replace(/[\t\r\n]/g, ' ');

function toTsv(hits, full = true) {
  const head = full ? 'path\tline\tcol\trow\tname\tscope\tclass\ttext\treason' : 'path\tline\trow\tclass\ttext';
  const rows = hits.map((h) =>
    full
      ? [h.path, h.line, h.col, h.row, h.name, h.scope, h.cls, clean(h.text), h.reason ?? ''].join('\t')
      : [h.path, h.line, h.row, h.cls, clean(h.text)].join('\t')
  );
  return [head, ...rows].join('\n') + '\n';
}

function treeOf(path) {
  const parts = path.split('/');
  return parts[0] === 'apps' ? parts.slice(0, 2).join('/') : parts[0];
}

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}
function lpad(s, n) {
  s = String(s);
  return s.length >= n ? s : ' '.repeat(n - s.length) + s;
}

function summarise(hits) {
  const out = [];
  const CLASSES = ['comment', 'allowlisted', 'report-only', 'non-comment', 'markdown'];
  out.push('Per row (occurrences):');
  out.push(
    '  ' + pad('row', 4) + pad('name', 19) + pad('scope', 13) + CLASSES.map((c) => lpad(c, 13)).join('') + lpad('total', 8)
  );
  for (const r of ROWS) {
    const rh = hits.filter((h) => h.row === r.id);
    out.push(
      '  ' +
        pad(r.id, 4) +
        pad(r.name, 19) +
        pad(r.scope, 13) +
        CLASSES.map((c) => lpad(rh.filter((h) => h.cls === c).length, 13)).join('') +
        lpad(rh.length, 8)
    );
  }
  const files = (hs) => new Set(hs.map((h) => h.path)).size;
  const lines = (hs) => new Set(hs.map((h) => `${h.path}:${h.line}`)).size;
  const g = hits.filter((h) => isGate(h.row));
  const gIn = g.filter((h) => h.cls === 'comment' || h.cls === 'allowlisted');
  const gGen = g.filter((h) => h.cls === 'comment');
  const gNon = g.filter((h) => h.cls === 'non-comment');
  const gMd = g.filter((h) => h.cls === 'markdown');
  out.push('');
  out.push('Gate rows G1-G10:');
  out.push(`  in comments      ${gIn.length} occurrences in ${files(gIn)} files (${lines(gIn)} distinct lines)`);
  out.push(`    genuine        ${gGen.length} occurrences in ${files(gGen)} files (${lines(gGen)} distinct lines)`);
  out.push(`    allowlisted    ${gIn.length - gGen.length}`);
  out.push(`  non-comment      ${gNon.length} occurrences in ${files(gNon)} files`);
  out.push(`  markdown         ${gMd.length} occurrences in ${files(gMd)} files`);
  out.push(`  total            ${g.length} occurrences in ${files(g)} files`);
  const e = hits.filter((h) => isEscape(h.row));
  const eIn = e.filter((h) => h.cls === 'comment' || h.cls === 'allowlisted');
  const eGen = e.filter((h) => h.cls === 'comment');
  out.push('');
  out.push('Escape rows E1-E8:');
  out.push(`  in comments      ${eIn.length} hits`);
  out.push(`    genuine        ${eGen.length} hits on ${lines(eGen)} distinct lines in ${files(eGen)} files`);
  out.push(`    allowlisted    ${eIn.length - eGen.length}`);
  const gFiles = new Set(gGen.map((h) => h.path));
  const newFiles = [...new Set(eGen.map((h) => h.path))].filter((p) => !gFiles.has(p));
  out.push(`    files with no genuine gate-row occurrence: ${newFiles.length}`);
  const all = hits.filter((h) => h.cls === 'comment');
  out.push('');
  out.push(
    `Genuine comment occurrences, gate and escape rows: ${all.length} on ${lines(all)} distinct lines in ${files(all)} files`
  );
  out.push('');
  out.push('Per tree (gate genuine / escape genuine / allowlisted / non-comment / markdown):');
  const trees = [...new Set(hits.map((h) => treeOf(h.path)))].sort();
  for (const t of trees) {
    const th = hits.filter((h) => treeOf(h.path) === t);
    const gg = th.filter((h) => isGate(h.row) && h.cls === 'comment');
    const eg = th.filter((h) => isEscape(h.row) && h.cls === 'comment');
    out.push(
      '  ' +
        pad(t, 16) +
        lpad(`${gg.length}/${files(gg)}f`, 10) +
        lpad(`${eg.length}/${files(eg)}f`, 10) +
        lpad(th.filter((h) => h.cls === 'allowlisted').length, 6) +
        lpad(th.filter((h) => h.cls === 'non-comment').length, 7) +
        lpad(th.filter((h) => h.cls === 'markdown').length, 7)
    );
  }
  const al = hits.filter((h) => h.cls === 'allowlisted');
  out.push('');
  out.push(`Allowlisted (${al.length}):`);
  for (const h of al) out.push(`  ${h.path}:${h.line} ${h.row} ${h.text} -- ${h.reason}`);
  return out.join('\n');
}

function byTree(hits) {
  const out = ['Genuine comment occurrences per file (gate + escape), grouped by tree:'];
  const gen = hits.filter((h) => h.cls === 'comment');
  const trees = [...new Set(gen.map((h) => treeOf(h.path)))].sort();
  for (const t of trees) {
    const th = gen.filter((h) => treeOf(h.path) === t);
    out.push(`  ${t}: ${th.length} in ${new Set(th.map((h) => h.path)).size} files`);
    const perFile = new Map();
    for (const h of th) {
      const c = perFile.get(h.path) ?? { g: 0, e: 0 };
      if (isGate(h.row)) c.g++;
      else c.e++;
      perFile.set(h.path, c);
    }
    for (const [p, c] of perFile) out.push(`    ${lpad(c.g, 3)} gate ${lpad(c.e, 3)} escape  ${p}`);
  }
  return out.join('\n');
}

// ── Citations (D-26) ─────────────────────────────────────────────────────────
const CITE_RE = /((?:[\w.@+\-()[\]]+\/)*[\w@+\-()[\]][\w.@+\-()[\]]*\.[A-Za-z]{1,6}):(\d+)(?:-(\d+))?(?![\d])/g;
const CITE_SOURCE_TREES = ['apps', 'packages', 'tests', 'infra', 'scripts'];
const EXEMPT_PREFIXES = ['.planning/', '.claude/', '.agents/'];

function git(root, args, opts = {}) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
}

function trackedFiles(root) {
  return git(root, ['ls-files', '-z']).split('\0').filter(Boolean);
}

function citationSources(tracked) {
  return tracked.filter(
    (f) =>
      !isExcluded(f) &&
      (CITE_SOURCE_TREES.some((t) => f.startsWith(t + '/')) ||
        (f.endsWith('.md') && f !== 'CLAUDE.md' && !EXEMPT_PREFIXES.some((p) => f.startsWith(p))))
  );
}

function resolveTargets(cited, tracked, byBase) {
  const clean = cited.replace(/^\.\//, '');
  if (!clean.includes('/')) return byBase.get(clean) ?? [];
  return tracked.filter((f) => f === clean || f.endsWith('/' + clean));
}

export function findCitations(root, readSource = (p) => readFileSync(join(root, p), 'utf8')) {
  const tracked = trackedFiles(root);
  const byBase = new Map();
  for (const f of tracked) {
    const b = f.split('/').pop();
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(f);
  }
  const out = [];
  for (const src of citationSources(tracked)) {
    let text;
    try {
      text = readSource(src);
    } catch {
      continue;
    }
    if (text == null || text.includes('\0')) continue;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(CITE_RE)) {
        const targets = resolveTargets(m[1], tracked, byBase);
        if (!targets.length) continue;
        const from = Number(m[2]);
        const to = m[3] ? Number(m[3]) : from;
        out.push({ src, srcLine: i + 1, cited: m[1], from, to, raw: m[0], targets });
      }
    }
  }
  return out;
}

/** Parse `git diff -U0` hunks into [{ oldStart, oldCount, newStart, newCount }]. */
function hunksOf(diff) {
  const hunks = [];
  for (const m of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    hunks.push({
      oldStart: Number(m[1]),
      oldCount: m[2] === undefined ? 1 : Number(m[2]),
      newStart: Number(m[3]),
      newCount: m[4] === undefined ? 1 : Number(m[4])
    });
  }
  return hunks;
}

/** Map an old line number through the hunks: a number, or null when the line sits in a changed block whose line count changed or was deleted. */
export function mapLine(L, hunks) {
  let delta = 0;
  for (const h of hunks) {
    // a pure insertion (oldCount 0) sits after old line oldStart
    if (h.oldCount === 0) {
      if (h.oldStart < L) delta += h.newCount;
      continue;
    }
    const end = h.oldStart + h.oldCount - 1;
    if (L < h.oldStart) break;
    if (L <= end) {
      if (h.oldCount === h.newCount) return L - h.oldStart + h.newStart;
      return null;
    }
    delta += h.newCount - h.oldCount;
  }
  return L + delta;
}

function runCitations(root, base) {
  if (!base) {
    const cites = findCitations(root);
    for (const c of cites) console.log(`${c.src}:${c.srcLine}\t${c.raw}\t-> ${c.targets.join(', ')}`);
    console.log(`\n${cites.length} citations into ${new Set(cites.flatMap((c) => c.targets)).size} tracked files`);
    return 0;
  }
  const changed = new Set(git(root, ['diff', '--name-only', base]).split('\n').filter(Boolean));
  const baseCites = findCitations(root, (p) => {
    try {
      return git(root, ['show', `${base}:${p}`], { stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      return null;
    }
  }).filter((c) => c.targets.some((t) => changed.has(t)));
  const nowCites = findCitations(root);
  const nowKeys = new Set(nowCites.map((c) => `${c.src}\t${c.cited}\t${c.from}\t${c.to}`));
  const hunkCache = new Map();
  let failures = 0;
  for (const c of baseCites) {
    for (const t of c.targets.filter((x) => changed.has(x))) {
      if (!hunkCache.has(t)) hunkCache.set(t, hunksOf(git(root, ['diff', '-U0', base, '--', t])));
      const hunks = hunkCache.get(t);
      const nf = mapLine(c.from, hunks);
      const nt = mapLine(c.to, hunks);
      if (nf === c.from && nt === c.to) continue;
      if (nf !== null && nt !== null && nowKeys.has(`${c.src}\t${c.cited}\t${nf}\t${nt}`)) {
        console.log(`updated  ${c.src}:${c.srcLine} ${c.raw} -> ${t} now ${nf}${nt !== nf ? '-' + nt : ''}`);
        continue;
      }
      failures++;
      const where = nf === null || nt === null ? 'cited line deleted or its block changed line count' : `now at ${nf}${nt !== nf ? '-' + nt : ''}`;
      console.log(`BROKEN   ${c.src}:${c.srcLine} ${c.raw} -> ${t}: ${where}`);
    }
  }
  console.log(`\n${baseCites.length} citations into changed files checked; ${failures} broken`);
  return failures ? 1 : 0;
}

// ── Self-test ────────────────────────────────────────────────────────────────
function canonicalRows() {
  const text = readFileSync(join(PHASE_DIR, '255-CONTEXT.md'), 'utf8');
  const rows = [];
  for (const line of text.split('\n')) {
    const m = /^- ([GRE]\d+) · ([\w-]+) · ([a-z0-9 ]+?) · `(.+)`$/.exec(line);
    if (!m) continue;
    const lit = m[4];
    const last = lit.lastIndexOf('/');
    rows.push({ id: m[1], name: m[2], scope: m[3], source: lit.slice(1, last), flags: lit.slice(last + 1) });
  }
  return rows;
}

function selfTest() {
  const failures = [];
  // 1. ROWS equal to the canonical table
  const canon = canonicalRows();
  if (canon.length !== 19) failures.push(`canonical table: expected 19 lines in 255-CONTEXT.md, parsed ${canon.length}`);
  for (const c of canon) {
    const r = ROWS.find((x) => x.id === c.id);
    if (!r) failures.push(`canonical row ${c.id} has no ROWS entry`);
    else if (r.re.source !== c.source || r.re.flags !== c.flags || r.name !== c.name || r.scope !== c.scope)
      failures.push(`ROWS ${c.id} differs from the canonical line (${r.re.source}/${r.re.flags} vs ${c.source}/${c.flags})`);
  }
  for (const r of ROWS) if (!canon.find((c) => c.id === r.id)) failures.push(`ROWS ${r.id} is not in the canonical table`);

  // 2. Fixture tree against the expected TSV
  const fx = join(TOOLS_DIR, 'fixtures/census');
  const got = toTsv(scanTree(join(fx, 'tree'), [], { fsWalk: true }), false);
  const want = readFileSync(join(fx, 'tree.expected.tsv'), 'utf8');
  const norm = (s) => s.trim().split('\n').slice(1).sort();
  const g = norm(got);
  const w = norm(want);
  for (const l of w) if (!g.includes(l)) failures.push(`fixture: missing  ${l}`);
  for (const l of g) if (!w.includes(l)) failures.push(`fixture: extra    ${l}`);

  // 3. --assert-zero exit statuses
  const self = fileURLToPath(import.meta.url);
  const az = (dir) =>
    spawnSync(process.execPath, [self, '--root', join(fx, dir), '--assert-zero'], { encoding: 'utf8' }).status;
  const azTree = az('tree');
  if (azTree !== 1) failures.push(`--assert-zero on the fixture tree: exit ${azTree}, expected 1`);
  const azClean = az('clean');
  if (azClean !== 0) failures.push(`--assert-zero on the clean fixture: exit ${azClean}, expected 0`);

  // 4. Citation check in a throwaway repository
  const dir = mkdtempSync(join(tmpdir(), 'census-cite-'));
  try {
    const sh = (args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    sh(['init', '-q']);
    sh(['config', 'user.email', 'census@example.invalid']);
    sh(['config', 'user.name', 'census']);
    const target = Array.from({ length: 12 }, (_, i) => (i === 2 ? '# a comment block' : `echo ${i + 1}`)).join('\n') + '\n';
    execFileSync('mkdir', ['-p', join(dir, 'tests'), join(dir, 'scripts')]);
    writeFileSync(join(dir, 'tests/run.sh'), target);
    writeFileSync(join(dir, 'scripts/check.mjs'), '// mirrors tests/run.sh:8 and run.sh:9-10\nexport {};\n');
    sh(['add', '-A']);
    sh(['commit', '-q', '-m', 'base']);
    const check = () =>
      spawnSync(process.execPath, [self, '--citations', '--check', 'HEAD'], { cwd: dir, encoding: 'utf8' }).status;
    // same line count: rewrite the comment in place
    writeFileSync(join(dir, 'tests/run.sh'), target.replace('# a comment block', '# the block, rewritten'));
    const same = check();
    if (same !== 0) failures.push(`--citations --check, block kept its line count: exit ${same}, expected 0`);
    // grown by one line
    writeFileSync(join(dir, 'tests/run.sh'), target.replace('# a comment block', '# the block\n# grew'));
    const grown = check();
    if (grown !== 1) failures.push(`--citations --check, block grew by one line: exit ${grown}, expected 1`);
    // grown, but the citation updated in the same change
    writeFileSync(join(dir, 'scripts/check.mjs'), '// mirrors tests/run.sh:9 and run.sh:10-11\nexport {};\n');
    const updated = check();
    if (updated !== 0) failures.push(`--citations --check, citation updated with the block: exit ${updated}, expected 0`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(failures.length ? `census self-test: ${failures.length} failure(s)` : 'census self-test: all checks passed');
  return failures.length ? 1 : 0;
}

// ── CLI ──────────────────────────────────────────────────────────────────────
function main(argv) {
  const opts = { paths: [], mode: 'tables' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts.paths = argv.slice(i + 1);
      break;
    } else if (a === '--root') opts.root = argv[++i];
    else if (a === '--tsv') opts.tsv = argv[++i];
    else if (a === '--by-tree') opts.byTree = true;
    else if (a === '--list') opts.mode = 'list';
    else if (a === '--assert-zero') opts.mode = 'assert-zero';
    else if (a === '--citations') opts.mode = 'citations';
    else if (a === '--check') opts.check = argv[++i];
    else if (a === '--self-test') opts.mode = 'self-test';
    else {
      console.error(`census: unknown argument ${a}`);
      return 2;
    }
    if ((a === '--root' || a === '--tsv' || a === '--check') && !argv[i]) {
      console.error(`census: ${a} needs a value`);
      return 2;
    }
  }
  if (opts.mode === 'self-test') return selfTest();
  let root = opts.root;
  const fsWalk = Boolean(opts.root);
  if (!root) {
    try {
      root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    } catch {
      console.error('census: not inside a git repository (use --root <dir>)');
      return 2;
    }
  }
  if (opts.mode === 'citations') return runCitations(root, opts.check);
  const hits = scanTree(root, opts.paths, { fsWalk });
  if (opts.tsv) writeFileSync(opts.tsv, toTsv(hits));
  if (opts.mode === 'list') {
    for (const h of hits.filter((x) => x.cls === 'comment')) console.log(`${h.path}:${h.line}\t${h.row} ${h.name}\t${clean(h.text)}`);
    return 0;
  }
  if (opts.mode === 'assert-zero') {
    const bad = hits.filter((h) => h.cls === 'comment');
    for (const h of bad) console.log(`${h.path}:${h.line}\t${h.row} ${h.name}\t${clean(h.text)}`);
    console.log(`${bad.length} comment occurrence(s) of gate or escape rows`);
    return bad.length ? 1 : 0;
  }
  console.log(summarise(hits));
  if (opts.byTree) console.log('\n' + byTree(hits));
  return 0;
}

process.exitCode = main(process.argv.slice(2));
