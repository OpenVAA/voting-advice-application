# Phase 241: Admin Kit and Existing Pages Migrated - Pattern Map

**Mapped:** 2026-12-13
**Files analyzed:** 46 (13 kit files/dirs new or extended, 17 migrated pages/components, 7+1 message/config files, 3 guard/script files, 3 E2E files, 1 skill doc, unit tests alongside)
**Analogs found:** 44 / 46 (no in-tree analog: `ErrorSummary` focus-on-appear behaviour, `AdminTable` sort header control)

Paths: `FE/` = `apps/frontend/src/`, `R/` = `FE/routes/admin/(protected)/`, `E/` = `R/contestants/[entityType=servedEntityType]/[entityId=uuid]/`.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `FE/lib/admin/components/formField/{FormField,CheckboxGroup}.svelte` + `.type.ts` + `index.ts` | component | transform (props → native control) | `FE/lib/admin/components/table/AdminTable.svelte` (dir layout, docstring, `concatClass`); `FE/lib/components/input/Input.svelte:240-255` (describedby/aria-invalid) | role-match |
| `FE/lib/admin/components/localizedField/LocalizedField.svelte` | component | transform | `FE/lib/admin/contestants/components/EntityFieldsForm.svelte` (`localizedInputs` snippet, lines ~45-68) | exact (extract) |
| `FE/lib/admin/components/errorSummary/ErrorSummary.svelte` | component | event-driven (focus) | none exact; structure from `AdminTable`, ids from `$props.id()` | partial |
| `FE/lib/admin/components/dialog/{AdminDialog,ConfirmDialog}.svelte` | component | event-driven | `FE/lib/admin/pendingTasks/components/BulkActionBar.svelte` (Modal + actions snippet), `FE/lib/admin/contestants/components/CopyLinkDialog.svelte` | exact |
| `FE/lib/admin/components/statusBanner/StatusBanner.svelte` | component | event-driven (live region) | `R/pending-tasks/+page.svelte:409-411` (always-mounted `role="status"`), `CopyLinkDialog.svelte:142-148` | role-match |
| `FE/lib/admin/components/emptyState/EmptyState.svelte` | component | transform | `R/contestants/+page.svelte:216-220` (empty / no-result paragraphs) | partial |
| `FE/lib/admin/components/table/{AdminTable.svelte,AdminTable.type.ts,Pagination.svelte,index.ts}` (extend) | component | request-response (URL-held state) | itself + `R/contestants/+page.svelte:221-240` (hand pager) | exact |
| `FE/lib/admin/components/*/*.svelte.test.ts` (7 dirs) | test | — | `AdminTable.svelte.test.ts`, `CopyLinkDialog.svelte.test.ts` | exact |
| `R/contestants/+page.svelte` (P1) | route page | request-response (GET forms) | itself (migrate in place) | — |
| `R/pending-tasks/+page.svelte` (P2) | route page | request-response | P1 | exact |
| `FE/lib/admin/contestants/components/{AccountSummary,InvitationList,EntityFieldsForm,NominationsPanel,CopyLinkDialog}.svelte` (P3-P7) | component | CRUD (form POST) | each other; dialog parts → `BulkActionBar` | exact |
| `E/+page.svelte` (P8) | route page | CRUD | P1 | role-match |
| `FE/lib/admin/pendingTasks/components/{BulkActionBar,CreatePartyDialog,ResolveRequestDialog,RowActions}.svelte` (P9-P12) | component | event-driven | `BulkActionBar.svelte` | exact |
| `R/question-info/+page.svelte`, `R/argument-condensation/+page.svelte` (P13-P14) | route page | request-response | P1 select/fieldset pattern | role-match |
| `R/jobs/+page.svelte`, `FE/lib/admin/components/jobs/{JobDetails,FeatureJobs}.svelte` (P15) | route page / component | event-driven (polling) | itself | — |
| `apps/frontend/messages/<7 locales>/adminApp.kit.json` | config (i18n) | — | `messages/en/adminApp.jobs.json` | exact |
| `apps/frontend/messages/<7>/adminApp.{contestants,pendingTasks}.json` (retire / retext) | config | — | — | — |
| `apps/frontend/project.inlang/settings.json` | config | — | lines 11-21 | exact |
| `FE/lib/types/generated/translationKey.ts` | generated | — | `yarn workspace @openvaa/frontend generate:translation-key-type` | — |
| `scripts/assert-admin-kit-markup.mjs` | utility (static guard) | batch / file-I/O | `scripts/assert-no-candidate-app-names.mjs` + `scripts/lib/text-guard.mjs` | exact |
| `scripts/fixtures/assert-admin-kit-markup.input.svelte` + `.expected.svelte.violations` | test fixture | — | `scripts/fixtures/assert-no-candidate-app-names.{input.ts,expected.ts.violations}` | exact |
| root `package.json` (`assert:admin-kit-markup`, `lint:check`) | config | — | line 27-31, 64 | exact |
| `tests/tests/specs/admin/admin-a11y-scan.spec.ts` | test (E2E) | request-response | `tests/tests/specs/admin/admin-contestants.spec.ts:118-195, 438-490` | exact |
| `tests/tests/utils/invitationConstants.ts` (new prefix) | config | — | lines 92-124 | exact |
| `tests/playwright.config.ts` (project + anchor) | config | — | lines 283-303, 457-479, 796-807 | exact |
| `scripts/assert-a11y-scan-wiring.mjs` (extend) | utility | — | itself, Check 1/3 and `GATED_FILES` | exact |
| `.claude/skills/components/admin-kit.md` | doc | — | itself | — |

## Pattern Assignments

### Kit component directory shape (all seven kit dirs)

**Analog:** `FE/lib/admin/components/table/`

`index.ts` (lines 1-2) — copy per component:
```ts
export { default as AdminTable } from './AdminTable.svelte';
export * from './AdminTable.type';
```
Note: imports inside the kit dir are relative without extension (`'./AdminTable.type'`); imports from elsewhere use `#lib/...index.ts` with extension.

`@component` docstring (AdminTable.svelte lines 1-33): `# Title`, bullet behaviour list, `### Properties`, `### Usage` with a ```tsx block. Copy this structure.

Props + restProps + `concatClass` (AdminTable.svelte lines 35-50, 92-97):
```svelte
<script lang="ts" generics="TRow">
  import { concatClass } from '#lib/utils/components.ts';
  import type { AdminColumn, AdminTableProps } from './AdminTable.type';

  let { rows, rowId, columns, caption, regionLabel, regionTestId, tableTestId, rowTestId, selection, ...restProps }:
    AdminTableProps<TRow> = $props();
</script>
<div {...concatClass(restProps, 'overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary')} ...>
```

`.type.ts` (AdminTable.type.ts lines 64-101): `export type XProps = SvelteHTMLElements['<el>'] & { /** JSDoc ... @default x */ prop?: T }`. Imports `type { Snippet } from 'svelte'` and `type { SvelteHTMLElements } from 'svelte/elements'`.

Accepted svelte warning format (AdminTable.svelte lines 90-91) — reuse verbatim shape for K2's scroll region (`tabindex="0"` on a non-interactive div):
```svelte
<!-- svelte-warning: accepted — a region that scrolls sideways must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
```

`t` access in kit components (CopyLinkDialog.svelte lines 28, 37):
```ts
import { getAppContext } from '#lib/contexts/app/index.ts';
const { t } = getAppContext();
```
Ids (CopyLinkDialog.svelte lines 39-40): `const uid = $props.id(); const linkId = \`${uid}-link\`;`

---

### `formField/FormField.svelte`, `CheckboxGroup.svelte` (component, transform)

**Analog for ARIA wiring:** `FE/lib/components/input/Input.svelte` lines 164 and 240-255
```ts
'aria-describedby': callerDescribedBy,   // destructured out of $props (line 164)
...
const describedBy = $derived(
  [callerDescribedBy, effectiveInfo ? `${id}-info` : undefined, error ? `${id}-error` : undefined]
    .filter(Boolean)
    .join(' ') || undefined
);
const controlAria = $derived({
  'aria-describedby': describedBy,
  'aria-invalid': error ? ('true' as const) : undefined,
  'aria-required': required ? ('true' as const) : undefined
});
```
Use `{id}-hint` instead of `{id}-info` (UI-SPEC K1). Spread `...restProps` (with `data-testid`, `name`, `maxlength`, `class` via `concatClass`) onto the control, not the wrapper (Pitfall 2).

**Label/control layout being replaced** (EntityFieldsForm.svelte, candidate branch):
```svelte
<div class="flex grow flex-col">
  <label for="{uid}-first" class="font-bold">{t('adminApp.contestants.fields.firstName')}</label>
  <input id="{uid}-first" type="text" name="first_name" required maxlength="200"
    value={entity.firstName} class="input input-bordered w-full"
    data-testid="admin-contestant-field-first_name" />
</div>
```
Kit version: `input w-full min-h-touch vaa-control-edge` (never `*-bordered`, T-1).

**Checkbox row / indeterminate select-all:** copy `AdminTable.svelte` lines 58-63:
```ts
let selectAllBox: HTMLInputElement | undefined = $state();
// `indeterminate` is a property only, with no attribute to bind.
$effect(() => {
  if (selectAllBox) selectAllBox.indeterminate = someOnPageSelected;
});
```
Checkbox class becomes `checkbox checkbox-primary` (U-11).

---

### `localizedField/LocalizedField.svelte` (component, transform)

**Analog:** `FE/lib/admin/contestants/components/EntityFieldsForm.svelte` — the `localizedInputs` snippet (ends line 68):
```svelte
    name="{column}.{locale.code}"
    lang={locale.code}
    maxlength="200"
    value={textIn(value, locale.code)}
    class="input input-bordered w-full"
    data-testid="admin-contestant-field-{column}-{locale.code}" />
  </div>
{/each}
</fieldset>
```
Extract to the kit: `name="{name}.{locale.code}"`, `lang`, test id `{testIdPrefix}-{locale.code}` (callers pass `testIdPrefix="admin-contestant-field-name"` to keep existing ids). Label key `adminApp.kit.localizedField.inputLabel` (moved verbatim from `adminApp.contestants.fields.localized`). **Note:** `.claude/skills/components/admin-kit.md` line ~14 says it composes the shared `Input` multilingual kinds; UI-SPEC U-09 overrides this (native inputs) — update the skill doc in the closing plan.

---

### `dialog/AdminDialog.svelte`, `ConfirmDialog.svelte` (component, event-driven)

**Analog:** `FE/lib/admin/pendingTasks/components/BulkActionBar.svelte` lines 29-38, 57, 74-84, 111-163

Imports (lines 30-33):
```ts
import { Button } from '#lib/components/button/index.ts';
import { Modal } from '#lib/components/modal/index.ts';
import { getAppContext } from '#lib/contexts/app/index.ts';
import { concatClass } from '#lib/utils/components.ts';
```
Ref + open/close (lines 57, 74-84):
```ts
let modalRef = $state<Modal | undefined>();
function open(next: BulkIntent): void { intent = next; reason = ''; modalRef?.openModal(); }
function confirm(): void { ...; modalRef?.closeModal(); ... }
```
Modal with actions snippet (lines 111-116, 146-163) — the exact layout K5 standardises:
```svelte
<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<Modal
  bind:this={modalRef}
  title={t(...)}
  closeOnBackdropClick={false}
  data-testid="{TEST_ID}-dialog">
  <div class="gap-md flex flex-col"> ...body... </div>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button type="button" variant="main" text={t(...)} onclick={confirm} data-testid="{TEST_ID}-confirm" />
      <Button type="button" text={t('adminApp.pendingTasks.bulk.cancel')} onclick={() => modalRef?.closeModal()}
        data-testid="{TEST_ID}-cancel" />
    </div>
  {/snippet}
</Modal>
```
Pending/loading pattern: `CopyLinkDialog.svelte` lines 152-158 (`loading={pending}` on the primary `Button`).

**Modal API to compose** (`FE/lib/components/modal/ModalContainer.type.ts` lines 4-37): `title`, `autofocusId?: string | false`, `closeOnBackdropClick` (default true → kit sets false), `holdOpen` (pending), `isOpen` (bindable), `onClose`, `onOpen`; `Modal` adds `children`, `actions`, `boxClass`. Methods `openModal()` / `closeModal()`. Initial focus is applied in `ModalContainer.svelte` `handleOpen` after `setTimeout` (line ~150) — tests must advance timers. `ModalContainer` does not restore focus: K5 records `document.activeElement` in `onOpen` and restores on `onClose` (Pitfall 3).

**Danger confirm / disabled reason:** `Button` props (`FE/lib/components/button/Button.type.ts` lines 27-57): `color="warning"`, `variant="main"`, `loading`, `disabledReasonId` (keeps the button tabbable with `aria-disabled`), `onDisabledPress`.

**Existing dialog-mode `ButtonWithConfirmation` to replace with K6** (AccountSummary.svelte lines ~141-157): note the hidden form submitted from outside the dialog, and the body test id that must stay inside `<dialog>`:
```svelte
<form method="POST" action="?/detach" use:enhance={submit} bind:this={detachForm} class="hidden">
  <input type="hidden" name="userId" value={account.user_id} />
</form>
<ButtonWithConfirmation text={t('adminApp.contestants.actions.detach')} color="warning"
  modalTitle={t('adminApp.contestants.dialogs.detach.title')}
  confirmLabel={t('adminApp.contestants.actions.detach')}
  onConfirm={() => detachForm?.requestSubmit()} data-testid="admin-contestant-detach">
  <p data-testid="admin-contestant-detach-body">...</p>
</ButtonWithConfirmation>
```
Same replacement at `R/jobs/+page.svelte:43-48`, `JobDetails.svelte:104-111`, `NominationsPanel.svelte:242`, `E/+page.svelte:247`. Keep the inline ones (`RowActions.svelte:122,139,218,230,251`, `NominationsPanel.svelte:192`).

---

### `statusBanner/StatusBanner.svelte` (component, event-driven)

**Analog:** `R/pending-tasks/+page.svelte` lines 409-411 — the always-mounted live region the kit must preserve (Pitfall 6):
```svelte
<p role="status" aria-live="polite" class="text-error" data-testid="admin-pending-tasks-status">
  {status ? t(status) : ''}
</p>
```
And the inline-status variant in `CopyLinkDialog.svelte` lines 142-148. K7: outer element keeps `role`/`aria-live`/`data-testid`; inner box renders only when `message` is set. Alert-mode analogs to replace: `R/contestants/+page.svelte:207` (`role="alert"` load failure), `EntityFieldsForm.svelte` "changed" block (`role="alert" class="text-warning-content bg-warning p-md rounded-lg"`), `R/question-info/+page.svelte:192, 295-303` (`alert alert-error|warning`), `alert()` at `R/jobs/+page.svelte:35` and `JobDetails.svelte:65`:
```ts
} catch (error) {
  console.error(error);
  alert(t('adminApp.jobs.abortAllFailed'));   // → abortError = 'adminApp.jobs.abortAllFailed' ($state), cleared on next attempt
}
```

---

### `emptyState/EmptyState.svelte` (component, transform)

**Analog:** `R/contestants/+page.svelte` lines 214-220 (and the same in `R/pending-tasks/+page.svelte`):
```svelte
{#if listPage.rows.length > 0}
  <ContestantTable ... />
{:else if narrowed || listPage.total > 0}
  <p class="text-center" data-testid="admin-contestants-no-result">{t('adminApp.contestants.noResults')}</p>
{:else}
  <p class="text-center" data-testid="admin-contestants-empty">{t('adminApp.contestants.empty')}</p>
{/if}
```
EmptyState must forward `data-testid` to its outer element so `admin-*-no-result` / `admin-*-empty` survive.

---

### `table/AdminTable.svelte` sort + `empty`, `table/Pagination.svelte` (component, request-response)

**Analog for Pagination:** `R/contestants/+page.svelte` lines 221-240 (identical copy at `R/pending-tasks/+page.svelte` ~506-526):
```svelte
{#if pageCount > 1 || data.query.page > 1}
  <nav aria-label={t('adminApp.contestants.pager.label')}
    class="gap-sm flex flex-wrap items-center justify-center" data-testid="admin-contestants-pager">
    {#if data.query.page > 1}
      <Button href={listHref({ ...data.query, page: data.query.page - 1 })}
        text={t('adminApp.contestants.pager.previous')} data-testid="admin-contestants-previous" />
    {/if}
    <span>{t('adminApp.contestants.pager.pageOf', { page: data.query.page, pages: pageCount })}</span>
    {#if data.query.page < pageCount}
      <Button href={listHref({ ...data.query, page: data.query.page + 1 })}
        text={t('adminApp.contestants.pager.next')} data-testid="admin-contestants-next" />
    {/if}
  </nav>
{/if}
```
Kit props: `page`, `pageCount`, `href(page)` or `onPage(page)`, `navTestId`, `previousTestId`, `nextTestId`; keys → `adminApp.kit.pagination.*`. Rendered also when rows are empty (out-of-range page).

**Sort header** goes in the `<th>` loop at AdminTable.svelte lines 114-117; add `aria-sort` only to the active `<th>`; caption (line 99) gets an `sr-only` span. `AdminColumn` (AdminTable.type.ts lines 7-40) gains `sortable?: boolean`; props gain `sort?`, `pagination?`, `empty?: Snippet`. Selection checkboxes at lines 104-111 and 125-130: class `checkbox` → `checkbox checkbox-primary`.

---

### Kit unit tests `*/<Name>.svelte.test.ts` (test)

**Analog A (non-dialog, generic, `$state` in test):** `AdminTable.svelte.test.ts` lines 1-9, 36-79
```ts
/**
 * `AdminTable.svelte`: <one sentence of what is proven>.
 */
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminTable } from '.';
...
afterEach(() => { if (component) unmount(component); component = undefined; target?.remove(); });
function render(...) {
  target = document.body.appendChild(document.createElement('div'));
  const state = $state({ selected: new Set(options.selected ?? []) });
  component = mount(AdminTable<Row>, { target, props: { ... } });
  flushSync();
}
```
Snippets in tests: `createRawSnippet<[Row]>((row) => ({ render: () => \`<span>${row().note}</span>\` }))` (line 24). Note AdminTable needs no context mock (it calls no `t`); once K9/K10 use `t`, add the mocks below.

**Analog B (context mocks + dialog polyfill):** `CopyLinkDialog.svelte.test.ts` lines 5-19, 31, 36-50, 65-90
```ts
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));   // Modal reads it

const CopyLinkDialog = (await import('./CopyLinkDialog.svelte')).default;   // import AFTER vi.mock

let restoreDialogs: () => void;
beforeAll(() => { restoreDialogs = polyfillDialogs(); });
afterAll(() => restoreDialogs());
```
Escape: `pressEscape()` from the same testUtils module (lines 42-59 of `dialogPlatform.testUtils.ts`).

**Axe gate (every kit test):** `FE/lib/testing/axe.ts` line 18
```ts
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
await expectNoAxeViolations(target);   // WCAG 2.1 A/AA, color-contrast off
```

**Existing tests coupled to markup that must keep passing (Pitfall 11):** `EntityFieldsForm.svelte.test.ts:131` (`button[type="submit"]` text = key), `R/pending-tasks/page.svelte.test.ts` (`input[type="checkbox"]`, `form[method="POST"]`), `NominationsPanel.svelte.test.ts`, `RowActions.svelte.test.ts:102`, `R/jobs/jobsPage.svelte.test.ts` (`.stat-value`).

---

### Page migrations P1-P15 (route pages / feature components)

**Context pattern to keep** (`R/contestants/+page.svelte` lines 37-39):
```ts
// `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
const ctx = getAdminContext();
const { t } = ctx;
```
**Hidden-input pattern (allowed by KIT-03)** lines 125-127, 146-148:
```svelte
{#each keptParams(['q']) as [name, value] (name)}
  <input type="hidden" {name} {value} />
{/each}
```
**Raw controls to replace** (re-grep before editing; current lines): contestants `+page.svelte` 130-140 (search input + `<button class="btn btn-primary">`), 151/160/170/184 (`select select-bordered`), 195-201 (apply `<button>` + clear `<a class="btn btn-ghost">`); pending-tasks 445, 454, 472, 475; `E/+page.svelte` 163, 171 (`<a class="btn ...">`), 188 (status), 234 (upload `<button>`); `AccountSummary.svelte` 108 (`btn-sm`), 128, 135; `InvitationList.svelte` 106, 114, 148; `NominationsPanel.svelte` 170; `EntityFieldsForm.svelte` 120; `FeatureJobs.svelte` 76, 115 (`class="btn-sm"`); `question-info` 153 (select), 162-183 (raw radios → `RadioGroup`), 196-210 (checkbox list → K2 scrollable), 267 (textarea), `font-semibold`/`font-medium`; `argument-condensation` 127; `RowActions.svelte` 100, 166, 176; `ResolveRequestDialog.svelte` 119, 159, 181; `CreatePartyDialog.svelte` 187, 218.

**Button replacement for submit/link** — shared `Button` already used for link buttons in the pager (`Button href=... text=... data-testid=...`); for submit: `<Button type="submit" text={t(...)} data-testid="..." />` (`type` is forwarded; see CopyLinkDialog lines 114-118 for `type="button"`).

**Content test ids needed for the axe spec:** none today on `R/jobs`, `R/question-info`, `R/argument-condensation` — add one each during P13-P15 (e.g. `admin-jobs-stats` on the `.stats` div at `R/jobs/+page.svelte:59`).

---

### `apps/frontend/messages/<locale>/adminApp.kit.json` (config)

**Analog:** `messages/en/adminApp.jobs.json` — one top-level namespaced key, nested groups:
```json
{
  "adminApp.jobs": {
    "title": "Jobs Monitoring",
    ...
  }
}
```
Verbatim sources: `adminApp.contestants.json` lines 250-254 (`pager.label|next|pageOf|previous`; `pager.total` stays) and line 99 (`fields.localized`). Retext targets: lines 34-35 (`actions.save`, `actions.saveAgain`). Reused keys exist: `common.cancel` (common.json:66), `common.required` (common.json:141).

**`project.inlang/settings.json`** lines 11-21 — insert `"./messages/{locale}/adminApp.kit.json",` alphabetically after `adminApp.jobs.json` (line 16). Then `yarn workspace @openvaa/frontend generate:translation-key-type` (package.json line 18).

---

### `scripts/assert-admin-kit-markup.mjs` (utility, batch file scan)

**Analog:** `scripts/assert-no-candidate-app-names.mjs` (188 lines) + `scripts/lib/text-guard.mjs`

Header docblock (lines 1-35): `WHAT IT FORBIDS`, exemptions, NOT SCANNED, self-test runs in every gate, Usage, Output, Exit codes 0/1/2. Copy the structure.

Constants + imports (lines 37-45):
```js
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareWithExpected, fixtureLines, scanLines, trackedFiles } from './lib/text-guard.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'scripts/assert-no-candidate-app-names.mjs';
const GUARD_NAME = 'No-candidate-app-names guard';
const FIXTURE_INPUT = 'scripts/fixtures/assert-no-candidate-app-names.input.ts';
const FIXTURE_EXPECTED = 'scripts/fixtures/assert-no-candidate-app-names.expected.ts.violations';
```
Arg parsing (lines 101-117), self-test (lines 121-130), scan + verdict (lines 134-168):
```js
const selfTestPassed = runSelfTest();
...
process.exitCode = (findings > 0 || unreadable > 0 || !selfTestPassed) && !report ? 1 : 0;
```
File listing: `trackedFiles({ trees: ['apps/frontend/src/routes/admin', 'apps/frontend/src/lib/admin', 'apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte'], skip })` (text-guard.mjs lines 24-32). **Difference from analog:** the KIT-03 rules need whole-file reads (multiline `<input ... type="hidden">` tags, brace-depth tag spans, comment blanking), so read files with `readFileSync` per file rather than `scanLines`' per-line callback, or join the lines `scanLines` hands over per file (the way `assert-a11y-scan-wiring.mjs` lines 120-145 `readTestsTree()` does) and compute line numbers from offsets. Use `compareWithExpected(GUARD_NAME, observed, FIXTURE_EXPECTED)` (text-guard.mjs lines 107-132) for the self-test.

**Fixture analog:** `scripts/fixtures/assert-no-candidate-app-names.expected.ts.violations` — `#` header lines explaining the contract, then one `path:line: rule-name` per finding. `@as <path>` directive support exists via `fixtureLines(file, /^<!-- @as (\S+) -->$/)` if scope cases are needed (e.g. a kit-dir line that must not be reported).

**Root `package.json`:** add `"assert:admin-kit-markup": "node scripts/assert-admin-kit-markup.mjs"` beside lines 27-31; append `&& yarn assert:admin-kit-markup` in `lint:check` (line 64) after `assert:a11y-scan-wiring` — only in the plan after the last migration.

---

### `tests/tests/specs/admin/admin-a11y-scan.spec.ts` (E2E test)

**Analog:** `tests/tests/specs/admin/admin-contestants.spec.ts`

Session + persona hooks (lines 118, 145-159):
```ts
// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });
...
test.beforeAll(async ({ adminContestants }) => {
  await adminContestants.removeEverythingUnderPrefix();
  ...
  personas = await adminContestants.createPersonas();
});
test.afterAll(async ({ adminContestants }) => {
  await adminContestants.removeEverythingUnderPrefix();
  ...
  expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
});
```
Persona creation inside the fixture (`tests/tests/fixtures/admin/adminContestants.fixture.ts` lines 302-313) — the minimal subset the new spec needs:
```ts
const persona = { email: freshInvitationAddress(`${PREFIX}admin-`), password: freshPassword() };
await admin.forceRegisterAdmin(persona.email, persona.password);       // admin = new SupabaseAdminClient()
// cleanup: admin.removeUsersByEmailPrefix(PREFIX); leftover: admin.countUsersByEmailPrefix(PREFIX)
```
Sign-in (fixture lines 649-654): `signInToAdminApp(page, persona)` — exported from `../../fixtures/admin/adminContestants.fixture`.

Scan entry (spec lines 438-452):
```ts
declareLightAndDarkScans(
  {
    name: 'admin-contestants-list-candidates',
    routeId: 'AdminAppContestants',
    contentTestId: LIST_TEST_IDS.table,
    open: async (page) => {
      await signInToAdminApp(page, personas.admin);
      await createAdminContestantsList(page).open();
    },
    reach: (page) => createAdminContestantsList(page).expectLoaded(),
    proveReach: async (page) => {
      await expect(createAdminContestantsList(page).row(fullNameOf(CANDIDATE_A))).toBeVisible();
    }
  },
  test
);
```
Import: `import { declareLightAndDarkScans } from '../../utils/themedAxeScans';` (the exact form `assert-a11y-scan-wiring.mjs` `fromSpec('themedAxeScans', 'declareLightAndDarkScans')` checks). Entry type: `ThemedScanEntry` (`tests/tests/utils/themedAxeScans.ts` lines 20-35). Contestant-page entry id lookup: `entityIdOf` pattern (spec ~lines 403-411, `SupabaseAdminClient().findData('candidates', { external_id: { $eq } })`).

**Address prefix:** add `export const ADMIN_A11Y_SCAN_ADDRESS_PREFIX = 'e2e-admin-a11y-scan-';` to `tests/tests/utils/invitationConstants.ts` (beside lines 98-101) and to `INVITATION_ADDRESS_PREFIXES` (lines 111-124); `invitationConstants.test.ts` checks no prefix starts another.

---

### `tests/playwright.config.ts` (config)

**Project analog:** the `PLAYWRIGHT_NO_A11Y` array (lines 457-479) and `admin-contestants` (lines 797-807):
```ts
{
  name: 'admin-contestants',
  testDir: './tests/specs/admin',
  testMatch: /admin-contestants\.spec\.ts/,
  fullyParallel: false,
  use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
  dependencies: ['data-setup-base']
},
```
Add `admin-a11y-scan` with this shape inside the gated array; add a `// admin-a11y-scan — LEAF. ...` comment like line 796.

**Anchor analog** (lines 283-303 + docblock paragraphs lines 255-279):
```ts
  ...(process.env.PLAYWRIGHT_NO_A11Y ? [] : ['contestant-a11y-scan'])
];
```
→ `...(process.env.PLAYWRIGHT_NO_A11Y ? [] : ['contestant-a11y-scan', 'admin-a11y-scan'])`, plus one docblock paragraph `` `admin-a11y-scan` is in the anchor too. ... `` in the house wording.

---

### `scripts/assert-a11y-scan-wiring.mjs` (extend)

**Analog:** its own Check 1 (lines 175-209), Check 3 (lines 224-237), `GATED_FILES` (lines 84-109):
```js
{
  file: 'tests/tests/specs/admin/admin-contestants.spec.ts',
  ...fromSpec('themedAxeScans', 'declareLightAndDarkScans')
},
```
**Hazard found:** the gated-block regex at line 203 is `/process\.env\.PLAYWRIGHT_NO_A11Y[\s\S]{0,900}?\]\),/`. Measured today: the block it matches is **700 chars**. A third project of the `admin-contestants` size (~330 chars) pushes the closing `]),` past 900, so the existing Check 1 gating assertion for `contestant-a11y-scan` would fail (no match). The plan must widen the bound (e.g. `{0,2000}`) in the same commit that adds the project, and the new admin-a11y-scan gating check uses the same widened regex.

## Shared Patterns

### Context and `t`
**Source:** `CopyLinkDialog.svelte:28,37`; pages: `R/contestants/+page.svelte:37-39`
**Apply to:** every kit component (`getAppContext()` → `{ t }` only) and every migrated page (`const ctx = getAdminContext(); const { t } = ctx;`, reactive values as `ctx.X`).

### Class merge
**Source:** `FE/lib/utils/components.ts:131-140` (`concatClass(props, classes)`, caller wins)
**Apply to:** every kit component's root or control element.

### Test ids composed from a caller prefix
**Source:** `CopyLinkDialog.svelte:51-53`
```ts
function part(name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}
```
**Apply to:** K5/K6 (`confirmTestId`/`cancelTestId` may alternatively be explicit props per UI-SPEC), LocalizedField (`testIdPrefix`). Kit components set no test id when the caller gives none.

### Dialog component unit-test harness
**Source:** `CopyLinkDialog.svelte.test.ts:5-50` + `dialogPlatform.testUtils.ts`
**Apply to:** AdminDialog, ConfirmDialog tests, and any migrated-component test that opens a dialog (BulkActionBar, ResolveRequestDialog, CreatePartyDialog, RowActions, NominationsPanel tests already use it).

### Unit axe check
**Source:** `FE/lib/testing/axe.ts:18-24`
**Apply to:** all seven kit test files.

### E2E themed scans
**Source:** `tests/tests/utils/themedAxeScans.ts:49-66` (`declareLightAndDarkScans(entry, test)`)
**Apply to:** `admin-a11y-scan.spec.ts` only; no other axe builder under `tests/tests/` (wiring Check 4a).

### Text guard self-test discipline
**Source:** `scripts/assert-no-candidate-app-names.mjs:121-168`
**Apply to:** `assert-admin-kit-markup.mjs` — self-test inside every gate and `--report` run; stdout = findings only; summary on stderr; `process.exitCode`, never `process.exit()` after output.

### Comment hygiene
Every new comment under `apps/`, `tests/`, `scripts/`: no history, no plan/phase ids beyond `see phase N` (note `R/jobs/+page.svelte:22` currently carries a history-style comment; do not copy that style into new code).

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `errorSummary/ErrorSummary.svelte` (focus on appear, link moves focus to the control) | component | event-driven | No error summary exists in the frontend; build from UI-SPEC K4. Focus-after-mount via `$effect` + `tick`, and link click `preventDefault` → `document.getElementById(fieldId)?.focus(); scrollIntoView()` |
| `AdminTable` sort header (`aria-sort`, `<a>`/`<button>` toggle, sr-only caption sentence) | component | request-response | No sortable table in the repo; build from UI-SPEC K9 inside the existing `<th>` loop |
| K2 "max-height: 50vh is generated" assertion | test | — | jsdom loads no Tailwind; prove via the production-build CSS grep (RESEARCH § Bundle step 4) plus the class assertion in the unit test |

## Metadata

**Analog search scope:** `apps/frontend/src/lib/admin/**`, `apps/frontend/src/routes/admin/**`, `apps/frontend/src/lib/components/{modal,button,input,alert}`, `apps/frontend/src/lib/testing`, `apps/frontend/messages/en`, `apps/frontend/project.inlang`, `scripts/`, `scripts/lib`, `scripts/fixtures`, `tests/playwright.config.ts`, `tests/tests/{specs/admin,utils,fixtures/admin}`, `.claude/skills/components`
**Files scanned:** ~40
**Pattern extraction date:** 2026-12-13
