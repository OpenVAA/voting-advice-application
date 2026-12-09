---
phase: "213"
slug: "shared-ranking-input"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-09"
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

See `213-RESEARCH.md` § Phase Requirements → Test Map; the planner gives every task an `<automated>` command from it. INPUT-04's existing `Input.reorder`, `Input.selectMultiple` and `Input.selectMultipleKeyboard` tests pass unedited.

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts` — moved, plus `max`/`clear`
- [ ] `apps/frontend/src/lib/components/ranking/sortable.svelte.test.ts`
- [ ] `apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts`
- [ ] `apps/frontend/src/lib/components/input/Input.ranking.svelte.test.ts`
- [ ] `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts`
- [ ] Edits to `Input.focusReturn.svelte.test.ts` and `Input.described.svelte.test.ts`
- [ ] Probe copies under the phase directory

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver walk of the input | INPUT-05 | Screen-reader output is not machine-observable | Phase 216's operator walk |

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
