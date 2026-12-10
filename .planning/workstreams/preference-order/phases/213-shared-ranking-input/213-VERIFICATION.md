---
phase: 213-shared-ranking-input
verified: 2026-12-10T18:34:18Z
status: gaps_found
score: 4/5 roadmap success criteria verified (plan must-haves 20/21)
overrides_applied: 0
gaps:
  - truth: "Each action is announced as \"Added X at rank N of M. K left to rank.\", \"Moved X to rank N of M.\" or \"Removed X from the ranking.\" (ROADMAP SC2 / INPUT-02 / D-10)"
    status: partial
    reason: >
      The English remaining-ranks sentence reads "K more to rank." (components.ranking.left: "1 more to rank." /
      "{count} more to rank."), not the contract's "K left to rank.", which ROADMAP SC2, REQUIREMENTS INPUT-02 and
      CONTEXT D-10 all quote verbatim. Probe 041/044 outputs record the drift ("Added … at rank 1 of 5. 4 more to rank.",
      "Removed Economy from the ranking. 1 more to rank."). 213-02-SUMMARY classifies the difference as "decision D-10
      (texts)", but D-10's template says "left to rank"; no decision or operator ruling records the change. Everything
      else in SC2 (Moved/Removed/Added structure, N of M, K = M - ranked, "Ranking complete." at K = 0, focus after every
      action including the last add and a removal) is verified.
    artifacts:
      - path: "apps/frontend/messages/en/components.json"
        issue: "components.ranking.left says \"{count} more to rank.\" instead of \"{count} left to rank.\""
    missing:
      - "Either change the en components.ranking.left variants to \"1 left to rank.\" / \"{count} left to rank.\" (and any test asserting the English literal), or record an override accepting \"more to rank\" as the same intent"
---

# Phase 213: Shared Ranking Input Verification Report

**Phase Goal:** A user can rank a question's choices with a pointer, touch, keyboard or screen reader through one input, which both apps reach through their existing question inputs.
**Verified:** 2026-12-10T18:34:18Z
**Status:** gaps_found (one wording gap against a quoted contract string; everything else verified)
**Re-verification:** No, this is the initial verification

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Rank by tap/Enter on a pool item, reorder by per-row Move up/down, drag rows and pool items with mouse/pen; on touch only a ranked row's handle drags, a pool tap adds, a pool swipe scrolls; every drag has a button equivalent (INPUT-01) | VERIFIED | `RankingInput.svelte`: pool rows are native `<button data-pool-item>` with `onclick=handleAdd`; `Button variant="icon"` Move up/down per row; `sortable.svelte.ts` `down()` returns early for `pointerType === 'touch'` outside `[data-ranked-item]`. Unit tests `RankingInput.svelte.test.ts`, `RankingInput.drag.svelte.test.ts`, `sortable.svelte.test.ts` (touch case at l.226). Probe 042 output: mouse pool-to-top and last-to-second with cue, click still adds, touch last-to-first moves, `touch_swipeOnPool` scrolledBy 335 with `rankingChanged: false` |
| 2 | Announcements "Added X at rank N of M. K left to rank." / "Moved X to rank N of M." / "Removed X from the ranking."; focus on a control after every action, never body | PARTIAL (FAILED on wording) | Mechanism verified: always-rendered `aria-live="assertive"` `ranking-status` via `createLiveAnnouncer`; `addedText`/`movedText`/remove/cleared; focus logic in `handleAdd`/`handleMove`/`handleRemove`/`handleStartOver`/`focusRowAfterUpdate`. Probe 041 `lostFocus: 0`, focus on Move up after the last add; probe 044 focus on Remove after a removal. **But** the en string is "K more to rank.", not the contract's "K left to rank." (see Gaps) |
| 3 | Partial ranking allowed: Remove per row; complete required: no Remove, Start over clears (INPUT-03) | VERIFIED | `completeRequired = bounds.min === options.length`; `showRemove = !completeRequired && !locked`; `showStartOver = completeRequired && !locked && selected.length > 0`; `OrderedSelection.clear()` ignores `removable`. Tests in `RankingInput.bounds.svelte.test.ts` (l.45-94) |
| 4 | Ordered multiple-choice input and ranking input run on one `OrderedSelection`; existing `Input` select-multiple, reorder, keyboard tests pass without edits; targeted Contestant App runs green (INPUT-04) | VERIFIED | `Input.svelte` builds `new OrderedSelection<AnyChoice>` and feeds `selection.selected`/`selection.pool` to `SelectMultiplePart`; old `selectedOptions`/`unselectedOptions` state and effect removed. `git diff af8faf50e..HEAD` touches none of `Input.reorder`, `Input.selectMultiple`, `Input.selectMultipleKeyboard` tests; they pass (run below). E2E: perm-candidate-editing 820/820 and contestant-journey 7/7 at both `dbb9d9aae` (213-01) and `f8431f4b7` (213-03), totals equal to base `--list` (+0) |
| 5 | A ranking question renders the ranking input with its choices and bounds in `QuestionInput` and `OpinionQuestionInput`, never checkboxes or the unsupported message (INPUT-01) | VERIFIED | `QuestionInput.svelte`: `INPUT_TYPES[PreferenceOrder] = 'ranking'`, `isPreferenceOrderQuestion` branch before `isChoiceQuestion` passing `choices`, `effectiveMin`, `effectiveMax`; unsupported-message branch removed. `Input.svelte` `type === 'ranking'` renders `RankingInput` with `min={minItems} max={maxItems}`. `OpinionQuestionInput.svelte` ranking branch placed before multiple-choice, answer mode bound to `currentRanking`, display mode `locked`. Tests: `QuestionInput.svelte.test.ts` l.80-118, `OpinionQuestionInput.svelte.test.ts` l.94-198 |

**Score:** 4/5 roadmap truths verified; SC2 partial on its quoted wording only.

### Plan must-haves (merged; beyond the roadmap SCs)

| Plan | Truth (abridged) | Status | Evidence |
|------|------------------|--------|----------|
| 01 | Input select-multiple holds no selection arrays or copying effect | VERIFIED | Diff removes `$state` arrays and the `$effect` |
| 01 | `max`, `addAll` up to max, `full`, `clear()` regardless of `removable` | VERIFIED | `orderedSelection.svelte.ts` l.48-93; `orderedSelection.svelte.test.ts` passes |
| 01 | Spike route uses the lib class, keeps no copy | VERIFIED (adapted) | Route was removed in Phase 211; the stash at `.planning/spikes/044-preference-order-demo/source/` has no `OrderedSelection` copy; the only class definition is in `lib/utils` |
| 02 | Rows rendered by position; pressed button keeps focus through a move | VERIFIED | Unkeyed `{#each selection.selected as choice, index}`; test l.81 asserts same element |
| 02 | Release at own gap / >24 px outside / Escape / blur / buttonless move changes and announces nothing | VERIFIED | `visibleGap`, `overZone` with `ZONE_TOLERANCE = 24`, `onKey`, `blur` → `end`, `buttons === 0` → `end`; sortable tests; probe 044 `afterFling`/`afterEscape` unchanged, `ghostsLeft: 0` |
| 02 | Cap: pool hidden at effective max, one sentence names cap and remedy | VERIFIED | `showPool` excludes `selection.full`; `capReached` sentence; bounds test l.97 |
| 02 | Count sentence describes the input, warning colour under `warnUnmetConstraint` | VERIFIED | `countId` in `groupDescription`/`poolDescription`; `constraintUnmet`; test l.140 |
| 02 | Locked: ranked rows with numbers then unranked choices as a static list | VERIFIED | `{#if locked && selection.pool.length}` list; test l.160 |
| 02 | Strings in seven locales, real translations, no existing message changed | VERIFIED | All 7 locales carry every `components.ranking` key; none identical to en; the diff removes no existing message line |
| 02 | Probes 041, 042 + swipe, 044 dragfix re-run against the lib component, outputs recorded | VERIFIED (adapted) | Outputs in `probes/`; run against a temporary uncommitted route rendering the stash `+page.svelte`, which imports `#lib/components/ranking/index.ts`. Intent (spike probes exercise the lib component in a real browser) met |
| 02 | Whole-suite `--list` unchanged (+0) | VERIFIED | `213-02-base/full.list` and `after.list` both 1018 tests |
| 03 | OpinionQuestionInput keeps in-progress ranking per question.id; valid set synchronously before onChange | VERIFIED | `currentRanking` seeded in the `question.id` effect; `valid = computeRankingValid(ids)` before `onChange?.(…)`; `BoundValidHarness` tests l.106-160 |
| 03 | Every Input kind-enumerating test covers `ranking` | VERIFIED | `Input.described` and `Input.focusReturn` gained a `ranking` entry |
| 03 | Targeted runs voter-journey, contestant-journey, perm-candidate-editing, a11y-smoke, contestant-a11y-scan green at +0; closing full run green at 212-full + 0 | VERIFIED | 4/4, 7/7, 820/820, 22/22, 51/51 at `f8431f4b7`, equal to `213-03-base/*.list`; `213-full` 1018/1018, exit 0, no VOID marker, equal to `212-full` (1018) and `full-at-run-head.list` (1018). Commits after `f8431f4b7` touch only `.planning/` |
| 03 | Generated docs include RankingInput and RankNumber; components skill names RankingInput | VERIFIED | `apps/docs/.../generated/components/ranking/{RankingInput,RankNumber}/+page.md`; `.claude/skills/components/SKILL.md` l.98 |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/src/lib/utils/orderedSelection.svelte.ts` | VERIFIED | 146 lines; exports class and both option types; `max` present; imported by `Input.svelte`, `RankingInput.svelte`, `sortable.svelte.ts` |
| `apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts` | VERIFIED | Passes |
| `apps/frontend/src/lib/components/ranking/RankingInput.svelte` | VERIFIED | 389 lines (min 150); wired from `Input.svelte` and `OpinionQuestionInput.svelte` |
| `apps/frontend/src/lib/components/ranking/RankingInput.type.ts` | VERIFIED | `RankingInputProps` |
| `apps/frontend/src/lib/components/ranking/RankNumber.svelte` | VERIFIED | Used by `RankingInput` and the stashed `RankingCompare` |
| `apps/frontend/src/lib/components/ranking/sortable.svelte.ts` | VERIFIED | Exports `createPointerSortable`, `visibleGap`, `Sortable` |
| `apps/frontend/src/lib/components/ranking/index.ts` | VERIFIED | Barrel |
| `.../probes/probe-dragfix-044.mjs` + output | VERIFIED | Output JSON beside it, `errors: []` |
| `apps/frontend/src/lib/components/input/Input.type.ts` | VERIFIED | `type: 'ranking'` arm |
| `Input.ranking.svelte.test.ts`, `OpinionQuestionInput.svelte.test.ts`, `__tests__/BoundValidHarness.svelte` | VERIFIED | Pass |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `Input.svelte` | `orderedSelection.svelte.ts` | `new OrderedSelection<AnyChoice>` → `SelectMultiplePart` props | WIRED |
| `RankingInput.svelte` | `orderedSelection.svelte.ts` | `new OrderedSelection` with `ordered: true`, `removable: !completeRequired`, `max: bounds.max` | WIRED |
| `RankingInput.svelte` | `sortable.svelte.ts` | `createPointerSortable(selection, …)`, `handle`/`zone` attachments | WIRED |
| `RankingInput.svelte` | `liveAnnouncer.svelte.ts` | `createLiveAnnouncer()` rendered in `ranking-status` | WIRED |
| `RankingInput.svelte` | `@openvaa/data` | `getEffectiveRankingBounds(options.length, min, max)` (no local copy) | WIRED |
| `QuestionInput.svelte` | `Input.svelte` | `INPUT_TYPES` → `'ranking'`; `isPreferenceOrderQuestion` branch before `isChoiceQuestion` | WIRED |
| `Input.svelte` | `RankingInput.svelte` | `type === 'ranking'` branch, `min={minItems} max={maxItems}`, `aria-labelledby="{id}-label"` | WIRED |
| `OpinionQuestionInput.svelte` | `RankingInput.svelte` | ranking branch, `valid = question.isAnswered({ value: ids })` before `onChange` | WIRED |
| stash `+page.svelte` | `#lib/components/ranking/index.ts` | demo renders the lib input (route itself removed in Phase 211) | WIRED (adapted) |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| `QuestionInput` ranking | `options`, bounds, value | `question.choices`, `question.effectiveMin/Max`, `answer.value` via `Input.ensureValue` | Yes | FLOWING |
| `OpinionQuestionInput` ranking (answer) | `currentRanking` | `question.ensureValue(answer?.value)` per `question.id` | Yes | FLOWING |
| `OpinionQuestionInput` ranking (display) | `value` | `question.ensureValue(answer?.value)` | Yes | FLOWING |

Saving these answers in the apps is Phases 214/215's scope (CAND-01/02, voter flow), not this phase's.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Targeted unit tests (OrderedSelection, ranking dir, Input reorder/selectMultiple/keyboard/ranking/described/focusReturn, QuestionInput, OpinionQuestionInput) | `npx vitest run …` in `apps/frontend` | 13 files, 206 tests passed | PASS |
| Type check | `npx svelte-check --threshold error` | 2686 files, 0 errors, 0 warnings | PASS |
| E2E evidence (not re-run, per instructions) | `tests/e2e-runs/213-*/summary.json` | All exit 0, no VOID, counts equal to base lists; `213-full` 1018/1018 at `f8431f4b7` | PASS |

### Probe Execution

The phase's probes are Playwright scripts that need a dev server serving a temporary spike route (removed in Phase 211). Starting servers is outside this verifier's limits, so they were not re-run here. Their recorded outputs in `probes/` were read: 041 `lostFocus: 0`, 042 matches the required mouse/touch/swipe behaviours, 044 `errors: []`, no ghosts left, no change after fling or Escape. **Not re-run by the verifier.**

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| INPUT-01 | 213-02, 213-03 | Rank by tap/Enter, Move up/down, drag with mouse/pen/touch; drag never the only way | SATISFIED | SC1, SC5 |
| INPUT-02 | 213-02, 213-03 | Every action announced with the quoted texts; focus never to body | PARTIAL | Focus and announcement mechanism satisfied; en text "more to rank" differs from the quoted "left to rank" |
| INPUT-03 | 213-02, 213-03 | Remove for partial, Start over for complete | SATISFIED | SC3 |
| INPUT-04 | 213-01, 213-03 | One `OrderedSelection`; existing tests unchanged | SATISFIED | SC4 |

All four phase IDs appear in plan frontmatter; REQUIREMENTS.md maps no other ID to Phase 213 (INPUT-05 maps to Phase 216). No orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase source files) | — | TBD/FIXME/XXX/TODO/HACK | none found | — |
| `sortable.svelte.ts` | 173, 180, 233-238 | REVIEW WR-01: a stale `suppressClickOn` can swallow a later keyboard click on a pool row | Warning | Reachable only if no click reaches the captured node after a cancelled pool-row drag (a `setPointerCapture` failure or an engine that targets the click elsewhere). With capture in place the click goes to the node and clears the flag. It does not defeat SC1/SC2 in the paths the probes and tests drive, but a `detail === 0` guard is cheap |
| `RankingInput.svelte`, `RankNumber.svelte` | 243-246, 323, 342 | REVIEW WR-02: locked/display rank not exposed to AT (`list-none` without `role="list"`, `RankNumber` `aria-hidden`) | Warning | Not part of this phase's SCs; it falls under INPUT-05 (Phase 216: axe + VoiceOver). Carry it there |
| `Input.svelte`, `QuestionInput.svelte` | 224-228, 108-114 | REVIEW WR-03: required badge clears after the first pick of a ranking below min; no `warnUnmetConstraint` on the info path | Warning | SC5 (rendering with choices and bounds) holds. This affects the info-question answering UX that Phase 214 (CAND-02) owns. A unit test currently codifies the badge behaviour |
| `OpinionQuestionInput.svelte` | 192-217 | REVIEW WR-04: ranking branch forwards only `data-testid`, not `disabled`/`class`/ARIA | Warning | Latent, because no caller passes `disabled` today |
| `rankingTestHarness.svelte.ts` | 6 | REVIEW IN-08: test harness beside production code imports `vitest` | Info | Not exported from the barrel |

### Human Verification Required

Not blocking for this phase; recorded for Phase 216 (INPUT-05), which owns them:

1. **Real touch device**: on a phone, drag a ranked row by its handle, tap a pool row, and swipe on the pool. Expected: the handle drags, a tap adds, a swipe scrolls. Synthetic touch in the probes is not a real device.
2. **VoiceOver desktop and iOS**: hear every announcement after the focused control's name, including in locked/display rendering (see WR-02).

### Gaps Summary

The phase goal is substantively achieved. There is one shared `OrderedSelection` class. The accessible `RankingInput` has button equivalents for every drag, Remove/Start over per bounds, announcements, and focus management. Both dispatchers are wired to it. The unit tests, type check, targeted E2E runs and the closing full run (1018/1018, +0) are green.

The one gap is a contract-wording deviation. INPUT-02, ROADMAP SC2 and D-10 quote the remaining-ranks sentence as "K left to rank.". The English message ships "K more to rank.", and the 213-02 summary mislabels this as a D-10 decision. The meaning is the same, so the fix is either a one-line change to `apps/frontend/messages/en/components.json` (`components.ranking.left`) or an operator override:

```yaml
overrides:
  - must_have: "Each action is announced as \"Added X at rank N of M. K left to rank.\", \"Moved X to rank N of M.\" or \"Removed X from the ranking.\""
    reason: "The English remaining-ranks sentence reads \"K more to rank.\" — same meaning, chosen wording"
    accepted_by: "{name}"
    accepted_at: "{ISO timestamp}"
```

REVIEW warnings WR-01..WR-04 do not defeat any of this phase's must-haves. WR-02 belongs to Phase 216 (INPUT-05), and WR-03/IN-07 belong to Phase 214's answering and saving. WR-01 and WR-04 are cheap hardening the operator may want before Phases 214/215 build on the input.

---

_Verified: 2026-12-10T18:34:18Z_
_Verifier: Claude (gsd-verifier)_
