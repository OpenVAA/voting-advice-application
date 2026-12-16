---
phase: "215"
slug: "ranking-questions-in-the-voter-app"
status: validated
nyquist_compliant: true
wave_0_complete: true
created: "2026-12-11"
validated: "2026-12-11"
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

| Plan | Task | Requirement | Automated command | Status |
|------|------|-------------|-------------------|--------|
| 215-01 | 1 axe helper + `RankingDisplay` | VOTER-03 | `npx vitest run src/lib/components/ranking/RankingDisplay.svelte.test.ts` | ✅ green |
| 215-01 | 2 `RankingCompare` | VOTER-04 | `npx vitest run src/lib/components/ranking/RankingCompare.svelte.test.ts` | ✅ green |
| 215-01 | 3 docs, gates, targeted runs | VOTER-03, VOTER-04 | `215-01-voter-journey-r2` 4/4, `215-01-contestant-journey-r2` 7/7 | ✅ green |
| 215-02 | 1 `EntityOpinions`, `InfoAnswer`, `EntityInfo` | VOTER-03, VOTER-04 | `npx vitest run src/lib/components/infoAnswer src/lib/dynamic-components/entityDetails` | ✅ green |
| 215-02 | 2 `matchState` | VOTER-02 | `npx vitest run src/lib/contexts/voter/matchState.svelte.test.ts`; in the browser, `voter-journey` › `ranking matching` (Phase 216) | ✅ green |
| 215-02 | 3 journey checks | VOTER-01, VOTER-04 | `expectRankingQuestionAndAdvance`, `expectClearedRankingDeletedAndRestored` and the comparison checks in `voter-journey.spec.ts`, red under their mutations (`215-02-journey-red-*`) then green | ✅ green |
| 215-02 | 4 docs, gates, targeted runs, full run | all | `215-full` 1018/1018; `216-full` 1027/1027 | ✅ green |

## Wave 0 Requirements

- [x] `apps/frontend/src/lib/testing/axe.ts` — `expectNoAxeViolations(element)`, jsdom axe with `color-contrast` off (215-01 Task 1)
- [x] `axe-core` `~4.13.0` declared as a devDependency of `@openvaa/frontend` (215-01 Task 1)

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| VoiceOver reading the comparison table's shared cells by both sides | VOTER-04, INPUT-05 | Screen-reader output is not machine-observable in this suite; the cells' accessible names are pinned by `RankingCompare.svelte.test.ts` | Steps M10–M13 of `216-VOICEOVER-WALK.md`, deferred by operator ruling 2026-12-11 (`.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`) |
| Colour contrast of the table headings and cards | VOTER-04 | jsdom has no layout | Automated since Phase 216: the `voter-detail-drawer-opinions` axe scan in `a11y-smoke`, light and dark |

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-11 (retroactive `/gsd-validate-phase 215`; operator away, recommended options taken)

## Validation Audit 2026-12-11

Retroactive audit (State A) at the v2.19 milestone audit's tech-debt pass. Wave 0 is complete: `apps/frontend/src/lib/testing/axe.ts` exists and `axe-core` `~4.13.0` is a devDependency of `@openvaa/frontend`. The quick run (`ranking`, `infoAnswer`, `entityDetails`, `contexts/voter`) passed 13 files, 133 tests on 2026-12-11. Every requirement's browser half is green in `216-full`. The colour-contrast row is now automated by Phase 216's route scan; the VoiceOver row stays manual with the deferred INPUT-05 walk.

| Metric | Count |
|--------|-------|
| Gaps found | 0 |
| Resolved | 0 |
| Escalated | 0 |
