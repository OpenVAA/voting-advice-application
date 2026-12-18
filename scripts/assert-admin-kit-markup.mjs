#!/usr/bin/env node
// KEEP-GUARD: Admin App markup that bypasses the admin kit and shared components (raw controls, non-theme colours) and so their accessibility and styling.

/**
 * ADMIN-KIT-MARKUP GUARD.
 *
 * What it forbids, in the Admin App outside the admin kit's own directories: the markup the kit and the shared components replace, and colours that are not the theme's semantic ones. One rule name per finding:
 *   btn-class           — a `btn` or `btn-*` token in a `class="…"` / `class={…}` value (one finding per attribute), or a `class:btn…` directive. A button is the shared `Button`, whose look is its props.
 *   raw-button          — a `<button` element.
 *   raw-select          — a `<select` element.
 *   raw-textarea        — a `<textarea` element.
 *   raw-input           — an `<input` element that is not hidden (see below).
 *   raw-dialog          — a `<dialog` element.
 *   raw-modal           — a `<Modal`, `<ModalContainer` or `<ConfirmationModal` instance. A dialog is the kit's dialog.
 *   dialog-confirmation — a `<ButtonWithConfirmation` whose tag lacks `confirmationType="inline"`. A confirmation in a dialog is the kit's confirm dialog.
 *   alert-call          — an `alert(` or `window.alert(` call, in a `.ts` file or anywhere in a `.svelte` file. An outcome is the kit's status banner.
 *   non-semantic-colour — in a `class` or `style` attribute value: a Tailwind palette colour (`bg-red-500`), an arbitrary colour (`text-[#…]`, `-[rgb(…)]`, `-[var(…)]`), or a hex literal. One finding per attribute.
 * Tag names are case-sensitive: `<Button`, `<Input` and `<Select` are components and pass.
 *
 * A hidden input passes: a tag holding `type="hidden"` or the standalone boolean attribute `hidden` (a bare name at attribute position, with no value). `class="hidden"`, `aria-hidden`, `data-hidden` and `hidden={…}` do not hide an input. A tag runs to its closing `>`, counted outside quoted values and `{…}` expressions, so `{a > b}` does not end it and an attribute on a later line belongs to it.
 *
 * Scope: the tracked `.svelte` and `.ts` files under `apps/frontend/src/routes/admin/` and `apps/frontend/src/lib/admin/`, and `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`. Markup rules apply to `.svelte` files, outside `<!-- … -->` comments and the contents of `<script>` and `<style>` blocks; `alert-call` applies to `.ts` files and to `.svelte` files outside comments.
 *
 * EXEMPTIONS: the admin kit's own directories under `apps/frontend/src/lib/admin/components/` — `formField`, `localizedField`, `errorSummary`, `dialog`, `statusBanner`, `emptyState`, `table` — which are where the raw elements live. `jobs/` and `languageFeatures/` are checked like pages.
 *
 * NOT SCANNED: `*.test.ts` and `*.testUtils.ts` files, and anything outside the scope above.
 *
 * The self-test also runs in every gate and --report invocation, after the scan and before the verdict. A gate whose self-test fails is not trusted.
 *
 * Usage:
 *   node scripts/assert-admin-kit-markup.mjs               # gate: exit 1 on any finding
 *   node scripts/assert-admin-kit-markup.mjs --report      # print findings, exit 0 unless the self-test fails
 *   node scripts/assert-admin-kit-markup.mjs --self-test   # scan the fixture, compare with its .violations file
 *
 * Output: one finding per line on stdout, as `<path>:<line>: <rule>`, in line order per file. A tracked file that cannot be read is named on stderr. The closing summary line, with the count per rule, goes to stderr, so stdout holds findings and nothing else.
 *
 * In the fixture a line `<!-- @as <path> -->` makes the guard treat the lines after it, up to the next such line, as a file at that path, with that path's scope and exemptions; findings name the fixture and its own line numbers.
 *
 * Exit codes:
 *   0 - no finding, no unreadable file and the self-test passed; or --report with a passing self-test; or --self-test passed
 *   1 - at least one finding, a file that could not be read, or a failed self-test (gate mode); a failed self-test (--report); or --self-test found a difference
 *   2 - usage error
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareWithExpected, trackedFiles } from './lib/text-guard.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'scripts/assert-admin-kit-markup.mjs';
const GUARD_NAME = 'Admin-kit-markup guard';
const FIXTURE_INPUT = 'scripts/fixtures/assert-admin-kit-markup.input.svelte';
const FIXTURE_EXPECTED = 'scripts/fixtures/assert-admin-kit-markup.expected.svelte.violations';

const TREES = ['apps/frontend/src/routes/admin/', 'apps/frontend/src/lib/admin/'];
const ADMIN_NAV = 'apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte';
const KIT_DIRS = ['formField', 'localizedField', 'errorSummary', 'dialog', 'statusBanner', 'emptyState', 'table'].map(
  (dir) => `apps/frontend/src/lib/admin/components/${dir}/`
);

const RULES = [
  'btn-class',
  'raw-button',
  'raw-select',
  'raw-textarea',
  'raw-input',
  'raw-dialog',
  'raw-modal',
  'dialog-confirmation',
  'alert-call',
  'non-semantic-colour'
];

/** The rule of each element or component tag the kit replaces outright. */
const TAG_RULES = {
  button: 'raw-button',
  select: 'raw-select',
  textarea: 'raw-textarea',
  dialog: 'raw-dialog',
  Modal: 'raw-modal',
  ModalContainer: 'raw-modal',
  ConfirmationModal: 'raw-modal'
};

const BTN_TOKEN = /(?<![\w-])btn(?:-[\w-]+)?(?![\w-])/;
const PALETTE =
  /(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline|from|to|via|decoration|divide|accent|caret|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
const ARBITRARY_COLOUR = /-\[(?:#|rgb|hsl|oklch|var\()/;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const ALERT_CALL = /(?<![\w$.])(?:window\.)?alert\(/g;

const REMEDY = `${GUARD_NAME} — use the admin kit (FormField, CheckboxGroup, LocalizedField, the dialogs, StatusBanner, EmptyState, AdminTable) and the shared Button, Input and Select, with semantic colours only; see phase 241.`;

function fail(message) {
  console.error(`${SELF}: ${message}`);
  console.error(`usage: node ${SELF} [--report | --self-test]`);
  process.exit(2);
}

// ── Arguments ──
const argv = process.argv.slice(2);
let report = false;
let selfTest = false;
for (const a of argv) {
  if (a === '--report') report = true;
  else if (a === '--self-test') selfTest = true;
  else fail(`unexpected argument '${a}'`);
}
if (selfTest && report) fail('--self-test takes no other flag');

process.chdir(REPO_ROOT);

// ── Scope ──
function inScope(file) {
  if (!(file.endsWith('.svelte') || file.endsWith('.ts'))) return false;
  if (file.endsWith('.test.ts') || file.endsWith('.testUtils.ts')) return false;
  if (KIT_DIRS.some((dir) => file.startsWith(dir))) return false;
  return file === ADMIN_NAV || TREES.some((tree) => file.startsWith(tree));
}

// ── Self-test: the fixture against its committed findings ──
function runSelfTest() {
  const lines = readFileSync(path.join(REPO_ROOT, FIXTURE_INPUT), 'utf8').split('\n');
  const directive = /^\s*<!-- @as (\S+) -->\s*$/;
  const observed = [];
  let start = 0;
  let asPath = FIXTURE_INPUT;
  function flush(end) {
    if (!inScope(asPath)) return;
    // The other segments' lines are blanked, so each finding's line number is the fixture's own.
    const text = lines.map((line, i) => (i >= start && i < end ? line : '')).join('\n');
    for (const { line, rule } of findings(text, asPath)) observed.push(`${FIXTURE_INPUT}:${line}: ${rule}`);
  }
  for (let i = 0; i < lines.length; i += 1) {
    const match = directive.exec(lines[i]);
    if (!match) continue;
    flush(i);
    start = i + 1;
    asPath = match[1];
  }
  flush(lines.length);
  return compareWithExpected(GUARD_NAME, observed, FIXTURE_EXPECTED);
}

if (selfTest) process.exitCode = runSelfTest() ? 0 : 1;
else scan();

// ── The scan ──
// The exit status is set rather than forced: writes to a pipe are asynchronous, and an immediate exit would drop findings that are still queued.
function scan() {
  const files = trackedFiles({ trees: [...TREES, ADMIN_NAV], skip: (file) => !inScope(file) });
  const perRule = Object.fromEntries(RULES.map((r) => [r, 0]));
  let total = 0;
  let unreadable = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(path.join(REPO_ROOT, file), 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      console.error(`${SELF}: cannot read ${file}: ${error?.code ?? 'unknown error'}`);
      unreadable += 1;
      continue;
    }
    for (const { line, rule } of findings(text, file)) {
      console.log(`${file}:${line}: ${rule}`);
      perRule[rule] += 1;
      total += 1;
    }
  }
  const ruleSummary = RULES.map((r) => `${r} ${perRule[r]}`).join(', ');
  console.error(
    `${GUARD_NAME} — ${files.length} file(s) scanned, ${unreadable} unreadable; ${total} finding(s) (${ruleSummary}).`
  );
  const selfTestPassed = runSelfTest();
  if (!selfTestPassed)
    console.error(
      `${SELF}: the self-test did not match its committed expectations (printed above), so the result over the tracked tree cannot be trusted.`
    );
  if (total > 0) console.error(REMEDY);
  if (!selfTestPassed) process.exitCode = 1;
  else process.exitCode = (total > 0 || unreadable > 0) && !report ? 1 : 0;
}

// ── Matching ──
/** The findings in one file's text, `{ line, rule }`, in line order. */
function findings(text, file) {
  const lineOf = lineIndex(text);
  const out = [];
  const visible = blank(text, /<!--[\s\S]*?-->/g);
  for (const match of visible.matchAll(ALERT_CALL)) out.push({ offset: match.index, rule: 'alert-call' });
  if (file.endsWith('.svelte')) {
    const markup = blankBlockContents(visible);
    for (const tag of tags(markup)) out.push(...tagFindings(tag));
  }
  return out.sort((a, b) => a.offset - b.offset).map(({ offset, rule }) => ({ line: lineOf(offset), rule }));
}

/** The findings of one parsed tag. */
function tagFindings({ name, offset, attributes }) {
  const out = [];
  const rule = TAG_RULES[name];
  if (rule) out.push({ offset, rule });
  if (name === 'input' && !isHidden(attributes)) out.push({ offset, rule: 'raw-input' });
  if (
    name === 'ButtonWithConfirmation' &&
    !attributes.some((a) => a.name === 'confirmationType' && unquote(a.value) === 'inline')
  )
    out.push({ offset, rule: 'dialog-confirmation' });
  for (const a of attributes) {
    if (a.name.startsWith('class:') && BTN_TOKEN.test(a.name.slice('class:'.length)))
      out.push({ offset: a.offset, rule: 'btn-class' });
    if (a.value === null) continue;
    if (a.name === 'class' && BTN_TOKEN.test(a.value)) out.push({ offset: a.offset, rule: 'btn-class' });
    if (
      (a.name === 'class' || a.name === 'style') &&
      (PALETTE.test(a.value) || ARBITRARY_COLOUR.test(a.value) || HEX.test(a.value))
    )
      out.push({ offset: a.offset, rule: 'non-semantic-colour' });
  }
  return out;
}

/** Whether an input's attributes hide it: `type="hidden"` or the bare boolean `hidden`. */
function isHidden(attributes) {
  return attributes.some(
    (a) => (a.name === 'hidden' && a.value === null) || (a.name === 'type' && unquote(a.value) === 'hidden')
  );
}

function unquote(value) {
  if (value === null) return null;
  return /^(["']).*\1$/s.test(value) ? value.slice(1, -1) : value;
}

/**
 * Every tag opening in the markup, with its attributes. An attribute is `{ name, value, offset }`, `value` being the raw text after `=` (quotes kept) or null for a bare name; a `{…}` spread or shorthand is skipped. The search for the next tag resumes right after this tag's name, so a `<` that only looks like a tag cannot hide the tags after it.
 */
function* tags(text) {
  const open = /<([A-Za-z][\w.:-]*)/g;
  let match;
  while ((match = open.exec(text))) {
    const offset = match.index;
    const attributes = [];
    let i = match.index + match[0].length;
    while (i < text.length) {
      while (i < text.length && /\s/.test(text[i])) i += 1;
      const c = text[i];
      if (c === undefined || c === '>' || c === '<') break;
      if (c === '/') {
        i += 1;
        continue;
      }
      if (c === '{') {
        i = skipExpression(text, i);
        continue;
      }
      const nameStart = i;
      while (i < text.length && !/[\s=/>]/.test(text[i])) i += 1;
      const name = text.slice(nameStart, i);
      if (name === '') {
        i += 1;
        continue;
      }
      let j = i;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      if (text[j] !== '=') {
        attributes.push({ name, value: null, offset: nameStart });
        continue;
      }
      j += 1;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      const valueStart = j;
      if (text[j] === '"' || text[j] === "'") j = skipQuotedValue(text, j);
      else if (text[j] === '{') j = skipExpression(text, j);
      else while (j < text.length && !/[\s>]/.test(text[j])) j += 1;
      attributes.push({ name, value: text.slice(valueStart, j), offset: nameStart });
      i = j;
    }
    yield { name: match[1], offset, attributes };
  }
}

/** The index after a quoted attribute value starting at `start`; `{…}` inside it may hold the quote character. */
function skipQuotedValue(text, start) {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length && text[i] !== quote) i = text[i] === '{' ? skipExpression(text, i) : i + 1;
  return i + 1;
}

/** The index after the `{…}` expression starting at `start`, counting brace depth outside string literals. */
function skipExpression(text, start) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      i += 1;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  return i;
}

/** Replace every match of `re` with spaces, keeping newlines, so offsets and line numbers stay where they were. */
function blank(text, re) {
  return text.replace(re, (m) => m.replace(/[^\n]/g, ' '));
}

/** Blank the contents of `<script>` and `<style>` blocks, keeping their opening tags. */
function blankBlockContents(text) {
  return text.replace(
    /(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)/g,
    (_, openTag, _name, body, closeTag) => openTag + body.replace(/[^\n]/g, ' ') + closeTag
  );
}

/** A function from an offset in `text` to its 1-based line number. */
function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}
