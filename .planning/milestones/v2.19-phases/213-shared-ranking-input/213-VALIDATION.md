---
phase: "213"
slug: "shared-ranking-input"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-09"
validated: "2026-12-11"
---

# Phase 213 — Validation Strategy

> Per-phase validation contract. Source: `213-RESEARCH.md` § Validation Architecture (requirement → test map, E2E project table, Wave 0 gaps).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest + jsdom (frontend); Playwright for E2E and the recorded probes |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/lib/utils/orderedSelection src/lib/components/ranking src/lib/components/input src/lib/components/questions` |
| **Full suite command** | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |
| **Estimated runtime** | ~6 s quick; E2E full ~60 min |

## Sampling Rate

- **After every task commit:** the quick run, scoped to the touched directory
- **After every plan:** the full suite command; 213-01 targeted `perm-candidate-editing` + `contestant-journey`; 213-02 the recorded probe re-run; 213-03 targeted `voter-journey`, `contestant-journey`, `perm-candidate-editing`, `a11y-smoke`, `contestant-a11y-scan`, then the full E2E run
- **Before `/gsd-verify-work`:** everything green; E2E total = 1018 + the deltas 211/212 recorded
- **Max feedback latency:** 10 seconds (unit)

## Per-Task Verification Map

From `213-RESEARCH.md` § Phase Requirements → Test Map. INPUT-04's existing `Input.reorder`, `Input.selectMultiple` and `Input.selectMultipleKeyboard` tests pass unedited.

| Req | Behavior | Type | File / command | Status |
|-----|----------|------|----------------|--------|
| INPUT-04 | Class: split, order, add-at-index, move clamping, remove refusal, complete, `max` refusal, `clear()` | unit | `apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts` | ✅ green |
| INPUT-04 | `select-multiple` unchanged on the class | component | `Input.reorder`, `Input.selectMultiple`, `Input.selectMultipleKeyboard` (unedited) | ✅ green |
| INPUT-04 | Ordered choices in the browser | E2E | `perm-candidate-editing` (`ordered-choices.spec.ts`), `contestant-journey` | ✅ green (`216-full`) |
| INPUT-01 | Tap/Enter on pool adds; move buttons reorder; disabled at ends; locked has no controls | component | `src/lib/components/ranking/RankingInput.svelte.test.ts`, `RankingInput.bounds.svelte.test.ts` | ✅ green |
| INPUT-01 | Drag mechanics (threshold, swallowed click, cancel paths, touch rule, `visibleGap`, 24 px tolerance) | unit (jsdom) | `src/lib/components/ranking/sortable.svelte.test.ts`, `RankingInput.drag.svelte.test.ts` | ✅ green |
| INPUT-01 | **Real-mouse drag in a browser**: a pool choice into the top gap, a ranked row by its handle below the last row | E2E | `tests/tests/specs/voter/voter-journey.spec.ts` (`expectRankingReorderedByMouseDrag`, added 2026-12-11) | ✅ green (red under a drag-threshold mutation first) |
| INPUT-01 | Real touch: handle drags, pool swipe scrolls, pool tap adds | probe (recorded) | `probes/probe-042.mjs`, `probes/swipe-probe-042.mjs` (recorded outputs; the spike route they drove is gone) | manual-only, see below |
| INPUT-01 | Dispatch: `QuestionInput` and `OpinionQuestionInput` render the ranking input, never checkboxes or the unsupported message | component | `src/lib/components/input/Input.ranking.svelte.test.ts`, `QuestionInput.svelte.test.ts`, `src/lib/components/questions/OpinionQuestionInput.svelte.test.ts` | ✅ green |
| INPUT-02 | Every announcement text (keys + params), focus target after every action, never `body`, never a heading | component (fake timers) | `RankingInput.svelte.test.ts`; `Input.focusReturn`, `Input.described` | ✅ green |
| INPUT-02 | Keyboard ranking announced and focused in the browser | E2E | voter and contestant journeys (Enter on the pool, Move up, Remove) | ✅ green |
| INPUT-03 | Remove only when partial; Start over only when complete-required, ranked, unlocked; Start over → `[]`, focus first pool item | component | `RankingInput.svelte.test.ts` | ✅ green |
| INPUT-03 | `valid` synchronous in the opinion branch; display mode locked rendering | component | `OpinionQuestionInput.svelte.test.ts` | ✅ green |
| (all) | Strings in 7 locales | unit | `translations.test.ts` and the i18n gates | ✅ green |
| (all) | No regression anywhere | E2E full | `216-full` 1027/1027; the milestone's closing run | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

## Wave 0 Requirements

- [x] `apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts` — moved, plus `max`/`clear`
- [x] `apps/frontend/src/lib/components/ranking/sortable.svelte.test.ts`
- [x] `apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts`
- [x] `apps/frontend/src/lib/components/input/Input.ranking.svelte.test.ts`
- [x] `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts`
- [x] Edits to `Input.focusReturn.svelte.test.ts` and `Input.described.svelte.test.ts`
- [x] Probe copies under the phase directory

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver walk of the input | INPUT-05 | Screen-reader output is not machine-observable in this suite | Deferred by operator ruling 2026-12-11: `.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md` |
| Real-device touch: a ranked row's handle drags, a pool swipe scrolls, a pool tap adds (INPUT-01's touch half) | INPUT-01 | The jsdom tests pin the pointer-type rules; real touch was recorded by probe 042 against a spike route since removed. Emulated touch in Playwright is the follow-up's to evaluate | Steps T1–T6 of `216-VOICEOVER-WALK.md`, in the same deferred todo |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-11 (retroactive `/gsd-validate-phase 213`; operator away, recommended options taken)

## Validation Audit 2026-12-11

Retroactive audit (State A) at the v2.19 milestone audit's tech-debt pass. Every Wave 0 file is on disk; the quick run (`orderedSelection`, `ranking`, `input`, `questions`) passed 33 files, 469 tests. One gap: INPUT-01's real-browser drag rested only on recorded probes whose spike route was removed in Phase 211, so nothing in the suite would catch a drag broken in a browser. The recommended option ("fix all gaps") was taken: the voter journey now drags with a real mouse (`c2aa27606`), seen red in `tests/e2e-runs/v2.19-debt-213-drag-red-r2` (drag threshold raised to 6000 px: the pool drag drops nothing) and green in `v2.19-debt-213-drag-green-r2` (5/5, exit 0). The step adds no test, so the E2E total is unchanged. Real-device touch stays manual, with the deferred INPUT-05 walk.

| Metric | Count |
|--------|-------|
| Gaps found | 2 |
| Resolved | 1 (real-mouse drag, E2E) |
| Escalated | 1 (real-device touch, manual-only, deferred with INPUT-05) |
