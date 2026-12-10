---
phase: "214"
slug: "ranking-answers-in-the-contestant-app"
status: draft
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-10"
---

# Phase 214 — Validation Strategy

> Per-phase validation contract. Source: `214-RESEARCH.md` § Validation Architecture (requirement → test map, project closure, sampling).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest + jsdom (frontend); Playwright for E2E |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/lib/contexts/contestant src/lib/contestant src/lib/server/contestant src/routes/contestant` |
| **Full suite command** | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |
| **Estimated runtime** | ~20 s quick; targeted `perm-candidate-editing` (820 tests) ~35 min; E2E full ~42 min |

## Sampling Rate

- **After every task commit:** the quick run, scoped to the touched directory
- **After every plan:** typecheck of the frontend; 214-01 a one-project `contestant-journey` run and one targeted `perm-candidate-editing` run (its closure holds every project that drives the three pages or the store); 214-02 the new journey step red then green on `contestant-journey`, one targeted `perm-candidate-editing` run, the full suite command, then the full E2E run
- **Before `/gsd-verify-work`:** everything green; E2E total = 1018 (`213-full-r2`) + 0
- **Max feedback latency:** 20 seconds (unit)

## Per-Task Verification Map

| Plan | Task | Requirement | Automated command |
|------|------|-------------|-------------------|
| 214-01 | 1 store + autosave `null` | CAND-01 | `npx vitest run src/lib/contexts/contestant/entityUserDataState.svelte.test.ts src/lib/contestant/utils` |
| 214-01 | 2 overview clear | CAND-01, CAND-02 | `npx vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/page.svelte.test.ts"` |
| 214-01 | 3 question page clear | CAND-01, CAND-02 | `npx vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]"` |
| 214-01 | 4 targeted runs | CAND-01 | the plan's verify block over `tests/e2e-runs/214-01-*` |
| 214-02 | 1 profile | CAND-01 | `npx vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile"` |
| 214-02 | 2 progress, preview, context | CAND-01 | `npx vitest run src/lib/contestant/tasks src/lib/server/contestant src/lib/contexts/contestant/contestantContext.svelte.test.ts` |
| 214-02 | 3 journey step | CAND-01 | the red and green `contestant-journey` run directories |
| 214-02 | 4 gates, targeted run, full run | CAND-01, CAND-02 | the plan's verify block |

## Wave 0 Requirements

None: every test file exists; the phase adds cases to them and one step to `contestant-journey.spec.ts`.

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver on the Contestant App's ranking pages | INPUT-05 | Screen-reader output is not machine-observable | Phase 216's operator walk |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending execution
