#!/usr/bin/env node
// KEEP-GUARD: Admin App markup that bypasses the admin kit and shared components (raw controls, non-theme colours) and so their accessibility and styling.

/**
 * ADMIN-KIT-MARKUP GUARD.
 *
 * What it forbids, in the Admin App outside the admin kit's own directories: the markup the kit and the shared components replace, and colours that are not the theme's semantic ones. One rule name per finding:
 *   btn-class           — a `btn` or `btn-*` token in a `class` attribute's static text and the string literals of its `{…}` values (one finding per attribute), or a `class:btn…` directive. A button is the shared `Button`, whose look is its props.
 *   raw-button          — a `<button` element.
 *   raw-select          — a `<select` element.
 *   raw-textarea        — a `<textarea` element.
 *   raw-input           — an `<input` element that is not hidden (see below).
 *   raw-dialog          — a `<dialog` element.
 *   raw-modal           — a `<Modal` or `<ModalContainer` instance. A dialog is the kit's dialog.
 *   alert-call          — an `alert(` or `window.alert(` call, in a `.ts` file or in a `.svelte` file's scripts and markup. An outcome is the kit's status banner.
 *   non-semantic-colour — in a `class` or `style` attribute's static text and the string literals of its `{…}` values: a Tailwind palette colour (`bg-red-500`), a white or black literal (`text-white`, `bg-black`), an arbitrary colour (`text-[#…]`, `-[rgb(…)]`, `-[var(…)]`), or a hex literal. One finding per attribute.
 * Tag names are case-sensitive: `<Button`, `<Input` and `<Select` are components and pass.
 *
 * A hidden input passes: a tag holding `type="hidden"` or the boolean attribute `hidden` with no value. `class="hidden"`, `aria-hidden`, `data-hidden` and `hidden={…}` do not hide an input.
 *
 * The `.svelte` markup rules read the tree `svelte/compiler` parses (`modern: true`), resolved from the frontend workspace; `alert-call` is a text scan.
 *
 * Scope: the tracked `.svelte` and `.ts` files under `apps/frontend/src/routes/admin/` and `apps/frontend/src/lib/admin/`, and `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`. Markup rules apply to `.svelte` files' markup; `alert-call` applies to `.ts` files and to `.svelte` files' scripts and markup, outside `<!-- … -->` comments.
 *
 * EXEMPTIONS: the admin kit's own directories under `apps/frontend/src/lib/admin/components/` — `formField`, `localizedField`, `errorSummary`, `dialog`, `statusBanner`, `emptyState`, `table`, `picker`, `dateField`, `actionMenu`, `filterBar`, `optionList`, `foldSection` — which are where the raw elements live. `jobs/` and `languageFeatures/` are checked like pages.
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
 * Output: one finding per line on stdout, as `<path>:<line>: <rule>`, in line order per file. A tracked file that cannot be read or parsed is named on stderr. The closing summary line, with the count per rule, goes to stderr, so stdout holds findings and nothing else.
 *
 * In the fixture a line `<!-- @as <path> -->` makes the guard treat the lines after it, up to the next such line, as a file at that path, with that path's scope and exemptions; findings name the fixture and its own line numbers.
 *
 * Exit codes:
 *   0 - no finding, no unreadable or unparsable file and the self-test passed; or --report with a passing self-test; or --self-test passed
 *   1 - at least one finding, a file that could not be read or parsed, or a failed self-test (gate mode); a failed self-test (--report); or --self-test found a difference
 *   2 - usage error
 */

import { parseSvelte } from './lib/svelte-ast.mjs';
import { lineIndex, runWholeFileGuard } from './lib/text-guard.mjs';

const SELF = 'scripts/assert-admin-kit-markup.mjs';
const TREES = ['apps/frontend/src/routes/admin/', 'apps/frontend/src/lib/admin/'];
const ADMIN_NAV = 'apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte';
const KIT_DIRS = [
  'formField',
  'localizedField',
  'errorSummary',
  'dialog',
  'statusBanner',
  'emptyState',
  'table',
  'picker',
  'dateField',
  'actionMenu',
  'filterBar',
  'optionList',
  'foldSection'
].map((dir) => `apps/frontend/src/lib/admin/components/${dir}/`);

/** The rule of each element or component tag the kit replaces outright. */
const TAG_RULES = {
  button: 'raw-button',
  select: 'raw-select',
  textarea: 'raw-textarea',
  dialog: 'raw-dialog',
  Modal: 'raw-modal',
  ModalContainer: 'raw-modal'
};

const BTN_TOKEN = /(?<![\w-])btn(?:-[\w-]+)?(?![\w-])/;
const PALETTE =
  /(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline|from|to|via|decoration|divide|accent|caret|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
const LITERAL_COLOUR =
  /(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline|from|to|via|decoration|divide|accent|caret|shadow)-(?:white|black)(?![\w-])/;
const ARBITRARY_COLOUR = /-\[(?:#|rgb|hsl|oklch|var\()/;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const ALERT_CALL = /(?<![\w$.])(?:window\.)?alert\(/g;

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
  if (KIT_DIRS.some((dir) => file.startsWith(dir))) return false;
  return file === ADMIN_NAV || TREES.some((tree) => file.startsWith(tree));
}

runWholeFileGuard({
  self: SELF,
  guardName: 'Admin-kit-markup guard',
  rules: [
    'btn-class',
    'raw-button',
    'raw-select',
    'raw-textarea',
    'raw-input',
    'raw-dialog',
    'raw-modal',
    'alert-call',
    'non-semantic-colour'
  ],
  trees: [...TREES, ADMIN_NAV],
  inScope,
  findings,
  fixtureInput: 'scripts/fixtures/assert-admin-kit-markup.input.svelte',
  fixtureExpected: 'scripts/fixtures/assert-admin-kit-markup.expected.svelte.violations',
  remedy:
    'Admin-kit-markup guard — use the admin kit (FormField, CheckboxGroup, LocalizedField, the dialogs, StatusBanner, EmptyState, OptionList, AdminTable) and the shared Button, Input and Select, with semantic colours only; see phase 241.',
  report,
  selfTest
});

// ── Matching ──
/** The findings in one file's text, `{ line, rule }`, in line order. A `.svelte` file that does not parse throws. */
function findings(text, file) {
  const out = [];
  let scripted = text;
  if (file.endsWith('.svelte')) {
    const ast = parseSvelte(text, { modern: true });
    const hidden = ast.css ? [[ast.css.start, ast.css.end]] : [];
    walkMarkup(ast.fragment, (node) => {
      if (node.type === 'Comment') hidden.push([node.start, node.end]);
      else
        out.push(...tagFindings({ name: node.name, offset: node.start, attributes: node.attributes.map(toAttribute) }));
    });
    scripted = blankRanges(text, hidden);
  }
  for (const match of scripted.matchAll(ALERT_CALL)) out.push({ offset: match.index, rule: 'alert-call' });
  const lineOf = lineIndex(text);
  return out.sort((a, b) => a.offset - b.offset).map(({ offset, rule }) => ({ line: lineOf(offset), rule }));
}

/**
 * Hand every element, component and comment of a parsed template subtree to `visit`. Every property of a node is
 * walked, so the fragments of blocks, snippets and special elements are reached without naming each node type.
 */
function walkMarkup(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walkMarkup(child, visit);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (node.type === 'RegularElement' || node.type === 'Component' || node.type === 'Comment') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'metadata' || key === 'expression' || key === 'name_loc' || key === 'attributes') continue;
    walkMarkup(value, visit);
  }
}

/**
 * One parsed attribute as `{ name, value, offset }`: `value` is the attribute's static text joined, with the string
 * literals of its `{…}` values in their place for `class` and `style` and `''` in their place otherwise, or null for a
 * bare boolean. A `class:` directive is named `class:<name>` with a null value. Other directives and spreads are null.
 */
function toAttribute(attribute) {
  if (attribute.type === 'ClassDirective')
    return { name: `class:${attribute.name}`, value: null, offset: attribute.start };
  if (attribute.type !== 'Attribute') return null;
  if (attribute.value === true) return { name: attribute.name, value: null, offset: attribute.start };
  const literals = attribute.name === 'class' || attribute.name === 'style';
  const value = [attribute.value]
    .flat()
    .map((part) =>
      part.type === 'Text' ? part.data : literals ? ` ${stringLiterals(part.expression).join(' ')} ` : ''
    )
    .join('');
  return { name: attribute.name, value, offset: attribute.start };
}

/** The string literals and template-literal text inside an expression tree. */
function stringLiterals(node) {
  if (Array.isArray(node)) return node.flatMap(stringLiterals);
  if (!node || typeof node !== 'object') return [];
  if (node.type === 'Literal') return typeof node.value === 'string' ? [node.value] : [];
  if (node.type === 'TemplateElement') return [node.value.cooked ?? node.value.raw];
  return Object.entries(node)
    .filter(([key]) => key !== 'metadata' && key !== 'loc')
    .flatMap(([, value]) => stringLiterals(value));
}

/** The findings of one element or component. */
function tagFindings({ name, offset, attributes: parsed }) {
  const attributes = parsed.filter(Boolean);
  const out = [];
  const rule = TAG_RULES[name];
  if (rule) out.push({ offset, rule });
  if (name === 'input' && !isHidden(attributes)) out.push({ offset, rule: 'raw-input' });
  for (const a of attributes) {
    if (a.name.startsWith('class:') && BTN_TOKEN.test(a.name.slice('class:'.length)))
      out.push({ offset: a.offset, rule: 'btn-class' });
    if (a.value === null) continue;
    if (a.name === 'class' && BTN_TOKEN.test(a.value)) out.push({ offset: a.offset, rule: 'btn-class' });
    if (
      (a.name === 'class' || a.name === 'style') &&
      [PALETTE, LITERAL_COLOUR, ARBITRARY_COLOUR, HEX].some((colour) => colour.test(a.value))
    )
      out.push({ offset: a.offset, rule: 'non-semantic-colour' });
  }
  return out;
}

/** Whether an input's attributes hide it: `type="hidden"` or the bare boolean `hidden`. */
function isHidden(attributes) {
  return attributes.some(
    (a) => (a.name === 'hidden' && a.value === null) || (a.name === 'type' && a.value === 'hidden')
  );
}

/** Replace the given `[start, end)` ranges of `text` with spaces, keeping newlines, so offsets stay where they were. */
function blankRanges(text, ranges) {
  let out = text;
  for (const [start, end] of ranges)
    out = out.slice(0, start) + out.slice(start, end).replace(/[^\n]/g, ' ') + out.slice(end);
  return out;
}
