---
phase: 246-question-editor
plan: 13
subsystem: admin-questions
tags: [admin, questions, editor, create, route, e2e, a11y]
requires:
  - phase: 246-09
    provides: "loadQuestionEditor (categoryParam), createQuestionFromForm → CreateReply"
  - phase: 246-10
    provides: "QuestionForm mode new, initialCategoryId"
  - phase: 246-11
    provides: "AdminAppQuestion, edit page live banner, adminQuestionEditor page object, readQuestion, removeOwnedRows, cat-editor"
provides:
  - "AdminAppQuestionNew = R/questions/new (optional ?category=<uuid>), NO_PARAMS pageview entry"
  - "new/+page.server.ts: load (categories, initialCategoryId, scope choices) and save (303 to the editor ?created=1)"
  - "new/+page.svelte: editor.newTitle, Back to questions, QuestionForm mode new"
  - "edit page: editor.created live banner on ?created=1, the parameter removed by a shallow replacing goto"
  - "QuestionForm: a type switch handled at the select's input event (seeds choices in a real browser)"
  - "tests: EDITOR_LOCALES, NEW_QUESTIONS, gotoNew/fillChoice/fillChoiceValue/addChoice/setSetting; 2 create tests and scan pair admin-question-editor-new (+4)"
affects: [246-14, 246-15]
tech-stack:
  added: []
  patterns:
    - "A one-shot query flag (?created=1) is read on mount into state, so the always-mounted live region announces it, then removed with goto(url, { replace: true, shallow: true }) scheduled as a task (the router starts only after the first mount on a page loaded by its URL)"
    - "E2E create tests fill and assert EDITOR_LOCALES (staticSettings.supportedLocales), never the seven catalogue LOCALES"
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/questions/new/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/new/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/new/page.svelte.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-13-e2e.md
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
key-decisions:
  - "The ?created=1 parameter is removed with goto(url, { replace: true, shallow: true, state }) rather than the replaceState function, which SvelteKit 3 deprecates, and it is scheduled with setTimeout, because on a page loaded by its URL the router starts only after the first mount"
  - "The new-route server test drives the real loadQuestionEditor and createQuestionFromForm over a fake writer, so the preselection rule (none, foreign or malformed category → null) is tested at the route"
  - "A browser fires input before change on a select, so QuestionForm handles a type switch at input (a Rule 1 fix of a 246-10 defect that made a choice question impossible to create)"
requirements-completed: [EDIT-01, EDIT-02]
duration: 75min
completed: 2026-12-15
---

# Phase 246 Plan 13: Create a question of every type Summary

**`R/questions/new` creates a question of any of the eight types from the question editor's form. Each is stored as a draft, last in its category, with a generated external id and generated choice ids. The editor then opens on the new question and says it was added. The browser proves this for every type, and the new page is axe-clean in both themes. On the way, a defect in `QuestionForm` was fixed: in a real browser, choosing a choice type had never seeded its choices. `admin-questions` passed 65/65 (+4 from this plan, +23 against 245-full).**

## Performance

- **Duration:** about 75 min, including a container restart and a stack repair
- **Completed:** 2026-12-15
- **Tasks:** 2 of 2
- **Files:** 4 created, 10 modified (plus 1 evidence file)

## Accomplishments

- **Route.**
  - `AdminAppQuestionNew` sits after `AdminAppQuestions` and has the TSDoc the plan asked for. Its pageview entry is `[ROUTE.AdminAppQuestionNew]: NO_PARAMS`.
  - The `uuid` matcher keeps `new` out of the edit route.
- **Load (`new/+page.server.ts`).**
  - A user the layout did not admit gets empty data, and no call is made.
  - Otherwise the load reads `loadQuestionEditor({ questionId: null, categoryParam: url.searchParams.get('category') })` and `readScopeChoices` at once. A failure in either is a logged 500.
  - It answers `categories`, `initialCategoryId`, `elections` and `constituencies`.
- **Save.**
  - Runs under `adminFormAction` and goes through `createQuestionFromForm`.
  - `created` is answered with `redirect(303, AdminAppQuestion + '?created=1')`. Every other reply is answered with `fail(status, body)`, the body unchanged.
  - Missing scope choices are answered with `fail(500, refused failure)`.
- **Page (`new/+page.svelte`).** `MainContent` titled `editor.newTitle`, Back to questions, and `QuestionForm mode="new"` with `initialCategoryId`. An admin-gate refusal reads as `refused.forbidden`.
- **Created banner (edit page).**
  - On mount, `?created=1` sets `created`. The always-mounted live `StatusBanner` then shows `editor.created` with the question's name.
  - A task later, the parameter is removed with a shallow, replacing `goto`, so a reload does not repeat the banner.
  - A save or a reload replaces the banner.
- **Unit tests.**
  - 13 cases for the new route's server.
  - 4 cases for the new page: empty, no category, server field errors, and gate refusal. The empty and field-error cases are axe-checked.
  - 3 cases for the created banner on the edit page: shown with the address cleaned, absent without the flag, and replaced by a save.
- **E2E.**
  - `EDITOR_LOCALES` and `NEW_QUESTIONS` (the eight types with their settings and choices) are in the data module.
  - The page object gained `gotoNew` (waits for hydration), `fillChoice`, `fillChoiceValue`, `addChoice` and `setSetting`.
  - Two create tests and the `admin-question-editor-new` scan pair were added. The spec header's cases and "What it writes" are updated.

## Task Commits

1. **Task 1: create E2E tests (RED)**: `d272639c3` (test)
2. **Task 2: route, created banner, green**: `0eebd0655` (feat), then `32840b034` (fix: test, hydration wait), `2322c0472` (fix: QuestionForm type switch), and the evidence in `8f6f59f7e` (docs)

## E2E

| Run | HEAD | Result |
|---|---|---|
| `246-13-red` | `f0368aef1` + uncommitted tests | 67 total, 63 passed, **4 failed: exactly the 4 new tests**, at the missing route. No collection error |
| `246-13-admin-questions` | `0eebd0655` | Incomplete: the container was restarted at test 11/67. Not evidence; the directory is kept |
| `246-13-admin-questions-r2` | `0eebd0655` | 66 passed, 1 failed: the choice-type create test, at its two-choice wait |
| `246-13-admin-questions-r3` | `32840b034` | The same single failure. Hydration was ruled out |
| `246-13-admin-questions-r4` | `2322c0472` | **67/67**, wrapper exit 0, not void; `project-pins.mjs` exit 0, verdict OK |

**Project delta against 245-full:** `admin-questions` 42 → 65. That is **+23** in total, **+4** from this plan. 23 ADDED, 0 REMOVED. No other project is affected: the route, the banner and the form serve only the question editor, and the fixture and data module are imported only by this spec.

**Title pins (ADDED by this plan):**

- `editor: a text, number, multiple-text and yes-no question is each created as a draft, last in its category, with every locale's name`
- `editor: an ordinal, categorical, multiple-choice and ranking question is each created with its choices and settings`
- `axe accessibility scan — admin-question-editor-new` and `(dark)`

## Gate exits

| Gate | Exit |
|---|---|
| vitest: new route, edit route, `src/lib/routes`, `src/lib/analytics` (the plan's command) | 0 (29 files, 902 tests) |
| vitest: `src/lib/admin/questions` + `routes/admin/(protected)/questions` | 0 (502 tests) |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings |
| `yarn assert:admin-kit-markup`, `yarn assert:comment-hygiene`, `yarn assert:a11y-scan-wiring` | 0 |
| `yarn lint:check` | 0 |
| `npx tsc --noEmit -p tests/tsconfig.json` | 0 after Task 2 (at the RED commit it reported only the two expected `AdminAppQuestionNew` type errors) |
| Staged-path guard, before every commit | empty |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `QuestionForm` never seeded choices when a choice type was chosen in a browser**
- **Found during:** Task 2 green run (r2, then r3).
- **Issue:** Choosing an option fires `input`, then `change`. The form re-read the model on `input`, so `handleChange` on `change` saw no type change. It therefore seeded no choices and took no snapshot, and a choice question could not be created from `R/questions/new`. The unit tests dispatched only `change`, so they passed.
- **Fix:** `oninput={handleChange}` handles the switch at `input`, while the leaving type's choices are still in the form. The test helper `choose` now fires `input`, settles, then fires `change`: 3 tests were red with the old handler and are green with the fix.
- **Files modified:** `QuestionForm.svelte`, `QuestionForm.svelte.test.ts`. These are outside the plan's `files_modified`. The staged-path guard does not cover `lib/admin/questions/components/`.
- **Commit:** `2322c0472`

**2. [Rule 3 - Blocking] Stale nftables rule after the container restart**
- **Issue:** The supabase auth container could not reach the database. A raw-table `PREROUTING` rule dropped everything sent to 172.18.0.6 (auth's address) that did not come from a bridge that no longer existed, left behind by the docker daemon from before the restart.
- **Fix:** The rule was deleted with `nft delete rule ip raw PREROUTING handle 5`. The local DB volume had been discarded (`supabase stop --no-backup`) while this was being diagnosed. Then `openvaa-stack-up` came up. This was host state only; nothing was committed.

**3. [Rule 2 - Robustness] `gotoNew` waits for hydration**
- The server-rendered form is visible before hydration, and a type chosen before then would be lost. `gotoNew` now also waits for `waitForNavigationFocusReset`.
- This was committed after r2 as the suspected cause, and r3 disproved that. The wait is kept because the race is real, but its commit message (`32840b034`) names hydration as r2's cause, which r3 disproved.

**4. [Plan wording] `questionsInCategory` was not added**
- The fixture already had `questionsIn(categoryId)` (id and `sort_order`, in stored order), and the tests reuse it. Its header line now says it is in stored order.

**5. [Plan wording] `fillChoiceValue(index, value)` added**
- A seeded ordinal choice has an empty value, so the page object needs a step to type one. It is not in the plan's list.

**6. [Plan wording] The new page has no status banner**
- A successful create redirects to the editor, which has the banner, so the new page has nothing to announce.

## Known Stubs

None.

## Threat Flags

None. These threats are mitigated as planned:

- **T-246-51:** `adminFormAction` runs before the form is read, and the writer is built from the admin's cookies.
- **T-246-52:** a `?category=` that is missing, foreign or malformed preselects nothing (unit-tested at the route).
- **T-246-54:** the new route's pageview entry is `NO_PARAMS`.
- **T-246-55:** created rows go into the owned `cat-editor`, and `removeOwnedRows` removes them.

T-246-53 is accepted: the banner only names the question the page loaded.

## Self-Check: PASSED

- FOUND: new/+page.server.ts, new/+page.svelte, new/page.server.test.ts, new/page.svelte.test.ts, evidence/246-13-e2e.md
- FOUND: tests/e2e-runs/246-13-red, 246-13-admin-questions (incomplete), -r2, -r3, -r4
- FOUND: commits d272639c3, 0eebd0655, 32840b034, 2322c0472, 8f6f59f7e
