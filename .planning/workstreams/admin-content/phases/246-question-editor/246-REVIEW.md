---
phase: 246-question-editor
reviewed: 2026-12-15T09:30:11Z
depth: standard
files_reviewed: 84
files_reviewed_list:
  - .claude/skills/data/object-model.md
  - .claude/skills/database/SKILL.md
  - .claude/skills/database/rls-policy-map.md
  - .claude/skills/database/schema-reference.md
  - apps/frontend/src/lib/admin/questions/categoryForm.ts
  - apps/frontend/src/lib/admin/questions/choiceId.test.ts
  - apps/frontend/src/lib/admin/questions/choiceId.ts
  - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.svelte
  - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.svelte.test.ts
  - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.type.ts
  - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte
  - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte.test.ts
  - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.type.ts
  - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
  - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
  - apps/frontend/src/lib/admin/questions/components/QuestionForm.type.ts
  - apps/frontend/src/lib/admin/questions/components/SemanticChanges.svelte
  - apps/frontend/src/lib/admin/questions/components/SemanticChanges.svelte.test.ts
  - apps/frontend/src/lib/admin/questions/components/SemanticChanges.type.ts
  - apps/frontend/src/lib/admin/questions/components/TypeSettings.svelte
  - apps/frontend/src/lib/admin/questions/components/TypeSettings.svelte.test.ts
  - apps/frontend/src/lib/admin/questions/components/TypeSettings.type.ts
  - apps/frontend/src/lib/admin/questions/components/index.ts
  - apps/frontend/src/lib/admin/questions/externalId.test.ts
  - apps/frontend/src/lib/admin/questions/externalId.ts
  - apps/frontend/src/lib/admin/questions/questionForm.test.ts
  - apps/frontend/src/lib/admin/questions/questionForm.ts
  - apps/frontend/src/lib/admin/questions/questionFormMessages.test.ts
  - apps/frontend/src/lib/admin/questions/questionFormMessages.ts
  - apps/frontend/src/lib/admin/questions/questionRefusals.test.ts
  - apps/frontend/src/lib/admin/questions/questionRefusals.ts
  - apps/frontend/src/lib/admin/questions/scopeFields.test.ts
  - apps/frontend/src/lib/admin/questions/scopeFields.ts
  - apps/frontend/src/lib/admin/questions/semanticDiff.test.ts
  - apps/frontend/src/lib/admin/questions/semanticDiff.ts
  - apps/frontend/src/lib/analytics/pageviewRoutes.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts
  - apps/frontend/src/lib/api/adminWriter.ts
  - apps/frontend/src/lib/routes/route.ts
  - apps/frontend/src/lib/server/admin/questionEditor.test.ts
  - apps/frontend/src/lib/server/admin/questionEditor.ts
  - apps/frontend/src/lib/types/generated/translationKey.ts
  - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.server.test.ts
  - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.svelte.test.ts
  - apps/frontend/src/routes/admin/(protected)/questions/new/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/questions/new/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/questions/new/page.server.test.ts
  - apps/frontend/src/routes/admin/(protected)/questions/new/page.svelte.test.ts
  - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
  - apps/supabase/supabase/migrations.manifest.json
  - apps/supabase/supabase/migrations/00037_question_order_keys.sql
  - apps/supabase/supabase/schema/103-questions.sql
  - apps/supabase/supabase/schema/505-question-rpcs.sql
  - apps/supabase/supabase/tests/database/81-question-integrity-guards.test.sql
  - apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql
  - packages/README.md
  - packages/app-shared/README.md
  - packages/app-shared/package.json
  - packages/app-shared/src/data/interchange/questionInterchange.schema.test.ts
  - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
  - packages/app-shared/src/data/interchange/questionInterchangeErrors.ts
  - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
  - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
  - packages/app-shared/src/data/schemas/questionAdmin.schema.test.ts
  - packages/app-shared/src/data/schemas/questionAdmin.schema.ts
  - packages/app-shared/src/index.ts
  - packages/app-shared/src/utils/orderKeys.test.ts
  - packages/app-shared/src/utils/orderKeys.ts
  - packages/app-shared/tsup.config.test.ts
  - packages/app-shared/tsup.config.ts
  - packages/data/src/root/dataRoot.test.ts
  - packages/data/src/root/dataRoot.ts
  - packages/supabase-types/src/database.ts
  - scripts/assert-a11y-scan-wiring.mjs
  - tests/playwright.config.ts
  - tests/tests/fixtures/admin/adminQuestions.fixture.ts
  - tests/tests/specs/admin/admin-a11y-scan.spec.ts
  - tests/tests/specs/admin/admin-questions.spec.ts
  - tests/tests/utils/adminQuestionsData.ts
findings:
  critical: 1
  warning: 6
  info: 6
  total: 13
status: issues_found
---

# Phase 246: Code Review Report

**Reviewed:** 2026-12-15T09:30:11Z
**Depth:** standard
**Files Reviewed:** 84
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the question editor routes and server logic, the shared form, semantic-diff and order-key modules, the admin writer additions, migration 00037 with `admin_reorder_questions` / `get_questions`, the `DataRoot.questions` category ordering and the per-module app-shared build. Generated files (`database.ts`, `translationKey.ts`) were only skimmed. The diff range reaches back past phase 246, so the review concentrated on what phase 246 commits changed (`git diff eeaa80a85^..HEAD`).

The security basics hold up:
- Every editor read and write goes through the admin's own session and `scopedFrom`, so it stays inside the project.
- Every action runs `adminFormAction` before it reads the form.
- The server parses each post again and checks category and scope ids against the project's own lists.
- `admin_reorder_questions` is SECURITY INVOKER with `search_path = ''`, refuses before any write, compares row counts after each UPDATE, and has EXECUTE revoked from PUBLIC and anon.
- I found no injection, XSS or secret exposure.

The main defect is in conflict handling. "Save question again" after a version conflict silently undoes the other writer's edits to every field this admin did not touch, which defeats the version guard the phase introduced. Several smaller correctness gaps follow:
- The `double precision` key columns accept non-finite values.
- Placing a question "last" ignores stored null keys.
- A type change to ranking cannot succeed when the stored choice ids are numbers, and the admin gets no error on any field.
- A route doc makes a false claim about where choice ids come from.

## Critical Issues

### CR-01: "Save question again" after a conflict silently reverts the concurrent writer's edits to fields this admin did not change

**Disposition:** ACCEPTED BY OPERATOR (D-16, 2026-12-15). Replace is the intended behaviour of Save question again; no fix.

**File:** `apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte:211,530`; `apps/frontend/src/lib/server/admin/questionEditor.ts:171-175`; `apps/frontend/src/lib/admin/questions/questionForm.ts:324-353`

**Issue:** After an OV007 / `changed` reply, the form keeps every input it was mounted with (from the *old* read) and only swaps `expectedVersion` to the newer row's version (line 211). On "Save question again" the server diffs the posted model against the **newer** stored row (`changedQuestionFields(stored, model, …)`). Any field that the other admin changed and this admin did not touch still holds its old value in the form, so it counts as a change and is written back over the newer value. Name, short name, info, `required`, `allow_open`, settings, choice labels and scope are all affected.

The semantic-change dialog catches some of these reverts, but only when the question has answers. Text and flag reverts are never semantic, so they are lost without any prompt.

This is the lost update that `enforce_row_version` exists to prevent ("so a save made from a stale read does not overwrite another writer's newer edit"). The conflict banner implies the admin's own edits will be applied, not that every field will be reset to the stale read.

**Fix:** Make "Save question again" a three-way merge: write only the fields the admin changed relative to the version they started from.
```ts
// client: post the base the form was mounted from
<input type="hidden" name="baseVersion" value={question?.updated_at ?? ''} />
// and keep `question` (the base row) alongside `newer`.

// server (saveQuestionEdit), when a base is supplied and differs from the stored version:
const mine = changedQuestionFields(baseRow, model, locales);   // what this admin edited
const changes = pickKeys(changedQuestionFields(stored, model, locales), Object.keys(mine));
```
Because the server cannot re-read an old version, the client has to send its base row or a per-field "touched" set (the form already tracks `dirty`). Another option is to drop "Save again", always require Reload question, and re-apply the admin's own edits on top of the new version on the client.

## Warnings

### WR-01: `sort_order double precision` admits `NaN` / `Infinity`, which breaks the admin list read and key arithmetic

**File:** `apps/supabase/supabase/migrations/00037_question_order_keys.sql:9-13`; `apps/supabase/supabase/schema/103-questions.sql:19,136`

**Issue:** With `integer` the column could not hold a non-finite value. `double precision` accepts `'NaN'`, `'Infinity'` and `'-Infinity'`. `admin_reorder_questions` only takes JSON numbers, but nothing guards the table itself:
- PostgREST passes a JSON *string* such as `"NaN"` through the float8 input function, so a direct `PATCH /questions` by any holder of `project.edit_questions` stores it.
- So does any other writer that casts text.

Once stored:
- PostgREST and `to_jsonb` emit the value as the string `"NaN"`, so `AdminQuestionRowSchema` (`sort_order: z.number().nullable()`) refuses the row, and the whole question list and editor read fails (`reportAnswerFailure`).
- `keyBetween(Infinity, undefined)` returns `undefined`, so every create in that category fails with `failure`.
- The voter-side `bySortOrderThenId` receives a string.

**Fix:** Add a check constraint to both tables, in the schema file and in a new migration:
```sql
ALTER TABLE public.questions
  ADD CONSTRAINT questions_sort_order_finite CHECK (sort_order IS NULL OR (sort_order <> 'NaN' AND sort_order > '-Infinity' AND sort_order < 'Infinity'));
ALTER TABLE public.question_categories
  ADD CONSTRAINT question_categories_sort_order_finite CHECK (sort_order IS NULL OR (sort_order <> 'NaN' AND sort_order > '-Infinity' AND sort_order < 'Infinity'));
```
Add a pgTAP `throws_ok` for each.

### WR-02: "Placed after every question of its category" is false when the category holds questions with a null key

**File:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:1299-1310,1322`; `apps/frontend/src/lib/server/admin/questionEditor.ts:194-200`

**Issue:** `lastQuestionSortOrder` orders descending with nulls last and returns the highest *non-null* key. Every reader (`get_questions`, `readQuestionManagement`, `DataRoot` `order`) sorts null keys **last**. Null keys are normal for imported rows, because the interchange `sort_order` is optional. In a category with any null-key question:
- A created question gets `max + 1`.
- A question moved in by the editor also gets `max + 1`.

Either way it lands **before** every null-key question, not after them. The created banner says "added … after every question", and the edit page says the question was "moved to and placed last in" the category. Both are wrong in this case. The same applies to `createQuestionCategory` (line 1195-1203).

**Fix:** When any sibling has a null key, either re-key the list with `evenKeys` before inserting, or compute the placement from the full sibling list with `diffToMoves(siblings, [...ids, newId])` and write those moves. At minimum, detect the null case and stop claiming "last" in the docs and UI copy.

### WR-03: Switching a question with numeric choice ids to `preferenceOrder` is always refused, with no field error and no way to fix it in the form

**File:** `apps/frontend/src/lib/admin/questions/questionForm.ts:192-220,434-456`

**Issue:** The database requires ranking choice ids to be non-blank strings (`validate_question_choices`, P0001). `validateQuestionModel` does not check this, and the editor does not let the admin change an id, because stored ids are permanent. A categorical or ordinal question whose stored choices have numeric ids (allowed by `AdminChoiceSchema` and the interchange format) therefore:
1. passes browser and server validation;
2. may go through the semantic-change confirmation;
3. is then refused by the trigger and mapped to the generic `refused.invalid` alert.

Nothing tells the admin what is wrong or what to do about it.

**Fix:** In `choiceErrors`, when `model.type === 'preferenceOrder'`, push a field error such as `{ field: 'choices', code: 'rankingIdsNotText' }` for any `typeof choice.id !== 'string'`. Add its message, which should explain that the numeric-id choices must be removed and re-added. Alternatively, do not offer `preferenceOrder` in the type select while any stored id is numeric.

### WR-04: The route doc says the server does not take choice ids from the form, but it does

**File:** `apps/frontend/src/routes/admin/(protected)/questions/new/+page.server.ts:6`; `apps/frontend/src/lib/admin/questions/questionForm.ts:409,557`

**Issue:** The doc says the action creates the question "with an external id and choice ids it does not take from the form". In fact `readChoices` takes every `id` from the client-posted `choices.order` JSON, and `buildChoices` writes it unchanged (`{ id: choice.id, … }`). The ids are generated in the browser (`newChoiceId`) and accepted as any non-blank string of any length, or any finite number.

The same holds for edits: a new choice keeps whatever id the client posted. Choice ids are permanent once answered, so an id that is malformed or deliberately chosen (very long, colliding with an id another question uses by convention, numeric on a ranking question) cannot be corrected later. A reader trusting the doc would miss this server-trust gap.

**Fix:** Either generate ids on the server for every choice whose id is not among the stored ones:
```ts
if (!previous) return { id: newChoiceId(usedIds), label: …, ...value };
```
Or validate posted new ids against `CHOICE_ID_PATTERN` and fix the doc so it says the ids come from the form.

### WR-05: Choice labels have no length bound, and the number of choices is unbounded

**File:** `apps/frontend/src/lib/admin/questions/questionForm.ts:434-456,553-567`

**Issue:** `validateQuestionModel` applies `tooLong` to name, short name and info (`LOCALIZED_FIELDS`). Choice labels, which are just as user-facing, get no length check, and `readChoices` accepts any number of choices. A post can store multi-hundred-kilobyte labels or thousands of choices, up to the body limit. Those then render in the voter app and in every admin table.

**Fix:** Apply `MAX_NAME_LENGTH` to each choice label in `choiceErrors` (`{ field: 'choice:<key>:label', code: 'tooLong', params: { max } }`), and cap `order.length` in `readChoices` (return `malformed` above a constant such as 100).

### WR-06: The `adminQuestions.fixture.ts` page object is about ten times the checklist ceiling

**File:** `tests/tests/fixtures/admin/adminQuestions.fixture.ts` (1599 lines, 497 added in this phase)

**Issue:** `.agents/code-review-checklist.md` § E2E Tests says a page-object fixture should stay under about 150 effective lines, and that a step only one spec uses belongs in that spec. This phase adds the editor steps (form fill, confirmation, leave dialog, conflict injection) to an already oversized fixture. Most of these are used only by `admin-questions.spec.ts`.

**Fix:** Move the editor-only steps into `admin-questions.spec.ts`, or into a dedicated `adminQuestionEditor.fixture.ts` of normal size. Keep only list-level shared steps in the existing fixture.

## Info

### IN-01: `confirmed` can stay `true` and skip the next confirmation

**File:** `apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte:523-528,567-571`

**Issue:** `confirmSave` sets `confirmed = true` and resubmits. If `submit` then cancels on browser validation errors, it returns before `confirmed = false`. The next submission skips the semantic check and posts `confirmed=true`, which the server honours unconditionally. This is unlikely today, because the dialog is modal and the model was just validated, but the reset depends on code order.

**Fix:** Reset `confirmed` on every path, for example `const wasConfirmed = confirmed; confirmed = false;` at the top of `submit`, and use `wasConfirmed` for the check.

### IN-02: An edit-free save can still write `allow_open`, and the doc describes a different comparison

**File:** `apps/frontend/src/lib/admin/questions/questionForm.ts:317,341`

**Issue:** The doc says `allow_open` "is written whenever it differs from the effective flag". The code compares the model with the **column** (`stored.allow_open ?? true`). For a row whose `custom_data.allowOpen` override differs from the column, pressing Save with no edits writes `allow_open` and bumps the version. Other open editors then get a spurious OV007.

**Fix:** Either correct the doc, or write `allow_open` only when the admin changed the effective flag.

### IN-03: `randomId` has modulo bias

**File:** `apps/frontend/src/lib/admin/questions/externalId.ts:41`

**Issue:** `byte % 36` over 256 values makes digits `0`–`3` slightly more likely. The ids are not secrets, but they are collision-retried keys.

**Fix:** Reject bytes `>= 252` and draw again.

### IN-04: The reorder retry turns the RPC's stale-order detection into last-writer-wins

**File:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:1414-1438`

**Issue:** The page sends only the arrangement. The writer reads the stored keys itself and, after an OV013, reads them again and retries. A concurrent reorder by another admin is therefore overwritten without notice. Only a change to the *set* of questions surfaces as `stale`. The JSDoc says this is intended, but the RPC header describes a concurrent reorder as landing on OV013 so that "the caller reads again". The two contracts disagree.

**Fix:** Document in the RPC header that the reorder is last-writer-wins for key order, or have the page send the keys it read and skip the retry.

### IN-05: A `$derived.by` writes to a module variable

**File:** `apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte:61-67`

**Issue:** `editorForm` assigns `replyArrival` inside a derivation. Derivations are expected to be pure, so this works only because of the current evaluation order.

**Fix:** Record the arrival version in an `$effect.pre` keyed on `form`, or store it with the reply when the action returns.

### IN-06: Hard-coded scan count in the wiring guard's message and comment

**File:** `scripts/assert-a11y-scan-wiring.mjs:14,257`

**Issue:** The "18 scans" text has to be edited each time a scan is added (it was 16 before this phase). It is not an assertion, but it goes stale.

**Fix:** Say "the scans of the Admin App's protected pages" without a number, or derive the count.

---

_Reviewed: 2026-12-15T09:30:11Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
