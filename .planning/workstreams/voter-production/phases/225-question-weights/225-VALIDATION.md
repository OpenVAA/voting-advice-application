---
phase: 225
slug: question-weights
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-20
---

# Phase 225 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (matching, app-shared: node; frontend: jsdom with `mount` and `expectNoAxeViolations`), Playwright (targeted and throwaway runs only) |
| **Config file** | package vitest defaults, `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <workspace> vitest run <path>` for the task's test file |
| **Full suite command** | `yarn test:unit` (unit only; no full E2E in this phase, Phase 229 makes it) |
| **Estimated runtime** | quick < 30 s; unit suite ~6 min; each targeted project run 3-25 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest file(s) (`<automated>` in each task).
- **After every plan:** the touched workspace's `vitest run`, `svelte-check` (`yarn workspace @openvaa/frontend check`) for frontend plans, scoped lint.
- **E2E (operator standing rule 2026-12-18):** no full suite and no new canonical tests. Plans 01-09 need no browser run (mount tests settle every component and state question). Plan 10 runs one throwaway spec on the `perm-branding` dataset (pulling the perm anchor with `voter-journey` and `contestant-journey`) and the existing projects `a11y-smoke`, `voter-journey-mobile`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-alliance` against `223-full`'s per-project counts. No CI evidence push.
- **Before `/gsd:verify-work`:** plan 10's gates, throwaway run and targeted runs green.
- **Max feedback latency:** 60 s for task-level checks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 225-01-01 | 01 | 1 | WEIGHT-03/04 | T-225-01 | default weights byte-identical (golden) | unit | `yarn workspace @openvaa/matching vitest run tests/space.test.ts tests/algorithms.test.ts` | ✅ extend | ⬜ pending |
| 225-01-02 | 01 | 1 | WEIGHT-04 | — | N/A | docs + build | `yarn build --filter=@openvaa/matching && yarn workspace @openvaa/matching vitest run` | ✅ | ⬜ pending |
| 225-02-01 | 02 | 1 | WEIGHT-01/05 | T-225-02 | rejection table for custom lists | unit | `yarn workspace @openvaa/app-shared vitest run src/settings/questionWeights.test.ts` | ❌ created in task | ⬜ pending |
| 225-02-02 | 02 | 1 | WEIGHT-01/05 | T-225-02/03 | bad member parses as absent, siblings kept | unit | `yarn workspace @openvaa/app-shared vitest run && yarn build --filter=@openvaa/app-shared` | ✅ extend | ⬜ pending |
| 225-03-01 | 03 | 1 | WEIGHT-01 (D-10) | T-225-04 | strict attributes, sensitive | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics src/lib/server/analytics` | ✅ extend | ⬜ pending |
| 225-03-02 | 03 | 1 | WEIGHT-01 (D-10) | — | N/A | docs + catalogue test | `yarn workspace @openvaa/frontend vitest run src/lib/analytics/eventCatalogue.test.ts && yarn format:check` | ✅ extend | ⬜ pending |
| 225-04-01 | 04 | 1 | WEIGHT-07 | T-225-05 | arrows never confirm | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions/QuestionChoices.svelte.test.ts` | ✅ extend | ⬜ pending |
| 225-04-02 | 04 | 1 | WEIGHT-07 | — | N/A | mount | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions && yarn workspace @openvaa/frontend check` | ✅ extend | ⬜ pending |
| 225-04-03 | 04 | 1 | WEIGHT-07 | T-225-08 | load untouched | check + route tests | `yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend vitest run "src/routes/(voters)"` | ✅ | ⬜ pending |
| 225-05-01 | 05 | 2 | WEIGHT-02 | T-225-06 | stored values validated on read | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter/questionWeightState.svelte.test.ts` | ❌ created in task | ⬜ pending |
| 225-05-02 | 05 | 2 | WEIGHT-03/05 | — | weights never count as answers | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts && yarn workspace @openvaa/frontend check` | ✅ extend | ⬜ pending |
| 225-06-01 | 06 | 2 | WEIGHT-01 | — | N/A | unit + catalogue parity | `yarn workspace @openvaa/frontend vitest run src/lib/utils/questionWeights.test.ts src/lib/i18n` | ❌ created in task | ⬜ pending |
| 225-06-02 | 06 | 2 | WEIGHT-01/06/07 | T-225-07 | labels as text | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions/QuestionWeightInput.svelte.test.ts` | ❌ created in task | ⬜ pending |
| 225-07-01 | 07 | 3 | WEIGHT-01/05/07 | T-225-08 | no load change, no new VT name | check + route tests | `yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend vitest run "src/routes/(voters)" src/lib/utils/viewTransition` | ✅ | ⬜ pending |
| 225-07-02 | 07 | 3 | WEIGHT-01 (D-08) | — | N/A | mount | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/introSteps` | ✅ extend | ⬜ pending |
| 225-08-01 | 08 | 3 | WEIGHT-06 | — | N/A | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/entityDetails` | ✅ extend | ⬜ pending |
| 225-09-01 | 09 | 4 | all | — | N/A | docs | `yarn format:check` | ✅ extend | ⬜ pending |
| 225-09-02 | 09 | 4 | all | — | N/A | docs | `yarn workspace @openvaa/docs generate:docs && yarn workspace @openvaa/docs validate:links` | ✅ | ⬜ pending |
| 225-10-01 | 10 | 5 | all | — | N/A | gates | `yarn build && yarn lint:check && yarn format:check && yarn workspace @openvaa/frontend check && yarn test:unit` + every `assert:*` | ✅ | ⬜ pending |
| 225-10-02 | 10 | 5 | WEIGHT-01..07 | T-225-06/09 | tampered weight ignored; row restored | e2e throwaway | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/225-throwaway --no-db-reset --no-watch --project perm-branding` (uncommitted specMatch + workers widening) | ❌ written, run, parked | ⬜ pending |
| 225-10-03 | 10 | 5 | all | — | N/A | e2e targeted | five `tests/scripts/e2e-run.sh … --project <p>` runs | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements; every new test file is created red-first by the task that adds its code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Both radiogroups with VoiceOver and NVDA (names, descriptions, arrow selection announced, no advance) | WEIGHT-07 | screen-reader output is not asserted headless; Phase 229's accessibility sign-off covers the changed voter flows | On staging after the next deploy, enable `half-normal-double` for a test project, answer two questions by keyboard with VoiceOver (Safari) and NVDA (Firefox) |
