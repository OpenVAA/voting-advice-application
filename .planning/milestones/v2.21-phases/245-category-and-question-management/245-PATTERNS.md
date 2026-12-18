# Phase 245: Category and Question Management - Pattern Map

**Mapped:** 2026-12-13 (tree at `d44422cc2`)
**Files analyzed:** 41 (new or modified, unit tests counted with their subject)
**Analogs found:** 38 / 41 (no in-tree analog: `reorderModel.ts` as a cross-zone arrangement, the `admin_reorder_questions` set-equality check, the reorder leave guard with a kit dialog)

Paths: `FE/` = `apps/frontend/src/`, `R/` = `FE/routes/admin/(protected)/`, `E/` = `R/contestants/[entityType=servedEntityType]/[entityId=uuid]/`, `Q/` = `FE/lib/admin/questions/`, `SB/` = `apps/supabase/supabase/`, `T/` = `tests/tests/`.

**Reuse, do not repeat:** kit component shapes (dir layout, `@component` docstring, `.type.ts`, `index.ts`, `concatClass`, `$props.id()`), the kit unit-test harnesses (Analog A/B, `polyfillDialogs`, `expectNoAxeViolations`), `declareLightAndDarkScans`, the scan-wiring guard and the playwright project/anchor shapes are all mapped in `241-PATTERNS.md`. This map cites them by section and adds only what 245 needs on top.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `FE/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (+ methods) | service (adapter) | CRUD + RPC | itself: `getContestantEntity` l.621-640, `updateEntity` l.650-671, `startJobRecord` l.330-345, `listPendingTasks` l.793-812 | exact |
| `FE/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts` (extend) | test | — | itself l.1-90 (mock client), `describe('nomination review')` l.946+ | exact |
| `FE/lib/api/adapters/supabase/utils/refusalCodes.ts` (+ `questionSetChanged`, `notEmpty`) | utility | — | itself l.1-29 | exact |
| `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (new) + `schemas/index.ts` | model (zod) | transform | `contestantAdminResult.schema.ts` l.211-232 (`AdminCandidateRowSchema`) | exact |
| `R/questions/+page.server.ts` | route (load + actions) | request-response / CRUD | `R/pending-tasks/+page.server.ts` (load + JSON action) and `E/+page.server.ts` (version-guarded actions) | exact |
| `R/questions/+page.svelte` | route page | request-response (GET filters, enhanced POSTs) | `R/contestants/+page.svelte` (filters) + `E/+page.svelte` l.119-197 (enhance `submit`) | exact |
| `R/questions/page.server.test.ts` | test | — | `E/page.server.test.ts` l.1-100 | exact |
| `R/questions/page.svelte.test.ts` | test | — | `R/pending-tasks/page.svelte.test.ts` l.1-40 | exact |
| `R/questions/categories/new/+page.server.ts`, `+page.svelte` | route | CRUD (insert → redirect) | `E/+page.server.ts` `saveFields` l.89-105 | role-match |
| `R/questions/categories/[categoryId=uuid]/+page.server.ts`, `+page.svelte`, tests | route | CRUD (version-guarded update) | `E/+page.server.ts` l.63-105, 247-266, 407-452 | exact |
| `Q/components/QuestionCategorySection.svelte` (+ type, test) | component | transform | `FE/lib/admin/contestants/components/ContestantTable.svelte` | exact |
| `Q/components/QuestionStatus.svelte` (+ type, test) | component | transform | `ContestantTable.svelte` cell snippets l.122-148; `RankingInput.svelte` handle span l.275-280 (Icon) | role-match |
| `Q/components/ReorderControls.svelte` (+ type, test) | component | event-driven | `FE/lib/components/ranking/RankingInput.svelte` l.275-299 | exact |
| `Q/components/CategoryForm.svelte` (+ type, test) | component | CRUD (form POST) | `FE/lib/admin/contestants/components/EntityFieldsForm.svelte` | exact |
| `Q/components/DeleteQuestionBody.svelte` (optional) | component | transform | `E/+page.svelte` l.306-327 (ConfirmDialog body) | role-match |
| `Q/components/index.ts` | barrel | — | `FE/lib/admin/pendingTasks/components/index.ts` | exact |
| `Q/listQuery.ts` (+ test) | utility | transform (URL ↔ query) | `FE/lib/admin/contestants/listQuery.ts` (+ `.test.ts`) | exact |
| `Q/listModel.ts` (+ test) | utility | transform | `FE/lib/admin/contestants/columns.ts` (pure model + `bySortOrderThenId`) | role-match |
| `Q/readiness.ts` (+ test) | utility | transform | `FE/lib/utils/localizedText.ts`, `FE/lib/contestant/utils/nameRule.ts`; `INTERCHANGE_CHOICE_QUESTION_TYPES` | role-match |
| `Q/reorderModel.ts` (+ test) | utility | transform | `FE/lib/utils/multiSelection.svelte.ts` `move`/`moveBy` l.103-119 (index conventions only) | partial |
| `Q/reorderDrag.svelte.ts` (+ test) | utility (attachment) | event-driven | `FE/lib/components/ranking/sortable.svelte.ts` (+ `sortable.svelte.test.ts`) | exact (adaptation) |
| `Q/externalId.ts` (+ test) | utility | transform | `FE/lib/auth/logoutDeadline.ts` l.196-200 (`randomDeadlineId`); UUID pattern `questionInterchange.schema.ts` l.79 | role-match |
| `FE/lib/routes/route.ts` (+3) | config | — | itself l.188-193 | exact |
| `FE/lib/analytics/pageviewRoutes.ts` (+3) | config | — | itself l.84-97 | exact |
| `FE/lib/dynamic-components/navigation/admin/AdminNav.svelte` (+1) | component | — | itself l.44-46 | exact |
| `R/+page.svelte` (+1, last plan) | route page | — | itself l.20-48 | exact |
| `apps/frontend/messages/<7>/adminApp.questions.json` | config (i18n) | — | `messages/en/adminApp.pendingTasks.json` l.31-41 (plurals) | exact |
| `apps/frontend/project.inlang/settings.json` | config | — | itself l.9-22 | exact |
| `FE/lib/types/generated/translationKey.ts` | generated | — | `yarn workspace @openvaa/frontend generate:translation-key-type` | — |
| `SB/schema/505-question-rpcs.sql` (+ `admin_reorder_questions`) | migration source | RPC (batch write) | itself l.84-128 (`admin_question_answer_counts`); `00032` merge function (plpgsql + 22023) | role-match |
| `SB/migrations/00036_admin_reorder_questions.sql` + `migrations.manifest.json` | migration | — | `SB/migrations/00032_merge_question_custom_data_locale.sql`; `00034` header | exact |
| `SB/tests/database/83-admin-reorder-questions.test.sql` | test (pgTAP) | — | `SB/tests/database/81-question-integrity-guards.test.sql` | exact |
| `packages/supabase-types/**` | generated | — | `yarn db:types` | — |
| `T/specs/admin/admin-questions.spec.ts` | test (E2E) | — | `T/specs/admin/admin-contestants.spec.ts` | exact |
| `T/fixtures/admin/adminQuestions.fixture.ts` | test fixture | — | `T/fixtures/admin/adminContestants.fixture.ts` l.1-140 | exact |
| `T/utils/adminQuestionsData.ts` | test data | — | `T/utils/adminContestantsData.ts` l.1-40 | exact |
| `T/utils/invitationConstants.ts` (+ prefix) | config | — | itself l.98-124 | exact |
| `tests/playwright.config.ts` (+ project, + anchor) | config | — | itself l.285-305, 807-818 | exact |
| `T/specs/admin/admin-a11y-scan.spec.ts` (+1 entry) + `scripts/assert-a11y-scan-wiring.mjs` (14 → 16) | test / guard | — | itself l.108-117; wiring l.14, 257 | exact |
| `245-…/scripts/e2e-hold.sh`, `applied-gate.sh` | phase script | — | `241-…/scripts/e2e-hold.sh`, `243-…/scripts/applied-gate.sh` (copy, fix `WT=`) | exact |

## Pattern Assignments

### `supabaseAdminWriter.ts` — new question-management methods (service, CRUD + RPC)

**Analog:** the file itself. Append the new methods at the **end of the class** (after `listParentEntities`, before the private `#invokeContestantAdmin`… or after it, but in one block) — RESEARCH Pitfall 9: the review session's e116de0d2 changed the import block (the job types now come from `#lib/server/admin/jobs/jobInfo.type.ts`; `jobStore.type.ts` and `lib/components/controller` are gone, the job widgets live in `lib/admin/components/jobs/`, and `getUUID` was deleted). Re-read the import block at execution time and leave it as found.

**Imports to extend** (l.1-20, l.27): add the new zod schemas from `@openvaa/app-shared` and `fetchAllRows`; `isRefusal` is already imported.

**Draft-inclusive read with exact version** — copy `getContestantEntity` (l.621-640) + `#entityOutcome` (l.944-961):
```ts
const { data, error } = await this.scopedFrom('candidates')
  .select('id, first_name, last_name, short_name, image, confirmed, external_id, updated_at')
  .eq('id', id)
  .maybeSingle();
return this.#entityOutcome(type, error, data, (row) => {
  const parsed = AdminCandidateRowSchema.safeParse(row);
  return parsed.success ? candidateEntity(parsed.data) : undefined;
});
```
TSDoc rule to repeat on every reader (l.616): "`version` is the row's `updated_at` exactly as PostgREST delivered it, never passed through `Date`".

**Paged table read** — `fetchAllRows` over `scopedFrom`, from `supabaseDataProvider.ts` l.319-331:
```ts
const data = await fetchAllRows(
  (from, to) => this.scopedFrom('elections').select('…').order('sort_order').order('id').range(from, to),
  { pageSize: staticSettings.dataAdapter.pageSize, label: 'getElectionData' }
);
```
For the list: `question_categories` and `questions` with `.order('sort_order', { nullsFirst: false }).order('id')`. `fetchAllRows` **throws** on error, so wrap in `try/catch` → `reportRpcFailure('question_categories.select', …)` + `{ type: 'failure' }` (this class answers failures, never throws, for admin reads — compare `listParentEntities` l.892-905).

**Version-guarded table update** — the outcome type `AdminEntityUpdateOutcome` (l.152-153) is reusable as is; error mapping from `updateEntity` l.662-670:
```ts
if (error) {
  if (isRefusal(error, 'entityChanged')) return { type: 'changed' };
  reportRpcFailure('update_entity_properties', error.code);
  if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };
  return { type: 'failure' };
}
```
Swap the RPC for `this.scopedFrom('question_categories').update({ …, updated_at: expectedVersion }).eq('id', id).select('updated_at').maybeSingle()` (chain shape of `updateJobRecord` l.356-368); `data === null` → `{ type: 'failure' }` (RLS-hidden or deleted).

**Insert with a refusal code** — `startJobRecord` l.330-345 (`scopedFrom(...).insert({...}).select(...).single()`, `isRefusal(error, 'duplicate')` = `23505`): the category create regenerates the external id once on `duplicate`.

**RPC returning a set, validated** — `listPendingTasks` l.793-812:
```ts
const { data, error } = await this.supabase.rpc('admin_pending_tasks', { p_project_id: this.projectId, … });
if (error || data === null) {
  reportRpcFailure('admin_pending_tasks', error ? error.code : 'refused');
  return { type: 'failure' };
}
const parsed = PendingTasksPageSchema.safeParse(data);
if (!parsed.success) return reportAnswerFailure('admin_pending_tasks', parsed.error);
return { type: 'success', page: parsed.data };
```
Apply to `questionAnswerCounts()` (`admin_question_answer_counts`, `p_project_id: this.projectId` — project from the adapter, never the form) and to `reorderQuestions(order)` (`admin_reorder_questions`; map `isRefusal(error,'questionSetChanged')` → `{ type: 'stale' }`, `forbidden` → `{ type: 'forbidden' }`, `invalid` → `{ type: 'invalid' }`, else `failure`; see `nominationActions` l.819-829 for the multi-arm shape).

**Delete with FK refusal** — no delete exists in the class yet; use `this.scopedFrom('question_categories').delete().eq('id', id).select('id')`, `error.code === '23503'` via a new `isRefusal(error, 'notEmpty')` → `{ type: 'notEmpty' }`; empty `data` → `not-found`.

**Logging helpers to reuse, not re-create:** `reportRpcFailure` (l.999-1001), `reportAnswerFailure` (l.970-978), `rpcRefusalOf` (l.1004-1008). They log under "An admin contestant write…" / "…answer…" messages; reuse them (the `call` attribute distinguishes) rather than adding constants, unless the planner renames the messages generically.

**Class TSDoc** (l.246-257): add a bullet "Question management: …".

### `supabaseAdminWriter.test.ts` (extend)

**Analog:** itself. Mock client l.24-79; `_chains` (l.60) lets a test assert `.update({...updated_at})`, `.eq('id', …)` and the project filter. **Gap:** the chain has no `delete` and no `range` (l.27-56) — add `delete: vi.fn().mockReturnThis()` and `range: vi.fn().mockImplementation(() => Promise.resolve(mockResponses[table] ?? …))` before writing the new cases. Add a `describe('question management')` sibling of `describe('nomination review')` (l.946).

### `refusalCodes.ts` (utility)

**Analog:** itself. Add to `REFUSAL_CODES` (l.16-29) and one TSDoc bullet each in the list at l.2-14, in the file's own wording:
```ts
questionSetChanged: 'OV013',   // public.admin_reorder_questions in 505-question-rpcs.sql
notEmpty: '23503',             // the questions_category_id_fkey foreign key, on a category delete
```
Also amend the `entityChanged` bullet (l.9): it is now raised by `public.enforce_row_version` on `questions`/`question_categories` table updates as well.

### `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (model, zod) — new

**Analog:** `contestantAdminResult.schema.ts` l.211-232 + type exports l.254-257:
```ts
const AdminEntityRowBase = {
  id: z.string(),
  short_name: LocalizedStringSchema.nullable(),
  …
  updated_at: z.string().min(1)
};
export const AdminCandidateRowSchema = z.strictObject({ ...AdminEntityRowBase, first_name: z.string(), last_name: z.string() });
export type AdminCandidateRow = z.infer<typeof AdminCandidateRowSchema>;
```
Schemas: `AdminQuestionCategoryRowSchema`, `AdminQuestionRowSchema` (columns RESEARCH Pattern 1), `QuestionAnswerCountsSchema` (array of `{ question_id, candidate_count, organization_count }`), `QuestionReorderPayloadSchema` (array of `{ category_id: uuid, question_ids: uuid[] }` with `.max(...)` bounds; bounded-array precedent `VersionedIdsSchema` in `nominationReview.schema.ts` l.162-168). Register in `schemas/index.ts` (one `export *` line, alphabetical). Reuse `INTERCHANGE_QUESTION_TYPES` / `INTERCHANGE_CATEGORY_TYPES` / `INTERCHANGE_CHOICE_QUESTION_TYPES` (`data/interchange/questionInterchange.schema.ts` l.23-48, exported via `packages/app-shared/src/index.ts` l.7) as the enum sources. Add `.test.ts` beside it like `contestantAdminResult.schema.test.ts`.

### `R/questions/+page.server.ts` (route, load + actions)

**Analog A (load + JSON-field action):** `R/pending-tasks/+page.server.ts`.

File docblock (l.1-16): states admission, what the load returns, and every action's answers as a bullet list — copy the structure. Imports (l.18-30):
```ts
import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { Actions } from './$types';

const LOG_PREFIX = '[Admin App pending tasks]';   // → '[Admin App questions]'
const MAX_ACTIONS_LENGTH = 512 * 1024;            // → a bound for the reorder field
```
Load (l.38-47) — parse the URL first, then admission, then the writer:
```ts
export async function load({ fetch, locals, parent, url }) {
  const query = parsePendingTasksQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: false };
  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listPendingTasks(query);
  if (outcome.type !== 'success') return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: true };
  return { query, page: outcome.page, mayResolve: resolveRightsOf(outcome.page), error: false };
}
```
For 245: `Promise.all([writer.readQuestionManagement(), writer.questionAnswerCounts()])`; read failure → `error: true`; counts failure → `countsFailed: true` with the list still returned. Read `url.searchParams.get('created')` once for the create banner (RESEARCH A8). Keep the docblock sentence on why reading `url` is fine on admin pages (l.4).

JSON action (l.50-71) — the `reorder` action's exact shape:
```ts
apply: adminFormAction(async (_event, form, writer) => {
  const field = form.get('actions');
  if (typeof field !== 'string' || field.length > MAX_ACTIONS_LENGTH) return badInput();
  const parsed = NominationActionsSchema.safeParse(jsonOf(field));
  if (!parsed.success) return badInput();
  const outcome = await writer.nominationActions(parsed.data);
  switch (outcome.type) { case 'forbidden': return forbidden(); case 'invalid': return badInput(); case 'failure': return internalError(LOG_PREFIX, 'nominationActions'); … }
}),
```
`jsonOf` helper l.94-100 (copy). `OV013` → `fail(409, { type: 'stale' as const })`.

**Analog B (per-row, re-read then write):** `E/+page.server.ts`. Helpers to copy verbatim (not export-shared today): `booleanOf` l.331-335, `uuidOf` l.338-340, `localizedInputs` l.411-420, `LOCALES` l.57, `MAX_NAME_LENGTH` l.45. Re-read-then-write shape (`saveFields` l.89-105):
```ts
const stored = await writer.getContestantEntity(type, id);
if (stored.type === 'not-found') return refused('not-found');
if (stored.type !== 'success') return internalError(LOG_PREFIX, 'saveFields.read');
…
return entityWriteAnswer(await writer.updateEntity(type, id, changes, expectedVersion), writer, type, id);
```
`setQuestionDraft` / `setCategoryDraft` follow this with the **server's own read version** (RESEARCH Pattern 3; Code Examples block "Mapping refusals in an action"). `refused()` shape l.320-322 → `fail(422, { type: 'notReady' as const, reasons })` (codes, never English). `deleteQuestion` / `deleteCategory`: `notEmpty` → `fail(422, { type: 'refused', reason: 'notEmpty' })`.

**Gate order** is structural via `adminFormAction` (`FE/lib/server/admin/requireAdminAction.ts` l.59): never read `request.formData()` yourself.

### `R/questions/+page.svelte` (route page)

**Analog A — filters form and list frame:** `R/contestants/+page.svelte`.
- Imports l.14-37 (kit by `#lib/admin/components/<dir>/index.ts`, `MainContent` from `#layouts/main/index.ts`, `getAdminContext`, `translate`, `goto`, `page` from `$app/state`).
- Context rule l.41-43: `const ctx = getAdminContext(); const { t } = ctx;` — read `ctx.locale` in place (l.181).
- GET filter form + fieldset + `keptParams` hidden inputs + `handleSubmit` → `goto(listHref(query))` l.86-109, l.145-209. The five `FormField kind="select"` follow l.151-194; election → constituency narrowing l.69-81 and l.177 (`onchange={(event) => (electionChoice = event.currentTarget.value)}`) is the UI-SPEC "options narrowed to the chosen election's" behaviour, copy it.
- Apply `variant="prominent" class="w-auto"` l.195-200; Clear `Button href` l.201-207.
- Load-failure / total line / empty states l.211-242 (`StatusBanner mode="alert" tone="error"`, `<p aria-live="polite" data-testid=…-total>`, `EmptyState message=… data-testid=…`).

**Analog B — enhanced writes, page banner, reload-then-announce:** `E/+page.svelte` l.74-121 (`status` state, `announce`) and l.123-197 (`submit` enhance callback):
```ts
return async ({ result, update }) => {
  if (result.type === 'redirect' || result.type === 'error') { if (result.type === 'redirect') return applyAction(result); announce('…failure', true); return; }
  const body = result.data;
  if (result.type === 'success') {
    const announcements = [];
    …
    try { await update({ reset: … }); } finally { for (const args of announcements) announce(...args); }
    return;
  }
  if (body?.type === 'changed') { try { await refreshAll(); } finally { … announce(…, true); } }
  else if (body?.type === 'refused') { announce(refusalKey(body.reason), true); }
  else if (result.status === 401 || result.status === 403) { … } else if (result.status === 400) { … } else { … }
};
```
Banner element l.234-238 (`StatusBanner mode="live" tone={status?.error ? 'error' : 'success'} message={status?.text ?? ''}`). The "announce only after the reload" rule (l.135) is exactly UI-SPEC's *Leaving the filtered list* sequencing; focus moves after `update()` like l.164-165.

**Dialog-confirm → hidden form:** `E/+page.svelte` l.294-297 + l.306-318 (hidden POST form with hidden inputs, `ConfirmDialog onConfirm={() => confirmForm?.requestSubmit()}`, `<!-- bind: keep — … -->` comment). For refusals that must stay **inside** the dialog (UI-SPEC: "Refusal shown inside the dialog"), use the `fetch('?/action', { headers: { 'x-sveltekit-action': 'true' } })` + `deserialize` pattern of `R/pending-tasks/+page.svelte` l.237-253 and return the refusal string from `onConfirm` (`AdminDialogConfirmResult`, `dialog/AdminDialog.type.ts`: a returned string keeps the dialog open and shows it), then `invalidateAll`/`refreshAll` on success.

**Leave guard:** `FE/lib/components/preventNavigation/PreventNavigation.svelte` l.32-55 for the `beforeNavigate` + `beforeunload` wiring (`e.cancel()`, add/remove listener in `onMount`/`onDestroy` with the `browser` guard). Replace `window.confirm` (l.38) with opening a kit `ConfirmDialog` and re-issuing `goto(navigation.to.url)` on confirm — the shared component itself is not used (RESEARCH Pattern 6).

### `R/questions/page.server.test.ts`, `categories/**/page.server.test.ts` (tests)

**Analog:** `E/page.server.test.ts` l.1-100: `@vitest-environment node` in the docblock; `vi.hoisted` mocks object with one `vi.fn()` per writer method and `createAdminWriter: vi.fn(() => ({…}))`; `vi.mock('#lib/api/adminWriter.ts', …)` and `vi.mock('#lib/server/admin/requireAdminIdentity.ts', …)`; `const { actions, load } = await import('./+page.server')`; `runLoad(admitted)` and `post(name, fields, order)` helpers where `formData` pushes `'formData'` into `order` (proves gate-before-form). VERSION constants with microseconds (l.48-49) — keep that form to catch any `Date` round trip.

### `R/questions/page.svelte.test.ts`

**Analog:** `R/pending-tasks/page.svelte.test.ts` l.1-40: `t` stub, `context` with `getRoute` and a `locale` getter, `vi.mock` of `#lib/contexts/admin`, `#lib/contexts/app`, `#lib/contexts/component`, `#layouts/main/index.ts` (MainContent stub), `$app/navigation`, `$app/state`, `$app/forms` (captures the enhance callback); `polyfillDialogs()` for dialogs.

### `R/questions/categories/new|[categoryId=uuid]/+page.server.ts` (route, CRUD)

**Analog:** `E/+page.server.ts`.
- Load l.63-86: `parent()` admission → `createAdminWriter` → read; `not-found` → `error(404, 'Not found')`; other failure → `{ …: null, failed: true as const }`.
- Localized merge l.426-452: `localizedInputs(form, 'name')` → `mergeLocalizedField(stored.name, inputs, LOCALES)` (`FE/lib/admin/contestants/localizedField.ts` l.18-29) → `if (name === null) return 'name-missing'`; only changed columns via `sameLocalizedName`. Use the same for `short_name` and `info`.
- Conflict answer l.247-266 (`entityWriteAnswer`): `changed` → re-read and `fail(409, { type: 'changed' as const, current })`.
- Create: `redirect(303, getRoute…('AdminAppQuestions') + '?created=' + id)`; no create analog redirects today — use SvelteKit `redirect` from `@sveltejs/kit` (enhance callbacks already pass `redirect` through `applyAction`, `E/+page.svelte` l.128-129).
- Scope arrays from `CheckboxGroup` (`form.getAll('election_ids')`), each through `uuidOf`; empty → `null` (RESEARCH Pattern 7).

### `R/questions/categories/**/+page.svelte` + `Q/components/CategoryForm.svelte` (component, form POST)

**Analog:** `FE/lib/admin/contestants/components/EntityFieldsForm.svelte`.
- `@component` docblock l.1-24 (behaviour bullets, `### Properties`, `### Usage`).
- Props + `{ t }` from `getAppContext()` l.43-46; `$props.id()` l.48.
- Form root l.101-107: `method="POST" action="?/save" use:enhance={submit}` with `<input type="hidden" name="expectedVersion" value={…version} />`.
- Conflict banner l.109-115 → `StatusBanner mode="alert" tone="warning"` per UI-SPEC C1 (the analog uses `static`; the contract says `alert`) plus a **Reload category** `Button` (`refreshAll`).
- Save button l.146-154: `text={t(changed ? '…saveAgain' : '…save')}`, `disabledReasonId` pattern.
- Remount on new version: the page wraps the form in `{#key entity.version}` (`E/+page.svelte` l.251-253).
- Kit fields instead of `EntityProfileFields`: `LocalizedField` (`localizedField/LocalizedField.type.ts`: `label`, `name`, `locales`, `values`, `required`, `multiline`, `testIdPrefix`, `hint`, `error`), `CheckboxGroup` (`formField/CheckboxGroup.type.ts`: `legend`, `options`, `name`, `selected`, `scrollable`, `hint`), `ErrorSummary` (`errors: [{ fieldId, message }]`, `focusOnMount`). `locales` = `staticSettings.supportedLocales` mapped to `{ code, name }`, default first (UI-SPEC T-12).
- `RadioGroup` + `CheckboxGroup` composition, read-only reference: `R/question-info/+page.svelte` l.184-203 (`<RadioGroup legend name {options} bind:selected />`, `<CheckboxGroup legend name scrollable options bind:selected />`). **Do not edit that file** (parallel review session).
- Type-change confirmation: `ConfirmDialog tone="danger"` opened from a submit handler that `preventDefault`s when stored type ≠ chosen type and the summed answer count > 0, then `form.requestSubmit()` on confirm (`E/+page.svelte` l.294-318).

### `Q/components/QuestionCategorySection.svelte` (component, transform)

**Analog:** `FE/lib/admin/contestants/components/ContestantTable.svelte`.
- `$derived` `tableColumns: Array<AdminColumn<Row>>` built from a pure column list (l.72-119), snippets per cell (l.122-148), then:
```svelte
<AdminTable {...restProps} {rows} rowId={(row) => row.id} columns={tableColumns} {caption}
  regionLabel={t('…regionLabel')} regionTestId="…" tableTestId="…" rowTestId="…" />
```
- `rowHeader: true` and `sticky` on the name column (l.78). `AdminColumn` fields: `id, header, rowHeader, sticky, cell, headerTestId, cellTestId, cellClass` (`table/AdminTable.type.ts` l.7-40).
- **Reorder mode (Pitfall 6):** `AdminTable` keys rows by `rowId` (`AdminTable.svelte` l.204 `{#each rows as row (rowId(row))}`); pass rows as `{ position, question }` with `rowId={(row) => String(row.position)}` and drop the Actions column from `columns`. Do **not** change `AdminTable` (kit is out of scope).
- Header band `<section aria-labelledby>` + `<h2 id tabindex="-1">`; the per-row toggle `Button color="secondary"` with `aria-describedby="{rowId}-name"`; one element whose `text`/`icon` flip (UI-SPEC L1/L2).
- Name cell is a snippet with plain text (246 wraps it into a link; RESEARCH Open Question 2).

### `Q/components/ReorderControls.svelte` (component, event-driven)

**Analog:** `RankingInput.svelte` l.275-299 — copy the handle and the two buttons:
```svelte
<span class="text-secondary flex cursor-grab touch-none select-none" aria-hidden="true"
  data-testid="ranking-drag-handle" data-item-id={choice.id} {@attach dragHandle}><Icon name="dragHandle" /></span>
<Button type="button" variant="icon" icon="moveUp" text={rowName(…)} disabled={disabled || index === 0}
  data-move="up" data-index={index} onclick={() => handleMove(choice, 'up')} />
<Button type="button" variant="icon" icon="moveDown" text={rowName(…)}
  disabled={disabled || index === selection.selected.length - 1}
  data-move="down" data-index={index} onclick={() => handleMove(choice, 'down')} />
```
Test id becomes `admin-questions-drag-handle`. Focus-after-move l.200-209 (`await tick()`; same-direction button, else the other one; then `announcer.announce(...)`), button lookup l.229-231 (`[data-move="${direction}"][data-index="${index}"]`) — scope the lookup per zone (category zone vs one zone per category), e.g. a `data-zone` attribute. Announcer: `createLiveAnnouncer()` (`FE/lib/components/input/liveAnnouncer.svelte.ts` l.5-21) and the always-mounted region l.383:
```svelte
<div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
```
(test id `admin-questions-reorder-announcer`; the region lives once on the page, not per control). Note `ANNOUNCEMENT_DELAY_MS = 1000` (l.39): unit tests use fake timers. Tests: `RankingInput.svelte.test.ts` / `RankingInput.drag.svelte.test.ts` are the harness analogs.

### `Q/reorderDrag.svelte.ts` (utility, event-driven attachment)

**Analog:** `FE/lib/components/ranking/sortable.svelte.ts` — adapt, do not import or edit (UI-SPEC Q-06). Keep: the `Sortable` shape (`gap`, `draggingId`, `handle`, `zone` attachments, l.8-17); one tracked press with window listeners and full `end()` cleanup (l.162-175); `DRAG_THRESHOLD`/`ZONE_TOLERANCE` (l.226-229); ghost clone with stripped attributes, `inert`, `aria-hidden` (l.95-117, `GHOST_STRIPPED` l.232); Escape consumption (l.146-155); click suppression (l.57-73, l.207-213); `gapAt` by midpoints (l.235-242); `visibleGap` (l.251-259). Replace: the `MultiSelection` parameter with `{ ids: () => ReadonlyArray<string>; move: (id, to) => number }` per zone; drop the pool branch (`drop` l.262-271 keeps only the `move` arm; `[data-ranked-item]`/touch rule l.196 keeps only the handle case). Test analog: `sortable.svelte.test.ts` (343 lines).

### `Q/reorderModel.ts` (utility, pure)

**Partial analog:** `FE/lib/utils/multiSelection.svelte.ts` l.57-59, 103-119 — the index conventions to mirror (`indexOf` → −1 when absent; `move(id, index)` answers the new index or −1; `moveBy(id, delta)` = `move(id, from + delta)`). The arrangement type and the payload (`[{ category_id, question_ids }]`, matching `QuestionReorderPayloadSchema`) and `isUnchanged(arrangement, stored)` have no analog; write from RESEARCH Pattern 6.

### `Q/listQuery.ts` (utility, URL ↔ query)

**Analog:** `FE/lib/admin/contestants/listQuery.ts` — exact. Interface + TSDoc l.6-27; `parse…(params)` l.45-63 with `oneOf` (l.97-99) and `uuidOf` lower-casing (l.102-105); `serialize…(query)` l.72-82 returning `?…`. No page/search here (Q-03), so only `election`, `constituency`, `entityType` (`candidate|organization`), `categoryType` (`opinion|info`), `status` (`visible|hidden|draft`). Test analog `listQuery.test.ts` l.1-30 (`parse(search)` helper; "drops every hostile value to its default").

### `Q/listModel.ts` (utility, pure transform)

**Analog:** `FE/lib/admin/contestants/columns.ts` — a pure module that turns loaded rows into what the page renders, typed with `TranslationKey` labels (l.1-28), sorted with `bySortOrderThenId` (l.1, l.58; `packages/app-shared/src/utils/bySortOrderThenId.ts` l.9-15, nulls last then id). Filter semantics "own scope ∧ category scope, empty/null = all" mirror `get_questions` (`SB/schema/505-question-rpcs.sql` l.15, l.38-45) — cite that rule in the TSDoc.

### `Q/readiness.ts` (utility, pure)

**Analogs:** `FE/lib/utils/localizedText.ts` (`missingRequiredLocale` l.9, `isBlankText` l.18, `normalizeLocalizedName` l.27) and the doc style of `FE/lib/contestant/utils/nameRule.ts` l.1-40 (typed state union + TSDoc per export). Choice types from `INTERCHANGE_CHOICE_QUESTION_TYPES` (`questionInterchange.schema.ts` l.40-45). Return reason **codes** with their locale lists, never strings (RESEARCH Code Examples note).

### `Q/externalId.ts` (utility)

**Analog:** `FE/lib/auth/logoutDeadline.ts` l.196-200:
```ts
function randomDeadlineId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(DEADLINE_ID_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
```
Map bytes to base-36 and prefix `category-` (Pitfall 4). The test asserts against the interchange UUID pattern (`questionInterchange.schema.ts` l.79, `/^[0-9a-f]{8}-…$/i`) — it is not exported, so restate it in the test.

### `Q/components/index.ts`

**Analog:** `FE/lib/admin/pendingTasks/components/index.ts` — `export { default as X } from './X.svelte'; export * from './X.type';` per component. Phase-owned type files follow `RowActions.type.ts` l.1-40 (`SvelteHTMLElements['div'] & { /** … */ prop: T }`).

### `route.ts`, `pageviewRoutes.ts` (config)

`FE/lib/routes/route.ts` l.188-193 — each admin constant with a one-line TSDoc; insert after `AdminAppPendingTasks` (l.193; Pitfall 9):
```ts
/** The pending-tasks queue: … */
AdminAppPendingTasks: `${ADMIN_PROT}/pending-tasks`,
```
→ `AdminAppQuestions: \`${ADMIN_PROT}/questions\``, `AdminAppQuestionCategoryNew: \`${ADMIN_PROT}/questions/categories/new\``, `AdminAppQuestionCategory: \`${ADMIN_PROT}/questions/categories/[categoryId=uuid]\``.

`FE/lib/analytics/pageviewRoutes.ts` l.84-97: `[ROUTE.AdminAppQuestions]: NO_PARAMS,` etc. (RESEARCH Open Question 3 recommends `NO_PARAMS` for all three; the `isId` validator is l.21 if `{ categoryId: isId }` is chosen, cf. `ROUTE.QuestionCategory` l.50). The route-tree walk test fails until registered (red first for free).

### `AdminNav.svelte`, `R/+page.svelte`

`AdminNav.svelte` l.44-46 — insert after Pending tasks, before Jobs:
```svelte
<NavItem href={getRoute.current('AdminAppPendingTasks')} icon="list" text={t('adminApp.pendingTasks.title')} />
<NavItem href={getRoute.current('AdminAppQuestions')} icon="list" text={t('adminApp.questions.title')} />
```
`R/+page.svelte` l.20-31 — one `Button` after the Pending tasks button, in the stack's form (`href`, `text`, `icon="list"`, `iconPos="left"`); leave l.33 `text="Jobs Monitoring"` untouched (E2E finds the home by it, `admin-a11y-scan.spec.ts` l.104). Last plan only, after the v2.20 diff (Pitfall 10).

### `apps/frontend/messages/<7>/adminApp.questions.json` + inlang settings

**Analog:** `messages/en/adminApp.pendingTasks.json` — one top-level `"adminApp.questions"` key, nested groups; plural form l.31-41:
```json
"selected": [
  {
    "declarations": ["input count"],
    "selectors": ["count"],
    "match": { "count=0": "No tasks selected", "count=1": "1 task selected", "count=*": "{count} tasks selected" }
  }
],
```
Multi-input plural l.88-98 (`"declarations": ["input count", "input name", "input election"]`) for `category.meta`, `publish.categoryBody`, `delete.questionAnswers` (selector on `total`). `project.inlang/settings.json` l.9-22: add `"./messages/{locale}/adminApp.questions.json",` after `adminApp.questionInfo.json` (l.21) — its own line (Pitfall 9). Then `generate:translation-key-type`.

### `SB/schema/505-question-rpcs.sql` + `00036_admin_reorder_questions.sql` (migration, RPC)

**Analog for the header comment and grants:** `505-question-rpcs.sql` l.84-128 — the dashed comment block above the function (what it returns, who it refuses, `SECURITY INVOKER` rationale, EXECUTE grants), then:
```sql
REVOKE EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid) TO authenticated;
```
Add the new function to the file's header list (l.1-5: `-- - admin_question_answer_counts() - …`).

**Analog for plpgsql body + 22023 argument refusal:** `00032_merge_question_custom_data_locale.sql`:
```sql
CREATE OR REPLACE FUNCTION public.merge_question_custom_data_locale (p_question_id uuid, p_locale text, p_patch jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
…
  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'merge_question_custom_data_locale: the patch must be a JSON object'
      USING ERRCODE = '22023';
  END IF;
```
**Gate first, 42501:** `503-entity-rpcs.sql` l.1468-1471:
```sql
IF v_project_id IS NULL
   OR NOT COALESCE(public.user_can('entity', p_entity_id, 'nomination.edit', p_entity_type), false) THEN
  RAISE EXCEPTION 'set_entity_nominations: the caller does not hold nomination.edit on the named entity'
    USING ERRCODE = '42501';
END IF;
```
Custom SQLSTATE precedent: `105-answers.sql` l.53 (`USING ERRCODE = 'OV011'`). Migration header in the `WHAT IT ADDS / WHAT IT CHANGES / WHAT IT LEAVES` form of `00034_question_integrity_guards.sql` l.1-9. Manifest: append `{ "file": "00036_admin_reorder_questions.sql", "sha256": "…" }` to `SB/migrations.manifest.json` (tail shape seen at the `00035` entry). Body: RESEARCH Pattern 4.

### `SB/tests/database/83-admin-reorder-questions.test.sql` (pgTAP)

**Analog:** `81-question-integrity-guards.test.sql`.
- Header l.1-15: one-paragraph statement of what is pinned, the "every assertion's description begins with `GUARD: `" rule, and a `Depends on:` list.
- Frame l.16-27: `BEGIN; SET search_path = public, extensions; DROP TABLE IF EXISTS __tcache__; SELECT plan (N); SELECT create_test_data ();` … `finish`/`ROLLBACK` at the end.
- Fixtures as postgres after `reset_role()` with fixed `eeeeeeee-…-0000000083xx` ids (l.36-70 shape; pick a free id block).
- **Red-first guard** (l.272-294): reach the new function only through a `pg_temp` wrapper that returns NULL while `to_regprocedure('public.admin_reorder_questions(uuid,jsonb)') IS NULL`, and dynamic SQL in `throws_ok(format($$…$$), 'OV013', '…', 'GUARD: …')` (l.932-948), so the file fails assertion by assertion before `00036`.
- Role matrix via `set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'))` (l.785-790), a bare editor with an ad-hoc id and `'[]'::jsonb` grants (l.805-810), `candidate_a`, `admin_b` (l.825-851).
- Grant checks l.856-880 (`has_function_privilege('anon', to_regprocedure(…), 'EXECUTE')` false; `authenticated` true).
- Version-bump assertions ("only moved rows bump `updated_at`"): reuse the `versions` table + `pg_temp.backdate` technique (l.885-923; header l.5 explains why `updated_at` is one value per transaction otherwise).

### `T/specs/admin/admin-questions.spec.ts` (E2E)

**Analog:** `T/specs/admin/admin-contestants.spec.ts`.
- Header docblock with a bullet per test-title prefix (l.80 shows the `menu:` bullet form), `test.use({ storageState: { cookies: [], origins: [] } })`, `beforeAll`/`afterAll` with prefix cleanup + leftover assertion (241-PATTERNS § admin-a11y-scan spec quotes l.118, 145-159).
- Open from home and from the menu, l.215-227:
```ts
await signInToAdminApp(page, personas.admin);
await page.getByRole('link', { name: title, exact: true }).click();
…
const menu = createNavMenu(page);              // T/fixtures/shared/navMenu.fixture
await menu.openMobileNav();
await menu.expectItemLeadsTo(title, listPath);
```
- Two-locale menu test l.262-286 (`messageOf('adminApp.questions', 'title', locale)`, base locale unprefixed, `fi` prefixed).
- Strings from the catalogue via `messageOf(MESSAGES, …)` (`T/utils/messages`), never hard-coded English.
- Forced reorder failure: `page.route('**/questions?/reorder', (route) => route.fulfill({ status: 500 }))` — no admin spec uses `page.route` yet; scope the route to the one test and unroute after.

### `T/fixtures/admin/adminQuestions.fixture.ts`

**Analog:** `T/fixtures/admin/adminContestants.fixture.ts`.
- `@file` docblock listing every step under "Surface" and the **Rigidity contract** sentence (l.1-49).
- Worker-scoped service-role steps + test-scoped page objects (l.113-131):
```ts
export const test = base.extend<
  { adminContestantsList: AdminContestantsListFixture; adminContestantPage: AdminContestantPageFixture },
  { adminContestants: AdminContestantsFixture }
>({
  adminContestants: [async ({}, use) => { await use(createAdminContestants()); }, { scope: 'worker' }],
  adminContestantsList: async ({ page }, use) => { await use(createAdminContestantsList(page)); },
  …
});
export { expect };
```
- Service-role reads via `readRows(admin, STEP, table, filters)` (`T/utils/permStateSteps.ts` l.50-56) and `SupabaseAdminClient` (`findData` l.521, `update` l.595, inherited `bulkImport` / `bulkDelete({ questions: { prefix } })` per its header l.18-41). Reuse `signInToAdminApp` and `actionPost` by import from `adminContestants.fixture.ts` (l.833, l.890), as `admin-a11y-scan.spec.ts` l.3-8 does.
- Steps 245 needs (RESEARCH Pitfalls 1, 2, 5): `recordBaseSortOrders()` / `restoreBaseSortOrders()` (+ assertion), `removeOwnedRows()` deleting questions before categories by external-id prefix **and** by the `[admin-questions]` name marker, `leftovers()`, `insertDraftQuestionAfterLoad()` for the stale path, `bumpCategoryVersion()` for the conflict banner (shape of `bumpEntityVersion` l.821).

### `T/utils/adminQuestionsData.ts`

**Analog:** `T/utils/adminContestantsData.ts` l.1-40 — "Plain module, no Playwright import" docblock, frozen literal constants, `LIST_TEST_IDS`/`PAGE_TEST_IDS`-style maps for every `admin-questions-*` / `admin-question-category-*` test id from the UI-SPEC locator contract, the external-id prefix `test-e2e-admin-questions-`, and seven-locale names for any fixture that must publish (Pitfall 8).

### `T/utils/invitationConstants.ts`, `tests/playwright.config.ts`

Prefix: add `ADMIN_QUESTIONS_ADDRESS_PREFIX` beside l.98-104 and to `INVITATION_ADDRESS_PREFIXES` (l.114+); `invitationConstants.test.ts` checks no prefix starts another (`admin-questions-` vs `admin-contestants-` is fine).

Project — copy `admin-contestants` l.807-818 verbatim with name/testMatch changed and a `// admin-questions — LEAF. …` comment in the house style (what it reads/writes, why no teardown project, why `fullyParallel: false`, why in the anchor):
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
Anchor l.285-305: add `'admin-questions'` after `'admin-nomination-review'` (l.297) and one docblock paragraph beside l.275 ("`admin-questions` is in the anchor too. …" — it writes question rows in the suite's project and reads the settings row). Update the project list near l.1147 with a bullet.

### `T/specs/admin/admin-a11y-scan.spec.ts` (+1) and `scripts/assert-a11y-scan-wiring.mjs`

Entry analog l.108-117:
```ts
declareLightAndDarkScans({
  name: 'admin-contestants-list',
  routeId: 'AdminAppContestants',
  contentTestId: LIST_TEST_IDS.table,
  open: (page) => signInAndOpen(page, 'AdminAppContestants'),
  reach: (page) => createAdminContestantsList(page).expectLoaded(),
  proveReach: async (page) => { await expect(page.getByTestId(LIST_TEST_IDS.row).first()).toBeVisible(); }
});
```
→ `name: 'admin-questions-list'`, `routeId: 'AdminAppQuestions'`, `contentTestId: 'admin-questions-total'`. Update the header l.20-27 ("seven pages … Fourteen tests" → eight / sixteen) and the `admin-a11y-scan` comment in `playwright.config.ts` l.481 ("seven protected pages"). **Open Question 1 resolved:** `assert-a11y-scan-wiring.mjs` pins the number only in prose (l.14 docblock, l.257 violation text: "the 14 scans"); no check counts entries — update both texts to 16; no logic change.

### Phase scripts

Copy `241-admin-kit-and-existing-pages-migrated/scripts/e2e-hold.sh` (hard-codes `WT=/home/user/wt-241`) and `243-question-integrity-guards/scripts/applied-gate.sh` into `245-category-and-question-management/scripts/`, setting the checkout path to `/home/user/voting-advice-application` or the 245 worktree.

## Shared Patterns

### Admin gate and failure answers
**Source:** `FE/lib/server/admin/requireAdminAction.ts` (`adminFormAction` l.59), `FE/lib/server/admin/actionFailures.ts` (`badInput` 400, `forbidden` 403, `internalError(logPrefix, call)` 500), `FE/lib/server/admin/formFields.ts` (`versionOf(form, field = 'expectedVersion')`).
**Apply to:** every action in `R/questions/**`. Page-specific answers are `fail(409|422, { type: '<discriminant>' as const, … })`; never a raw database message.

### Writer outcomes are discriminated unions, failures never thrown
**Source:** `supabaseAdminWriter.ts` l.151-153, 172-174, 176-188 (`AdminEntityUpdateOutcome`, `AdminContestantEntityOutcome`, `AdminRpcRefusal`).
**Apply to:** every new writer method and every action's `switch (outcome.type)`.

### Version strings pass through untouched
**Source:** `supabaseAdminWriter.ts` l.616; `E/page.server.test.ts` l.48-49 (microsecond constants).
**Apply to:** category edit, publish/unpublish re-read, tests.

### Context destructuring
**Source:** `R/contestants/+page.svelte` l.41-43; `ContestantTable.svelte` l.42-44 (`getAppContext` in components).
**Apply to:** both pages (`getAdminContext`) and every `Q/components/*` (`getAppContext`); read `ctx.locale` in place.

### Localized merge on write
**Source:** `FE/lib/admin/contestants/localizedField.ts` l.18-29 + `E/+page.server.ts` l.411-452.
**Apply to:** category `name`, `short_name`, `info`.

### Kit-only markup
**Source:** `scripts/assert-admin-kit-markup.mjs` l.57-59 (`KIT_DIRS` unchanged), 241-PATTERNS § Page migrations (hidden inputs allowed).
**Apply to:** all of `R/questions/**` and `Q/**`: no `<button>`, `<select>`, `<textarea>`, visible `<input>`, `<dialog>`, `btn` class; the drag handle is an `aria-hidden` `<span>`.

### Reorder interaction contract
**Source:** `RankingInput.svelte` docblock l.17-27 (accessibility bullets) and l.256 comment ("Rendered by position, not keyed: …").
**Apply to:** `ReorderControls`, `QuestionCategorySection` in reorder mode, the page's section `{#each … , index (index)}`.

### Comment hygiene
No phase/plan ids, no `.planning/` paths, no history in code comments (CLAUDE.md § Comment Hygiene). The analog docblocks quoted above already follow it; `241-PATTERNS.md` notes `R/jobs/+page.svelte:22` as a counter-example.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `Q/reorderModel.ts` (arrangement across categories + per-category zones, payload, unchanged check) | utility | transform | `MultiSelection` is one flat ordered list with a pool; only its index conventions carry over. Use RESEARCH Pattern 6 |
| `admin_reorder_questions` set-equality + only-moved-rows update | migration | batch | No RPC in the tree writes positions or checks a submitted id set against the stored one; RESEARCH Pattern 4 is the spec, pgTAP `83` pins it |
| Reorder leave guard with a kit `ConfirmDialog` | page logic | event-driven | `PreventNavigation` uses `window.confirm`; no `beforeNavigate` + async dialog + re-`goto` exists. Build from its listener wiring (l.32-55) |

## Metadata

**Analog search scope:** `apps/frontend/src/lib/{admin,api/adapters/supabase,server/admin,components/{ranking,input,preventNavigation},routes,analytics,utils,auth,dynamic-components/navigation/admin}`, `apps/frontend/src/routes/admin/(protected)/**`, `apps/frontend/messages/en`, `apps/frontend/project.inlang`, `packages/app-shared/src/{data/schemas,data/interchange,utils}`, `apps/supabase/supabase/{schema,migrations,tests/database}`, `tests/playwright.config.ts`, `tests/tests/{specs/admin,fixtures/admin,utils}`, `scripts/{assert-a11y-scan-wiring,assert-admin-kit-markup}.mjs`, phase 241/243 `scripts/`
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-13
