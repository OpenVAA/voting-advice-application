---
phase: "215"
slug: "ranking-questions-in-the-voter-app"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-11"
---

# Phase 215 — Validation Strategy

> Per-phase validation contract. Source: `215-RESEARCH.md` § Validation Architecture (requirement → test map, targeted-run set, sampling).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest + jsdom (frontend), with axe-core 4.13.0 for the jsdom axe checks; Playwright for E2E |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run src/lib/components/ranking src/lib/components/infoAnswer src/lib/dynamic-components/entityDetails src/lib/contexts/voter src/lib/i18n` |
| **Full suite command** | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |
| **Estimated runtime** | ~20 s quick; targeted `voter-prefs-tracking` (848 tests) ~40 min; the five small voter projects ~3–6 min each; E2E full ~56 min |

## Sampling Rate

- **After every task commit:** the quick run, scoped to the touched directory
- **After every plan:** typecheck of the frontend; 215-01 targeted `voter-journey` and `contestant-journey` runs (the barrel and the catalogue reach both apps' ranking input); 215-02 the two journey checks red (each under its recorded mutation) then green on `voter-journey`, then one targeted run each of `voter-prefs-tracking`, `a11y-smoke`, `voter-journey-mobile`, `voter-results-redraw`, `cold-entry-dataroot` and `voter-alliance`, the full suite command, then the full E2E run
- **Before `/gsd-verify-work`:** everything green; E2E total = 1018 (`214-full`) + 0
- **Max feedback latency:** 20 seconds (unit)

## Per-Task Verification Map

| Plan | Task | Requirement | Automated command |
|------|------|-------------|-------------------|
| 215-01 | 1 axe helper + `RankingDisplay` | VOTER-03 | `npx vitest run src/lib/components/ranking/RankingDisplay.svelte.test.ts` |
| 215-01 | 2 `RankingCompare` | VOTER-04 | `npx vitest run src/lib/components/ranking/RankingCompare.svelte.test.ts` |
| 215-01 | 3 docs, gates, targeted runs | VOTER-03, VOTER-04 | the plan's verify block over `tests/e2e-runs/215-01-*` |
| 215-02 | 1 `EntityOpinions`, `InfoAnswer`, `EntityInfo` | VOTER-03, VOTER-04 | `npx vitest run src/lib/components/infoAnswer src/lib/dynamic-components/entityDetails` |
| 215-02 | 2 `matchState` | VOTER-02 | `npx vitest run src/lib/contexts/voter/matchState.svelte.test.ts` |
| 215-02 | 3 journey checks | VOTER-01, VOTER-04 | the red and green `voter-journey` run directories |
| 215-02 | 4 docs, gates, targeted runs, full run | all | the plan's verify block |

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/testing/axe.ts` — `expectNoAxeViolations(element)`, jsdom axe with `color-contrast` off (215-01 Task 1)
- [ ] `axe-core` `~4.13.0` declared as a devDependency of `@openvaa/frontend` (215-01 Task 1)

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver reading the comparison table's shared cells by both sides | VOTER-04, INPUT-05 | Screen-reader output is not machine-observable | Phase 216's operator walk |
| Colour contrast of the table headings and cards | VOTER-04 | jsdom has no layout; the classes are the Likert display's and `RankingInput`'s, which the route scans already pass | Phase 216's route-level scans |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending execution
