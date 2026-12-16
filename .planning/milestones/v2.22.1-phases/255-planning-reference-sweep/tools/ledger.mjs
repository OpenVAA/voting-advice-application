#!/usr/bin/env node
/**
 * Phase 255 rewrite ledger (255-CONTEXT.md D-07, D-28).
 *
 * Usage:
 *   ledger.mjs extract --base <ref> --head <ref> --plan 255-NN --out <file> [-- <paths...>]
 *   ledger.mjs replay --ledger <file...> [--root <dir>] [--apply] [-- <paths...>]
 *   ledger.mjs resolve --ledger <file.json...> <path...>
 *   ledger.mjs simulate --ledger <file...> --branch <ref> [--branch <ref>...] [--tsv <file>]
 *   ledger.mjs verify --ledger <file...> --base <ref> --head <ref>
 *   ledger.mjs --self-test [--only <group,...>]
 *
 * A ledger is a JSON array of entries, one per change run of `git diff -U0 <base> <head>`:
 *   { plan, path, line, before: [<=3 lines], old: [lines], new: [lines], after: [<=3 lines],
 *     eol: "lf" | "crlf", finalNewline: boolean }
 * `line` is the 1-based base line of `old[0]`. `before` and `after` are read from the base file.
 * A run with no removed lines is widened by the preceding base line (at file start, the
 * following one) on both sides, so `old` is never empty. Lines carry no line ending: a replay
 * writes the target's own ending, and a run ending at the last line of a file keeps the head's
 * final-newline state.
 *
 * Exit: 0 success, 1 a refusal, a non-applied entry or a failed check, 2 usage error.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const TOOLS_DIR = dirname(SELF);
const COMMENTS_ONLY = join(TOOLS_DIR, 'comments-only.mjs');
const FIXTURES = join(TOOLS_DIR, 'fixtures/ledger');
const SCOPE = ['apps', 'packages', 'tests', 'infra'];
const MIGRATIONS = 'apps/supabase/supabase/migrations/';
const EXEMPT_TREES = ['.planning/', '.claude/', '.agents/'];
const EXEMPT_FILES = ['CLAUDE.md'];
const STATUSES = ['applied', 'already', 'drifted', 'ambiguous', 'missing-file'];

class UsageError extends Error {}

// ── git ──────────────────────────────────────────────────────────────────────
function git(cwd, args, opts = {}) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}
function gitBuffer(cwd, args) {
  return execFileSync('git', args, { cwd, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}
function toplevel(cwd = process.cwd()) {
  return git(cwd, ['rev-parse', '--show-toplevel']).trim();
}
function verifyRef(cwd, ref, flag) {
  try {
    git(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  } catch {
    throw new UsageError(`unknown ${flag} ref ${ref}`);
  }
}

// ── Lines ────────────────────────────────────────────────────────────────────
/**
 * Splits text into `{ text, end }` lines, `end` being '\r\n', '\n' or '' (a last line without a
 * newline, whose text keeps any '\r'). Joining every `text + end` gives the input back.
 */
function splitLines(text) {
  const lines = [];
  let i = 0;
  while (i < text.length) {
    const j = text.indexOf('\n', i);
    if (j === -1) {
      lines.push({ text: text.slice(i), end: '' });
      break;
    }
    const crlf = j > i && text[j - 1] === '\r';
    lines.push({ text: text.slice(i, crlf ? j - 1 : j), end: crlf ? '\r\n' : '\n' });
    i = j + 1;
  }
  return lines;
}
const joinLines = (lines) => lines.map((l) => l.text + l.end).join('');
const finalNewlineOf = (lines) => lines.length === 0 || lines[lines.length - 1].end !== '';
function dominantEol(lines, fallback) {
  let crlf = 0;
  let lf = 0;
  for (const l of lines) {
    if (l.end === '\r\n') crlf++;
    else if (l.end === '\n') lf++;
  }
  if (!crlf && !lf) return fallback;
  return crlf > lf ? '\r\n' : '\n';
}

// ── Paths ────────────────────────────────────────────────────────────────────
function exemptReason(p) {
  const q = p.replace(/^\.\//, '');
  const dir = q.endsWith('/') ? q : `${q}/`;
  if (q.startsWith(MIGRATIONS) || dir === MIGRATIONS) return 'under the migrations prefix';
  if (EXEMPT_TREES.some((t) => q.startsWith(t) || dir === t)) return 'in an exempt planning tree';
  if (EXEMPT_FILES.includes(q)) return 'an exempt planning file';
  return null;
}
const underAny = (path, prefixes) =>
  !prefixes.length || prefixes.some((p) => {
    const q = p.replace(/^\.\//, '').replace(/\/$/, '');
    return q === '' || q === '.' || path === q || path.startsWith(`${q}/`);
  });

// ── Extract ──────────────────────────────────────────────────────────────────
/** One entry per `-U0` hunk (one change run each), context from the base file (D-28). */
function entriesFor(plan, path, baseText, headText, diffText) {
  const B = splitLines(baseText);
  const H = splitLines(headText);
  const eol = dominantEol(B, dominantEol(H, '\n')) === '\r\n' ? 'crlf' : 'lf';
  const finalNewline = finalNewlineOf(H);
  const text = (l) => l.text;
  const out = [];
  for (const m of diffText.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const a = Number(m[1]);
    const b = m[2] === undefined ? 1 : Number(m[2]);
    const c = Number(m[3]);
    const d = m[4] === undefined ? 1 : Number(m[4]);
    let start;
    let old;
    let nw;
    if (b > 0) {
      start = a - 1;
      old = B.slice(start, start + b);
      nw = d > 0 ? H.slice(c - 1, c - 1 + d) : [];
    } else {
      const added = H.slice(c - 1, c - 1 + d);
      if (B.length === 0) throw new Error(`${path}: an addition to an empty file has no line to anchor it`);
      if (a > 0) {
        start = a - 1;
        old = [B[start]];
        nw = [B[start], ...added];
      } else {
        start = 0;
        old = [B[0]];
        nw = [...added, B[0]];
      }
    }
    const end = start + old.length;
    out.push({
      plan,
      path,
      line: start + 1,
      before: B.slice(Math.max(0, start - 3), start).map(text),
      old: old.map(text),
      new: nw.map(text),
      after: B.slice(end, end + 3).map(text),
      eol,
      finalNewline
    });
  }
  return out;
}

function extractMode(opts) {
  for (const k of ['base', 'head', 'plan', 'out']) if (!opts[k]) throw new UsageError(`extract needs --${k}`);
  if (!/^\d{3}-\d{2}$/.test(opts.plan)) throw new UsageError(`--plan must look like 255-NN, got ${opts.plan}`);
  const top = toplevel();
  verifyRef(top, opts.base, '--base');
  verifyRef(top, opts.head, '--head');
  const paths = opts.paths.length ? opts.paths : SCOPE;
  for (const p of paths) {
    const why = exemptReason(p);
    if (why) {
      console.log(`extract: refused: ${p} is ${why}`);
      return 1;
    }
  }
  const proof = spawnSync(process.execPath, [COMMENTS_ONLY, '--base', opts.base, '--head', opts.head, '--', ...paths], {
    cwd: top,
    encoding: 'utf8'
  });
  if (proof.status !== 0) {
    process.stdout.write(proof.stdout + proof.stderr);
    console.log(`extract: refused: comments-only.mjs exit ${proof.status} over ${opts.base}..${opts.head}; no ledger written`);
    return 1;
  }
  const changed = git(top, ['diff', '--name-only', '--no-renames', '-z', opts.base, opts.head, '--', ...paths])
    .split('\0')
    .filter(Boolean)
    .sort();
  for (const p of changed) {
    const why = exemptReason(p);
    if (why) {
      console.log(`extract: refused: ${p} is ${why}`);
      return 1;
    }
  }
  const entries = [];
  for (const p of changed) {
    const baseText = git(top, ['show', `${opts.base}:${p}`]);
    const headText = git(top, ['show', `${opts.head}:${p}`]);
    const diff = git(top, ['diff', '-U0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', opts.base, opts.head, '--', p]);
    entries.push(...entriesFor(opts.plan, p, baseText, headText, diff));
  }
  const out = resolve(process.cwd(), opts.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(entries, null, 2) + '\n');
  console.log(`extract: ${entries.length} entries in ${changed.length} file(s) -> ${opts.out}`);
  return 0;
}

// ── Replay ───────────────────────────────────────────────────────────────────
function loadLedgers(files) {
  const entries = [];
  for (const f of files) {
    let data;
    try {
      data = JSON.parse(readFileSync(f, 'utf8'));
    } catch (err) {
      throw new UsageError(`cannot read ledger ${f}: ${err.message}`);
    }
    if (!Array.isArray(data)) throw new UsageError(`ledger ${f} is not a JSON array`);
    for (const e of data) {
      const lists = ['before', 'old', 'new', 'after'];
      const ok =
        e &&
        typeof e.plan === 'string' &&
        typeof e.path === 'string' &&
        lists.every((k) => Array.isArray(e[k]) && e[k].every((s) => typeof s === 'string')) &&
        e.old.length > 0 &&
        (e.eol === 'lf' || e.eol === 'crlf') &&
        typeof e.finalNewline === 'boolean';
      if (!ok) throw new UsageError(`ledger ${f} holds a malformed entry: ${JSON.stringify(e).slice(0, 200)}`);
      entries.push(e);
    }
  }
  return entries;
}

function seqAt(lines, pos, seq) {
  if (pos < 0 || pos + seq.length > lines.length) return false;
  for (let k = 0; k < seq.length; k++) if (lines[pos + k].text !== seq[k]) return false;
  return true;
}
function positionsOf(lines, seq) {
  const out = [];
  for (let p = 0; p + seq.length <= lines.length; p++) if (seqAt(lines, p, seq)) out.push(p);
  return out;
}
/** Context lines that agree, counted outward from the block on each side until the first mismatch. */
function contextScore(lines, pos, len, e) {
  let s = 0;
  for (let k = 0; k < e.before.length; k++) {
    const li = pos - 1 - k;
    if (li < 0 || lines[li].text !== e.before[e.before.length - 1 - k]) break;
    s++;
  }
  for (let k = 0; k < e.after.length; k++) {
    const li = pos + len + k;
    if (li >= lines.length || lines[li].text !== e.after[k]) break;
    s++;
  }
  return s;
}

/** Classifies one entry against the target lines: applied (with its position), already, drifted or ambiguous. */
function classify(lines, e) {
  const best = (seq) => {
    let top = -1;
    let at = [];
    for (const p of positionsOf(lines, seq)) {
      const s = contextScore(lines, p, seq.length, e);
      if (s > top) {
        top = s;
        at = [p];
      } else if (s === top) at.push(p);
    }
    return { top, at };
  };
  const o = best(e.old);
  const n = best(e.new);
  const noContext = e.before.length + e.after.length === 0;
  if (o.at.length === 0) return n.at.length && (n.top > 0 || noContext) ? { status: 'already', pos: n.at[0] } : { status: 'drifted' };
  if (n.at.length && n.top > o.top) return { status: 'already', pos: n.at[0] };
  if (o.at.length !== 1) return { status: 'ambiguous' };
  return { status: 'applied', pos: o.at[0] };
}

/**
 * Applies the entries of one path to its text: plan by plan in plan order, and within a plan every
 * match located on the plan's input and applied bottom-up. `accept(entry)`, when given, limits
 * which entries are applied (the others report `skipped`).
 */
function applyToText(text, entries, accept) {
  let lines = splitLines(text);
  const results = [];
  const plans = [...new Set(entries.map((e) => e.plan))].sort();
  for (const plan of plans) {
    const group = entries.filter((e) => e.plan === plan);
    const rs = group.map((e) => (accept && !accept(e) ? { e, status: 'skipped' } : { e, ...classify(lines, e) }));
    const applied = rs.filter((r) => r.status === 'applied').sort((x, y) => y.pos - x.pos);
    let floor = Infinity;
    const out = lines.slice();
    const eol = dominantEol(lines, group[0].eol === 'crlf' ? '\r\n' : '\n');
    for (const r of applied) {
      const len = r.e.old.length;
      if (r.pos + len > floor) {
        r.status = 'ambiguous';
        r.detail = 'overlaps another entry';
        continue;
      }
      floor = r.pos;
      const atEnd = r.pos + len === lines.length && r.e.after.length === 0;
      const newLines = r.e.new.map((t) => ({ text: t, end: eol }));
      if (atEnd) {
        const lastEnd = lines[lines.length - 1].end;
        const ending = r.e.finalNewline ? lastEnd || eol : '';
        if (newLines.length) newLines[newLines.length - 1].end = ending;
        else if (r.pos > 0) out[r.pos - 1] = { ...out[r.pos - 1], end: ending };
      }
      out.splice(r.pos, len, ...newLines);
    }
    lines = out;
    results.push(...rs);
  }
  return { text: joinLines(lines), results };
}

/** `comments-only.mjs --pair` on two texts written to a scratch directory. */
function commentsOnlyPair(path, before, after) {
  const ext = path.split('/').pop().split('.').pop();
  const dir = mkdtempSync(join(tmpdir(), 'ledger-pair-'));
  try {
    const b = join(dir, `before.${ext}`);
    const a = join(dir, `after.${ext}`);
    writeFileSync(b, before);
    writeFileSync(a, after);
    const r = spawnSync(process.execPath, [COMMENTS_ONLY, '--pair', b, a, '--as', ext], { encoding: 'utf8' });
    return { ok: r.status === 0, detail: `${r.stdout}${r.stderr}`.trim().replaceAll(dir, '<scratch>') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const groupByPath = (entries) => {
  const by = new Map();
  for (const e of entries) {
    if (!by.has(e.path)) by.set(e.path, []);
    by.get(e.path).push(e);
  }
  return new Map([...by].sort((x, y) => (x[0] < y[0] ? -1 : 1)));
};

/**
 * Replays the entries onto the files under `root`. Writes only with `apply`; every written file is
 * checked with `comments-only.mjs --pair` against its pre-replay content and restored on failure.
 */
function replayTree({ entries, root, apply, paths = [], log = console.log }) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const reverted = [];
  for (const [path, group] of groupByPath(entries)) {
    if (!underAny(path, paths)) continue;
    const file = join(root, path);
    if (!existsSync(file)) {
      for (const e of group) {
        counts['missing-file']++;
        log(`missing-file ${path}:${e.line ?? '?'} (${e.plan})`);
      }
      continue;
    }
    const before = readFileSync(file, 'utf8');
    const { text: after, results } = applyToText(before, group);
    for (const r of results) {
      counts[r.status]++;
      const line = r.status === 'applied' || r.status === 'already' ? r.pos + 1 : (r.e.line ?? '?');
      log(`${r.status.padEnd(12)} ${path}:${line} (${r.e.plan})${r.detail ? ` ${r.detail}` : ''}`);
    }
    if (!apply || after === before) continue;
    writeFileSync(file, after);
    const proof = commentsOnlyPair(path, before, after);
    if (!proof.ok) {
      writeFileSync(file, before);
      reverted.push(path);
      log(`REVERTED     ${path}: comments-only --pair failed, pre-replay content restored: ${proof.detail}`);
    }
  }
  return { counts, reverted };
}

function replayMode(opts) {
  if (!opts.ledger) throw new UsageError('replay needs --ledger <file...>');
  const entries = loadLedgers(opts.ledger);
  const root = opts.root ? resolve(process.cwd(), opts.root) : toplevel();
  const { counts, reverted } = replayTree({ entries, root, apply: Boolean(opts.apply), paths: opts.paths });
  console.log(`\n${STATUSES.map((s) => `${s} ${counts[s]}`).join(', ')}${reverted.length ? `, reverted ${reverted.length}` : ''}${opts.apply ? '' : ' (dry run)'}`);
  const clean = counts.drifted + counts.ambiguous + counts['missing-file'] + reverted.length === 0;
  return clean ? 0 : 1;
}

// ── Merge helpers ────────────────────────────────────────────────────────────
/** `git merge-file -p` on three texts in a scratch directory; conflicts = the number of marker blocks. */
function mergeFile(current, base, other, labels = ['branch', 'merge base', 'upstream']) {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-merge-'));
  try {
    const files = ['current', 'base', 'other'].map((n) => join(dir, n));
    writeFileSync(files[0], current);
    writeFileSync(files[1], base);
    writeFileSync(files[2], other);
    const r = spawnSync('git', ['merge-file', '-p', '--quiet', '-L', labels[0], '-L', labels[1], '-L', labels[2], ...files], {
      cwd: dir,
      encoding: 'utf8',
      maxBuffer: 1 << 28
    });
    if (r.status === null || r.status < 0 || r.status > 127) throw new Error(`git merge-file failed: ${r.stderr}`);
    return { text: r.stdout, conflicts: (r.stdout.match(/^<<<<<<< /gm) || []).length };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Applies the ledger to the branch side, and to the merge base only the entries that applied (or
 * were already in place) on the branch side. A swept block the branch left as written then merges
 * cleanly; a swept block the branch edited keeps its original text in the base, so the branch's
 * edit and the sweep's rewrite still meet as a conflict.
 */
function normalise(branchText, baseText, entries) {
  const b = applyToText(branchText, entries);
  const kept = new Set(b.results.filter((r) => r.status === 'applied' || r.status === 'already').map((r) => r.e));
  const m = applyToText(baseText, entries, (e) => kept.has(e));
  return { branch: b.text, base: m.text, results: b.results };
}

const lineOf = (r) => (r.status === 'applied' || r.status === 'already' ? r.pos + 1 : (r.e.line ?? '?'));

// ── Resolve ──────────────────────────────────────────────────────────────────
function resolveMode(opts) {
  const args = [...(opts.ledger ?? []), ...opts.paths];
  const ledgers = args.filter((a) => a.endsWith('.json'));
  const paths = args.filter((a) => !a.endsWith('.json'));
  if (!ledgers.length || !paths.length) throw new UsageError('resolve needs --ledger <file.json...> <path...>');
  const entries = loadLedgers(ledgers);
  const top = toplevel();
  const gitDir = git(top, ['rev-parse', '--absolute-git-dir']).trim();
  const picking = ['rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD'].some((f) => existsSync(join(gitDir, f)));
  // In a rebase or cherry-pick, stage 2 is the upstream being built on and stage 3 the branch commit.
  const [branchStage, upstreamStage] = picking ? [3, 2] : [2, 3];
  let failed = 0;
  for (const arg of paths) {
    const path = relative(top, resolve(process.cwd(), arg)).split(sep).join('/');
    const stages = new Set(
      git(top, ['ls-files', '-u', '-z', '--', path])
        .split('\0')
        .filter(Boolean)
        .map((l) => Number(/^\d+ [0-9a-f]+ (\d)\t/.exec(l)?.[1]))
    );
    if (![1, 2, 3].every((s) => stages.has(s))) {
      console.log(`not-resolved ${path}: no three-stage conflict (stages: ${[...stages].sort().join(',') || 'none'})`);
      failed++;
      continue;
    }
    const group = entries.filter((e) => e.path === path);
    if (!group.length) {
      console.log(`not-resolved ${path}: the ledgers hold no entry for it`);
      failed++;
      continue;
    }
    const blob = (s) => git(top, ['show', `:${s}:${path}`]);
    const base = blob(1);
    const branch = blob(branchStage);
    const upstream = blob(upstreamStage);
    const n = normalise(branch, base, group);
    for (const r of n.results) console.log(`  ${r.status.padEnd(12)} ${path}:${lineOf(r)} (${r.e.plan}) on the branch side`);
    let proofFailed = false;
    for (const [side, before, after] of [
      ['branch side', branch, n.branch],
      ['merge base', base, n.base]
    ]) {
      if (before === after) continue;
      const proof = commentsOnlyPair(path, before, after);
      if (!proof.ok) {
        console.log(`not-resolved ${path}: the ledger changed more than comments on the ${side}: ${proof.detail}`);
        proofFailed = true;
      }
    }
    if (proofFailed) {
      failed++;
      continue;
    }
    const merged = mergeFile(n.branch, n.base, upstream, [
      `branch (stage ${branchStage}, ledger applied)`,
      'merge base (ledger applied)',
      `upstream (stage ${upstreamStage})`
    ]);
    writeFileSync(join(top, path), merged.text);
    if (merged.conflicts === 0) {
      git(top, ['add', '--', path]);
      console.log(`resolved     ${path}: merged cleanly and staged`);
    } else {
      console.log(`conflict     ${path}: ${merged.conflicts} conflict hunk(s) remain, marked and not staged`);
      failed++;
    }
  }
  return failed ? 1 : 0;
}

// ── Simulate ─────────────────────────────────────────────────────────────────
function simulateMode(opts) {
  if (!opts.ledger || !opts.branch) throw new UsageError('simulate needs --ledger <file...> and --branch <ref>');
  const entries = loadLedgers(opts.ledger);
  const top = toplevel();
  for (const ref of opts.branch) verifyRef(top, ref, '--branch');
  const byPath = groupByPath(entries);
  const tsv = [];
  for (const ref of opts.branch) {
    const mb = git(top, ['merge-base', 'HEAD', ref]).trim();
    const changed = new Set(git(top, ['diff', '--name-only', '--no-renames', '-z', mb, ref]).split('\0').filter(Boolean));
    const blob = (r, p) => {
      try {
        return git(top, ['show', `${r}:${p}`]);
      } catch {
        return null;
      }
    };
    const rows = [];
    for (const [path, group] of byPath) {
      if (!changed.has(path)) continue;
      const br = blob(ref, path);
      const base = blob(mb, path);
      const head = blob('HEAD', path);
      if (br === null || base === null || head === null) {
        rows.push({ path, raw: 'NA', normalised: 'NA', note: 'absent on one side' });
        continue;
      }
      const raw = mergeFile(br, base, head).conflicts;
      const n = normalise(br, base, group);
      rows.push({ path, raw, normalised: mergeFile(n.branch, n.base, head).conflicts });
    }
    console.log(`== ${ref} (merge base ${mb.slice(0, 9)}, HEAD ${git(top, ['rev-parse', '--short=9', 'HEAD']).trim()}) ==`);
    if (rows.length) {
      console.log(`${'path'.padEnd(72)} changed  raw  normalised`);
      for (const r of rows) console.log(`${r.path.padEnd(72)} yes      ${String(r.raw).padStart(3)}  ${String(r.normalised).padStart(10)}${r.note ? `  ${r.note}` : ''}`);
    }
    const sum = (k) => rows.reduce((s, r) => s + (typeof r[k] === 'number' ? r[k] : 0), 0);
    console.log(
      `total: ${byPath.size} ledger path(s), ${rows.length} changed by the branch, raw ${sum('raw')} conflict hunk(s), normalised ${sum('normalised')}\n`
    );
    for (const r of rows) tsv.push([ref, r.path, 'yes', r.raw, r.normalised].join('\t'));
  }
  if (opts.tsv) writeFileSync(resolve(process.cwd(), opts.tsv), ['branch\tpath\tchanged\traw\tnormalised', ...tsv].join('\n') + '\n');
  return 0;
}

// ── Verify ───────────────────────────────────────────────────────────────────
function verifyMode(opts) {
  for (const k of ['ledger', 'base', 'head']) if (!opts[k]) throw new UsageError(`verify needs --${k}`);
  const entries = loadLedgers(opts.ledger);
  const top = toplevel();
  verifyRef(top, opts.base, '--base');
  verifyRef(top, opts.head, '--head');
  const paths = [...groupByPath(entries).keys()];
  if (!paths.length) {
    console.log('verify: the ledgers hold no entry; nothing is verified');
    return 1;
  }
  const scratch = mkdtempSync(join(tmpdir(), 'ledger-verify-'));
  try {
    let tar;
    try {
      tar = gitBuffer(top, ['archive', '--format=tar', opts.base, '--', ...paths]);
    } catch (err) {
      console.log(`verify: git archive ${opts.base} failed: ${String(err.stderr || err.message).trim()}`);
      return 1;
    }
    execFileSync('tar', ['-x', '-C', scratch], { input: tar, maxBuffer: 1 << 28 });
    const log = [];
    const { counts, reverted } = replayTree({ entries, root: scratch, apply: true, log: (l) => log.push(l) });
    for (const l of log) if (!l.startsWith('applied')) console.log(l);
    let mismatch = 0;
    for (const p of paths) {
      const got = existsSync(join(scratch, p)) ? readFileSync(join(scratch, p)) : null;
      let want = null;
      try {
        want = gitBuffer(top, ['show', `${opts.head}:${p}`]);
      } catch {
        want = null;
      }
      if (!got || !want || !got.equals(want)) {
        mismatch++;
        console.log(`MISMATCH     ${p}${want ? '' : ` (absent at ${opts.head})`}`);
      }
    }
    const notApplied = entries.length - counts.applied;
    console.log(
      `\nverify ${opts.base}..${opts.head}: ${entries.length} entries in ${paths.length} file(s); ${STATUSES.map((s) => `${s} ${counts[s]}`).join(', ')}; ` +
        `${paths.length - mismatch} identical, ${mismatch} mismatched${reverted.length ? `, ${reverted.length} reverted` : ''}`
    );
    const ok = notApplied === 0 && mismatch === 0 && reverted.length === 0;
    console.log(ok ? 'verify: OK' : 'verify: FAILED');
    return ok ? 0 : 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// ── Self-test ────────────────────────────────────────────────────────────────
const SELF_TEST_GROUPS = ['extract', 'replay', 'simulate', 'resolve', 'verify'];

const CRLF_BASE = '// CRLF file (D-04)\r\nexport const s = 1;\r\n';
const CRLF_HEAD = '// CRLF file\r\nexport const s = 1;\r\n';
const NOFINAL_BASE = 'export const t = 1;\n// trailing note (D-05)';
const NOFINAL_HEAD = 'export const t = 1;\n// trailing note';

/** Parses replay's per-entry lines into `{ status, path, line }`. */
function parseReplay(stdout) {
  const rows = [];
  for (const l of stdout.split('\n')) {
    const m = /^(applied|already|drifted|ambiguous|missing-file)\s+(\S+):(\d+)/.exec(l);
    if (m) rows.push({ status: m[1], path: m[2], line: Number(m[3]) });
  }
  return rows;
}
const countOf = (rows, status) => rows.filter((r) => r.status === status).length;

function selfTest(onlyArg) {
  const only = onlyArg ? onlyArg.split(',').filter(Boolean) : SELF_TEST_GROUPS;
  for (const g of only) if (!SELF_TEST_GROUPS.includes(g)) throw new UsageError(`unknown self-test group ${g}`);
  const want = (g) => only.includes(g);
  const failures = [];
  const check = (cond, name, detail = '') => {
    if (cond) console.log(`ok   ${name}`);
    else failures.push(`${name}${detail ? ` (${detail})` : ''}`);
  };

  const dir = mkdtempSync(join(tmpdir(), 'ledger-self-test-'));
  const repo = join(dir, 'repo');
  const scratch = join(dir, 'scratch');
  mkdirSync(repo);
  mkdirSync(scratch);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY']) delete env[k];
  Object.assign(env, {
    GIT_AUTHOR_NAME: 'ledger',
    GIT_AUTHOR_EMAIL: 'ledger@example.invalid',
    GIT_COMMITTER_NAME: 'ledger',
    GIT_COMMITTER_EMAIL: 'ledger@example.invalid'
  });
  const g = (args) => spawnSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  const gOk = (args) => {
    const r = g(args);
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const tool = (args, cwd = repo) => spawnSync(process.execPath, [SELF, ...args], { cwd, env, encoding: 'utf8' });
  const put = (root, p, s) => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), s);
  };
  const overlay = (name) => cpSync(join(FIXTURES, name), repo, { recursive: true });
  const commitAll = (msg) => {
    gOk(['add', '-A']);
    gOk(['commit', '-q', '-m', msg]);
  };
  const ledgerFile = join(dir, 'ledger.json');
  const readLedger = (f = ledgerFile) => JSON.parse(readFileSync(f, 'utf8'));
  const show = (ref, p) => gOk(['show', `${ref}:${p}`]);
  const read = (p) => readFileSync(join(repo, p), 'utf8');

  try {
    // The throwaway repository: base, branches from the base, then the sweep on main.
    gOk(['init', '-q', '-b', 'main']);
    overlay('base');
    put(repo, 'apps/demo/crlf.ts', CRLF_BASE);
    put(repo, 'apps/demo/nofinal.ts', NOFINAL_BASE);
    commitAll('base');
    const branchFrom = (name, fixture) => {
      gOk(['checkout', '-q', '-b', name, 'main']);
      overlay(fixture);
      commitAll(name);
      gOk(['checkout', '-q', 'main']);
    };
    branchFrom('br-next', 'branch-next');
    branchFrom('br-same', 'branch-same');
    branchFrom('br-none', 'branch-none');
    branchFrom('code-change', 'code-change');
    branchFrom('migration', 'migration');
    overlay('sweep');
    put(repo, 'apps/demo/crlf.ts', CRLF_HEAD);
    put(repo, 'apps/demo/nofinal.ts', NOFINAL_HEAD);
    commitAll('sweep');
    gOk(['tag', 'base', 'main~1']);
    gOk(['tag', 'sweep', 'main']);

    const sweptPaths = ['apps/demo/adjacent.ts', 'apps/demo/crlf.ts', 'apps/demo/dup.ts', 'apps/demo/main.ts', 'apps/demo/multi.ts', 'apps/demo/nofinal.ts'];
    const ex = tool(['extract', '--base', 'base', '--head', 'sweep', '--plan', '255-99', '--out', ledgerFile]);
    const extracted = ex.status === 0 && existsSync(ledgerFile);
    const entries = extracted ? readLedger() : [];
    const of = (p) => entries.filter((e) => e.path === p);

    if (want('extract')) {
      check(extracted, 'extract over the sweep commit exits 0 and writes the ledger', `exit ${ex.status}: ${ex.stdout}${ex.stderr}`);
      check(entries.length === 10, 'extract yields ten entries (3+2+2+1+1+1)', `got ${entries.length}`);
      check(
        JSON.stringify([...new Set(entries.map((e) => e.path))].sort()) === JSON.stringify(sweptPaths),
        'extract covers the six swept files and ignores .planning and untouched files'
      );
      check(entries.every((e) => e.plan === '255-99'), 'every entry carries the plan id');
      const m = of('apps/demo/main.ts');
      check(
        m.length === 3 &&
          JSON.stringify(m[0].old) === JSON.stringify(['// Demo module (D-08).']) &&
          JSON.stringify(m[0].new) === JSON.stringify(['// Demo module.']) &&
          m[0].before.length === 0 &&
          JSON.stringify(m[0].after) === JSON.stringify(['export const a = 1;', '', '/**']) &&
          JSON.stringify(m[1].old) === JSON.stringify([' * Builds the value (see 123-04-PLAN.md).']) &&
          JSON.stringify(m[1].before) === JSON.stringify(['export const a = 1;', '', '/**']) &&
          JSON.stringify(m[1].after) === JSON.stringify([' * Keeps the order.', ' */', 'export function build(): number {']) &&
          m[2].line === 12 &&
          JSON.stringify(m[2].after) === JSON.stringify(['export const b = 2;']),
        'main.ts: one entry per rewritten comment with base context, in file order',
        JSON.stringify(m)
      );
      const mu = of('apps/demo/multi.ts');
      check(
        mu.length === 2 &&
          mu[0].after.includes('// second (D-02)') &&
          mu[1].before.includes('// first (D-01)') &&
          JSON.stringify(mu.map((e) => e.new)) === JSON.stringify([['// first'], ['// second']]),
        'a -U3 hunk holding two change runs yields two entries with overlapping context',
        JSON.stringify(mu)
      );
      const ad = of('apps/demo/adjacent.ts');
      check(
        ad.length === 2 &&
          JSON.stringify(ad[0].old) === JSON.stringify(['// drop me (D-03)']) &&
          ad[0].new.length === 0 &&
          JSON.stringify(ad[1].old) === JSON.stringify(['export const q = 1;']) &&
          JSON.stringify(ad[1].new) === JSON.stringify(['export const q = 1;', '// inserted note']) &&
          ad[0].after.includes('export const q = 1;') &&
          ad[1].before.includes('// drop me (D-03)'),
        'two -U0 hunks one unchanged line apart yield two entries; the insertion is widened by its preceding line',
        JSON.stringify(ad)
      );
      const cr = of('apps/demo/crlf.ts');
      check(cr.length === 1 && cr[0].eol === 'crlf' && !cr[0].old[0].endsWith('\r'), 'a CRLF file records eol crlf and lines without the \\r', JSON.stringify(cr));
      const nf = of('apps/demo/nofinal.ts');
      check(nf.length === 1 && nf[0].finalNewline === false && nf[0].after.length === 0, 'a file without a final newline records finalNewline false', JSON.stringify(nf));
      check(of('apps/demo/main.ts').every((e) => e.eol === 'lf' && e.finalNewline === true), 'an LF file records eol lf and finalNewline true');

      const refuse = (name, args, out) => {
        const r = tool(args);
        check(r.status === 1 && !existsSync(out), name, `exit ${r.status}, wrote ${existsSync(out)}: ${r.stdout}${r.stderr}`);
      };
      refuse('extract refuses a range that changes code (comments-only unequal)', ['extract', '--base', 'base', '--head', 'code-change', '--plan', '255-99', '--out', join(dir, 'code.json')], join(dir, 'code.json'));
      refuse('extract refuses a range touching the migrations prefix', ['extract', '--base', 'base', '--head', 'migration', '--plan', '255-99', '--out', join(dir, 'mig.json')], join(dir, 'mig.json'));
      refuse(
        'extract refuses an explicit path in .planning',
        ['extract', '--base', 'base', '--head', 'sweep', '--plan', '255-99', '--out', join(dir, 'plan.json'), '--', '.planning'],
        join(dir, 'plan.json')
      );
      refuse(
        'extract refuses an explicit migrations path',
        ['extract', '--base', 'base', '--head', 'sweep', '--plan', '255-99', '--out', join(dir, 'mig2.json'), '--', MIGRATIONS],
        join(dir, 'mig2.json')
      );
      const bad = tool(['extract', '--base', 'base', '--head', 'sweep', '--out', join(dir, 'x.json')]);
      check(bad.status === 2, 'extract without --plan is a usage error (exit 2)', `exit ${bad.status}`);
    }

    if (want('replay')) {
      if (!extracted) failures.push('replay: no ledger (extract failed)');
      // Replay onto the base content reproduces the sweep byte for byte.
      const root = join(scratch, 'base');
      for (const p of sweptPaths) put(root, p, show('base', p));
      const r1 = tool(['replay', '--ledger', ledgerFile, '--root', root, '--apply']);
      const rows1 = parseReplay(r1.stdout);
      check(r1.status === 0 && countOf(rows1, 'applied') === 10 && rows1.length === 10, 'replay --apply on the base applies all ten entries', `exit ${r1.status}: ${r1.stdout}${r1.stderr}`);
      const identical = sweptPaths.filter((p) => readFileSync(join(root, p)).equals(gitBuffer(repo, ['show', `sweep:${p}`])));
      check(identical.length === sweptPaths.length, 'the replayed base equals the sweep byte for byte (CRLF and no final newline included)', `identical: ${identical.join(', ')}`);
      check(readFileSync(join(root, 'apps/demo/crlf.ts'), 'utf8') === CRLF_HEAD, 'crlf.ts keeps CRLF after replay');
      check(!readFileSync(join(root, 'apps/demo/nofinal.ts'), 'utf8').endsWith('\n'), 'nofinal.ts gains no final newline');
      check(
        readFileSync(join(root, 'apps/demo/dup.ts'), 'utf8') === show('sweep', 'apps/demo/dup.ts'),
        'a block occurring twice is applied only at the occurrence whose context matches'
      );

      // A second replay changes nothing.
      const snapshot = sweptPaths.map((p) => readFileSync(join(root, p), 'utf8'));
      const r2 = tool(['replay', '--ledger', ledgerFile, '--root', root, '--apply']);
      const rows2 = parseReplay(r2.stdout);
      check(r2.status === 0 && countOf(rows2, 'already') === 10, 'a second replay reports every entry already', `exit ${r2.status}: ${r2.stdout}`);
      check(sweptPaths.every((p, i) => readFileSync(join(root, p), 'utf8') === snapshot[i]), 'a second replay writes nothing');

      // Replay on the swept repository itself: every entry already, nothing written.
      const before = sweptPaths.map((p) => readFileSync(join(repo, p), 'utf8'));
      const r3 = tool(['replay', '--ledger', ledgerFile, '--apply']);
      const rows3 = parseReplay(r3.stdout);
      check(r3.status === 0 && countOf(rows3, 'already') === 10, 'replay on the swept content reports every entry already', `exit ${r3.status}: ${r3.stdout}`);
      check(sweptPaths.every((p, i) => readFileSync(join(repo, p), 'utf8') === before[i]) && gOk(['status', '--porcelain']) === '', 'replay on the swept content writes nothing');

      // A branch version that edited one swept comment: that entry drifts, the rest apply.
      const br = join(scratch, 'branch-same');
      put(br, 'apps/demo/main.ts', show('br-same', 'apps/demo/main.ts'));
      const r4 = tool(['replay', '--ledger', ledgerFile, '--root', br, '--apply', '--', 'apps/demo/main.ts']);
      const rows4 = parseReplay(r4.stdout);
      check(
        r4.status === 1 && rows4.length === 3 && countOf(rows4, 'drifted') === 1 && countOf(rows4, 'applied') === 2 && rows4.find((x) => x.status === 'drifted')?.line === 1,
        'replay on a branch that edited a swept comment reports it drifted (exit 1) and applies the rest',
        `exit ${r4.status}: ${r4.stdout}`
      );
      const brText = readFileSync(join(br, 'apps/demo/main.ts'), 'utf8');
      check(
        brText.startsWith('// Demo module, edited on the branch (D-08).\n') && brText.includes(' * Builds the value.\n') && brText.includes('// Second note\n'),
        'the drifted comment is left as the branch wrote it'
      );

      // Without --apply nothing is written.
      const dry = join(scratch, 'dry');
      put(dry, 'apps/demo/main.ts', show('base', 'apps/demo/main.ts'));
      const r5 = tool(['replay', '--ledger', ledgerFile, '--root', dry, '--', 'apps/demo/main.ts']);
      check(
        r5.status === 0 && countOf(parseReplay(r5.stdout), 'applied') === 3 && readFileSync(join(dry, 'apps/demo/main.ts'), 'utf8') === show('base', 'apps/demo/main.ts'),
        'replay without --apply reports applied and writes nothing',
        `exit ${r5.status}: ${r5.stdout}`
      );

      // Two equally good occurrences: ambiguous, nothing written.
      const amb = join(scratch, 'ambiguous');
      const window = '  return 1;\n}\nexport function two(): number {\n  // shared helper (D-06)\n  return 2;\n}\n';
      put(amb, 'apps/demo/dup.ts', window + window);
      const r6 = tool(['replay', '--ledger', ledgerFile, '--root', amb, '--apply', '--', 'apps/demo/dup.ts']);
      check(
        r6.status === 1 && countOf(parseReplay(r6.stdout), 'ambiguous') === 1 && readFileSync(join(amb, 'apps/demo/dup.ts'), 'utf8') === window + window,
        'a block occurring twice with equal context is reported ambiguous and not written',
        `exit ${r6.status}: ${r6.stdout}`
      );

      // A missing file.
      const r7 = tool(['replay', '--ledger', ledgerFile, '--root', join(scratch, 'empty'), '--', 'apps/demo/crlf.ts']);
      check(r7.status === 1 && countOf(parseReplay(r7.stdout), 'missing-file') === 1, 'a missing target file is reported missing-file', `exit ${r7.status}: ${r7.stdout}`);

      // A tampered entry that would change code: the comments-only check restores the file.
      if (extracted) {
        const tampered = readLedger();
        const t = tampered.find((e) => e.path === 'apps/demo/main.ts' && e.line === 12);
        t.new = ['// Second note', 'export const b = 3;'];
        t.old = ['// Second note (D-12)', 'export const b = 2;'];
        t.after = [];
        const tf = join(dir, 'tampered.json');
        writeFileSync(tf, JSON.stringify(tampered, null, 2));
        const tr = join(scratch, 'tampered');
        put(tr, 'apps/demo/main.ts', show('base', 'apps/demo/main.ts'));
        const r8 = tool(['replay', '--ledger', tf, '--root', tr, '--apply', '--', 'apps/demo/main.ts']);
        check(
          r8.status === 1 && /comments-only/.test(r8.stdout) && readFileSync(join(tr, 'apps/demo/main.ts'), 'utf8') === show('base', 'apps/demo/main.ts'),
          'a replay that would change code fails the comments-only check and restores the file',
          `exit ${r8.status}: ${r8.stdout}`
        );
      }
    }

    const MAIN = 'apps/demo/main.ts';
    const unmerged = () => gOk(['diff', '--name-only', '--diff-filter=U']).trim();
    const expectedNext = show('sweep', MAIN).replace('export const a = 1;\n', 'export const a = 10;\n');

    if (want('simulate')) {
      // HEAD is main, the sweep; the branches fork at the base.
      const tsv = join(dir, 'simulate.tsv');
      const s = tool(['simulate', '--ledger', ledgerFile, '--branch', 'br-next', '--branch', 'br-same', '--branch', 'br-none', '--tsv', tsv]);
      check(s.status === 0 && existsSync(tsv), 'simulate over three branches exits 0 and writes the TSV', `exit ${s.status}: ${s.stdout}${s.stderr}`);
      const rows = existsSync(tsv)
        ? readFileSync(tsv, 'utf8')
            .split('\n')
            .filter(Boolean)
            .slice(1)
            .map((l) => l.split('\t'))
            .map(([branch, path, changed, raw, normalised]) => ({ branch, path, changed, raw: Number(raw), normalised: Number(normalised) }))
        : [];
      const row = (b) => rows.filter((r) => r.branch === b);
      const next = row('br-next');
      check(
        next.length === 1 && next[0].path === MAIN && next[0].changed === 'yes' && next[0].raw > 0 && next[0].normalised === 0,
        'simulate: code edited next to a swept comment gives raw conflicts > 0 and normalised 0',
        JSON.stringify(next)
      );
      const same = row('br-same');
      check(
        same.length === 1 && same[0].path === MAIN && same[0].raw === 1 && same[0].normalised === 1,
        'simulate: the swept comment edited on the branch gives one normalised conflict',
        JSON.stringify(same)
      );
      check(row('br-none').length === 0, 'simulate: a branch that changed no ledger path gives no row', JSON.stringify(row('br-none')));
      check(/total/i.test(s.stdout), 'simulate prints totals');
      const e = join(dir, 'empty.json');
      writeFileSync(e, '[]\n');
      const s0 = tool(['simulate', '--ledger', e, '--branch', 'br-next']);
      check(s0.status === 0 && !/apps\/demo/.test(s0.stdout), 'simulate with an empty ledger gives zero rows', `exit ${s0.status}: ${s0.stdout}`);
      check(gOk(['status', '--porcelain']) === '' && gOk(['rev-parse', '--abbrev-ref', 'HEAD']).trim() === 'main', 'simulate writes nothing into the repository');
    }

    if (want('resolve')) {
      gOk(['branch', 'br-next-merge', 'br-next']);
      // Rebase: the branch edited code next to a swept comment.
      gOk(['checkout', '-q', 'br-next']);
      const rb = g(['rebase', 'main']);
      check(rb.status !== 0 && unmerged() === MAIN, 'rebasing the branch that edited code next to a swept comment stops on a conflict', `exit ${rb.status}, unmerged ${unmerged()}`);
      const rs = tool(['resolve', '--ledger', ledgerFile, MAIN]);
      check(
        rs.status === 0 && read(MAIN) === expectedNext && unmerged() === '' && !read(MAIN).includes('<<<<<<<'),
        'resolve writes the clean merge at a rebase stop and stages it',
        `exit ${rs.status}: ${rs.stdout}${rs.stderr}`
      );
      const cont = g(['rebase', '--continue']);
      check(cont.status === 0 && show('HEAD', MAIN) === expectedNext, 'the rebase continues to the expected content', `exit ${cont.status}: ${cont.stderr}`);
      if (cont.status !== 0) g(['rebase', '--abort']);

      // Merge: the same branch merging the sweep in (stages 2 and 3 the other way round).
      gOk(['checkout', '-q', 'br-next-merge']);
      const mg = g(['merge', '--no-edit', 'main']);
      check(mg.status !== 0 && unmerged() === MAIN, 'merging the sweep into that branch stops on a conflict', `exit ${mg.status}`);
      const rm = tool(['resolve', '--ledger', ledgerFile, MAIN]);
      check(rm.status === 0 && read(MAIN) === expectedNext && unmerged() === '', 'resolve writes the clean merge at a merge stop and stages it', `exit ${rm.status}: ${rm.stdout}${rm.stderr}`);
      if (unmerged() === '') gOk(['commit', '-q', '--no-edit']);
      else g(['merge', '--abort']);

      // Rebase: the branch edited the swept comment itself, a genuine conflict.
      gOk(['checkout', '-q', 'br-same']);
      const rb2 = g(['rebase', 'main']);
      check(rb2.status !== 0 && unmerged() === MAIN, 'rebasing the branch that edited the swept comment stops on a conflict', `exit ${rb2.status}`);
      const rs2 = tool(['resolve', '--ledger', ledgerFile, MAIN]);
      const marked = read(MAIN);
      check(
        rs2.status === 1 &&
          unmerged() === MAIN &&
          marked.includes('<<<<<<<') &&
          marked.includes('// Demo module, edited on the branch (D-08).') &&
          marked.includes('// Demo module.') &&
          marked.includes(' * Builds the value.\n') &&
          !marked.includes('123-04-PLAN.md'),
        'resolve leaves the genuine conflict marked, unstaged, exit 1, with the other entries applied',
        `exit ${rs2.status}: ${rs2.stdout}${rs2.stderr}\n${marked}`
      );
      g(['rebase', '--abort']);

      // A branch that left the swept comments alone rebases without a stop.
      gOk(['checkout', '-q', 'br-none']);
      const rb3 = g(['rebase', 'main']);
      check(rb3.status === 0, 'the branch that left the swept comments alone rebases cleanly', `exit ${rb3.status}`);
      if (rb3.status !== 0) g(['rebase', '--abort']);
      gOk(['checkout', '-q', 'main']);

      const outside = tool(['resolve', '--ledger', ledgerFile, MAIN]);
      check(outside.status === 1, 'resolve on a path with no conflict stop exits 1', `exit ${outside.status}: ${outside.stdout}`);
    }

    if (want('verify')) {
      const v = tool(['verify', '--ledger', ledgerFile, '--base', 'base', '--head', 'sweep']);
      check(v.status === 0, 'verify passes for the sweep commit', `exit ${v.status}: ${v.stdout}${v.stderr}`);
      if (extracted) {
        const tNew = readLedger();
        tNew.find((x) => x.path === 'apps/demo/multi.ts').new = ['// first, tampered'];
        const fNew = join(dir, 'tampered-new.json');
        writeFileSync(fNew, JSON.stringify(tNew, null, 2));
        const v1 = tool(['verify', '--ledger', fNew, '--base', 'base', '--head', 'sweep']);
        check(v1.status === 1 && /MISMATCH\s+apps\/demo\/multi\.ts/.test(v1.stdout), 'verify fails after one entry\'s new lines are tampered with', `exit ${v1.status}: ${v1.stdout}`);
        const tOld = readLedger();
        tOld.find((x) => x.path === 'apps/demo/crlf.ts').old = ['// CRLF file (D-44)'];
        const fOld = join(dir, 'tampered-old.json');
        writeFileSync(fOld, JSON.stringify(tOld, null, 2));
        const v2 = tool(['verify', '--ledger', fOld, '--base', 'base', '--head', 'sweep']);
        check(v2.status === 1 && /drifted\s+apps\/demo\/crlf\.ts/.test(v2.stdout), 'verify fails when an entry does not apply to the base', `exit ${v2.status}: ${v2.stdout}`);
      }
      check(gOk(['status', '--porcelain']) === '' && gOk(['worktree', 'list']).trim().split('\n').length === 1, 'verify leaves the repository clean and adds no worktree');
    }
  } catch (err) {
    failures.push(`self-test harness: ${err && err.stack}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(failures.length ? `ledger self-test: ${failures.length} failure(s)` : `ledger self-test (${only.join(', ')}): all checks passed`);
  return failures.length ? 1 : 0;
}

// ── CLI ──────────────────────────────────────────────────────────────────────
/** Parses `--flag value`, repeatable list flags, booleans and `-- <paths>`. */
function parseArgs(argv, spec) {
  const opts = { paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts.paths = argv.slice(i + 1);
      break;
    }
    const name = a.replace(/^--/, '');
    if (!a.startsWith('--') || !(name in spec)) throw new UsageError(`unknown argument ${a}`);
    const kind = spec[name];
    if (kind === 'bool') opts[name] = true;
    else if (kind === 'list') {
      opts[name] = opts[name] ?? [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts[name].push(argv[++i]);
      if (!opts[name].length) throw new UsageError(`${a} needs a value`);
    } else if (kind === 'multi') {
      if (i + 1 >= argv.length) throw new UsageError(`${a} needs a value`);
      (opts[name] = opts[name] ?? []).push(argv[++i]);
    } else {
      if (i + 1 >= argv.length) throw new UsageError(`${a} needs a value`);
      opts[name] = argv[++i];
    }
  }
  return opts;
}

function main(argv) {
  try {
    const [mode, ...rest] = argv;
    if (mode === '--self-test') {
      const opts = parseArgs(rest, { only: 'value' });
      return selfTest(opts.only);
    }
    if (mode === 'extract') return extractMode(parseArgs(rest, { base: 'value', head: 'value', plan: 'value', out: 'value' }));
    if (mode === 'replay') return replayMode(parseArgs(rest, { ledger: 'list', root: 'value', apply: 'bool' }));
    if (mode === 'resolve') return resolveMode(parseArgs(rest, { ledger: 'list' }));
    if (mode === 'simulate') return simulateMode(parseArgs(rest, { ledger: 'list', branch: 'multi', tsv: 'value' }));
    if (mode === 'verify') return verifyMode(parseArgs(rest, { ledger: 'list', base: 'value', head: 'value' }));
    throw new UsageError('give extract, replay, resolve, simulate, verify or --self-test');
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`ledger: ${err.message}`);
      return 2;
    }
    throw err;
  }
}

process.exitCode = main(process.argv.slice(2));
