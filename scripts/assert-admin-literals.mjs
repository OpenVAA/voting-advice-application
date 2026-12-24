#!/usr/bin/env node
// KEEP-GUARD: user-facing Admin App text written in source instead of the translation catalogue, which leaves other locales untranslated.

/**
 * ADMIN-LITERALS GUARD.
 *
 * What it forbids, in the Admin App: user-facing text written in the source rather than read from the catalogue through `t()`. One rule name per finding:
 *   markup-text     — a template text node holding two or more consecutive letters (`\p{L}{2,}`), in a `.svelte` file's markup. Comments, `<script>` and `<style>` are not markup.
 *   attribute-text  — a static text part holding two or more consecutive letters in the value of a user-facing attribute or prop, on an element or a component: `aria-label`, `aria-description`, `title`, `placeholder`, `alt`, `label`, `text`, `heading`, `description`, `hint`, `summary`, and the admin kit's text props `message`, `legend`, `caption`, `error`, `status`, `submitLabel`, `cancelLabel`, `confirmLabel`, `selectAllLabel`, `regionLabel` and `submitDisabledReason` (USER_FACING_ATTRIBUTES). An expression value (`text={t('…')}`) passes; a value mixing text and expressions is reported for its text.
 *   error-message   — an `error(<4xx|5xx>, <message>)` call whose message is a string literal, or a template literal without `${…}`, holding two or more consecutive letters, in a `.ts` file or a `.svelte` file's `<script>` blocks, outside comments. A message that is an expression (`t('error.404')`) passes.
 * The `.svelte` markup rules read the tree `svelte/compiler` parses (`modern: true`), resolved from the frontend workspace; `error-message` is a text scan with comments blanked.
 *
 * Scope: the tracked `.svelte` and `.ts` files under `apps/frontend/src/routes/admin/` and `apps/frontend/src/lib/admin/`, the admin kit's own directories included, and `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`.
 *
 * EXEMPTIONS: text whose letter runs are all in ALLOWED_TOKENS, a list of non-language tokens kept empty until a token must pass.
 *
 * NOT SCANNED: `*.test.ts` and `*.testUtils.ts` files, and anything outside the scope above.
 *
 * The self-test also runs in every gate and --report invocation, after the scan and before the verdict. A gate whose self-test fails is not trusted.
 *
 * Usage:
 *   node scripts/assert-admin-literals.mjs               # gate: exit 1 on any finding
 *   node scripts/assert-admin-literals.mjs --report      # print findings, exit 0 unless the self-test fails
 *   node scripts/assert-admin-literals.mjs --self-test   # scan the fixture, compare with its .violations file
 *
 * Output: one finding per line on stdout, as `<path>:<line>: <rule>`, in line order per file. A tracked file that cannot be read or parsed is named on stderr. The closing summary line, with the count per rule, goes to stderr, so stdout holds findings and nothing else.
 *
 * In the fixture a line `<!-- @as <path> -->` makes the guard treat the lines after it, up to the next such line, as a file at that path, with that path's scope; findings name the fixture and its own line numbers.
 *
 * Exit codes:
 *   0 - no finding, no unreadable or unparsable file and the self-test passed; or --report with a passing self-test; or --self-test passed
 *   1 - at least one finding, a file that could not be read or parsed, or a failed self-test (gate mode); a failed self-test (--report); or --self-test found a difference
 *   2 - usage error
 */

import { commentMapOf, FAMILY_BY_EXT } from './lib/comment-spans.mjs';
import { parseSvelte } from './lib/svelte-ast.mjs';
import { lineIndex, runWholeFileGuard } from './lib/text-guard.mjs';

const SELF = 'scripts/assert-admin-literals.mjs';
const TREES = ['apps/frontend/src/routes/admin/', 'apps/frontend/src/lib/admin/'];
const ADMIN_NAV = 'apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte';

/** The attributes and props whose value a user reads or hears. */
const USER_FACING_ATTRIBUTES = new Set([
  'aria-label',
  'aria-description',
  'title',
  'placeholder',
  'alt',
  'label',
  'text',
  'heading',
  'description',
  'hint',
  'summary',
  'message',
  'legend',
  'caption',
  'error',
  'status',
  'submitLabel',
  'cancelLabel',
  'confirmLabel',
  'selectAllLabel',
  'regionLabel',
  'submitDisabledReason'
]);

/** Letter runs that are not language and may stand in the source, such as a product or format name. */
const ALLOWED_TOKENS = new Set([]);

const LETTERS = /\p{L}{2,}/gu;
const ERROR_CALL = /(?<![\w$.])error\(\s*([45]\d\d)\s*,\s*(['"`])/g;

function fail(message) {
  console.error(`${SELF}: ${message}`);
  console.error(`usage: node ${SELF} [--report | --self-test]`);
  process.exit(2);
}

// ── Arguments ──
let report = false;
let selfTest = false;
for (const a of process.argv.slice(2)) {
  if (a === '--report') report = true;
  else if (a === '--self-test') selfTest = true;
  else fail(`unexpected argument '${a}'`);
}
if (selfTest && report) fail('--self-test takes no other flag');

// ── Scope ──
function inScope(file) {
  if (!(file.endsWith('.svelte') || file.endsWith('.ts'))) return false;
  if (file.endsWith('.test.ts') || file.endsWith('.testUtils.ts')) return false;
  return file === ADMIN_NAV || TREES.some((tree) => file.startsWith(tree));
}

runWholeFileGuard({
  self: SELF,
  guardName: 'Admin-literals guard',
  rules: ['markup-text', 'attribute-text', 'error-message'],
  trees: [...TREES, ADMIN_NAV],
  inScope,
  findings,
  fixtureInput: 'scripts/fixtures/assert-admin-literals.input.svelte',
  fixtureExpected: 'scripts/fixtures/assert-admin-literals.expected.svelte.violations',
  remedy:
    "Admin-literals guard — read every user-facing string from the catalogue with t('<namespace>.<key>'), in markup, in user-facing attributes and in error() messages.",
  report,
  selfTest
});

// ── Matching ──
/** The findings in one file's text, `{ line, rule }`, in line order. A `.svelte` file that does not parse throws. */
function findings(text, file) {
  const lineOf = lineIndex(text);
  const out = [];
  if (file.endsWith('.svelte')) {
    const ast = parseSvelte(text, { modern: true });
    walkMarkup(ast.fragment, text, out);
    const scriptRanges = [ast.instance, ast.module].filter(Boolean).map((s) => [s.start, s.end]);
    out.push(...errorMessages(keepRanges(text, scriptRanges)));
  } else {
    out.push(...errorMessages(text));
  }
  return out.sort((a, b) => a.offset - b.offset).map(({ offset, rule }) => ({ line: lineOf(offset), rule }));
}

/**
 * Collect `markup-text` and `attribute-text` findings from a parsed template subtree. Every property of a node is
 * walked, so the fragments of blocks, snippets and special elements are reached without naming each node type.
 */
function walkMarkup(node, text, out) {
  if (Array.isArray(node)) {
    for (const child of node) walkMarkup(child, text, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Text') {
    const offset = firstLanguageLetter(text, node.start, node.end);
    if (offset !== null) out.push({ offset, rule: 'markup-text' });
    return;
  }
  if ((node.type === 'RegularElement' || node.type === 'SvelteElement') && ['script', 'style'].includes(node.name))
    return;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'metadata' || key === 'expression' || key === 'name_loc') continue;
    if (key === 'attributes') {
      for (const attribute of value) attributeFindings(attribute, text, out);
      continue;
    }
    walkMarkup(value, text, out);
  }
}

/** The `attribute-text` finding of one attribute, when it is user-facing and its static text holds letters. */
function attributeFindings(attribute, text, out) {
  if (attribute.type !== 'Attribute' || !USER_FACING_ATTRIBUTES.has(attribute.name)) return;
  const parts = Array.isArray(attribute.value) ? attribute.value : [];
  for (const part of parts) {
    if (part.type !== 'Text') continue;
    if (firstLanguageLetter(text, part.start, part.end) !== null) {
      out.push({ offset: attribute.start, rule: 'attribute-text' });
      return;
    }
  }
}

/** The offset of the first letter run in `text[start, end)` that is not an allowed token, or null. */
function firstLanguageLetter(text, start, end) {
  for (const match of text.slice(start, end).matchAll(LETTERS)) {
    if (!ALLOWED_TOKENS.has(match[0])) return start + match.index;
  }
  return null;
}

/** The `error-message` findings in script text, comments blanked first. */
function errorMessages(script) {
  const code = blankComments(script);
  const out = [];
  for (const match of code.matchAll(ERROR_CALL)) {
    const quote = match[2];
    const bodyStart = match.index + match[0].length;
    const bodyEnd = closingQuote(code, bodyStart, quote);
    if (bodyEnd === null) continue;
    const body = code.slice(bodyStart, bodyEnd);
    if (quote === '`' && body.includes('${')) continue;
    if (firstLanguageLetter(body, 0, body.length) !== null) out.push({ offset: match.index, rule: 'error-message' });
  }
  return out;
}

/** The index of the quote that closes a string literal whose body starts at `start`, or null. */
function closingQuote(text, start, quote) {
  let i = start;
  while (i < text.length) {
    if (text[i] === '\\') i += 2;
    else if (text[i] === quote) return i;
    else if (text[i] === '\n' && quote !== '`') return null;
    else i += 1;
  }
  return null;
}

/** Replace every comment in TypeScript text with spaces, keeping newlines, so offsets stay where they were. */
function blankComments(script) {
  const { spans } = commentMapOf(script, FAMILY_BY_EXT.ts);
  const chars = script.split('');
  for (const [start, end] of spans) for (let i = start; i < end; i += 1) if (chars[i] !== '\n') chars[i] = ' ';
  return chars.join('');
}

/** Blank everything outside the given `[start, end)` ranges, keeping newlines. */
function keepRanges(text, ranges) {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const kept = ranges.some(([start, end]) => i >= start && i < end);
    out += kept || text[i] === '\n' ? text[i] : ' ';
  }
  return out;
}
