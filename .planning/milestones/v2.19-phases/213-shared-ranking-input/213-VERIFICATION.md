---
phase: 213-shared-ranking-input
verified: 2026-12-10T22:50:00Z
status: passed
score: 5/5 roadmap success criteria verified (plan must-haves 21/21)
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 4/5
  gaps_closed:
    - "Each action is announced as \"Added X at rank N of M. K left to rank.\", \"Moved X to rank N of M.\" or \"Removed X from the ranking.\" (ROADMAP SC2 / INPUT-02 / D-10)"
  gaps_remaining: []
  regressions: []
---

# Phase 213: Shared Ranking Input Verification Report

**Phase Goal:** A user can rank a question's choices with a pointer, touch, keyboard or screen reader through one input, which both apps reach through their existing question inputs.
**Verified:** 2026-12-10T22:50:00Z
**Status:** passed
**Re-verification:** Yes. The previous status was gaps_found (4/5), with one gap: the English remaining-ranks wording. This pass ran after the review fixes (e8867d3ce..703288f33), with the reports in 28e165f6b.

## Re-verification focus

### Prior gap: remaining-ranks wording (SC2 / INPUT-02 / D-10), now CLOSED

- `apps/frontend/messages/en/components.json` `components.ranking.left` now reads `"1 left to rank."` / `"{count} left to rank."`, which is the contract wording.
- `RankingInput.svelte` builds the announcements from these messages. `addedText` = `components.ranking.added` ("Added {option} at rank {rank} of {count}.") + `leftText()`. `movedText` = "Moved {option} to rank {rank} of {count}.". A removal is "Removed {option} from the ranking." + `leftText()`.
- `leftText()` gives "Ranking complete." at K = 0. It gives the count sentence only for a stored value over the effective max (IN-01).
- `grep "more to rank"` across `apps/frontend/src`, `apps/frontend/messages` and `tests/tests` finds nothing.
- The French string also moved from "Encore K…" to "Il reste K positions à remplir.". da/et/fi/lb/sv all say "left".
- Probe output JSONs in `probes/` still record the older text. They are historical outputs of the earlier probe run, and no script asserts the text.

### Regression check of the review-fix commits (read in diff `e8867d3ce~1..703288f33`)

| Fix | Change read | Effect on must-haves |
|-----|-------------|----------------------|
| WR-01 | `sortable.svelte.ts`: `suppressReleaseClick` expires the flag in the task after the release, or after the next pointerup after an Escape. `click` ignores `detail === 0`. Every press clears the flag before the touch/pool early return. | SC1 is strengthened: a keyboard add after a drag can no longer be swallowed. The drag-end click is still swallowed (test). |
| WR-02 | `role="list"` on the ranked `<ol>`, the unranked `<ul>` and the pool `<ul>`. Locked rows carry an sr-only `rankPosition(index)`. | Locked display is exposed to assistive technology. No control or focus change. |
| WR-03 | `Input.svelte` `showRequired` for `ranking` uses `getEffectiveRankingBounds`. `QuestionInput` passes `warnUnmetConstraint: true`. | SC5 still holds. The required badge now matches `isAnswered`. |
| WR-04 | The `OpinionQuestionInput` ranking branch forwards `disabled`, `class` and `aria-describedby`, both in answer mode and display mode (`class` and description only in display mode). | SC5 holds. Order of branches unchanged (ranking before multiple-choice). |
| IN-01 | `rankCount = max(bounds.max, ranked)` sizes M. The cap sentence shows only at `ranksLeft === 0`. | The SC2 "of M" is correct even for over-max stored values. |
| IN-02 | Answer-mode `RankingInput` is wrapped in `{#key question.id}`. | The per-question `currentRanking` is still seeded in the `question.id` effect. A stale announcement is dropped. |
| IN-03 | `ensureValue` dedups with `[...new Set(value)]` before filtering unknown ids. | — |
| IN-04 | Escape is heard in the capture phase on `window` and consumed only while dragging. The ghost is appended inside the closest `dialog`. | The cancelled-drag path still ends the drag and changes nothing. |
| IN-05 | The caller's `aria-describedby` comes first in the group's `joinIds`. | The count sentence stays in the description. |
| IN-07 | The contestant questions overview does not store a ranking that `question.isAnswered` rejects. | Saving is Phase 214's area. This only prevents persisting an incomplete ranking. |
| IN-08 | The harness moved to `ranking/__tests__/`. | Test-only. |

There are no regressions. The INPUT-04 "unedited" tests (`Input.reorder*`, `Input.selectMultiple*`) show an empty diff from `af8faf50e` to HEAD.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | You rank by tap or Enter on a pool item and reorder with the per-row Move up/down buttons. Mouse or pen drags rows and pool items. On touch, only a ranked row's handle drags, a pool tap adds and a pool swipe scrolls. Every drag has a button equivalent (INPUT-01). | VERIFIED | Pool rows are native buttons with `onclick=handleAdd`, and each ranked row has Move up/down `Button`s. In `sortable.svelte.ts`, `down()` returns early for touch outside `[data-ranked-item]`. Sortable, drag and RankingInput unit tests pass, including the new WR-01 tests. Probe 042 outputs (recorded) cover mouse, touch and swipe. The E2E journeys now drive a ranking by keyboard (Enter on the pool, Enter on Move up). |
| 2 | Every action is announced: "Added X at rank N of M. K left to rank.", "Moved X to rank N of M.", "Removed X from the ranking.". Focus is on a control after every action, never on body. | VERIFIED | The en messages match the contract (see above). The always-rendered assertive `ranking-status` live region is created with `createLiveAnnouncer`. Focus is handled in `handleAdd`, `handleMove`, `handleRemove`, `handleStartOver` and `focusRowAfterUpdate`, which are unchanged by the fixes. Probe 041 recorded `lostFocus: 0`. |
| 3 | A partial ranking is allowed, with Remove per row. Where a complete ranking is required there is no Remove, and Start over clears (INPUT-03). | VERIFIED | `showRemove = !completeRequired && !locked` and `showStartOver = completeRequired && !locked && selected.length > 0`. `clear()` ignores `removable`. The bounds tests pass. |
| 4 | The ordered multiple-choice input and the ranking input run on one `OrderedSelection`. The existing select-multiple, reorder and keyboard tests are unedited and pass. Targeted Contestant App runs are green (INPUT-04). | VERIFIED | `Input.svelte` and `RankingInput.svelte` both construct `OrderedSelection`. The unedited test files have an empty diff and pass. `perm-candidate-editing-r2` was 820/820 and `contestant-journey-r2` 7/7 at 703288f33. |
| 5 | A ranking question renders the ranking input with its choices and bounds in `QuestionInput` and `OpinionQuestionInput`, never checkboxes or the unsupported message (INPUT-01). | VERIFIED | The `QuestionInput` `isPreferenceOrderQuestion` branch passes `choices`, `effectiveMin` and `effectiveMax`. In `Input.svelte`, `type === 'ranking'` renders `RankingInput`. In `OpinionQuestionInput`, the ranking branch comes before multiple-choice. New E2E contestant step 18.7 asserts a pool of 4 buttons and no checkboxes or radios. The voter journey answers the seeded ranking question. |

**Score:** 5/5

### Plan must-haves

All 21 plan must-haves verified in the initial pass were re-checked against the review-fix diff. None regressed (see the regression table). The one that was PARTIAL (the INPUT-02 texts) is now VERIFIED. The adaptations recorded before still stand: the spike route was removed in Phase 211, and the probes ran against a temporary route rendering the stash.

### Required Artifacts

| Artifact | Status |
|----------|--------|
| `apps/frontend/src/lib/utils/orderedSelection.svelte.ts` (+ test) | VERIFIED |
| `apps/frontend/src/lib/components/ranking/RankingInput.svelte`, `RankingInput.type.ts`, `RankNumber.svelte`, `sortable.svelte.ts`, `index.ts` | VERIFIED, wired from `Input.svelte` and `OpinionQuestionInput.svelte` |
| `apps/frontend/src/lib/components/ranking/__tests__/rankingTestHarness.svelte.ts` | VERIFIED (moved, test-only) |
| `apps/frontend/src/lib/components/input/Input.type.ts` (`ranking` arm), `Input.svelte`, `QuestionInput.svelte` | VERIFIED |
| `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte` | VERIFIED |
| `apps/frontend/messages/*/components.json` `components.ranking.*` | VERIFIED (en contract wording) |

### Key Link Verification

The links from the initial pass were re-read and are unchanged:

- `Input` → `OrderedSelection`
- `RankingInput` → `OrderedSelection`, sortable, live announcer and `getEffectiveRankingBounds`
- `QuestionInput` → `Input` (`ranking`)
- `Input` → `RankingInput`
- `OpinionQuestionInput` → `RankingInput`, now under `{#key question.id}`

All are WIRED. A new link is `Input.svelte` → `@openvaa/data` `getEffectiveRankingBounds` for `showRequired`.

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Status |
|----------|------|--------|--------|
| `QuestionInput` ranking | options, bounds, value | `question.choices`, `effectiveMin/Max`, the answer via `ensureValue` (deduped) | FLOWING |
| `OpinionQuestionInput` answer mode | `currentRanking` | `question.ensureValue(answer?.value)` per `question.id` | FLOWING |
| `OpinionQuestionInput` display mode | value | `question.ensureValue(answer?.value)` | FLOWING |

E2E now exercises the flow end to end: contestant save → card → reload, and the voter answer → survival walk → results.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Targeted unit tests | `cd apps/frontend && npx vitest run src/lib/components/ranking src/lib/components/input src/lib/components/questions src/lib/utils/orderedSelection` | 31 files, 454 tests passed | PASS |
| Full E2E at the last code commit | `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/213-full-r2` | total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0; `exit` 0, `wrapper-exit` 0, `void: no`, no VOID marker, head 703288f33, preflight-ok 1, restore ok | PASS |
| No code after the run | `git diff --stat 703288f33 HEAD -- . ':!.planning'` | empty | PASS |

The full run equals the `212-full` and `213-full` baselines (1018, +0).

### Probe Execution

The phase probes (041, 042, 044) need a dev server and a temporary spike route, so they were not re-run here, as in the initial pass. Their recorded outputs show no errors, no lost focus and no ghost left behind. The review fixes touching the sortable (WR-01, IN-04) are covered by new red-first unit tests and by the green full E2E.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| INPUT-01 | 213-02, 213-03 | SATISFIED | SC1, SC5 |
| INPUT-02 | 213-02, 213-03 | SATISFIED | SC2 (wording now matches) |
| INPUT-03 | 213-02, 213-03 | SATISFIED | SC3 |
| INPUT-04 | 213-01, 213-03 | SATISFIED | SC4 |

No orphaned requirements: INPUT-05 maps to Phase 216.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` | 200 | `TODO` | Info | Predates the phase (blame `9d7bd544a`, 2026-11-21). This phase changed a different comment in the file (IN-06). |

No TBD, FIXME, XXX or HACK marker was introduced by the phase or the review fixes. The earlier review warnings WR-01..WR-04 are fixed.

### Human Verification Required

None for this phase. Real-device touch and VoiceOver checks belong to Phase 216 (INPUT-05) by roadmap, and are carried there.

### Gaps Summary

None. The one prior gap (the en "more to rank" wording) is closed, and the 13 review-fix commits introduce no regressions:

- the unit tests pass: 454/454 across the four targeted directories
- the full E2E run at the last code commit is green: 1018/1018, exit 0, not void, +0 against the baseline

The phase goal is achieved: one accessible ranking input, driven by pointer, touch, keyboard and screen reader on a shared `OrderedSelection`, reached by both apps through `QuestionInput` and `OpinionQuestionInput`.

---

_Verified: 2026-12-10T22:50:00Z_
_Verifier: Claude (gsd-verifier)_
