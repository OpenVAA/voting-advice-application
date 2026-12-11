# Phase 214: Ranking Answers in the Contestant App - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-214-215-DISCUSSION-POINTS.md` §0, §A and §C. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning.

<domain>
## Phase Boundary

A candidate answers, changes and clears opinion and info ranking questions in the Contestant App, with an open answer on opinion ones, and the answer is stored, shown again on return, and counted as answered only while valid. Requirements CAND-01, CAND-02. Depends on Phases 211, 212 and 213; belongs to wave C with Phase 215 and, on this host, runs before it (D-14).

**In scope (files this phase owns):** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte`, `questions/[questionId]/+page.svelte`, `profile/+page.svelte` and their `*.test.ts`; `apps/frontend/src/lib/contestant/**` (`utils/answerAutosave.svelte.ts`, `tasks/unanswered.test.ts`); `apps/frontend/src/lib/server/contestant/previewOpen.test.ts`; the contestant context's tests; `contestantApp.*` messages if any; `tests/tests/specs/contestant/contestant-journey.spec.ts` and the contestant walkers under `tests/tests/utils/`.

**Out of scope (owned elsewhere):** `OpinionQuestionInput`, `QuestionInput`, `Input` and `lib/components/ranking/**` (Phase 213, closed; not edited in wave C); the preview's rendering of rankings, `EntityDetails`/`EntityOpinions`/`EntityInfo`/`InfoAnswer` and the `components.*` messages (Phase 215); `packages/dev-seed/src/templates/e2e/base.ts` and every E2E spec of info or complete rankings (Phase 216); the voter app.

</domain>

<decisions>
## Implementation Decisions

### Factual baseline (0.1)
- **D-01:** The discussion document's §0 facts hold, in particular:
  - fact 2: the base dataset already has `test-e2e-base-qu-opin-base-9-ranking` (opinion, 4 choices, `min: 2, max: 3`, every candidate `['a','b']`), and `contestant-journey` step 18.7 already ranks, re-ranks, saves and reloads it; there is no info ranking and no complete ranking in the dataset;
  - fact 3: the baseline is `tests/e2e-runs/213-full-r2`, 1018/1018 at `703288f33` (STATE's `213-full` line is stale);
  - fact 4: no Contestant App surface deletes a stored answer today, although `userData.setAnswer(id, null)` (`entityUserDataState.svelte.ts:407`) and the writer's `null` → delete (`supabaseDataWriter.ts:689`) exist; the database refuses `[]` (`schema/011-validation-functions.sql:161`);
  - fact 5: the profile stages out-of-bounds rankings, which the database then refuses, failing the whole save;
  - fact 6: progress and the preview gate already judge a ranking with `question.isAnswered` (`lib/contestant/tasks/unanswered.ts:56-62`, `lib/server/contestant/previewOpen.ts:79-94`);
  - fact 7: `focusAnswer` finds only `input`s; fact 8: a save that deletes would resume at the same question; fact 9: the open-answer fields are type-agnostic.
- **D-02:** `OpinionQuestionInput`'s ranking branch reports every action, `[]` and out-of-bounds rankings included, with `valid` assigned synchronously before `onChange` (213 D-12); `QuestionInput`'s ranking kind reports every action and never sets `error` (`Input.svelte:629-633`). This phase reads those contracts and does not edit either component.

### Clearing (A1, A5)
- **D-03:** A cleared ranking (`[]`) deletes the stored answer. When the question has a stored answer, the draft holds `null` for it; when it has none, its draft entry is removed (`userData.resetAnswer`). A non-empty ranking outside the bounds is still not stored (IN-07's rule on the overview, the multiple-choice precedent). This applies to ranking questions only; an emptied multiple-choice selection keeps its current behaviour (deferred).
- **D-04:** On the questions overview, `handleValueChange` stages the deletion at once through the autosave: `createAnswerAutosave`'s `stage` accepts `null` (its type and `JSON` copy widened, `handles` comparing `null` correctly), the status line reports it as any other write, and `outOfRange` is cleared for the question.

### Question page (A2, A7)
- **D-05:** On the question page a clear is stored through Save: Save is enabled while the draft deletes a stored answer (`answerMissing` no longer blocks that case), its label is "Save and return" (`common.saveAndReturn`), Cancel and the leave guard treat it as any unsaved draft, and a stored deletion leads to the questions list (`ContestantAppQuestions`), never through `questionSaveTarget` to the question just cleared. With no stored answer, `[]` leaves Save disabled with `answerQuestionFirst` as now.
- **D-06:** `focusAnswer` falls back to the first enabled `button` inside `[data-testid="contestant-questions-answer"]` when the answer holds no enabled `input`, so a press of the disabled Save lands in the ranking input (first pool row or first row control). The sentence beside Save reuses `contestantApp.questions.selectionOutOfLimits` for an out-of-bounds ranking and `answerQuestionFirst` for none.

### Open answer (A3, CAND-02)
- **D-07:** Deleting a ranking removes the stored row with its open answer, and the page keeps the text as a held open answer — `heldOpenAnswer` on the question page, `heldInfo` on the overview — so the field still shows it, leaving asks first, and the next valid ranking stores it with the ranking. No stored answer ever holds an open answer without a value.
- **D-08:** CAND-02 needs no new mechanism: tests on both pages prove that an open answer on a ranking question is added, changed and removed, written before a ranking is held, stored with the first valid ranking, and autosaved as typed once a ranking is stored.

### Profile (A4)
- **D-09:** On the profile, `handleQuestionInputChange` drafts `[]` as D-03. A non-empty ranking outside the bounds is drafted too but joins `invalidField`, so Save is blocked with the existing `contestantApp.basicInfo.invalidField` sentence ("… holds an entry that cannot be saved. Correct it or empty the field to save."), a press of Save moves focus into that question's ranking input (its first enabled button; `RankingInput` renders no element with the question's id), and the leave guard asks. A ranking within the bounds is drafted as now. The required-info count already judges validity (fact 6).

### Progress and preview (A6)
- **D-10:** No production change. Unit tests, each seen red by negative control: `unanswered.test.ts` (ranking below `min`, `[]`, a valid partial, a complete ranking with no bounds, a stored ranking with a removed choice id), `previewOpen.test.ts` (a ranking opinion question keeps the preview closed until its ranking is valid), and the contestant context's `unansweredOpinionQuestions` / `unansweredRequiredInfoQuestions` for a ranking.

### Strings (A8)
- **D-11:** No new strings: `selectionOutOfLimits`, `answerQuestionFirst`, `common.saveAndReturn` and `invalidField` exist in all seven locales (`da, en, et, fi, fr, lb, sv`). Should a planner find a sentence that is wrong for a ranking, it adds a key in all seven locales with real translations.

### Browser proof (A9)
- **D-12:** No change to `packages/dev-seed/src/templates/e2e/base.ts`. One new step in `contestant-journey` after step 18.7, on base-9: on the questions overview remove both ranked rows, see the status line report the save and the progress line count one more unanswered question, reload and see it still unanswered, rank two choices again and see it answered. Red first (before D-03/D-04), then green. Info rankings, complete rankings (Start over), the profile, the question page's clear and the open answer are proven by the pages' jsdom component tests (`profile/page.svelte.test.ts`, `questions/page.svelte.test.ts`, `questions/[questionId]/page.svelte.test.ts`); their E2E coverage is Phase 216's (DEV-01, DEV-02). The journey already runs under its 240 s inline ceiling (`703288f33`); the planner checks the new step's cost against it.

### Plan split (A10)
- **D-13:** Two plans.
  - 214-01: opinion questions — D-03 to D-08 on the overview and the question page, `answerAutosave` taking `null`, component tests red first, targeted runs of `contestant-journey` and `perm-candidate-editing`.
  - 214-02: the profile (D-09), the progress and preview tests (D-10), the CAND-02 tests (D-08), the `contestant-journey` step (D-12), targeted runs of every project that drives the three pages (`contestant-journey`, `perm-candidate-editing`, `perm-answers-locked`, `perm-disable-allow-open`, `perm-hide-if-missing-answers`, `contestant-a11y-scan`), and the phase's closing full run judged against `213-full-r2` with the summed deltas (expected: `contestant-journey` +0 tests, the step being inside an existing test).

### Wave C (C1)
- **D-14:** Phase 214 runs before Phase 215 on this host, as wave B ran serially; 215's closing run is judged against 214's. `tests/tests/utils/testIds.ts` is the only file both may touch, append-only under separate namespaces; 214 adds ids, if any, under the contestant namespace only.

### Claude's Discretion
- How the "draft deletes a stored answer" state is derived on the question page (a `$derived` over the draft and `savedEntityData`), test names, and whether D-04's `null` support is a widened `stage` or a separate `stageDeletion`.

</decisions>

<specifics>
## Specific Ideas

- IN-07 (`213-REVIEW-FIX.md:126-136`) is the starting point of D-03/D-04: its `outOfRange` rule stays for non-empty rankings; `[]` becomes a deletion.
- Fact 8's trap: `questionSaveTarget` resumes at the first unanswered question, which after a deletion is the cleared one; D-05 routes a deletion to the list instead.
- The profile's focus target for D-09 cannot be `document.getElementById(question.id)`; scope the lookup to the question's `contestant-profile-info-item`.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/workstreams/preference-order/v2.19-214-215-DISCUSSION-POINTS.md` — §0, §A, §C
- `.planning/workstreams/preference-order/REQUIREMENTS.md` — CAND-01, CAND-02
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 214, § Standing rules (read the dataset rule through fact 2)
- `.planning/workstreams/preference-order/phases/213-shared-ranking-input/213-CONTEXT.md` — D-04 (props, `onChange` on every action), D-06 (Remove vs Start over), D-12/D-13 (opinion branch, display mode)
- `.planning/workstreams/preference-order/phases/213-shared-ranking-input/213-REVIEW-FIX.md` — IN-07, § Added E2E coverage, § E2E runs
- `.planning/workstreams/preference-order/phases/212-ranking-questions-in-the-database-and-bulk-import/212-CONTEXT.md` — `[]` refused, bounds in `custom_data`
- `.claude/skills/components/` — runes-era API, context reactivity, axe gate
- `CLAUDE.md` — E2E hard rule and targeted-runs ruling, comment hygiene, Context Destructuring Rule, WCAG 2.1 AA, seven locales

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `userData.setAnswer(id, null)` / `resetAnswer(id)` (`lib/contexts/contestant/entityUserDataState.svelte.ts:407-421`); the writer's delete on `null` (`lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:689-691`)
- `createAnswerAutosave` (`lib/contestant/utils/answerAutosave.svelte.ts`) — `stage`, `handles`, `keptIds`
- `question.isAnswered({ value })`, `question.effectiveMin/effectiveMax` (Phase 211)
- `unansweredQuestionsOf` (`lib/contestant/tasks/unanswered.ts`), `isPreviewOpen` (`lib/server/contestant/previewOpen.ts`)

### Established Patterns
- Overview: autosave per question, `outOfRange` and `heldInfo` held unstored, `PreventNavigation` while either is non-empty (`questions/+page.svelte:104-163`)
- Question page: one draft, Save/Cancel, `heldOpenAnswer`, `answerValid` bound from `OpinionQuestionInput`, `saveBlockedReason` sentence describing Save (`questions/[questionId]/+page.svelte:150-215,272-311`)
- Profile: Save of every edit, `invalidField` blocking Save with a sentence and a focus target (`profile/+page.svelte:235-260,348-351,436-455`)
- Contexts: `contestantCtx.X` for reactive accessors; `dataRoot` read at point of use

### Integration Points
- `handleValueChange` (overview, question page), `setAnswer` (question page), `handleQuestionInputChange` and `invalidField` (profile), `focusAnswer`, `answerMissing`, `canSubmit`, `handleSubmit`'s target (question page)
- E2E: `contestant-journey` step 18.7 and its walkers (`tests/tests/utils/ranking.ts`, the contestant `answerCurrentQuestion`)

</code_context>

<deferred>
## Deferred Ideas

- Clearing an emptied multiple-choice selection in the Contestant App (same gap as rankings had) → unowned, outside the milestone
- Info and complete-ranking questions in the base dataset, and E2E specs for the profile, Start over and the preview's rankings → Phase 216 (DEV-01, DEV-02)
- The preview's rendering of rankings → Phase 215
- Route-level axe and VoiceOver → Phase 216 (INPUT-05)

</deferred>

---

*Phase: 214-ranking-answers-in-the-contestant-app*
*Context gathered: 2026-12-10*
