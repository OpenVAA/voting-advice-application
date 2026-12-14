# Phase 214: Ranking Answers in the Contestant App - Research

**Researched:** 2026-12-10
**Domain:** Contestant App answer saving (SvelteKit 2 / Svelte 5 runes), the contestant answer store, Playwright E2E
**Confidence:** HIGH (every claim below was read in the tree at `7e326ce6d`, last code commit `703288f33`)
**Mode:** autonomous (operator away). The orchestrating session had no subagent tool, so the research, planning and plan-check roles of `/gsd-plan-phase` were carried out in one session, in that order, each from the workflow's own prompt.

## User Constraints (from CONTEXT.md)

### Locked Decisions

All of `214-CONTEXT.md` D-01 … D-14 are locked (each is the ★ option of `v2.19-214-215-DISCUSSION-POINTS.md` §0, §A, §C). In short:

- **D-01/D-02** — the factual baseline (fact 2: `test-e2e-base-qu-opin-base-9-ranking` exists, opinion, 4 choices, `min: 2, max: 3`, every candidate `['a','b']`; fact 3: baseline `213-full-r2`, 1018/1018 at `703288f33`); `OpinionQuestionInput` and `QuestionInput` are read, never edited.
- **D-03/D-04** — `[]` deletes a stored ranking (draft `null`), or drops the draft when nothing is stored (`resetAnswer`); out-of-bounds non-empty rankings are still not stored; ranking only. The overview stages the deletion through the autosave, whose `stage` takes `null`.
- **D-05/D-06** — the question page stores a clear through Save ("Save and return"), then goes to `ContestantAppQuestions`; `focusAnswer` falls back to the first enabled `button`.
- **D-07/D-08** — the open answer of a deleted ranking is held (`heldOpenAnswer` / `heldInfo`); CAND-02 is proven by tests.
- **D-09** — profile: `[]` as D-03; a non-empty out-of-bounds ranking is drafted and joins `invalidField`, whose focus target is the first enabled button of that question's item.
- **D-10** — progress and preview: tests only, each seen red by negative control.
- **D-11** — no new strings.
- **D-12** — one new `contestant-journey` step after 18.7; no `base.ts` change.
- **D-13** — two plans (214-01 opinion pages; 214-02 profile, tests, E2E step, full run).
- **D-14** — 214 runs before 215; `testIds.ts` append-only under `contestant`.

### Claude's Discretion

How the "draft deletes a stored answer" state is derived on the question page; test names; widened `stage` or a separate `stageDeletion`.

### Deferred Ideas (OUT OF SCOPE)

Emptied multiple-choice selections; info/complete rankings in the base dataset and their E2E specs (Phase 216); the preview's ranking display (Phase 215); route-level axe and VoiceOver (Phase 216).

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CAND-01 | A candidate can answer, change and clear a ranking question (opinion or info) in the Contestant App, and the answer is saved and shown again on return | Answer/change already work (213 step 18.7). Clear needs D-03..D-06, D-09 **and the store fix of Finding 1**. Return/reload proof: the new journey step (D-12). Progress/preview: Finding 4. |
| CAND-02 | A ranking opinion question takes an open answer like other opinion questions | Works by construction (fact 9); the one new path is the held open answer after a deletion (D-07), Findings 2 and 3. |

## Summary

The phase is small in code and large in tests: four page functions change, the autosave's `stage` widens to `null`, and the rest is component tests plus one E2E step. Research confirmed every fact of the discussion document but found **one defect that the CONTEXT did not name and without which CAND-01's clear cannot be seen as unanswered**:

**Finding 1 (blocking for CAND-01, not in CONTEXT): a stored deletion leaves the deleted answer in the store's saved data.** `upsert_answers` strips `null` values (`apps/supabase/supabase/schema/503-entity-rpcs.sql`, `WHERE v IS NOT NULL AND v != 'null'::jsonb`) and replies with the whole answers blob, which no longer holds the key. The store then runs `#mergeEntityAnswers(updatedAnswers)` = `{ ...saved.entity.answers, ...updatedAnswers }` (`lib/contexts/contestant/entityUserDataState.svelte.ts`, `#mergeEntityAnswers`), which keeps the old answer, and `#recordWritten` records only keys present in the reply, so nothing remembers the deletion. After `#removeSentUnchanged` drops the `null` draft, `userData.current` and `savedEntityData` both show the deleted ranking again until a reload, and `unansweredOpinionQuestions` (read from `savedEntityData.answers`) never counts the question unanswered. D-12's journey step ("see the progress line count one more unanswered question" before the reload) would stay red. The fix is local to the store: in both `#saveAnswersOf` and `#save`, a question sent as `null` and absent from the reply is removed from the merged saved answers, and the deletion is recorded so that `init` with an older read (`#writtenVersion` newer than the read) cannot bring the answer back. `entityUserDataState.svelte.ts` is not in CONTEXT's owned-file list, but it is not owned by anyone in wave C (Phase 215 edits the voter context only), and the change is required for D-03 to be observable; 214-01 owns it, with tests in `entityUserDataState.svelte.test.ts`.

**Primary recommendation:** plan 214-01 starts with the store fix and the autosave's `null`, both unit-tested red first, then the overview and the question page; 214-02 carries the profile, the test-only items and the E2E step, and closes with the full run.

## Project Constraints (from CLAUDE.md)

- E2E hard rule and the 2026-11-09 targeted-runs ruling: per plan, one-project runs (each new or rewritten test red, then green) plus one targeted green run after the last code commit; the phase's final plan makes the full run, judged against the last full run with the summed deltas. Void = exit 8 with `VOID-host-suspend.txt` only.
- This host: `E2E_SLOW_HOST=1`, 3 workers; `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run; full run ≈ 42 min.
- Comment hygiene (no history, no planning references beyond `see phase N`), the Context Destructuring Rule (`contestantCtx.X` for reactive accessors), WCAG 2.1 AA, seven locales for any string.
- `.agents/code-review-checklist.md` applies to every change.

## Architectural Responsibility Map

| Concern | Owner | File |
|---------|-------|------|
| Draft and store of answers; delete on `null` | answer store | `lib/contexts/contestant/entityUserDataState.svelte.ts` (`setAnswer`, `resetAnswer`, `#saveAnswersOf`, `#save`, `#mergeEntityAnswers`, `#recordWritten`, `init`) |
| Writing `null` → key removed | Supabase writer + RPC | `supabaseDataWriter.ts` `_setAnswers` (`answer === null` → `null`), `503-entity-rpcs.sql` `upsert_answers` — unchanged |
| Per-question autosave | `createAnswerAutosave` | `lib/contestant/utils/answerAutosave.svelte.ts` |
| Overview (autosave per question) | page | `questions/+page.svelte` `handleValueChange`, `handleInfoChange`, `heldInfo`, `outOfRange` |
| Question page (one draft, Save) | page | `questions/[questionId]/+page.svelte` `setAnswer`, `answerMissing`, `canSubmit`, `saveBlockedReason`, `focusAnswer`, `submitLabel`, `handleSubmit`, open-answer `Input` |
| Profile (one Save) | page | `profile/+page.svelte` `handleQuestionInputChange`, `invalidField`, `infoQuestionItem` snippet |
| Unanswered count | pure | `lib/contestant/tasks/unanswered.ts` (`question.isAnswered`) — unchanged |
| Preview gate | server | `lib/server/contestant/previewOpen.ts` — unchanged |

## Findings

### Finding 1 — stored deletion is undone by the merge (see Summary)

Evidence chain: `supabaseDataWriter.ts` `_setAnswers` sends `null` for a `null` answer; the RPC filters `null` out of the merged blob; the reply is "the whole answers blob it just wrote" (writer comment); `#mergeEntityAnswers` spreads it over the old saved answers; `#recordWritten` loops `if (questionId in updatedAnswers)`. Tests to write (red at HEAD): after `setAnswer(q, null)` and a successful `saveAnswers([q])` (and the same through `save()`), `savedEntityData.answers[q]` has no value, `current.entity.answers[q]` has no value, `unsavedQuestionIds` is empty; and an `init` with an older read of the same entity after that write does not restore the answer. A non-null answer's merge is unchanged (existing tests).

### Finding 2 — the overview already holds what D-07 needs

`handleInfoChange` holds the text whenever `isEmptyValue(current?.value)`; after a staged `null`, `current.entity.answers[q]` is `null` (the store's `#current` JSON round-trip keeps `null`), so typing after a deletion is held, and the next valid ranking stores it through the existing `heldInfo` branch of `handleValueChange`. What is missing: on the deletion itself, the stored `info` must be moved into `heldInfo[q]` (the field reads `answer?.info ?? heldInfo[q]`, and `answer` becomes `null`), and `outOfRange` cleared. `PreventNavigation` then asks before leaving because `heldInfo` is non-empty, which is D-07's "leaving asks first".

"Has a stored answer" on the overview should be judged as **the saved data holds a non-empty value, or the autosave has staged a write of the question** (`autosave.lastStaged(q) !== undefined`). Otherwise a clear made while the first write of a fresh ranking is still in flight would only drop the draft, and the in-flight write would store the ranking the user just cleared. Staging `null` for a key the database does not hold is harmless (the RPC strips it).

### Finding 3 — the question page needs five coordinated changes

1. `setAnswer({ value: [] })` for a ranking question today drafts `{ value: [] }` (it passes `if (value == null) return`). New: when the saved data holds a value for the question, `userData.setAnswer(q, null)` and `heldOpenAnswer = { questionId: q, info }` with the open answer the page showed (draft or stored); otherwise `userData.resetAnswer(q)` and the held text as today.
2. A derived **`deletesStoredAnswer`**: the draft holds `null` for the question (`q in` the draft, i.e. `userData.unsavedQuestionIds.includes(q)` and `userData.current?.entity.answers?.[q] === null`) while the saved data holds a non-empty value. `canSubmit = status !== 'loading' && (deletesStoredAnswer || (!answerMissing && answerValid))`; `saveBlockedReason` is `undefined` while it holds. `answerValid` stays `false` after `[]` (213 D-12), so the override is required.
3. `submitLabel`: `t('common.saveAndReturn')` while `deletesStoredAnswer`, before the `prospectiveTarget.continues` branch.
4. `handleSubmit`: read `deletesStoredAnswer` before the save (as `wasUnanswered` is); after a stored deletion `goto(getRoute.current('ContestantAppQuestions'))`, never `questionSaveTarget` (fact 8).
5. The open-answer `Input` reads `value={answer?.info}`; after a deletion `answer` is `null`, so it must read `answer?.info ?? heldInfo ?? undefined` to keep showing the held text (D-07). `focusAnswer` gains the fallback `[data-testid="contestant-questions-answer"] button:not([disabled])` when no enabled `input` exists (D-06); with `selectionOutOfLimits` and `answerQuestionFirst` unchanged.

Cancel (`resetUnsaved({ keep: autosave.keptIds })`) drops the `null` draft and `heldOpenAnswer`, restoring the stored ranking; `PreventNavigation` is active because `hasUnsavedDraft` counts the `null` draft. Both need no change but need a test each.

### Finding 4 — progress and preview are right; tests are missing

`unansweredQuestionsOf` asks `question.isAnswered(answerOfStored(answer))`. `answerOfStored` passes a ranking (`Array<string>`) unchanged (not localized strings). `PreferenceOrderQuestion.isAnswered` drops removed choice ids, then checks bounds (Phase 211). `previewOpen` builds a `DataRoot` from the provider's question data (with `min`/`max` lifted, 212-02). Each new test's negative control: replace `!question.isAnswered(...)` in `unansweredQuestionsOf` with a non-empty check (`isEmptyValue`) and see the ranking cases fail, then revert.

### Finding 5 — profile

`handleQuestionInputChange` drafts `{ value }` for every kind. The ranking kind of `Input` never sets `error` (`Input.svelte`, `ranking` branch), so `infoErrors[q]` never holds for a ranking. Recommended: `invalidField` also finds the first editable info question that is a `PreferenceOrderQuestion` whose **drafted** value (only questions in `userData.unsavedQuestionIds`) is a non-empty array that `question.isAnswered({ value })` refuses; a stored answer made invalid by a later bounds change is not drafted and does not block Save. Its `control` cannot be `document.getElementById(question.id)` (`RankingInput` renders no element with that id); give the snippet's `contestant-profile-info-item` div a `data-question-id={question.id}` and look up `[data-question-id="…"] button:not([disabled])` within `editableFields`. `[]` → `setAnswer(q, null)` when the saved data holds a value, else `resetAnswer(q)`. `#save` sends `null` → deletion; Finding 1's fix covers its merge. Required-info count already judges validity (`shownUnansweredRequiredInfoCount` over `current`, where `null` is unanswered).

### Finding 6 — the E2E budget and project closure

- `contestant-journey --list` = 7 tests in 5 files (its dependency chain); the step is inside the existing journey test, so its delta is **+0**. The journey runs under `JOURNEY_TEST_MAX = 240_000` and measured 85 s alone; the step adds two removes, one autosave, one reload and two pool presses (≈ 5–8 s on this host), well inside the ceiling.
- `perm-candidate-editing --list` = **820 tests**: its closure is the whole perm chain plus `contestant-journey`, `contestant-a11y-scan`, `contestant-entry-*`, `contestant-entity-selection`, `admin-contestants`, `admin-nomination-review`, `perm-organization-editing`, `perm-unnominated-entities`, `perm-answers-locked`, `perm-disable-allow-open`, `perm-hide-if-missing-answers`, `perm-hide-hero`, `perm-question-video`, `perm-hide-*-tags`. One `--project perm-candidate-editing` run therefore covers every project that drives the three pages or the store, which is what the targeted-run ruling requires of a store change. Expected wall time on this host ≈ 35 min.
- The new step uses existing fixtures: `contestantQuestionsOverviewPage.getQuestionCard`, `expectAutosaveStatus(label, 'saved')`, `expectProgress({ answered, total })` (reads the header `progressbar`), `goToPage()`, and `tests/tests/utils/ranking.ts` (`rankingPoolButtons`, `rankedLabels`). A ranked row's Remove is named `Remove <label> from the ranking…` (`components.ranking.removeOption`). No new test id is needed.
- Re-ranking A then B restores `['a','b']`, the order 18.7 saved, so steps 19–21 are unaffected.

### Finding 7 — tests that change meaning

`questions/page.svelte.test.ts` › "does not store a ranking its bounds do not accept, an emptied one included, and stores it once they do" asserts `[]` writes nothing. Under D-03 that case changes: with no stored answer `[]` still writes nothing (and drops any draft), with a stored answer it stages `null`. Rewrite it (red first against HEAD's page is automatic: the new expectations fail before the page change).

## Standard Stack

No new dependency. vitest + jsdom component tests (`mount`/`flushSync`, the shared `fakeContestantContext`); Playwright via `tests/scripts/e2e-run.sh`; `@openvaa/data`'s `PreferenceOrderQuestion`, `isPreferenceOrderQuestion`, `isEmptyValue`.

## Common Pitfalls

1. **Proving the page with the fake store only.** The page tests' fake `userData.setAnswer` writes the box; they never see Finding 1. The store tests and the E2E step are the only proof the deletion shows as unanswered.
2. **`answerValid` after `[]`.** It is `false`; without the `deletesStoredAnswer` override Save stays disabled on a clear.
3. **`questionSaveTarget` after a deletion** returns the question just cleared (fact 8).
4. **The field after deletion** shows nothing unless it reads the held text.
5. **Focus target on the profile** — no element has the question's id inside a ranking.
6. **Overview clear during an in-flight first write** — judge "stored" by saved data or `autosave.lastStaged`.
7. **Comment hygiene** — the page docstrings describe current behaviour; update the overview's and question page's `@component` text for the clear, without history.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest + jsdom (frontend), Playwright (E2E) |
| Config | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run | `cd apps/frontend && npx vitest run src/lib/contexts/contestant src/lib/contestant src/lib/server/contestant "src/routes/contestant"` |
| Full suite | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |

### Phase Requirements → Test Map

| Req | Behaviour | Type | Command / file | Exists? |
|-----|-----------|------|----------------|---------|
| CAND-01 | stored deletion leaves no saved answer; older re-read does not restore | unit | `entityUserDataState.svelte.test.ts` | new cases |
| CAND-01 | autosave stages and reports `null` | unit | `answerAutosave.svelte.test.ts` | new cases |
| CAND-01 | overview: `[]` stages `null` with stored, drops draft without; out-of-bounds held | component | `questions/page.svelte.test.ts` | rewrite + new |
| CAND-01 | question page: clear via Save, label, target, Cancel, guard, focus fallback | component | `questions/[questionId]/page.svelte.test.ts` | new |
| CAND-01 | profile: `[]` deletion, out-of-bounds blocks Save with `invalidField`, focus, guard | component | `profile/page.svelte.test.ts` | new |
| CAND-01 | progress/preview judge validity | unit | `unanswered.test.ts`, `previewOpen.test.ts`, `contestantContext.svelte.test.ts` | new cases |
| CAND-01 | clear on overview → unanswered, survives reload, re-rank → answered | E2E | `contestant-journey` step 18.8 | new step |
| CAND-02 | open answer added/changed/removed, held before a ranking, stored with first valid ranking, autosaved once stored, held across a deletion | component | both question pages' tests | new |

### Sampling Rate

- After every task commit: the quick run scoped to the touched directory.
- Per plan: `yarn build` (frontend filter) + typecheck; 214-01 one-project `contestant-journey` and one `perm-candidate-editing` targeted run; 214-02 the D-12 step red then green on `contestant-journey`, one `perm-candidate-editing` targeted run, the full suite gates, then the full E2E run.
- Phase gate: full E2E total = 1018 (`213-full-r2`) + 0.

### Wave 0 Gaps

None: every test file named above exists; cases are added to them.

## Assumptions Log

| # | Claim | Risk if wrong |
|---|-------|---------------|
| A1 | The step's cost (≈ 5–8 s) keeps the journey under 240 s on 3 workers | Low — measured 160–190 s worst case beside the perm chain; executor records the journey's duration in the targeted run and raises a concern if within 20 s of the ceiling |
| A2 | `#current` keeps `null` through its JSON round-trip | Verified by reading: `JSON.stringify({ q: null })` keeps the key |

## Sources

All primary, read in the tree: the files named in the responsibility map, `213-REVIEW-FIX.md` (IN-07), `v2.19-214-215-DISCUSSION-POINTS.md`, `tests/playwright.config.ts`, `tests/e2e-runs/213-full-r2/summary.json` (`total 1018, skipped 0`), `npx playwright test --list` totals at HEAD.

## Planning Record (autonomous run, 2026-12-10)

Choices `/gsd-plan-phase 214` would have asked for, each taken as the recommended or default option:

- **Research before planning:** "Research first (Recommended)".
- **UI design contract:** skipped (`--skip-ui` equivalent), as Phase 213 did; spike 044's design and the existing `RankingInput` stand in for it, and this phase adds no new visual element.
- **Pattern mapper:** not run as a separate step; the analog files and anchors are in § Findings and in each plan's `<interfaces>`.
- **Existing plans:** none, so no replan menu.
- **Plan check:** iteration 1 found one wrong acceptance count (`ContestantAppQuestions'` is 2 at HEAD, not 1), D-06's `selectionOutOfLimits` sentence for an out-of-bounds ranking untested on the question page, and D-01, D-02, D-11 and D-14 cited by no plan; all fixed. Iteration 2: no blocker; two warnings accepted — each plan has 4 tasks (the fourth is its gates and E2E runs), and D-12's red run is made against a recorded mutation of the overview's deletion branch, because D-13 puts the journey step in 214-02 after 214-01 has landed D-03/D-04.
- **Targeted runs:** one `--project perm-candidate-editing` run per plan; its dependency closure (820 tests) holds every project D-13 names and every other project that drives the three pages or the answer store (Finding 6).
- **Scope addition:** the answer store's merge fix (Finding 1) is in 214-01, outside CONTEXT's owned-file list; no wave-C phase owns that file.
