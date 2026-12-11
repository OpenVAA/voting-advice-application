---
phase: "211"
slug: "ranking-answers-in-the-data-model-and-matching"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-09"
validated: "2026-12-11"
---

# Phase 211 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `211-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (every workspace); Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `packages/{core,data,matching}/vitest.config.ts`; `apps/frontend/vitest.config.ts` |
| **Quick run command** | `yarn turbo run test:unit --filter=@openvaa/core --filter=@openvaa/data --filter=@openvaa/matching` |
| **Full suite command** | `yarn test:unit` (needs the local stack running) |
| **Estimated runtime** | ~3 s packages; ~30 s frontend unit; E2E full ~60 min |

---

## Sampling Rate

- **After every task commit:** the package quick run for the touched package(s) plus `yarn turbo run typecheck --filter=<pkg>`
- **After every plan wave:** quick run for all three packages, the frontend subset (`cd apps/frontend && npx vitest run src/lib/utils/matching src/lib/components/input`), `yarn assert:comment-hygiene`, the plan's targeted E2E
- **Before `/gsd-verify-work`:** `yarn test:unit`, `yarn lint:check`, `yarn format:check`, and the full E2E run (expected 1018/1018) green
- **Max feedback latency:** 30 seconds (unit)

---

## Per-Task Verification Map

Filled by the planner from the requirement → test map below; every task carries an `<automated>` command.

| Req | Behavior | Type | File | Status |
|-----|----------|------|------|--------|
| MATCH-01 | Helper vectors, n = 2 scalar, `[]`/missing → all-missing, dimension count | unit | `packages/core/src/matching/preferenceOrder.test.ts` | ✅ green |
| MATCH-01 | Data class and example class equal the helper for every top-k at n = 5 | unit | `preferenceOrderQuestion.test.ts`, `rankedPreference.test.ts` | ✅ green |
| DATA-01 | Loads into `DataRoot`; matchable; dimensions; neither bound → only a complete ranking `isAnswered`; constructor throws/clamps | unit | `packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts` | ✅ green |
| DATA-01 | `isMultipleChoiceQuestion(ranking) === false` (seen red against a widened guard) | unit | `packages/data/src/utils/typeGuards.test.ts` | ✅ green |
| DATA-01 | `QuestionInput` never renders the checkbox for a ranking. Phase 211 pinned the unsupported message; Phase 213 replaced it with the `ranking` kind of `Input`, which the same file now pins (no multi-select, no unsupported message) | component | `apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts` | ✅ green |
| DATA-02 | Stale ids dropped in order; duplicate/malformed/`[]` → missing; out-of-bounds still normalises, `isAnswered` false | unit | `preferenceOrderQuestion.test.ts` | ✅ green |
| DATA-03 | `formatAnswer` gives labels in rank order | unit | `packages/data/src/root/dataRoot.test.ts` | ✅ green |
| MATCH-02 | Worked numbers; n = 4 exhaustive Kendall; n = 5 every top-k penalty-½ | unit | `packages/matching/tests/rankedPreference.test.ts` | ✅ green |
| MATCH-03 | 0.2083 / 0.1944 / one SubMatch 0.1667; no diff under `space/ distance/ missingValue/ match/` | unit + diff | same; `git diff --stat 4fb9844d1~1..HEAD -- packages/matching/src/{space,distance,missingValue,match}` is empty (2026-12-11) | ✅ green |
| MATCH-04 | `[]` + Likert → Likert-only; `[]`-only → "Reference has no answers…" (red first) | unit | `packages/matching/tests/algorithms.test.ts` | ✅ green |
| MATCH-04 | Real data multiple-choice `[]` and stale id → results from the other answer (red first) | unit | `apps/frontend/src/lib/utils/matching/allMissingReference.test.ts` | ✅ green |
| MATCH-05 | Borda outputs, ties, truncation; imputation branch (WR-01 ruling: partial order, ends before the first tie) | unit | `borda.test.ts`, `imputeParentAnswers.test.ts` | ✅ green |
| all | No regression | E2E | targeted runs (211-CONTEXT D-17), closing full run `211-full`; milestone baseline `216-full` 1027/1027 | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `packages/core/src/matching/preferenceOrder.test.ts` — MATCH-01
- [x] `packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts` — DATA-01/02
- [x] `packages/matching/tests/rankedPreference.test.ts` — MATCH-01/02/03
- [x] `apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts` — D-07
- [x] `apps/frontend/src/lib/utils/matching/borda.test.ts` and the real-class MATCH-04 test — MATCH-04/05

No framework installs needed.

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-11 (retroactive `/gsd-validate-phase 211`; operator away, recommended options taken)

---

## Validation Audit 2026-12-11

Retroactive audit (State A) at the v2.19 milestone audit's tech-debt pass. Every requirement of the map has its test file on disk, and each was run green on 2026-12-11: core `preferenceOrder` 11/11; data `preferenceOrderQuestion`, `typeGuards`, `dataRoot` 52/52; matching `rankedPreference`, `algorithms` 33/33; frontend `utils/matching` (7 files, incl. `allMissingReference`, `borda`, `imputeParentAnswers`) and `QuestionInput.svelte.test.ts` 50/50. MATCH-03's no-diff invariant re-checked against the phase's first commit.

| Metric | Count |
|--------|-------|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
