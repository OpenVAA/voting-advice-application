---
phase: 199
slug: correctness-fixes
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-11-28
---

# Phase 199 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 5.0.2 (jsdom, `globals: true`) for unit and component tests; Playwright 1.63.0 for E2E |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>` (e.g. `src/lib/components/input/Input.selectMultiple.svelte.test.ts`), plus `yarn workspace @openvaa/frontend check` (svelte-check) for `.svelte` edits |
| **Full suite command** | Unit: `yarn test:unit`. Targeted E2E per plan: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-<plan>-<project> --no-db-reset --no-watch --project <p>`. Full E2E (final plan only): `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` |
| **Estimated runtime** | Quick: < 30 s. Targeted E2E: a few minutes per project. Full E2E: ~42 min on this host with `E2E_SLOW_HOST=1` |

Docker is not started at boot: run `openvaa-stack-up` from the repo root before each E2E run. E2E runs share one Supabase stack, so browser-proof runs are serial even when plans run in parallel.

---

## Sampling Rate

- **After every task commit:** `cd apps/frontend && yarn vitest run <touched test files>` (< 30 s), plus `yarn workspace @openvaa/frontend check` for `.svelte` edits
- **After every plan:** each new or rewritten E2E test red first, then green, in its own project; then one targeted green run per affected project after the plan's last code commit (the wrapper keeps only its last `--project`); record the project test-count deltas and title pins against the last full run
- **Before `/gsd:verify-work`:** one complete full-suite E2E run in the final plan, after Phase 197 (PERF-05) is green, judged against the last full run with the summed deltas; then scan that run's dev-server log for the FIX-06 `reading 'map'` line (expect 0). `yarn test:unit` green
- **Max feedback latency:** 30 seconds (unit/component); E2E is per plan, never per task

A red or "did not run" test in a targeted run blocks the plan. A run that exits 8 with `VOID-host-suspend.txt` is not evidence; run again under a new `--run-dir`.

---

## Per-Task Verification Map

Task ids are final (plans 199-01 … 199-07). Plans 01, 02, 03, 05, 06 are wave 1; 04 is wave 2 (shares `contestant-journey.spec.ts` with 02); 07 is wave 3 (closing full run, gated on Phase 197).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 199-01-01 | 01 | 1 | FIX-05 | T-199-01 | Load calls `depends(CONTESTANT_ENTITY_DEPENDENCY)`; still no tracked `url`, no `route`, only the two entity params | unit | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.tracking.test.ts"` | ✅ extend | ⬜ pending |
| 199-01-02 | 01 | 1 | FIX-05 | T-199-02, T-199-03 | `afterNavigate` invalidates inside one entity; not on `enter`, another entity or a param-only same-route change; identical data applies nothing; a failed background refresh keeps the last good data | component | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/"` | ✅ extend | ⬜ pending |
| 199-01-03 | 01 | 1 | FIX-05 | T-199-01 | Three `follow:` tests (nomination added, removed, answers changed) red between Tasks 1 and 2, green after; regression projects green | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-perm-unnominated-entities --no-db-reset --no-watch --project perm-unnominated-entities` (+ `perm-contestant-nominations`, `contestant-journey`) | ✅ spec, ❌ new tests | ⬜ pending |
| 199-02-01 | 02 | 1 | FIX-06 | T-199-04 | Prop change after mount with no value does not throw (ordered, unordered); unknown ids dropped | component | `cd apps/frontend && yarn vitest run src/lib/components/input/` | ❌ W0 (created in task) | ⬜ pending |
| 199-02-02 | 02 | 1 | FIX-06 | — | Journey profile steps raise no `reading 'map'` error | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-02-contestant-journey --no-db-reset --no-watch --project contestant-journey` | ✅ extend | ⬜ pending |
| 199-03-01 | 03 | 1 | FIX-07 | — | Profile phone tests at 320/390, translations hidden and shown; red at 320 | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-red --no-db-reset --no-watch --project contestant-entry-phone` | ✅ spec, ❌ new tests | ⬜ pending |
| 199-03-02 | 03 | 1 | FIX-07 | T-199-06 | Rows fit; label stays in the a11y tree; 1280 px layout measured unchanged | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-contestant-entry-phone --no-db-reset --no-watch --project contestant-entry-phone` (+ `contestant-journey`, `perm-organization-editing`) | ✅ | ⬜ pending |
| 199-04-01 | 04 | 2 | FIX-08 | T-199-07 | Escape closes and returns focus; nothing when closed, `defaultPrevented` or under an open modal | component | `cd apps/frontend && yarn vitest run src/lib/layouts/main/ src/lib/components/modal/` | ✅ extend | ⬜ pending |
| 199-04-02 | 04 | 2 | FIX-08 | — | Journey closes the drawer with Escape, focus on `nav-menu-toggle` | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-04-contestant-journey --no-db-reset --no-watch --project contestant-journey` (+ `perm-1e1cg1co`, `perm-disable-election-1co`, `voter-journey-mobile`) | ✅ extend | ⬜ pending |
| 199-05-01 | 05 | 1 | FIX-09 | T-199-08 | Two links → two anchors; invalid and hostile items render no link and no handler attribute (red) | component | `cd apps/frontend && yarn vitest run src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 199-05-02 | 05 | 1 | FIX-09 | T-199-08 | Same tests green; consumers green | component + E2E | `cd apps/frontend && yarn vitest run src/lib/components/infoAnswer/` (+ `--project voter-journey`, `--project contestant-journey`) | ✅ | ⬜ pending |
| 199-06-01 | 06 | 1 | FIX-10 | T-199-11 | Omitted param → no `undefined` on the Paraglide path | unit | `cd apps/frontend && yarn vitest run src/lib/i18n/` | ❌ W0 (created in task) | ⬜ pending |
| 199-06-02 | 06 | 1 | FIX-10 | T-199-10 | Overrides: no raw `{x}`; parse/format error or missing date → `undefined` (fallback); catalogue guard over every compiled message | unit + E2E | `cd apps/frontend && yarn vitest run src/lib/i18n/` (+ `--project perm-localisation-positive`, `--project voter-journey`) | ✅ rewrite one case | ⬜ pending |
| 199-07-01 | 07 | 3 | all | T-199-13 | Gate: Phase 197 green, SUMMARYs 01-06 present | check | `grep -E "^GATE=(open|waiting-for-197)$" evidence/199-07-full-run.md` | ❌ created in task | ⬜ pending |
| 199-07-02 | 07 | 3 | all | T-199-13, T-199-14 | Full run green and reconciled (+3 perm-unnominated-entities, +4 contestant-entry-phone); 0 `reading 'map'` in the dev-server log; unit suite green | E2E (full) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts` plus a harness `.svelte` under `apps/frontend/src` that spreads a `$derived` props object into `Input` (FIX-06)
- [ ] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (FIX-09)
- [ ] `apps/frontend/src/lib/i18n/tests/wrapper.test.ts` (FIX-10)
- No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
None. The 1280 px multi-text layout, the one manual item of the draft, is measured by a scratch Playwright probe in 199-03 Task 2 (field and buttons on one line, no overflow), with the numbers recorded in its SUMMARY.

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (each new test file is created red in the first task of its plan)
- [x] No watch-mode flags (`--no-watch` on every wrapper run; `vitest run`)
- [x] Feedback latency < 30s (unit/component)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned 2026-11-28
