---
phase: 246-question-editor
plan: 11
subsystem: admin-frontend
tags: [admin, questions, editor, route, e2e, a11y, optimistic-concurrency, tdd]
requires:
  - phase: 246-09
    provides: "loadQuestionEditor, saveQuestionEdit, EditorReply"
  - phase: 246-10
    provides: "QuestionForm (barrel), QuestionFormActionResult"
provides:
  - "ROUTE.AdminAppQuestion (`/admin/(protected)/questions/[questionId=uuid]`) and its NO_PARAMS pageview entry"
  - "Edit route: +page.server.ts (load + save over 246-09) and +page.svelte (QuestionForm under {#key version}, live outcome banner)"
  - "E2E: owned cat-editor (q-ordinal, q-edit), createAdminQuestionEditorPage, readQuestion, questionsIn, bumpQuestionVersion, writeJobKey"
affects: [246-12, 246-13, 246-14, 246-15]
tech-stack:
  added: []
  patterns:
    - "A `changed` reply is passed to the form only while the question still holds the version the reply arrived under (enhance refreshes data before it applies the reply)"
    - "Focus is returned to Save question by the page after a saved reply, since the form remounts before the reply arrives"
key-files:
  created:
    - "apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.server.ts"
    - "apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte"
    - "apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.server.test.ts"
    - "apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.svelte.test.ts"
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-11-e2e.md
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
key-decisions:
  - "SvelteKit enhance refreshes page data before applying the reply, so the edit page filters a `changed` reply by the version it arrived under and returns focus to Save question itself"
  - "A refusal by the admin gate ({ type: 'error' }) reaches QuestionForm as `refused forbidden`, which offers Back to questions"
  - "ownedIdsInOrder appends the owned categories a test does not name, in seeded order, so adding an owned category changes no existing test's expectations"
requirements-completed: [EDIT-01, EDIT-02, EDIT-03, EDIT-04, EDIT-06]
duration: 45min
completed: 2026-12-14
---

# Phase 246 Plan 11: Question edit route Summary

**The question editor now has its route at `R/questions/<id>`. A thin server route sits over 246-09, and the page mounts 246-10's form under a version key with a live outcome banner. Six browser tests and three light/dark scan pairs in `admin-questions` prove editing, translations, choice moves, category moves, conflicts, background-job keys and field errors on the real stack. The red run showed exactly the twelve new tests failing. The green run found one real defect, fixed it, and then passed 54/54 (+12).**

## Performance

- **Duration:** about 45 min
- **Completed:** 2026-12-14
- **Tasks:** 3 of 3, plus one fix commit
- **Files:** 5 created, 5 modified (plus evidence)

## Accomplishments

- **Route.** `AdminAppQuestion` was added after `AdminAppQuestions` with its TSDoc. The pageview entry is `NO_PARAMS`, so the question id never leaves the server.
- **Server.** The load gates on `admitted` and builds the admin's own writer. It runs `loadQuestionEditor` and `readScopeChoices` in parallel. A question that is not found gives 404. A failed read or no scope choices gives a 500, logged with no row text. The load returns no session field.
- **Save.** `save` is an `adminFormAction` (the gate runs before the form is read). It hands the id, the project locales, the default locale and the scope choices to `saveQuestionEdit`. A 200 reply returns its body. Every other reply becomes `fail(status, body)` with the body unchanged.
- **Page.**
  - The `h1` reads `editor.editTitle` and names the question in the UI locale, falling back to the untitled text.
  - Back to questions links to `AdminAppQuestions`.
  - An always-mounted live banner shows `editor.saved`, with `editor.movedCategory` added when the question moved, or `editor.reloaded` after Reload question, which also focuses the `h1`.
  - `QuestionForm` sits in edit mode under `{#key data.question.updated_at}`.
- **E2E data and fixture.**
  - `EDITOR_TEST_IDS` lists the UI-SPEC test ids that the form, `ChoiceEditor` and `TypeSettings` carry.
  - `OwnedQuestion` gains `choices` and `settings`. `cat-editor` (opinion, 10005) holds `q-ordinal` (five choices `choice-1`…`choice-5`, values 1…5) and `q-edit` (text, `maxlength: 500`).
  - Seeding writes `choices` (as `normalizableValue`) and `custom_data`.
  - `removeOwnedRows` deletes every question inside an owned or marked category, whatever its external id.
  - New steps: `readQuestion`, `questionsIn`, `bumpQuestionVersion` (writes Danish `info`) and `writeJobKey` (`merge_question_custom_data` with the service client).
  - New page object: `createAdminQuestionEditorPage`, registered as `adminQuestionEditor`.

## Task Commits

1. **Task 1: Editor fixture and E2E tests (RED)**: `2e4bf61bd` (test)
2. **Task 2: AdminAppQuestion constant and server route**: `b25d8b245` (feat)
3. **Task 3: Edit page**: `e5e230635` (feat)
4. **Fix found by the green run**: `90bb2cab4` (fix). The run's applied-versions line was committed in `f833ba59e` (docs).

## TDD record

- **Server test:** RED with the test alone (module missing, file failed to load). GREEN with `+page.server.ts`: **19/19**.
- **Page test:** RED against the minimal Task 2 page: 6 of 7 failed. The seventh, "a user not admitted gets no form", is a negative case and passes on any page with no form. GREEN: **7/7**.
- **Fix:** two ordering tests were added and failed (2 of 9) before `90bb2cab4`, then passed 9/9 after it. The page tests call `expectNoAxeViolations` 3 times: on the edit page, the saved state and the moved-category saved state.

## Gate exits (after the last code commit `90bb2cab4`)

| Gate | Exit |
|---|---|
| `npx vitest run "src/routes/admin/(protected)/questions"` (7 files, 161 tests; the new route is 28 tests) | 0 |
| `npx vitest run src/lib/routes src/lib/analytics` (25 files, 850 tests: routeConsistency, pageview) | 0 |
| `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings) | 0 |
| `yarn assert:admin-kit-markup` (0 findings) | 0 |
| `yarn assert:comment-hygiene` (0 violations) | 0 |
| `yarn assert:no-session-in-loads` (0 violations; the new load is in its corpus) | 0 |
| `yarn assert:unit-coverage`, `yarn assert:a11y-scan-wiring` | 0, 0 |
| `yarn lint:check` (at `e5e230635`), eslint and prettier on the fixed page | 0 |
| `npx tsc --noEmit -p tests/tsconfig.json` | 0 |
| Staged-path guard (forbidden kit, catalogue and layout paths), before every commit | empty |

Acceptance greps:

- `saveQuestionEdit|loadQuestionEditor|adminFormAction` in `+page.server.ts`: 6.
- `service_role|SERVICE_ROLE`: 0.
- `QuestionForm|{#key` in `+page.svelte`: 5.
- `expectNoAxeViolations` in the page test: 3.
- `^  test(.editor: ` in the spec: 6.

## E2E

Evidence: `.planning/workstreams/admin-content/phases/246-question-editor/evidence/246-11-e2e.md`.

| Run | Dir | HEAD | Result |
|---|---|---|---|
| Red | `tests/e2e-runs/246-11-red` | `588a1ad87` + the uncommitted test files | 56 total, 44 passed, **12 failed: exactly the twelve new tests**, all on the absent `ROUTE.AdminAppQuestion`; the 42 existing tests passed |
| First green attempt | `tests/e2e-runs/246-11-admin-questions` | `e5e230635` | 55/56. One failure: a stale conflict banner after Save question again landed (a real defect, fixed in `90bb2cab4`) |
| Green | `tests/e2e-runs/246-11-admin-questions-r2` | `f833ba59e` | **56/56**, wrapper exit 0, not void. `project-pins.mjs` exit 0, verdict OK |

**Project delta against 245-full:** `admin-questions` 42 → 54 (**+12**), 12 ADDED, 0 REMOVED. No other project is affected: no spec or fixture of another project changed, and nothing in the E2E tree enumerates `ROUTE` or the pageview map.

**Title pins (ADDED):**

- `editor: a missing translation is listed until every locale is filled, and the questions list agrees`
- `editor: moving choices changes only their order; their ids and values stay`
- `editor: a save over a newer version offers Reload question and Save question again, and Save again lands`
- `editor: a key a background job wrote after the page loaded survives a save`
- `editor: a question moved to another category is placed last in it`
- `editor: field errors are listed in the error summary, which takes focus, and keep what was typed`
- `axe accessibility scan — admin-question-editor-edit`, `admin-question-editor-conflict` and `admin-question-editor-errors`, each with its `(dark)` twin

## The OWNED derivation check

The plan asked me to confirm that every existing test that counts or orders owned rows derives from `OWNED`. Results:

- **Derived:** `list:` (section order, meta counts) and `filters:` (`OWNED_QUESTIONS` counts; `cat-editor` is an opinion category, so the `info` filter is unchanged).
- **Not derived:** four reorder tests compared `sectionIds().slice(-ownedIds.length)` (length taken from `OWNED`) with hand-written five-key lists such as `['cat-b', 'cat-a', 'cat-empty', 'cat-info', 'cat-scope']`. Adding a sixth category would have broken them.
- **Fix:** I left the lists alone and changed the one helper they share, `ownedIdsInOrder(keys)`. It now appends the owned categories the test does not name, in seeded order, so every expectation is derived from `OWNED` again.
- **Proof:** the 42 existing tests passed in the red run with `cat-editor` present.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A stale conflict banner after Save question again landed, and no focus on Save question after a save**
- **Found during:** Task 3, the first green run (the `editor:` conflict test asserts the banner is gone).
- **Issue:** SvelteKit's `enhance` default `update` calls `refreshAll()` before `applyAction()`. The form, keyed on `updated_at`, remounted on the saved version while `form` still held the older `changed` reply. `QuestionForm` initialises its conflict memory from that reply, whose `current.updated_at` differs from the newly loaded version, so the banner came back. The form's `onMount` focus on Save after `saved` never runs in this order either.
- **Fix:** In `+page.svelte`, a `changed` reply is passed on only while `data.question.updated_at` equals the version the page held when the reply arrived (a non-reactive memo inside the derivation). An effect focuses the form's submit button once a `saved` reply is shown. I added two page tests that replay the refresh-then-reply order. `QuestionForm` itself is unchanged.
- **Files:** `+page.svelte`, `page.svelte.test.ts`
- **Commit:** `90bb2cab4`

**2. [Rule 3 - Blocking] `ownedIdsInOrder` derives the full owned order**
- See "The OWNED derivation check" above. The plan said "adjust none by hand". The hand-written lists are unchanged; only the shared helper appends the rest from `OWNED`.
- **Commit:** `2e4bf61bd`

**3. [Plan wording] The red run failed on the missing constant, not on a 404**
- The plan expected "the page is a 404". Since the page objects and scans resolve `ROUTE.AdminAppQuestion` in the test body, each new test failed first with `TypeError … reading 'split'`, before any navigation. Each of the twelve still failed and nothing else did. Task 2 added the constant, and the green run proves the behaviour.

**4. [Plan wording] The page reads `data` and `form` from `$props()`, not `page.data` and `page.form`**
- The analog category page and its test mount through props. Both are reactive and neither is destructured from a context. `ctx.locale` is read at use.

**5. [Rule 2] A refusal by the admin gate is shown to the form**
- `adminFormAction` answers `{ type: 'error' }`, which is not a `QuestionFormActionResult`. The page maps it to `{ type: 'refused', reason: 'forbidden' }`, which shows `editor.refused.forbidden` with Back to questions. This is unit-tested.

**6. [Test data] `bumpQuestionVersion` writes into a `null` `info`**
- `q-edit` has no description, so the bump stores `{ da: ' (changed elsewhere)' }`. The test asserts that this Danish value is kept after Save question again.

## Known Stubs

None.

## Threat Flags

None. The `save` gate (T-246-43), `NO_PARAMS` (T-246-44), RLS reads that give 404 (T-246-45), the no-session load (T-246-46) and the fixture cleanup of every question in owned or marked categories (T-246-47) are all as planned.

## Self-Check: PASSED

- FOUND: apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.server.ts, +page.svelte, page.server.test.ts, page.svelte.test.ts
- FOUND: tests/e2e-runs/246-11-red, tests/e2e-runs/246-11-admin-questions-r2
- FOUND: commits 2e4bf61bd, b25d8b245, e5e230635, 90bb2cab4
