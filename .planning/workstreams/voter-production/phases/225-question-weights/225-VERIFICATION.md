---
phase: 225-question-weights
verified: 2026-12-20T17:30:00Z
status: human_needed
score: 5/5 roadmap success criteria verified (7/7 requirements satisfied)
overrides_applied: 0
deferred:
  - truth: "The L23 keyboard/radiogroup E2E and the weights browser proof join the canonical suite; one full green E2E run"
    addressed_in: "Phase 229"
    evidence: "ROADMAP Phase 229: 'One full green E2E run, the accessibility sign-off of the changed voter flows'; standing operator rule 2026-12-18 (no full suite and no new canonical tests before milestone close)"
  - truth: "Privacy review of answer_setWeight / answer_resetWeight (sensitivity classification)"
    addressed_in: "Phase 228"
    evidence: "ROADMAP Phase 228: 'Privacy-reviewed weight and live-results events'"
human_verification:
  - test: "Screen-reader pass of both radiogroups (answer choices and Importance) with VoiceOver/Safari and NVDA/Firefox, half-normal-double enabled on a test project"
    expected: "Answer group announced as a radio group named by the question; Importance group named 'Importance'; each weight option announces its label (e.g. '2×') and its description 'Weight 2: ...'; arrow selection is announced and does not move to the next question"
    why_human: "Screen-reader output is not asserted headless (225-VALIDATION manual-only row; Phase 229 accessibility sign-off)"
  - test: "Visual check of the Importance control and its tooltips on a question page and the 'Your importance: 2×' line on the entity opinions tab, mobile and desktop, light and dark"
    expected: "Segmented control sits centred above the answer options without crowding the hero/heading; tooltip readable, dismissible with Escape, not clipped at viewport edges; display line centred under the question heading"
    why_human: "Layout, tooltip placement and visual weight are not covered by mount tests or the throwaway spec"
---

# Phase 225: Question Weights Verification Report

**Phase Goal:** When a project enables weights, a voter can say which questions matter more to them, and their overall and category match scores reflect it, without touching answers saved before
**Verified:** 2026-12-20
**Status:** human_needed
**Re-verification:** No, initial verification (HEAD 3e20945c4; no code change in apps/packages/tests since f6c6de9e0, the commit the throwaway run tested)

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | With weights enabled, a voter sets each opinion question's weight to one of the configured options (preset 0.5/1/2) with translated labels, changes it later, and sees the weight on the entity page | VERIFIED | `app-shared/settings/questionWeights.ts` (presets, `getQuestionWeightOptions`, strict schema with rejection table); `QuestionWeightInput.svelte` (fieldset+legend "Importance", native radios, label via `questionWeightLabel` = configured label or `questions.weights.label` `{weight}×` with `Intl.NumberFormat(locale,{maximumSignificantDigits:3})`, description = tooltip + `aria-describedby`); rendered in questions `+layout.svelte` `primaryActions` when `voterCtx.questionWeights.enabled`, `onChange` -> `setWeight`; `EntityOpinions.svelte` shows display mode when weight != 1 (D-07); keys in all 7 catalogues. Throwaway tests 2, 4 green |
| 2 | Weights stored apart from answers; pre-release answers load unchanged | VERIFIED | `questionWeightState.svelte.ts` own key `VoterContext-questionWeights`, only non-default stored, every read filtered through current options (`isAllowedWeight`); `answerState` untouched across the phase (not in `git diff d29043f55..HEAD`). Throwaway tests 5, 6 (tampered value scored and shown as default) green |
| 3 | Changing a weight changes match and category scores consistently (#827); golden all-default test; matching unit tests cover the category change | VERIFIED | `createSubspace` multiplies subset mask by base weights; `MatchingAlgorithm.match` passes `options.questionWeights` to each subspace; `matchState` passes `voterCtx.questionWeights.weights`. `packages/matching/tests/algorithms.test.ts` golden + 4 category tests, `space.test.ts` subspace weights; ran 72/72 green. Throwaway test 3: 75/67/83 % with category meter equal at each weight |
| 4 | Auto-advance is its own setting, off by default when weights are on | VERIFIED | `questions.autoAdvance` in type, defaults, stored schema; `resolveAutoAdvance` (unit-tested); `voterCtx.autoAdvance` gates `handleConfirm`. Throwaway tests 2 (no advance on click/Enter with weights on) and 7 (explicit true advances) green |
| 5 | With weights on, arrow keys move between answer choices without submitting; choices are a radiogroup, proven by an E2E (L23) | VERIFIED | `QuestionChoices.svelte`: `role="radiogroup"` + `aria-labelledby` legend in answer single-choice mode; arrows via `handleRadioGroupKeydown` fire only `onChange`; `onConfirm` only from pointer and Enter/Space; layout advances only from `onConfirm`. Throwaway test 1 (arrow saves, stays, Enter advances) and test 2 (radiogroup located by role with weights on). Note: the arrow-on-answer-choice step is exercised in the browser with weights off (auto-advance on, the stricter case); the code path has no weight dependency |

**Score:** 5/5 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Throwaway spec adopted into canonical suite; full green run | Phase 229 | Roadmap SC + operator standing rule 2026-12-18 |
| 2 | Privacy review of the two weight events | Phase 228 | "Privacy-reviewed weight and live-results events" |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `packages/matching/src/space/createSubspace.ts` | VERIFIED | weights applied to subset dims |
| `packages/matching/src/algorithms/matchingAlgorithm.ts` (+ `.type.ts` docs) | VERIFIED | passes weights to subspaces; stale "not applied to subgroups" comment removed |
| `packages/app-shared/src/settings/questionWeights.ts` | VERIFIED | exported from index; used by voterContext, IntroSteps, stored schema |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` | VERIFIED | `questionWeights` `.optional().catch(undefined)`, `questions.autoAdvance` |
| `apps/frontend/src/lib/contexts/voter/questionWeightState.svelte.ts` | VERIFIED | wired in voterContext; feeds matchState |
| `apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte` | VERIFIED | used in questions layout and EntityOpinions |
| `apps/frontend/src/lib/components/questions/QuestionChoices.svelte` | VERIFIED | radiogroup, select/confirm split |
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` | VERIFIED | control, confirm gate, delete clears weight |
| `IntroSteps.svelte`, `EntityDetails.svelte`, `EntityOpinions.svelte` | VERIFIED | intro step (D-08), entity display (D-07) |
| `apps/frontend/src/lib/analytics/events.schema.ts` | VERIFIED | `answer_setWeight {questionId, weight}`, `answer_resetWeight {questionId}`, strict, in `SENSITIVE_EVENTS`; emitted from `questionWeightState` |
| docs (publishers/developers app-settings, matching README, skill reference, generated component pages) | VERIFIED | present and consistent with code |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `appSettings.matching.questionWeights` | `questionWeightState.options` | `getQuestionWeightOptions` getter in voterContext | WIRED |
| `questionWeightState.weights` | `MatchingAlgorithm.match` | `matchState` dep `questionWeights` -> `options.questionWeights` | WIRED |
| `options.questionWeights` | category submatches | `createSubspace({... questionWeights})` | WIRED |
| `QuestionWeightInput.onChange` | `setWeight` -> localStorage + `answer_setWeight` | questions layout | WIRED |
| delete button | `resetWeight` | `handleDelete` | WIRED |
| start over | `questionWeights.reset()` | `resetVoterData` | WIRED |
| `QuestionChoices.onConfirm` | `handleJump` | `OpinionQuestionInput.onConfirm` -> `handleConfirm` gated by `voterCtx.autoAdvance` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| QuestionWeightInput (question page) | `options`, `selected` | `voterCtx.questionWeights` <- app settings + localStorage | yes | FLOWING |
| EntityOpinions weight line | `questionWeights.getWeight(id)` | same state instance | yes | FLOWING |
| Results scores | `matchState` tree | `MatchingAlgorithm` with weights | yes (throwaway test 3) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| matching weights/golden/category | `yarn workspace @openvaa/matching vitest run` | 72/72 | PASS |
| app-shared presets, schema, autoAdvance | `yarn workspace @openvaa/app-shared vitest run` | 738/738 (39 files) | PASS |
| frontend voter contexts, questions components, entityDetails, introSteps, analytics, i18n, voter routes, viewTransition | `yarn vitest run <paths>` in apps/frontend | 4281/4281 (43 files) | PASS |
| svelte-check | `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings | PASS |

### E2E Evidence (read, not run; no E2E per instructions and operator rule)

| Run dir | head | wrapper-exit | void | Result |
|---------|------|--------------|------|--------|
| 225-throwaway-2 | f6c6de9e0 | 0 | no | 413 expected, 0 unexpected/skipped/flaky; all 7 throwaway tests passed |
| 225-close-a11y-smoke / voter-journey-mobile / voter-results-redraw / cold-entry-dataroot / voter-alliance | 219014783 | 0 each | no | green |
| 225-throwaway | — | 1 | no | superseded; test defect (placeholder `__first__` id), fixed in spec only |

`git diff f6c6de9e0..HEAD -- apps packages tests` is empty, so the runs cover the verified tree. The parked spec equals its committed copy (219014783).

### Invariants

| Invariant | Result |
|-----------|--------|
| `(voters)/(located)/+layout.ts` unchanged since d29043f55 | `git diff d29043f55..HEAD` empty: PASS |
| `lib/utils/viewTransition.ts` unchanged since d29043f55 | empty diff: PASS |
| No new `view-transition-name` | only pre-existing names in touched files: PASS |
| No reactive accessor destructured | no destructure of `questionWeights`/`autoAdvance` anywhere; no added `const { … } = getVoterContext()/voterCtx`: PASS (see info note on EntityDetails) |
| Answers' stored shape unchanged | `answerState` not in phase diff: PASS |
| No migration | no `apps/supabase` change: PASS |

### Requirements Coverage

| Req | Status | Evidence |
|-----|--------|----------|
| WEIGHT-01 | SATISFIED | SC1 |
| WEIGHT-02 | SATISFIED | SC2 |
| WEIGHT-03 | SATISFIED | golden test + throwaway 3 |
| WEIGHT-04 | SATISFIED | createSubspace + category unit tests + throwaway 3 |
| WEIGHT-05 | SATISFIED | SC4 |
| WEIGHT-06 | SATISFIED | EntityOpinions (non-default only, per D-07) + throwaway 4 |
| WEIGHT-07 | SATISFIED | SC5 (E2E throwaway now, canonical at Phase 229) |

No orphaned requirements: REQUIREMENTS.md maps exactly WEIGHT-01..07 to Phase 225.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | no TBD/FIXME/XXX/TODO/HACK or planning references in added lines of `apps`/`packages` | — | — |
| `apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte` | ~65 | `questionWeights = voterContext.questionWeights` read once at init, while `voterContext.type.ts` documents `questionWeights` as a reactive accessor | Info | No staleness: the getter returns a never-reassigned `QuestionWeightState` instance whose members are reactive (same pattern as `answers`). The type doc's classification is stricter than needed; consider calling it a stable reference there, or reading `voterContext.questionWeights` in the template |
| `QuestionChoices.svelte` / throwaway | — | SC5's arrow-key step is browser-tested only with weights off | Info | Behaviour is weight-independent by construction and the weights-off case (auto-advance on) is the stricter one; Phase 229 may add a weights-on arrow step when adopting the spec |

### Human Verification Required

1. **Screen-reader pass of both radiogroups**
   - Test: VoiceOver/Safari and NVDA/Firefox on a project with `half-normal-double`; answer two questions by keyboard.
   - Expected: answer group announced as a radio group named by the question; "Importance" group; options read as "2×" with "Weight 2: …"; arrows announce selection and do not advance.
   - Why human: not assertable headless (225-VALIDATION manual-only; Phase 229 a11y sign-off).
2. **Visual check of the Importance control, tooltips and entity-page line**
   - Test: mobile and desktop, light and dark, question page and entity opinions tab.
   - Expected: control centred above answers, tooltip readable and not clipped, Escape hides it; display line centred under heading.
   - Why human: visual layout not covered by automated checks.

### Gaps Summary

No gaps. All five roadmap success criteria and all seven requirements are backed by code that exists, is wired end to end, and is exercised by unit tests (re-run here, green) and by a green throwaway browser run on the unchanged tree. The canonical adoption of the browser proof and the full suite are deferred to Phase 229 by standing rule; the event privacy review to Phase 228. Status is human_needed only for the screen-reader and visual checks.

---

_Verified: 2026-12-20_
_Verifier: Claude (gsd-verifier)_
