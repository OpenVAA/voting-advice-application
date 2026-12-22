---
phase: 246-question-editor
fixed_at: 2026-12-15T10:45:00Z
review_path: .planning/workstreams/admin-content/phases/246-question-editor/246-REVIEW.md
iteration: 1
findings_in_scope: 13
fixed: 11
skipped: 2
status: partial
---

# Phase 246: Code Review Fix Report

**Fixed at:** 2026-12-15T10:45:00Z
**Source review:** .planning/workstreams/admin-content/phases/246-question-editor/246-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 13 (fix_scope: all)
- Fixed: 11
- Skipped: 2 (CR-01 accepted by the operator; WR-06 deferred)

## Fixed Issues

### WR-01: `sort_order double precision` admits `NaN` / `Infinity`

**Files modified:** `apps/supabase/supabase/schema/103-questions.sql`, `apps/supabase/supabase/migrations/00038_question_order_keys_finite.sql` (new), `apps/supabase/supabase/migrations.manifest.json`, `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql`, `.claude/skills/database/schema-reference.md`
**Commit:** b8bae6cd5
**Applied fix:** Added named check constraints `question_categories_sort_order_finite` and `questions_sort_order_finite`. They refuse `NaN`, `Infinity` and `-Infinity` with 23514 and still allow null. The constraints are in the schema file (inline column constraints) and in the new appended migration 00038, with its manifest entry and sha256. 00037 was not edited. Added two pgTAP assertions, one per table, that check all three values as `admin_a` (plan 44 -> 46). `assert-migrations-frozen` passes (38 migrations). The constraints do not change the generated types. **Not run here (no Docker):** pgTAP and `yarn check:schema-equivalence`.

### WR-02: "Placed after every question of its category" is false when siblings have a null key

**Files modified:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts`
**Commits:** cd1d50bab, b4fdd0b42 (formatter follow-up)
**Applied fix:** `lastQuestionSortOrder` and `createQuestionCategory` now read the top row ordered `DESC NULLS FIRST`. If that row has a null key, the new private `#keyUnkeyedSiblings` runs first. It reads the stored keys, runs `diffToMoves` over the list in its stored order, and writes the result through `admin_reorder_questions` with the project's stored arrangement. Only rows of that one list (that category's questions, or the categories) get keys, and a stale refusal is retried once. Placement then uses max + 1 as before, so the UI copy ("added after every question" and "placed last in") is now true. Both callers are covered: the editor's move path (`saveQuestionEdit`) and `createQuestion`. If the keying write fails, the call fails before anything is inserted or moved. Added unit tests for both lists and for a refused keying write.
**Status: fixed: requires human verification.** This is a logic change. Keying the unkeyed rows bumps their `updated_at`, so an editor open on one of them would get OV007.

### WR-03: Switching numeric-id choices to `preferenceOrder` refused with no field error

**Files modified:** `apps/frontend/src/lib/admin/questions/questionForm.ts`, `apps/frontend/src/lib/admin/questions/questionForm.test.ts`, `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.questions.json`, `apps/frontend/src/lib/types/generated/translationKey.ts` (regenerated)
**Commit:** d314e23ac
**Applied fix:** On a `preferenceOrder` question, `choiceErrors` now adds `{ field: 'choices', code: 'rankingIdsNotText', params: { positions } }` for choices whose id is not a string. The message tells the admin to remove those choices and add them again. It is added only when the list has no other error, which keeps the rule of one error per field. The message exists in all seven locales.
**Status: fixed: requires human verification.** The locale wording needs a review by native speakers.

### WR-04: Route doc claims choice ids are not taken from the form

**Files modified:** `apps/frontend/src/lib/admin/questions/questionForm.ts`, `apps/frontend/src/lib/admin/questions/questionForm.test.ts`, `apps/frontend/src/routes/admin/(protected)/questions/new/+page.server.ts`
**Commit:** d949cfe0c
**Applied fix:** In `buildChoices`, a choice that is not stored keeps its posted id only when it is a string matching `CHOICE_ID_PATTERN`. Any other id is replaced on the server with a fresh `newChoiceId` that does not collide with stored or posted ids. Stored choices keep their ids unchanged. The route doc now says correctly where choice ids come from. Added a test with a valid id, a 500-character id and a numeric id.

### WR-05: Choice labels have no length bound; number of choices unbounded

**Files modified:** `apps/frontend/src/lib/admin/questions/questionForm.ts`, `apps/frontend/src/lib/admin/questions/questionForm.test.ts`, `apps/frontend/messages/{7 locales}/adminApp.questions.json`, `apps/frontend/src/lib/types/generated/translationKey.ts`
**Commit:** b048579aa
**Applied fix:** A label over `MAX_NAME_LENGTH` in any locale now gets `tooLong` (`max`) on `choice:<key>:label`, unless a `choiceLabelMissing` is already shown there. More than the new exported `MAX_CHOICES = 100` gets `choicesTooMany` (`max`), which has a message in all seven locales. The review suggested returning `malformed` from `readChoices`. I used a validation error with a message instead, so an over-long imported question shows the admin what is wrong rather than failing as a broken post. The bounded body size already limits parse cost. `ChoiceEditor` still lets the admin add a 101st choice; the error appears on save.

### IN-01: `confirmed` can stay `true`

**Files modified:** `apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte`
**Commit:** 1baf7e45d
**Applied fix:** `submit` now captures `wasConfirmed` and clears `confirmed` on entry, so every path clears it, including a cancelled one. This is safe because enhance has already gathered the form data.

### IN-02: An edit-free save can still write `allow_open`

**Files modified:** `apps/frontend/src/lib/admin/questions/questionForm.ts`, `apps/frontend/src/lib/admin/questions/questionForm.test.ts`
**Commit:** b1f207b58
**Applied fix:** Added an `effectiveAllowOpen(row)` helper: the override, else the column, else true. `rowToFormModel` and `changedQuestionFields` both use it, so `allow_open` is written only when the effective flag changes. The doc is updated, and a test covers an override that differs from the column.
**Status: fixed: requires human verification.** This is a logic change.

### IN-03: `randomId` modulo bias

**Files modified:** `apps/frontend/src/lib/admin/questions/externalId.ts`, `apps/frontend/src/lib/admin/questions/externalId.test.ts`
**Commit:** da9b763e1
**Applied fix:** Bytes at or above 252 are now rejected and drawn again. A test with a mocked `getRandomValues` covers it.

### IN-04: Reorder retry vs RPC header contract

**Files modified:** `apps/supabase/supabase/schema/505-question-rpcs.sql` (comment only)
**Commit:** e922c5e4a
**Applied fix:** The RPC header now says that OV013 guards the keys a call sends. A caller that re-reads the keys and sends its arrangement again, as the writer does, makes a concurrent reorder last-writer-wins. No SQL or migration changed.

### IN-05: `$derived.by` writes to a module variable

**Files modified:** `apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte`
**Commit:** fdcdd9583
**Applied fix:** `replyArrival` is now a pure `$derived({ reply: form, version: untrack(() => data.question?.updated_at) })`. It is recomputed only when a new reply arrives. The write inside `editorForm` is removed. The existing page test "Save question again that lands…" passes.
**Status: fixed: requires human verification.** This changes when the reactive value is computed.

### IN-06: Hard-coded scan count

**Files modified:** `scripts/assert-a11y-scan-wiring.mjs`
**Commit:** 777ba5743
**Applied fix:** Removed "18" from the admin-project header comment and from the violation message. The guard still reports 0 violations. The contestant project's "24" in the header is left as is, because it is outside this finding.

## Skipped Issues

### CR-01: "Save question again" after a conflict reverts the concurrent writer's edits

**File:** `apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte:211,530`
**Reason:** Accepted by the operator (D-16, 2026-12-15): replacing is the intended behaviour of Save question again. Not fixed, as instructed.
**Original issue:** After OV007, the form keeps its stale inputs. Saving again diffs them against the newer row, which writes back old values over the other writer's edits.

### WR-06: `adminQuestions.fixture.ts` page object far above the checklist ceiling

**File:** `tests/tests/fixtures/admin/adminQuestions.fixture.ts`
**Reason:** Deferred. Splitting the editor steps into their own fixture or into the spec is a structural E2E refactor. The project's E2E rule requires browser proof (red/green runs of the `admin-questions` project), and Docker is not started in this session, so the move cannot be verified here. It should be planned as its own task, with targeted runs of `admin-questions` and `admin-a11y-scan`.
**Original issue:** The fixture is 1599 lines against a ceiling of about 150 effective lines, and most of the editor steps are used only by `admin-questions.spec.ts`.

## Verification

- `apps/frontend`: `yarn check` (svelte-check, `--fail-on-warnings`) found 0 errors and 0 warnings in 4317 files, after `yarn paraglide:compile`.
- `apps/frontend`: full `vitest run` passed: 497 files, 13508 tests, 33 skipped.
- ESLint and Prettier pass on every changed file. The two ESLint errors in `scripts/assert-a11y-scan-wiring.mjs` (lines 183 and 362) are on lines this fix did not touch.
- `node scripts/assert-migrations-frozen.mjs` passes.
- **Not run (Docker not started):** the pgTAP suite (`83-admin-reorder-questions.test.sql` now plans 46), `yarn check:schema-equivalence` and `yarn db:lint:sql`. They are needed for WR-01 and for WR-02's RPC call path.
- **E2E projects touched (not run):**
  - `admin-questions`: create, save and move in the editor, choice validation, the reorder RPC path, and the IN-01 and IN-05 page logic.
  - `admin-a11y-scan`: only the wiring script's comment and message changed, and the editor pages it scans now show new error messages.
  - A targeted run of `admin-questions` and `admin-a11y-scan` is needed before the phase closes.

---

_Fixed: 2026-12-15T10:45:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
