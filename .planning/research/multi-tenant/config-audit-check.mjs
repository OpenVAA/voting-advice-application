#!/usr/bin/env node
/**
 * Completeness check of the configuration audit (CFG-01).
 *
 * It enumerates every configuration input of the tree on seven surfaces, reading each from its source
 * file at run time (no name is hard-coded), and compares the result with the table between the
 * `config-table:start` and `config-table:end` markers of CONFIG-AUDIT.md beside this script.
 *
 * Run:
 *   node .planning/research/multi-tenant/config-audit-check.mjs              the check
 *   node .planning/research/multi-tenant/config-audit-check.mjs --list       one `surface<TAB>name` line per item
 *   ... --root <dir>                                                         read the surfaces from another checkout
 *
 * `--root` replaces only the tree the surfaces are read from. CONFIG-AUDIT.md is always the one beside
 * this script.
 *
 * Exit codes:
 *   0  the table matches the tree (or `--list` printed)
 *   1  at least one finding; one line per finding on stderr, each naming its kind, surface and name
 *   2  the enumeration itself cannot be trusted: a source file is missing, a surface is empty, or the
 *      two comment-stripping methods disagree
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DOCUMENT = join(SCRIPT_DIR, 'CONFIG-AUDIT.md');
const SURFACES = ['frontend-env', 'edge-env', 'task-env', 'static', 'deployment-settings', 'instance', 'other-env'];
const SKIPPED_DIRS = new Set(['node_modules', '.svelte-kit', 'build', 'dist', '.instance', '.terraform', '.turbo']);

const args = process.argv.slice(2);
const listMode = args.includes('--list');
const rootFlag = args.indexOf('--root');
if (rootFlag !== -1 && !args[rootFlag + 1]) fatal('--root needs a directory');
const ROOT = rootFlag === -1 ? resolve(SCRIPT_DIR, '..', '..', '..') : resolve(args[rootFlag + 1]);

/** Stops the run with exit 2: the enumeration cannot be trusted. */
function fatal(message) {
  process.stderr.write(`ENUMERATION-ERROR\t${message}\n`);
  process.exit(2);
}

/** Reads a file under the root, or stops with exit 2 naming it. */
function source(path) {
  const absolute = join(ROOT, path);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) fatal(`source file missing: ${path}`);
  return readFileSync(absolute, 'utf8');
}

/** Every file under `dir` (relative to the root), depth-first, skipping generated directories. */
function walk(dir, { recursive = true } = {}) {
  const absolute = join(ROOT, dir);
  if (!existsSync(absolute)) fatal(`source directory missing: ${dir}`);
  const files = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive && !SKIPPED_DIRS.has(entry.name)) files.push(...walk(path));
    } else if (entry.isFile()) files.push(path);
  }
  return files.sort();
}

const isTest = (path) => /\.test\.[a-z]+$/.test(path);

/**
 * Replaces every comment of JavaScript or TypeScript source with spaces, keeping string and template
 * literals. A regular-expression literal is not recognised, so a quote inside one can mislead it;
 * `stripCommentsSimply` is the second opinion the edge surface compares it with.
 */
function stripComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else if (char === "'" || char === '"' || char === '`') {
      const start = i++;
      while (i < text.length && text[i] !== char) {
        if (text[i] === '\\') i++;
        if (char !== '`' && text[i] === '\n') break;
        i++;
      }
      out += text.slice(start, ++i);
    } else {
      out += char;
      i++;
    }
  }
  return out;
}

/** A second, line-based comment stripper: block comments, then whole-line and trailing `//` comments. */
function stripCommentsSimply(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
    .split('\n')
    .map((line) => line.replace(/(^|\s)\/\/.*$/, ''))
    .join('\n');
}

/**
 * The text between the bracket at `open` and its match, exclusive. Strings are skipped; the input has
 * no comments left.
 */
function balanced(text, open) {
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const stack = [];
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (char === "'" || char === '"' || char === '`') {
      for (i++; i < text.length && text[i] !== char; i++) if (text[i] === '\\') i++;
    } else if (pairs[char]) stack.push(pairs[char]);
    else if (char === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return text.slice(open + 1, i);
    }
  }
  fatal('unbalanced bracket while scanning a source file');
}

/** The `key: value` entries at the top level of an object literal's body. */
function entries(body) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (char === "'" || char === '"' || char === '`') {
      for (i++; i < body.length && body[i] !== char; i++) if (body[i] === '\\') i++;
    } else if ('{(['.includes(char)) depth++;
    else if ('})]'.includes(char)) depth--;
    else if (char === ',' && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  const result = [];
  for (const part of parts) {
    const match = /^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*:([\s\S]*)$/.exec(part);
    if (match) result.push({ key: match[1] ?? match[2] ?? match[3], value: match[4] });
    else if (part.trim() !== '') fatal(`unreadable object entry: ${part.trim().slice(0, 60)}`);
  }
  return result;
}

/** The body of the object literal passed as the first argument of the call that `pattern` ends at. */
function objectArgument(text, pattern, label) {
  const match = pattern.exec(text);
  if (!match) fatal(`${label} not found`);
  const brace = text.indexOf('{', match.index + match[0].length - 1);
  return balanced(text, brace);
}

// --- The seven enumerators. Each returns the names of its surface. ---

function frontendEnv() {
  const text = stripComments(source('apps/frontend/src/env.ts'));
  return entries(objectArgument(text, /defineEnvVars\s*\(\s*\{/, 'defineEnvVars({...}) in apps/frontend/src/env.ts')).map(
    (entry) => entry.key
  );
}

const findings = [];

function edgeEnv() {
  const dir = 'apps/supabase/supabase/functions';
  const names = new Set();
  const read = /Deno\s*\.\s*env\b(?:\s*\.\s*get\s*\(\s*(?:'([^']*)'|"([^"]*)")\s*\))?/g;
  for (const path of walk(dir).filter((file) => file.endsWith('.ts') && !isTest(file))) {
    const raw = readFileSync(join(ROOT, path), 'utf8');
    const collect = (text) => {
      const found = [];
      for (const match of text.matchAll(read)) found.push(match[1] ?? match[2] ?? null);
      return found;
    };
    const primary = collect(stripComments(raw));
    const second = collect(stripCommentsSimply(raw));
    if (primary.join('\n') !== second.join('\n'))
      fatal(`the two comment strippers disagree on the Deno.env reads of ${path}`);
    for (const name of primary) {
      if (name === null) findings.push(`DYNAMIC-READ\tedge-env\t${path}: a Deno.env use that is not get('<literal>')`);
      else names.add(name);
    }
  }
  return [...names];
}

function taskEnv() {
  const files = walk('infra').filter((path) => path.split(sep).pop() === 'task-environment.json');
  if (files.length === 0) fatal('no task-environment.json under infra/');
  const names = new Set();
  for (const path of files) {
    const parsed = JSON.parse(source(path));
    if (!Array.isArray(parsed.variables)) fatal(`${path} has no variables array`);
    for (const variable of parsed.variables) names.add(variable.name);
  }
  return [...names];
}

function staticKeys() {
  const text = stripComments(source('packages/app-shared/src/settings/staticSettings.schema.ts'));
  const body = objectArgument(text, /StaticSettingsSchema\s*=\s*z\s*\.\s*(?:strictObject|object)\s*\(\s*\{/, 'StaticSettingsSchema');
  const names = new Set();
  for (const { key, value } of entries(body)) {
    // The object literals the value itself declares, outermost only: a union contributes each member.
    const children = new Set();
    const object = /\.\s*(?:strictObject|object|looseObject)\s*\(\s*\{/g;
    let match;
    while ((match = object.exec(value))) {
      const brace = match.index + match[0].length - 1;
      const inner = balanced(value, brace);
      for (const child of entries(inner)) children.add(child.key);
      object.lastIndex = brace + inner.length + 1;
    }
    if (children.size === 0) names.add(key);
    else for (const child of children) names.add(`${key}.${child}`);
  }
  return [...names];
}

function deploymentSettings() {
  const dirs = ['apps/supabase/supabase/schema', 'apps/supabase/supabase/migrations'];
  source('apps/supabase/supabase/schema/109-deployment-settings.sql');
  const names = new Set();
  const constraint = /^(constraint|primary|unique|check|foreign|exclude|like)$/i;
  for (const path of dirs.flatMap((dir) => walk(dir)).filter((file) => file.endsWith('.sql'))) {
    const sql = readFileSync(join(ROOT, path), 'utf8').replace(/--.*$/gm, '');
    const create = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?private\.deployment_settings\s*\(/gi;
    let match;
    while ((match = create.exec(sql))) {
      const body = balanced(sql, match.index + match[0].length - 1);
      let depth = 0;
      let piece = '';
      const pieces = [];
      for (const char of body) {
        if (char === '(') depth++;
        if (char === ')') depth--;
        if (char === ',' && depth === 0) {
          pieces.push(piece);
          piece = '';
        } else piece += char;
      }
      pieces.push(piece);
      for (const column of pieces) {
        const word = /^\s*"?([A-Za-z_][\w]*)"?/.exec(column);
        if (word && !constraint.test(word[1])) names.add(word[1]);
      }
    }
    const alter = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?private\.deployment_settings\b([^;]*);/gi;
    while ((match = alter.exec(sql))) {
      for (const added of match[1].matchAll(/ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?([A-Za-z_]\w*)"?/gi)) {
        if (!constraint.test(added[1])) names.add(added[1]);
      }
    }
  }
  return [...names];
}

function instanceInputs() {
  const files = [
    ...walk('apps/frontend', { recursive: false }),
    ...walk('apps/frontend/src/lib'),
    ...walk('packages/app-shared'),
    'turbo.json',
    'instance/README.md'
  ].filter((path) => !isTest(path));
  source('instance/README.md');
  const names = new Set();
  const add = (segment) => {
    const clean = segment.replace(/\.+$/, '');
    if (clean !== '' && clean !== 'README.md') names.add(`instance/${clean}`);
  };
  for (const path of files) {
    if (!existsSync(join(ROOT, path))) continue;
    const text = readFileSync(join(ROOT, path), 'utf8');
    for (const match of text.matchAll(/instance\/([A-Za-z0-9_][A-Za-z0-9_.-]*)/g)) add(match[1]);
    for (const match of text.matchAll(/['"]instance['"]\s*,\s*['"]([A-Za-z0-9_][A-Za-z0-9_.-]*)['"]/g)) add(match[1]);
  }
  // The layout block of instance/README.md: the entries one level below `instance/` in its tree drawing.
  for (const match of source('instance/README.md').matchAll(/^[├└]── ([A-Za-z0-9_][A-Za-z0-9_.-]*)/gm)) add(match[1]);
  return [...names];
}

function otherEnv() {
  const names = new Set();
  for (const match of source('.env.example').matchAll(/^(?:#\s?)?([A-Z][A-Z0-9_]*)=/gm)) names.add(match[1]);
  const files = walk('apps/frontend', { recursive: false }).filter(
    (path) => /\.(?:js|mjs|cjs|ts)$/.test(path) && !isTest(path)
  );
  for (const path of files) {
    const text = stripComments(readFileSync(join(ROOT, path), 'utf8'));
    for (const match of text.matchAll(/process\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g)) names.add(match[1]);
  }
  return [...names];
}

const enumerators = {
  'frontend-env': frontendEnv,
  'edge-env': edgeEnv,
  'task-env': taskEnv,
  static: staticKeys,
  'deployment-settings': deploymentSettings,
  instance: instanceInputs,
  'other-env': otherEnv
};

const enumerated = new Map();
for (const surface of SURFACES) {
  const names = [...new Set(enumerators[surface]())].sort();
  if (names.length === 0) fatal(`surface ${surface} enumerates no name`);
  enumerated.set(surface, names);
}

if (listMode) {
  const lines = [];
  for (const [surface, names] of enumerated) for (const name of names) lines.push(`${surface}\t${name}`);
  process.stdout.write(`${lines.sort().join('\n')}\n`);
  process.stderr.write(`root: ${ROOT}\n`);
  process.exit(findings.length === 0 ? 0 : 1);
}

// --- The check: the table against the enumeration. ---

/** The rows of the table between the two markers, or null when the document or a marker is absent. */
function tableRows() {
  if (!existsSync(DOCUMENT)) return null;
  const text = readFileSync(DOCUMENT, 'utf8');
  const start = text.indexOf('<!-- config-table:start -->');
  const end = text.indexOf('<!-- config-table:end -->');
  if (start === -1 || end === -1 || end < start) return null;
  const rows = [];
  for (const line of text.slice(start, end).split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|\s*$/, '')
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim());
    if (cells[0] === 'Name' || /^:?-+:?$/.test(cells[0])) continue;
    const [name, surfaces, cls, reason, readAt, size, priority, owner] = cells;
    rows.push({
      name: (name ?? '').replace(/^`|`$/g, ''),
      surfaces: (surfaces ?? '').split(',').map((surface) => surface.trim()).filter(Boolean),
      cls: cls ?? '',
      reason: reason ?? '',
      readAt: (readAt ?? '').replace(/^`|`$/g, ''),
      size: size ?? '',
      priority: priority ?? '',
      owner: owner ?? ''
    });
  }
  return rows;
}

/** Whether a "Read at" cell is `unread` or names an existing file under the root with that many lines. */
function readAtHolds(cell) {
  if (cell === 'unread') return true;
  const match = /^(.+):(\d+)$/.exec(cell);
  if (!match) return false;
  const absolute = resolve(ROOT, match[1]);
  if (relative(ROOT, absolute).startsWith('..') || !existsSync(absolute) || !statSync(absolute).isFile()) return false;
  const line = Number(match[2]);
  return line >= 1 && readFileSync(absolute, 'utf8').split('\n').length >= line;
}

const rows = tableRows();
if (rows === null) {
  findings.push(`NO-TABLE\t-\t${relative(process.cwd(), DOCUMENT)} or its config-table markers are absent`);
} else {
  const byName = new Map();
  for (const row of rows) {
    if (byName.has(row.name)) findings.push(`DUPLICATE\t${row.surfaces.join(',')}\t${row.name}`);
    else byName.set(row.name, row);
  }
  for (const [surface, names] of enumerated) {
    for (const name of names) {
      if (!byName.get(name)?.surfaces.includes(surface)) findings.push(`MISSING\t${surface}\t${name}`);
    }
  }
  for (const row of rows) {
    const where = row.surfaces.join(',') || '-';
    if (row.surfaces.length === 0) findings.push(`STALE\t-\t${row.name}: the row names no surface`);
    for (const surface of row.surfaces) {
      if (surface === 'derived') continue;
      if (!enumerated.get(surface)?.includes(row.name)) findings.push(`STALE\t${surface}\t${row.name}`);
    }
    if (!['a', 'b', 'c'].includes(row.cls)) findings.push(`BAD-CLASS\t${where}\t${row.name}`);
    if (row.reason === '') findings.push(`NO-REASON\t${where}\t${row.name}`);
    if (!readAtHolds(row.readAt)) findings.push(`BAD-READ-AT\t${where}\t${row.name}: ${row.readAt || '(empty)'}`);
    if (row.cls === 'a' || row.cls === 'c') {
      if (!['S', 'M', 'L'].includes(row.size)) findings.push(`NO-SIZE\t${where}\t${row.name}`);
      if (!['P1', 'P2', 'P3'].includes(row.priority)) findings.push(`NO-PRIORITY\t${where}\t${row.name}`);
      if (row.owner === '' || row.owner === '-') findings.push(`NO-OWNER\t${where}\t${row.name}`);
    }
  }
}

process.stdout.write(`root: ${ROOT}\n`);
if (findings.length > 0) {
  process.stderr.write(`${findings.join('\n')}\n`);
  process.stdout.write(`FAIL: ${findings.length} finding(s)\n`);
  process.exit(1);
}
for (const [surface, names] of enumerated) process.stdout.write(`${surface}: ${names.length}\n`);
const counts = { a: 0, b: 0, c: 0 };
for (const row of rows) counts[row.cls]++;
process.stdout.write(`rows: ${rows.length} (a ${counts.a}, b ${counts.b}, c ${counts.c})\n`);
process.stdout.write('OK: every enumerated input has a row and no row is stale\n');
