---
phase: 226-live-top-results
verified: 2026-12-20T23:45:00Z
status: human_needed
score: 4/4 roadmap success criteria verified (automated); 4 human items open
overrides_applied: 0
human_verification:
  - test: "Native-speaker review of the fr, lb, et and da copy of the six questions.resultsPreview.* messages (apps/frontend/messages/{fr,lb,et,da}/questions.json)"
    expected: "Natural, correct copy, including the plural forms of answerMore"
    why_human: "Agent-written translations; no native speaker has read them"
  - test: "Screen-reader pass (VoiceOver or NVDA): enable the preview, answer past the threshold, move between questions, re-rank the chips"
    expected: "The toggle reads as a collapsed/expanded button, the region is named 'Your top matches so far', each chip reads rank, name and score, and a re-rank is never announced"
    why_human: "Accessible names and the absence of live regions are asserted in jsdom and Playwright; what an actual screen reader speaks is not"
  - test: "Reduced-motion look: with the OS setting on and off, answer two questions so the chips re-rank"
    expected: "Chips slide (about 225 ms) with motion; jump with no animation under reduced motion"
    why_human: "The throwaway proves the animation runs or not (Element.animate durations), not how it looks"
  - test: "Operator acceptance of the auto-open latch deviation from D-04"
    expected: "Kalle accepts that with initiallyOpen: true the strip opens when the next question appears, not on the answer that reaches the threshold (ResultsPreview.svelte reachedAtQuestionStart), or asks for the immediate open"
    why_human: "A product decision: D-04 says 'auto-open when min answers is reached'; the implementation defers it one question to avoid a layout shift under the pointer"
    result: "Accepted by Kalle 2026-12-21"
---

# Phase 226: Live Top Results Verification Report

**Phase Goal:** When a project enables it, a voter sees their top matches update as they answer and weight questions, without slowing the flow or breaking results navigation
**Verified:** 2026-12-20T23:45:00Z
**Status:** human_needed
**Re-verification:** No — initial verification
**Tree verified:** `5ddf04f3d` (product code identical to `c0517b7a6`, the tree the throwaway ran on: `git diff --stat c0517b7a6..HEAD -- apps packages` is empty)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | With the setting on (off by default), the question flow shows the voter's top N matches with ranks and percentages once they reach the minimum number of answers | VERIFIED | `packages/app-shared/src/settings/dynamicSettings.ts` ships `resultsPreview.enabled: false`; `resolveResultsPreview` (`packages/app-shared/src/settings/resultsPreview.ts`) returns `undefined` unless enabled, clamps `numResults` to 1–10, lifts `minAnswers` to `matching.minimumAnswers`, drops unknown `contents`; strict stored member with `.optional().catch(undefined)` in `storedSettings.schema.ts`. `voterContext.svelte.ts` `#resultsPreview` derives it (and requires the entity type to be in `results.sections`). `ResultsPreview.svelte` renders rank (`questions.resultsPreview.rank`), avatar, name and `MatchScore` when `contents` includes `score`, only when `reached`; placeholder "Answer {n} more…" below threshold. Wired in `questions/+layout.svelte` through `MainContent`'s `note`. Throwaway tests 1, 2, 3, 5, 6 green in `226-throwaway`. |
| 2 | Each new answer and weight change updates the live results without delaying the move to the next question, as a measurement on the largest E2E dataset shows | VERIFIED | `matchState.svelte.ts` is genuinely split: `#cells` builds one `MatchCell` (`$derived.by`) per election × entity type plus cached `ImputationCell`s; `get()` reads one cell; `entityTypes()`/`answerCount()` compute no matches. The results-page tree is unchanged: 72-case equality matrix against `referenceMatchTree` (a faithful copy of the pre-split body, compared line by line with `cbeba926d`). `#currentResultsEntityType` now reads keys only. Measurement (226-07): one preview cell 1.45 ms (p90 1.98), 2.12 ms with submatches, on the `e2e/base` upper bound; the page without preview 0 `match` calls. Browser: event-handler processing 1.4–4.8 ms, Next→Q4 111 ms. Throwaway 3 and 4 prove re-rank on answer and on weight change without remount. |
| 3 | Each chip has an accessible name and opens the entity drawer; re-ranking is not announced on every answer and does not animate under reduced motion | VERIFIED (automated) + human items | Each chip is a `<button>` with `aria-label` = rank, name and score (`chipLabelWithScore`) or rank and name; rank, avatar and score are `aria-hidden`. No `aria-live`/`role=status` in the component; the note wrapper gets `noteRole="none"` (MainContent's default `note` role is overridden). `animate:flip` duration is `prefersReducedMotion() ? 0 : DELAY.sm`. Chip → `onOpenEntity` → `previewEntity` → `openEntityDrawer(..., { testId: 'voter-questions-preview-drawer', excludeTabs: ['children'] })`. Throwaway 3 (names, no live region), 7 and 8 (drawer), 10 (`[0,0,225,225]` vs `[]` under reduce), 11 (axe light and dark) green. Screen-reader and visual reduced-motion checks stay with a human. |
| 4 | Using the live results neither reruns the `(located)` load nor runs a named view transition while a modal is open, as the existing invariant guards prove | VERIFIED | No file under `routes/(voters)/(located)/` changed except `questions/+layout.svelte`; `viewTransition.ts` unchanged. The drawer is unrouted (no URL change, so no navigation, no VT, no load); it closes in `beforeNavigate`, and `startViewTransition` still strips names whenever `dialog[open]` exists. `layout.tracking.test.ts` passes; `voter-results-redraw` 7/7 and `cold-entry-dataroot` 7/7 green (exit 0, no void marker); throwaway 7 (URL unchanged, no `/rest/v1/`, heading node identical) and 9 (`results-preview` named on a question change, no VT for drawer open/close, no `dialogOpen` record with names) green. |

**Score:** 4/4 truths verified by automated evidence

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/app-shared/src/settings/resultsPreview.ts` | vocabulary, type, resolver | VERIFIED | Exported from the barrel (`src/index.ts`); used by `voterContext.svelte.ts`; 60-line test file |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` | strict `questions.resultsPreview` member | VERIFIED | `z.strictObject` with int/min bounds, `.catch(undefined)`; rejection tests in the schema test |
| `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` | lazy per-cell matches, cached imputation | VERIFIED | Real `$derived` cells; equality, spy and tracking tests pass |
| `apps/frontend/src/lib/contexts/voter/voterContext.{svelte,type}.ts` | `resultsPreview`, `resultsPreviewOpen`, `setResultsPreviewOpen`, `getMatches`, `getMatchAnswerCount` | VERIFIED | Reactive accessors documented "never destructure"; functions are arrow fields; `resetVoterData` clears the choice |
| `apps/frontend/src/lib/contexts/voter/resultsPreviewChoice.svelte.ts` | session choice | VERIFIED | `sessionStorage` key `voterContext-resultsPreviewOpen`; non-boolean reads as `null` |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte` | disclosure strip and chips | VERIFIED | Substantive (168 lines), mount + axe tests (398 lines) |
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` | strip in `note`, unrouted drawer | VERIFIED | `note={voterCtx.resultsPreview ? resultsPreviewNote : undefined}`; `beforeNavigate` closes the drawer |
| `apps/frontend/messages/*/questions.json` (7 locales) | six `questions.resultsPreview.*` messages | VERIFIED | Present in en, fi, sv, da, et, fr, lb with plural variants for `answerMore`; `translationKey.ts` regenerated; translations test passes |
| Docs (publishers', developers', voter-experience, features, generated component page) | setting and neutrality note | VERIFIED | Publishers' page states the anchoring/steering trade-off and the `contents: []` and `minAnswers` mitigations |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| stored settings | `voterCtx.resultsPreview` | `resolveResultsPreview` in `#resultsPreview` `$derived.by` | WIRED | |
| `ResultsPreview` | match cell | `voterCtx.getMatches(election.id, settings.entityType)` inside `$derived.by`, only when open and reached | WIRED | |
| `ResultsPreview` | threshold | `voterCtx.getMatchAnswerCount` | WIRED | |
| questions layout | `ResultsPreview` | `MainContent` `note` snippet | WIRED | Red run with `note={undefined}` failed as designed |
| chip | `DrawerHost` | `onOpenEntity` → `previewEntity` → `openEntityDrawer` | WIRED | |
| navigation | drawer close | `beforeNavigate` → `previewEntity = undefined` | WIRED | |
| toggle | session choice | `voterCtx.setResultsPreviewOpen(!open)` | WIRED | |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `ResultsPreview.svelte` | `top` | `MatchCell.#value` → `algorithm.match` over the voter's `$state` answers and weights | Yes | FLOWING (throwaway scores 100/50 → 50/50 → 50/33) |
| `ResultsPreview.svelte` | `answeredCount` | `countAnswers` over the section's opinion questions | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| app-shared setting, resolver, schema | `yarn workspace @openvaa/app-shared test:unit` | 40 files, 757 passed | PASS |
| frontend unit suite (filter ignored, whole suite ran) | `yarn workspace @openvaa/frontend test:unit -- …` | 532 files passed, 14242 passed / 33 skipped | PASS |
| matchState, ResultsPreview, `(located)` tracking guard | `npx vitest run src/lib/contexts/voter/matchState src/lib/dynamic-components/resultsPreview "src/routes/(voters)/(located)/layout.tracking"` | 3 files, 110 passed | PASS |
| E2E artifacts | `tests/e2e-runs/226-*/exit`, `results.json` stats, VOID markers | throwaway 595/595, 11/11 throwaway tests passed; redraw 7/7, cold-entry 7/7, a11y-smoke 28/28; all `226-close-*` final runs exit 0; no VOID markers | PASS (E2E not re-run, per instruction) |

### Probe Execution

Not applicable: the phase declares no `probe-*.sh`.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| LIVE-01 | 226-01, 226-04, 226-05 | Top N with ranks and percentages after minimum answers, off by default | SATISFIED | Truth 1 |
| LIVE-02 | 226-02, 226-07 | Reflects each answer and weight change without delaying navigation; measured on the largest E2E dataset | SATISFIED | Truth 2 |
| LIVE-03 | 226-03, 226-04, 226-05 | Accessible chip names, drawer, no announcement, no animation under reduced motion | SATISFIED (manual SR pass open) | Truth 3 |
| LIVE-04 | 226-05, 226-08 | `(located)` load not rerun, no named VT with a modal open | SATISFIED | Truth 4 |

No orphaned requirements: REQUIREMENTS.md maps only LIVE-01..04 to Phase 226.

### Project Invariants (CLAUDE.md)

| Invariant | Status | Evidence |
|-----------|--------|----------|
| Context destructuring | HELD | `ResultsPreview.svelte` destructures only `t`; reads `voterCtx.resultsPreview`, `.resultsPreviewOpen`, `.currentResultsElection`, `.selectedElections`, `.locale` in place; calls `getMatches`/`getMatchAnswerCount` inside `$derived`. Layout reads `voterCtx.resultsPreview` in place. No `dataRoot` alias added. |
| No named VT while a modal is open | HELD | Unrouted drawer (no navigation on open/close), closed in `beforeNavigate`; name-strip on `dialog[open]` unchanged; throwaway 9 |
| No tracked URL read in the `(located)` load | HELD | `(located)` `+layout.ts` untouched; `layout.tracking.test.ts` passes; `voter-results-redraw` green |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` | 232 | `TODO` (category intro) | Info | Pre-existing at the phase base `cbeba926d`; not introduced by the phase |
| `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` | ~20-31 | TSDoc with `@param`/`@returns` describing `matchState()` sits on the `MatchStateDeps` type; the exported `matchState` function itself has no TSDoc | Info | Pre-existing placement (same at `cbeba926d`); the phase now exports `MatchStateDeps`. Cosmetic |

No `TBD`/`FIXME`/`XXX` in any file the phase changed. Comment hygiene: the only planning reference added is the bare `see phase 226`.

### Notes

- The LIVE-02 bench file was deleted after the run (226-07), so the measurement is recorded in 226-07-SUMMARY but not reproducible from the tree without recreating it. The browser timings in 226-08 corroborate it.
- The parked throwaway (`throwaway/226-live-top-results.throwaway.spec.ts`) is not in any Playwright project; adopting it, registering its test ids in `testIds.ts`, and the full suite are Phase 229's (operator rule, not a gap).
- 226-08 fixed `tests/tests/utils/privacyAllowlists.ts` for `VoterContext-questionWeights` (missing since Phase 225) and `voterContext-resultsPreviewOpen`; `analytics-default-standalone-2` and `analytics-consent-free` green on `24829dd64`.

### Human Verification Required

### 1. Native-speaker review of fr, lb, et, da copy

**Test:** Read the six `questions.resultsPreview.*` messages in `apps/frontend/messages/{fr,lb,et,da}/questions.json`.
**Expected:** Natural, correct copy, plural forms included.
**Why human:** Agent-written, never reviewed by a native speaker.

### 2. Screen-reader pass

**Test:** VoiceOver or NVDA: enable the preview, answer past the threshold, move between questions, let the chips re-rank.
**Expected:** Disclosure state read, region named, each chip reads rank, name and score; no announcement on re-rank.
**Why human:** Only accessible names and the absence of live regions are machine-checked.

### 3. Reduced-motion look

**Test:** Toggle the OS reduced-motion setting and answer two questions.
**Expected:** Chips slide with motion; no animation under reduced motion.
**Why human:** The throwaway proves the animation runs or not, not how it looks.

### 4. Operator acceptance of the auto-open latch (D-04 wording)

**Test:** Kalle decides whether the strip may open on the next question rather than on the answer that reaches the threshold.
**Expected:** Accept, or ask for the immediate open (drop `reachedAtQuestionStart` in `ResultsPreview.svelte`, at the cost of a layout shift under the pointer).
**Why human:** Product decision.
**Resolved (Kalle, 2026-12-21):** Accepted. The strip opens when the next question appears.

### Gaps Summary

No gaps. Every roadmap success criterion and LIVE-01..04 has codebase evidence: the setting is off by default and strictly parsed, the match state is genuinely split into lazy cells with the results-page output pinned by an equality matrix, the strip is wired into the question layout and reads one cell through the context without destructuring, the chip drawer is unrouted and closed before navigation, and the invariant guards are green. Status is `human_needed` for the four items above.

---

_Verified: 2026-12-20T23:45:00Z_
_Verifier: Claude (gsd-verifier)_
