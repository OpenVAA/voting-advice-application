#!/usr/bin/env node
/**
 * Phase 255 proof that an edit changed comments only (255-CONTEXT.md D-06, D-25).
 *
 * Usage:
 *   comments-only.mjs --pair <before> <after> [--as <ext>]
 *   comments-only.mjs --base <ref> [--head <ref>] [--nonempty] [--expect-files N] [-- <paths...>]
 *   comments-only.mjs --self-test
 *
 * Git mode compares `git show <base>:<path>` with the working tree (or `<head>:<path>`) for every
 * path `git diff --raw` lists under the given paths (default: apps packages tests infra). It
 * refuses anything other than an in-place modification of a file of a known type inside the
 * four trees: added, deleted, renamed, mode-changed or untracked files, the migrations prefix,
 * generated paths, `.md`, `.json`, `.snap`, `__snapshots__` and unknown extensions.
 *
 * Methods:
 *   ts tsx mts cts js mjs cjs  TypeScript parse, printed with removeComments; strings equal
 *   svelte                     compiled client and server (runes, dev false, fixed cssHash),
 *                              js printed comment-free, css comment-stripped
 *   sql sh bash toml yml yaml tf tfvars hcl css
 *                              comment-stripped, whitespace-normalised text; for the hash family
 *                              and SQL every changed line must be wholly a comment (or blank
 *                              outside a string) in both versions; `bash -n` for shell, a
 *                              deep-equal `yaml` parse for YAML
 *   every type                 the multiset of directive comments, each keyed by the code line
 *                              it applies to (and, for next-line directives, its distance)
 *
 * Exit: 0 every file equal (and the count conditions hold), 1 any difference or refusal,
 * 2 usage error.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS_DIR = dirname(fileURLToPath(import.meta.url));
const TOOL_REPO = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: TOOLS_DIR, encoding: 'utf8' }).trim();
const require = createRequire(join(TOOL_REPO, 'package.json'));
const ts = require('typescript');
const YAML = require('yaml');
const svelteModule = await import(pathToFileURL(require.resolve('svelte/compiler')).href);
const svelteCompile = svelteModule.compile ?? svelteModule.default.compile;
const spansLib = await import(pathToFileURL(join(TOOL_REPO, 'scripts/lib/comment-spans.mjs')).href);

const TS_EXT = new Set(['ts', 'tsx', 'mts', 'cts', 'js', 'mjs', 'cjs']);
const TEXT_EXT = new Set(['sql', 'sh', 'bash', 'toml', 'yml', 'yaml', 'tf', 'tfvars', 'hcl', 'css']);
const WHOLE_LINE_EXT = new Set(['sql', 'sh', 'bash', 'toml', 'yml', 'yaml', 'tf', 'tfvars', 'hcl']);
const SCOPE = ['apps', 'packages', 'tests', 'infra'];
const MIGRATIONS = 'apps/supabase/supabase/migrations/';
const GENERATED = [/^packages\/supabase-types\/src\//, /(^|\/)paraglide\//];

const extOf = (p) => (p.split('/').pop().split('.').pop() || '').toLowerCase();

// ── Comment maps: per line, the comment spans and whether the line starts inside a string ──
/**
 * @typedef {{ spans: Array<[number, number]>, inString: boolean }} LineInfo
 */

/** TypeScript family: comment ranges from the parser (every token's leading and trailing trivia). */
function tsSourceFile(text, ext, filename) {
  const kind =
    ext === 'tsx' ? ts.ScriptKind.TSX : ['js', 'mjs', 'cjs'].includes(ext) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  return ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, /* setParentNodes */ true, kind);
}

function tsCommentRanges(sf) {
  const text = sf.text;
  const seen = new Map();
  const add = (rs) => rs && rs.forEach((r) => seen.has(r.pos) || seen.set(r.pos, [r.pos, r.end]));
  const shebang = ts.getShebang(text);
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.pos));
    add(ts.getTrailingCommentRanges(text, node.end));
    for (const child of node.getChildren(sf)) visit(child);
  };
  visit(sf);
  return { ranges: [...seen.values()].sort((a, b) => a[0] - b[0]), shebang };
}

/** Per-line spans from absolute ranges. */
function linesFromRanges(text, ranges) {
  const lines = text.split('\n');
  const out = [];
  let off = 0;
  let k = 0;
  for (const line of lines) {
    const start = off;
    const end = off + line.length;
    const spans = [];
    while (k < ranges.length && ranges[k][1] <= start) k++;
    for (let j = k; j < ranges.length && ranges[j][0] < end; j++) {
      const s = Math.max(ranges[j][0], start) - start;
      const e = Math.min(ranges[j][1], end) - start;
      if (e > s) spans.push([s, e]);
    }
    out.push({ spans, inString: false });
    off = end + 1;
  }
  return { lines, info: out };
}

/** The shared classifier with the D-25 opener rule for hash families (yaml). */
function sharedLines(text, fam) {
  const lines = text.split('\n');
  const state = { inBlockC: false, inBlockHtml: false, inTemplate: false, lineIndex: 0 };
  const info = lines.map((line, i) => {
    state.lineIndex = i;
    const inString = state.inTemplate;
    if (!fam.hash) return { spans: spansLib.commentSpans(line, fam, state), inString };
    let masked = line;
    for (;;) {
      const st = { ...state };
      const spans = spansLib.commentSpans(masked, fam, st);
      const bad = spans.find(([s]) => masked[s] === '#' && s > 0 && !/[\s;]/.test(masked[s - 1]));
      if (!bad) {
        Object.assign(state, st);
        return { spans, inString };
      }
      masked = masked.slice(0, bad[0]) + '\u0001' + masked.slice(bad[0] + 1);
    }
  });
  return { lines, info };
}

/** Shell: quotes carried across lines, heredocs, `#` opening only at line start or after whitespace or `;`. */
function shLines(text) {
  const lines = text.split('\n');
  let quote = null;
  let heredocs = [];
  let heredoc = null;
  const info = lines.map((line, idx) => {
    if (heredoc) {
      const probe = heredoc.strip ? line.replace(/^\t+/, '') : line;
      if (probe === heredoc.delim) heredoc = heredocs.shift() ?? null;
      return { spans: [], inString: true };
    }
    const inString = quote !== null;
    const spans = [];
    if (idx === 0 && line.startsWith('#!')) return { spans, inString };
    const n = line.length;
    let i = 0;
    while (i < n) {
      const ch = line[i];
      if (quote === "'") {
        if (ch === "'") quote = null;
        i++;
        continue;
      }
      if (quote === '"' || quote === "$'") {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if ((quote === '"' && ch === '"') || (quote === "$'" && ch === "'")) quote = null;
        i++;
        continue;
      }
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '$' && line[i + 1] === "'") {
        quote = "$'";
        i += 2;
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        i++;
        continue;
      }
      if (ch === '#' && (i === 0 || /[\s;]/.test(line[i - 1]))) {
        spans.push([i, n]);
        break;
      }
      if (ch === '<' && line[i + 1] === '<' && line[i + 2] !== '<') {
        const m = /^<<(-)?\s*(['"]?)([A-Za-z_][\w-]*)\2/.exec(line.slice(i));
        if (m) {
          heredocs.push({ delim: m[3], strip: Boolean(m[1]) });
          i += m[0].length;
          continue;
        }
      }
      i++;
    }
    if (heredocs.length && !heredoc) heredoc = heredocs.shift();
    return { spans, inString };
  });
  return { lines, info };
}

/** TOML: basic, literal and multi-line strings; `#` outside a string opens a comment. */
function tomlLines(text) {
  const lines = text.split('\n');
  let ml = null;
  const info = lines.map((line) => {
    const inString = ml !== null;
    const spans = [];
    const n = line.length;
    let i = 0;
    while (i < n) {
      if (ml) {
        if (ml === '"""' && line[i] === '\\') {
          i += 2;
          continue;
        }
        if (line.startsWith(ml, i)) {
          i += 3;
          while (line[i] === ml[0]) i++;
          ml = null;
          continue;
        }
        i++;
        continue;
      }
      const ch = line[i];
      if (line.startsWith('"""', i) || line.startsWith("'''", i)) {
        ml = line.slice(i, i + 3);
        i += 3;
        continue;
      }
      if (ch === '"' || ch === "'") {
        i++;
        while (i < n && line[i] !== ch) i += ch === '"' && line[i] === '\\' ? 2 : 1;
        i++;
        continue;
      }
      if (ch === '#') {
        spans.push([i, n]);
        break;
      }
      i++;
    }
    return { spans, inString };
  });
  return { lines, info };
}

/** SQL: '' and "" strings and dollar quotes carried across lines, `--` lines, nested block comments. */
function sqlLines(text) {
  const lines = text.split('\n');
  let str = null; // "'", '"', or a dollar tag such as '$$' / '$body$'
  let depth = 0;
  const info = lines.map((line) => {
    const inString = str !== null;
    const spans = [];
    const n = line.length;
    let i = 0;
    let blockStart = depth > 0 ? 0 : -1;
    while (i < n) {
      if (depth > 0) {
        if (line.startsWith('/*', i)) {
          depth++;
          i += 2;
          continue;
        }
        if (line.startsWith('*/', i)) {
          depth--;
          i += 2;
          if (depth === 0) {
            spans.push([blockStart, i]);
            blockStart = -1;
          }
          continue;
        }
        i++;
        continue;
      }
      if (str) {
        if (str === "'" || str === '"') {
          if (line[i] === str && line[i + 1] === str) {
            i += 2;
            continue;
          }
          if (line[i] === str) str = null;
          i++;
          continue;
        }
        if (line.startsWith(str, i)) {
          i += str.length;
          str = null;
          continue;
        }
        i++;
        continue;
      }
      const ch = line[i];
      if (ch === '-' && line[i + 1] === '-') {
        spans.push([i, n]);
        i = n;
        break;
      }
      if (ch === '/' && line[i + 1] === '*') {
        depth = 1;
        blockStart = i;
        i += 2;
        continue;
      }
      if (ch === "'" || ch === '"') {
        str = ch;
        i++;
        continue;
      }
      if (ch === '$' && (i === 0 || !/\w/.test(line[i - 1]))) {
        const m = /^\$(?:[A-Za-z_]\w*)?\$/.exec(line.slice(i));
        if (m) {
          str = m[0];
          i += m[0].length;
          continue;
        }
      }
      i++;
    }
    if (depth > 0 && blockStart >= 0) spans.push([blockStart, n]);
    return { spans, inString };
  });
  return { lines, info };
}

/** HCL / Terraform: `#`, `//` and `/* *\/` comments, quoted strings, heredocs. */
function hclLines(text) {
  const lines = text.split('\n');
  let inBlock = false;
  let heredoc = null;
  const info = lines.map((line) => {
    if (heredoc) {
      if (line.trim() === heredoc) heredoc = null;
      return { spans: [], inString: true };
    }
    const spans = [];
    const n = line.length;
    let i = 0;
    let blockStart = inBlock ? 0 : -1;
    while (i < n) {
      if (inBlock) {
        if (line.startsWith('*/', i)) {
          inBlock = false;
          i += 2;
          spans.push([blockStart, i]);
          blockStart = -1;
          continue;
        }
        i++;
        continue;
      }
      const ch = line[i];
      if (ch === '"') {
        i++;
        while (i < n && line[i] !== '"') i += line[i] === '\\' ? 2 : 1;
        i++;
        continue;
      }
      if (ch === '#' || (ch === '/' && line[i + 1] === '/')) {
        spans.push([i, n]);
        break;
      }
      if (ch === '/' && line[i + 1] === '*') {
        inBlock = true;
        blockStart = i;
        i += 2;
        continue;
      }
      if (ch === '<' && line[i + 1] === '<') {
        const m = /^<<-?([A-Za-z_]\w*)/.exec(line.slice(i));
        if (m) {
          heredoc = m[1];
          i += m[0].length;
          continue;
        }
      }
      i++;
    }
    if (inBlock && blockStart >= 0) spans.push([blockStart, n]);
    return { spans, inString: false };
  });
  return { lines, info };
}

/** CSS: `/* *\/` only, quotes respected. */
function cssLines(text) {
  const lines = text.split('\n');
  let inBlock = false;
  const info = lines.map((line) => {
    const spans = [];
    const n = line.length;
    let i = 0;
    let blockStart = inBlock ? 0 : -1;
    while (i < n) {
      if (inBlock) {
        if (line.startsWith('*/', i)) {
          inBlock = false;
          i += 2;
          spans.push([blockStart, i]);
          blockStart = -1;
          continue;
        }
        i++;
        continue;
      }
      const ch = line[i];
      if (ch === '"' || ch === "'") {
        i++;
        while (i < n && line[i] !== ch) i += line[i] === '\\' ? 2 : 1;
        i++;
        continue;
      }
      if (ch === '/' && line[i + 1] === '*') {
        inBlock = true;
        blockStart = i;
        i += 2;
        continue;
      }
      i++;
    }
    if (inBlock && blockStart >= 0) spans.push([blockStart, n]);
    return { spans, inString: false };
  });
  return { lines, info };
}

function textMap(text, ext) {
  if (ext === 'sh' || ext === 'bash') return shLines(text);
  if (ext === 'toml') return tomlLines(text);
  if (ext === 'sql') return sqlLines(text);
  if (ext === 'tf' || ext === 'tfvars' || ext === 'hcl') return hclLines(text);
  if (ext === 'css') return cssLines(text);
  if (ext === 'yml' || ext === 'yaml') return sharedLines(text, { hash: true });
  throw new Error(`no text method for .${ext}`);
}

const inAny = (idx, spans) => spans.some(([s, e]) => idx >= s && idx < e);

/** True when every non-whitespace character of the line lies in a comment span (a blank line counts outside a string). */
function whollyComment(line, info) {
  let any = false;
  for (let i = 0; i < line.length; i++) {
    if (/\s/.test(line[i])) continue;
    any = true;
    if (!inAny(i, info.spans)) return false;
  }
  return any || !info.inString;
}

function stripComments({ lines, info }) {
  const out = [];
  lines.forEach((line, i) => {
    let s = '';
    for (let j = 0; j < line.length; j++) if (!inAny(j, info[i].spans)) s += line[j];
    s = s.replace(/\s+/g, ' ').trim();
    if (s !== '' || info[i].inString) out.push(s);
  });
  return out.join('\n');
}

// ── Line diff (git's own) ────────────────────────────────────────────────────
function lineDiff(before, after) {
  const dir = mkdtempSync(join(tmpdir(), 'comments-only-diff-'));
  try {
    writeFileSync(join(dir, 'a'), before);
    writeFileSync(join(dir, 'b'), after);
    const r = spawnSync('git', ['diff', '--no-index', '--no-color', '-U0', 'a', 'b'], { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0 && r.status !== 1) throw new Error(`git diff --no-index failed: ${r.stderr}`);
    const removed = [];
    const added = [];
    for (const m of r.stdout.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
      const [os, oc, ns, nc] = [Number(m[1]), m[2] === undefined ? 1 : Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
      for (let k = 0; k < oc; k++) removed.push(os + k);
      for (let k = 0; k < nc; k++) added.push(ns + k);
    }
    return { removed, added };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── Directives (D-06) ────────────────────────────────────────────────────────
const NEXT_LINE = /eslint-disable-next-line|@ts-expect-error|@ts-ignore|svelte-ignore|prettier-ignore|deno-lint-ignore(?!-file)|deno-fmt-ignore(?!-file)|tflint-ignore|v8 ignore next|c8 ignore next|istanbul ignore next/;

/** The normalised directives in one comment line. */
function directivesIn(text) {
  const found = [];
  const push = (s) => found.push(s.replace(/\s+/g, ' ').trim());
  let m;
  const body = text.replace(/\*\/\s*$/, '').replace(/-->\s*$/, '');
  if ((m = /\b(eslint-disable(?:-next-line|-line)?|eslint-enable)\b(.*)$/.exec(body))) {
    push(`${m[1]} ${m[2].split(/\s--\s|\s--$/)[0]}`);
  }
  for (const re of [/@ts-(?:expect-error|ignore|nocheck|check)\b/, /\bprettier-ignore\b/, /@vite-ignore\b/, /[#@]__PURE__/, /\bsvelte-warning: accepted\b/, /@deprecated\b/]) {
    if ((m = re.exec(body))) push(m[0]);
  }
  if ((m = /^\s*\/\/\/\s*<reference\b.*$/.exec(text))) push(m[0]);
  if ((m = /\bsvelte-ignore\b(.*)$/.exec(body))) push(`svelte-ignore ${m[1]}`);
  if ((m = /\b(deno-(?:lint|fmt)-ignore(?:-file)?)\b(.*)$/.exec(body))) push(`${m[1]} ${m[2]}`);
  if ((m = /\bshellcheck\s+(\S.*)$/.exec(body))) push(`shellcheck ${m[1]}`);
  if ((m = /\b(istanbul|c8|v8) ignore\b(.*)$/.exec(body))) push(`${m[1]} ignore ${m[2]}`);
  if ((m = /@vitest-environment\s+\S+/.exec(body))) push(m[0]);
  if ((m = /\btflint-ignore\b(.*)$/.exec(body))) push(`tflint-ignore ${m[1]}`);
  if ((m = /\byaml-language-server\b(.*)$/.exec(body))) push(`yaml-language-server ${m[1]}`);
  for (const t of body.matchAll(/@(type|param|returns?|typedef|template|satisfies|property|prop|callback|this|enum)\s*(\{)/g)) {
    let depth = 0;
    let j = t.index + t[0].length - 1;
    const startType = j;
    for (; j < body.length; j++) {
      if (body[j] === '{') depth++;
      else if (body[j] === '}' && --depth === 0) break;
    }
    const type = body.slice(startType, j + 1);
    const name = /^\s*(\[?[\w$.]+)/.exec(body.slice(j + 1));
    push(`@${t[1]} ${type}${['param', 'property', 'prop', 'typedef'].includes(t[1]) && name ? ' ' + name[1] : ''}`);
  }
  return found;
}

/** The directive multiset of a file, each directive keyed by the code line it applies to. */
function directiveMultiset({ lines, info }, shebangLine) {
  const isCode = lines.map((line, i) => !whollyComment(line, info[i]) || (info[i].inString && line.trim() !== ''));
  const out = [];
  if (shebangLine !== undefined) out.push(`shebang ${shebangLine}`);
  lines.forEach((line, i) => {
    for (const [s, e] of info[i].spans) {
      for (const d of directivesIn(line.slice(s, e))) {
        let j = i;
        while (j < lines.length && !isCode[j]) j++;
        const anchor = j < lines.length ? lines[j].replace(/\s+/g, ' ').trim() : '<eof>';
        const dist = NEXT_LINE.test(d) ? ` @+${j - i}` : '';
        out.push(`${d}${dist} => ${anchor}`);
      }
    }
  });
  return out.sort();
}

function compareMultisets(a, b) {
  const ka = a.join('\n');
  const kb = b.join('\n');
  if (ka === kb) return null;
  const onlyA = a.filter((x) => !b.includes(x));
  const onlyB = b.filter((x) => !a.includes(x));
  return `before has [${onlyA.join(' | ') || '-'}], after has [${onlyB.join(' | ') || '-'}]`;
}

// ── Per-type comparisons ─────────────────────────────────────────────────────
const printer = ts.createPrinter({ removeComments: true });

function printTs(text, ext, filename) {
  const sf = tsSourceFile(text, ext, filename);
  return { printed: printer.printFile(sf), diagnostics: sf.parseDiagnostics.length, sf };
}

function firstDifference(a, b) {
  const la = a.split('\n');
  const lb = b.split('\n');
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (la[i] !== lb[i]) {
      const x = la[i] ?? '';
      const y = lb[i] ?? '';
      let c = 0;
      while (c < x.length && x[c] === y[c]) c++;
      const from = Math.max(0, c - 30);
      const cut = (s) => (s === undefined ? '<none>' : (from > 0 ? '...' : '') + s.slice(from, from + 80));
      return `line ${i + 1}, column ${c + 1}: ${JSON.stringify(cut(la[i]))} vs ${JSON.stringify(cut(lb[i]))}`;
    }
  }
  return 'no line differs';
}

function tsMap(text, ext, filename) {
  const sf = tsSourceFile(text, ext, filename);
  const { ranges, shebang } = tsCommentRanges(sf);
  return { map: linesFromRanges(text, ranges), shebang };
}

function compileSvelte(text, filename, generate) {
  const r = svelteCompile(text, {
    filename,
    generate,
    dev: false,
    runes: true,
    cssHash: () => 'h'
  });
  return {
    js: printer.printFile(ts.createSourceFile('out.js', r.js.code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)),
    css: (r.css?.code ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim()
  };
}

/** Compare two versions of one file. Returns { equal, method, detail }. */
export function compareContents(before, after, ext, filename = `file.${ext}`) {
  if (TS_EXT.has(ext)) {
    const a = printTs(before, ext, filename);
    const b = printTs(after, ext, filename);
    if (a.diagnostics !== b.diagnostics) return { equal: false, method: 'typescript', detail: `parse diagnostics ${a.diagnostics} -> ${b.diagnostics}` };
    if (a.printed !== b.printed) return { equal: false, method: 'typescript', detail: firstDifference(a.printed, b.printed) };
    const ma = tsMap(before, ext, filename);
    const mb = tsMap(after, ext, filename);
    const d = compareMultisets(directiveMultiset(ma.map, ma.shebang), directiveMultiset(mb.map, mb.shebang));
    if (d) return { equal: false, method: 'directives', detail: d };
    return { equal: true, method: 'typescript', detail: '' };
  }
  if (ext === 'svelte') {
    for (const generate of ['client', 'server']) {
      let a;
      let b;
      try {
        a = compileSvelte(before, filename, generate);
      } catch (err) {
        return { equal: false, method: `svelte ${generate}`, detail: `before does not compile: ${err.message}` };
      }
      try {
        b = compileSvelte(after, filename, generate);
      } catch (err) {
        return { equal: false, method: `svelte ${generate}`, detail: `after does not compile: ${err.message}` };
      }
      if (a.js !== b.js) return { equal: false, method: `svelte ${generate} js`, detail: firstDifference(a.js, b.js) };
      if (a.css !== b.css) return { equal: false, method: `svelte ${generate} css`, detail: firstDifference(a.css, b.css) };
    }
    const fam = { c: true, html: true };
    const d = compareMultisets(directiveMultiset(sharedLines(before, fam)), directiveMultiset(sharedLines(after, fam)));
    if (d) return { equal: false, method: 'directives', detail: d };
    return { equal: true, method: 'svelte', detail: '' };
  }
  if (TEXT_EXT.has(ext)) {
    const ma = textMap(before, ext);
    const mb = textMap(after, ext);
    const sa = stripComments(ma);
    const sb = stripComments(mb);
    if (sa !== sb) return { equal: false, method: 'stripped text', detail: firstDifference(sa, sb) };
    if (WHOLE_LINE_EXT.has(ext)) {
      const { removed, added } = lineDiff(before, after);
      for (const n of removed) {
        if (!whollyComment(ma.lines[n - 1], ma.info[n - 1]))
          return { equal: false, method: 'whole-line rule', detail: `before line ${n} is not wholly a comment: ${JSON.stringify(ma.lines[n - 1].slice(0, 80))}` };
      }
      for (const n of added) {
        if (!whollyComment(mb.lines[n - 1], mb.info[n - 1]))
          return { equal: false, method: 'whole-line rule', detail: `after line ${n} is not wholly a comment: ${JSON.stringify(mb.lines[n - 1].slice(0, 80))}` };
      }
    }
    if (ext === 'sh' || ext === 'bash') {
      const r = spawnSync('bash', ['-n'], { input: after, encoding: 'utf8' });
      if (r.status !== 0) return { equal: false, method: 'bash -n', detail: r.stderr.trim().slice(0, 160) };
    }
    if (ext === 'yml' || ext === 'yaml') {
      const pa = JSON.stringify(YAML.parseAllDocuments(before).map((d) => d.toJS()));
      const pb = JSON.stringify(YAML.parseAllDocuments(after).map((d) => d.toJS()));
      if (pa !== pb) return { equal: false, method: 'yaml parse', detail: firstDifference(pa, pb) };
    }
    const shebang = (t) => (t.startsWith('#!') ? t.split('\n')[0] : undefined);
    const d = compareMultisets(directiveMultiset(ma, shebang(before)), directiveMultiset(mb, shebang(after)));
    if (d) return { equal: false, method: 'directives', detail: d };
    return { equal: true, method: 'stripped text', detail: '' };
  }
  return { equal: false, method: 'refused', detail: `unknown extension .${ext}` };
}

// ── Git mode ─────────────────────────────────────────────────────────────────
function git(cwd, args, opts = {}) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
}

function refusalOf(path) {
  if (!SCOPE.some((t) => path.startsWith(t + '/'))) return 'outside apps packages tests infra';
  if (path.startsWith(MIGRATIONS)) return 'under the migrations prefix';
  if (GENERATED.some((re) => re.test(path))) return 'generated path';
  if (path.includes('/__snapshots__/')) return 'snapshot';
  const ext = extOf(path);
  if (['md', 'json', 'snap'].includes(ext)) return `.${ext} file`;
  if (!TS_EXT.has(ext) && !TEXT_EXT.has(ext) && ext !== 'svelte') return `unknown extension .${ext}`;
  return null;
}

function gitMode(opts) {
  const cwd = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const paths = opts.paths.length ? opts.paths : SCOPE;
  const range = opts.head ? [opts.base, opts.head] : [opts.base];
  const raw = git(cwd, ['diff', '--raw', '--no-renames', '-z', ...range, '--', ...paths]);
  const parts = raw.split('\0').filter((x) => x !== '');
  const entries = [];
  for (let i = 0; i < parts.length; i += 2) {
    const m = /^:(\d+) (\d+) \S+ \S+ (\S+)$/.exec(parts[i]);
    if (!m) throw new Error(`unexpected git diff --raw line: ${parts[i]}`);
    entries.push({ oldMode: m[1], newMode: m[2], status: m[3], path: parts[i + 1] });
  }
  if (!opts.head) {
    const untracked = git(cwd, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths])
      .split('\0')
      .filter(Boolean);
    for (const p of untracked) entries.push({ status: 'A', path: p, untracked: true });
  }
  let different = 0;
  let refused = 0;
  let equal = 0;
  for (const e of entries.sort((a, b) => (a.path < b.path ? -1 : 1))) {
    let why = null;
    if (e.status !== 'M') why = `status ${e.status}${e.untracked ? ' (untracked)' : ''}`;
    else if (e.oldMode !== e.newMode) why = `mode ${e.oldMode} -> ${e.newMode}`;
    else why = refusalOf(e.path);
    if (why) {
      refused++;
      console.log(`REFUSED    ${e.path}: ${why}`);
      continue;
    }
    const before = git(cwd, ['show', `${opts.base}:${e.path}`]);
    const after = opts.head ? git(cwd, ['show', `${opts.head}:${e.path}`]) : readFileSync(join(cwd, e.path), 'utf8');
    const r = compareContents(before, after, extOf(e.path), e.path);
    if (r.equal) {
      equal++;
      console.log(`equal      ${e.path}`);
    } else {
      different++;
      console.log(`DIFFERENT  ${e.path}: ${r.method}: ${r.detail}`);
    }
  }
  const n = entries.length;
  console.log(`\n${n} file(s): ${equal} equal, ${different} different, ${refused} refused`);
  let ok = different === 0 && refused === 0;
  if (opts.nonempty && n === 0) {
    console.log('FAIL --nonempty: no file changed');
    ok = false;
  }
  if (opts.expectFiles !== undefined && n !== opts.expectFiles) {
    console.log(`FAIL --expect-files ${opts.expectFiles}: ${n} file(s) changed`);
    ok = false;
  }
  return ok ? 0 : 1;
}

// ── Self-test ────────────────────────────────────────────────────────────────
function selfTest() {
  const failures = [];
  const fx = join(TOOLS_DIR, 'fixtures/comments-only');
  const manifest = readFileSync(join(fx, 'manifest.tsv'), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('\t'));
  for (const [name, expected, what] of manifest) {
    const files = spawnSync('ls', [fx], { encoding: 'utf8' }).stdout.split('\n');
    const b = files.find((f) => f.startsWith(`${name}.before.`));
    const a = files.find((f) => f.startsWith(`${name}.after.`));
    if (!a || !b) {
      failures.push(`${name}: fixture pair missing`);
      continue;
    }
    let r;
    try {
      r = compareContents(readFileSync(join(fx, b), 'utf8'), readFileSync(join(fx, a), 'utf8'), extOf(a), a);
    } catch (err) {
      r = { equal: null, method: 'crash', detail: String(err && err.message) };
    }
    const got = r.equal === true ? 'equal' : r.equal === false ? 'different' : 'crash';
    const line = `${name}: expected ${expected}, got ${got} (${what})${got === 'different' || got === 'crash' ? ` [${r.method}: ${r.detail}]` : ''}`;
    if (got !== expected) failures.push(line);
    else console.log(`ok   ${line}`);
  }

  // Git mode in a throwaway repository
  const dir = mkdtempSync(join(tmpdir(), 'comments-only-'));
  const self = fileURLToPath(import.meta.url);
  try {
    const sh = (args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    const put = (p, s) => {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), s);
    };
    sh(['init', '-q']);
    sh(['config', 'user.email', 'proof@example.invalid']);
    sh(['config', 'user.name', 'proof']);
    put('apps/a/x.ts', '// D-08\nexport const x = 1;\n');
    put('apps/a/y.ts', 'export const y = 1;\n');
    put('apps/a/README.md', '# D-08\n');
    put('apps/a/data.json', '{"a": 1}\n');
    put('apps/supabase/supabase/migrations/001_init.sql', '-- D-08\nSELECT 1;\n');
    put('scripts/z.mjs', '// D-08\nexport {};\n');
    sh(['add', '-A']);
    sh(['commit', '-q', '-m', 'base']);
    const run = (args) => spawnSync(process.execPath, [self, '--base', 'HEAD', ...args], { cwd: dir, encoding: 'utf8' }).status;
    const reset = () => {
      sh(['reset', '-q', '--hard', 'HEAD']);
      rmSync(join(dir, 'apps/a/new.ts'), { force: true });
    };
    const cases = [
      ['clean tree', () => {}, [], 0],
      ['clean tree with --nonempty', () => {}, ['--nonempty'], 1],
      ['one comment edit', () => put('apps/a/x.ts', '// the value\nexport const x = 1;\n'), ['--nonempty', '--expect-files', '1'], 0],
      ['one comment edit, --expect-files 2', () => put('apps/a/x.ts', '// the value\nexport const x = 1;\n'), ['--expect-files', '2'], 1],
      ['an added file', () => put('apps/a/new.ts', '// new\n'), [], 1],
      ['a deleted file', () => rmSync(join(dir, 'apps/a/y.ts')), [], 1],
      ['a .md change', () => put('apps/a/README.md', '# Notes\n'), [], 1],
      ['a .json change', () => put('apps/a/data.json', '{"a": 2}\n'), [], 1],
      ['a migration comment edit', () => put('apps/supabase/supabase/migrations/001_init.sql', '-- init\nSELECT 1;\n'), [], 1],
      ['a path outside the trees', () => put('scripts/z.mjs', '// z\nexport {};\n'), ['--', 'scripts'], 1],
      ['a mode change', () => execFileSync('chmod', ['+x', join(dir, 'apps/a/y.ts')]), [], 1]
    ];
    for (const [name, act, args, want] of cases) {
      reset();
      act();
      const got = run(args);
      if (got !== want) failures.push(`git mode, ${name}: exit ${got}, expected ${want}`);
      else console.log(`ok   git mode, ${name}: exit ${got}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(failures.length ? `comments-only self-test: ${failures.length} failure(s)` : 'comments-only self-test: all checks passed');
  return failures.length ? 1 : 0;
}

// ── CLI ──────────────────────────────────────────────────────────────────────
function main(argv) {
  const opts = { paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts.paths = argv.slice(i + 1);
      break;
    }
    if (a === '--self-test') opts.selfTest = true;
    else if (a === '--pair') {
      opts.pair = [argv[i + 1], argv[i + 2]];
      i += 2;
    } else if (a === '--as') opts.as = argv[++i];
    else if (a === '--base') opts.base = argv[++i];
    else if (a === '--head') opts.head = argv[++i];
    else if (a === '--nonempty') opts.nonempty = true;
    else if (a === '--expect-files') opts.expectFiles = Number(argv[++i]);
    else {
      console.error(`comments-only: unknown argument ${a}`);
      return 2;
    }
  }
  if (opts.selfTest) return selfTest();
  if (opts.pair) {
    const [b, a] = opts.pair;
    if (!b || !a || !existsSync(b) || !existsSync(a)) {
      console.error('comments-only: --pair needs two existing files');
      return 2;
    }
    const ext = (opts.as ?? extOf(a)).replace(/^\./, '');
    if (!TS_EXT.has(ext) && !TEXT_EXT.has(ext) && ext !== 'svelte') {
      console.error(`comments-only: unknown extension .${ext}`);
      return 2;
    }
    const r = compareContents(readFileSync(b, 'utf8'), readFileSync(a, 'utf8'), ext, a);
    console.log(r.equal ? `equal      ${a}` : `DIFFERENT  ${a}: ${r.method}: ${r.detail}`);
    return r.equal ? 0 : 1;
  }
  if (!opts.base) {
    console.error('comments-only: give --pair, --base or --self-test');
    return 2;
  }
  if (opts.expectFiles !== undefined && !Number.isInteger(opts.expectFiles)) {
    console.error('comments-only: --expect-files needs an integer');
    return 2;
  }
  try {
    git(process.cwd(), ['rev-parse', '--verify', '--quiet', `${opts.base}^{commit}`]);
    if (opts.head) git(process.cwd(), ['rev-parse', '--verify', '--quiet', `${opts.head}^{commit}`]);
  } catch {
    console.error('comments-only: unknown --base or --head ref');
    return 2;
  }
  return gitMode(opts);
}

process.exitCode = main(process.argv.slice(2));
