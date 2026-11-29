---
phase: 199
slug: correctness-fixes
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-28
completed: 2026-11-29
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
| **Full suite command** | Unit: `yarn test:unit`. Targeted E2E per plan: `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-<plan>-<project> --no-db-reset --no-watch --project <p>`. Full E2E (final plan only): `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` |
| **Estimated runtime** | Quick: < 30 s. Targeted E2E: a few minutes per project. Full E2E: ~42 min on this host with `E2E_SLOW_HOST=1` |

Docker is not started at boot: run `openvaa-stack-up` from the repo root before each E2E run. E2E runs share one Supabase stack, so browser-proof runs are serial even when plans run in parallel.

**E2E serialisation (workstream convention, every phase of `contestant-production`):** every `tests/scripts/e2e-run.sh` call, every `yarn db:reset` / `openvaa-stack-up`, and every red-step `git stash` … restore (or `git show <rev>:<file> >` … `git checkout`) of a source file a dev server serves runs as `flock "$HOME/.openvaa-e2e.lock" <command>`; a red step's swap, run and restore go inside one locked `bash -c '…'`. Plans keep their waves; the lock serialises their browser runs (fixed port with `strictPort`, a stack restart at each wrapper run's end). Each plan's SUMMARY quotes the locked commands as run.

**Targeted project sets are derived, not chosen:** each E2E-running plan lists the changed module's importers up to the routes, the specs that reach those routes, and their projects (`npx playwright test --list --reporter=json`), and records the commands and output. For the shared `Layout.svelte` (199-04) and `t()` (199-06) the derivation reaches every page, so those plans run every spec project, one locked wrapper run each.

**Comment hygiene:** every source-touching plan's verification runs `git diff <plan start> -- apps/frontend/src tests/tests | grep -E '^\+.*(Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|FIX-[0-9]|DISC-[0-9]|PERF-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$))'` and expects no output.

---

## Sampling Rate

- **After every task commit:** `cd apps/frontend && yarn vitest run <touched test files>` (< 30 s), plus `yarn workspace @openvaa/frontend check` for `.svelte` edits
- **After every plan:** each new or rewritten E2E test red first, then green, in its own project; then one targeted green run per affected project after the plan's last code commit (the wrapper keeps only its last `--project`); record the project test-count deltas and title pins against the last full run
- **Before `/gsd:verify-work`:** one complete full-suite E2E run in the final plan, after Phase 197 (PERF-05) is green, judged against the last full run with the summed deltas; then scan that run's dev-server log for the FIX-06 `reading 'map'` line (expect 0). `yarn test:unit` green
- **Max feedback latency:** 30 seconds (unit/component); E2E is per plan, never per task

A red or "did not run" test in a targeted run blocks the plan. A run that exits 8 with `VOID-host-suspend.txt` is not evidence; run again under a new `--run-dir`.

---

## Per-Task Verification Map

Task ids are final (plans 199-01 … 199-07). Plans 01, 02, 03, 05 are wave 1; 04 (shares `contestant-journey.spec.ts` with 02) and 06 (its every-project runs start after wave 1 lands) are wave 2; 07 is wave 3 (closing full run, gated on Phase 197).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 199-01-01 | 01 | 1 | FIX-05 | T-199-01 | Load calls `depends(CONTESTANT_ENTITY_DEPENDENCY)`; still no tracked `url`, no `route`, only the two entity params | unit | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.tracking.test.ts"` | ✅ extend | ✅ green |
| 199-01-02 | 01 | 1 | FIX-05 | T-199-02, T-199-03 | `afterNavigate` invalidates on every navigation inside one entity, question → question included; not on `enter` or another entity; identical data applies nothing; a failed background refresh keeps the last good data, with the real invalidate → data → settle order tested (in-flight count cleared after `tick()`) | component | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/"` | ✅ extend | ✅ green |
| 199-01-03 | 01 | 1 | FIX-05 | T-199-01 | Four `follow:` tests (nomination added, removed, answers changed, and nomination removed while a question is open followed on the move to the next question) red between Tasks 1 and 2, green after; every derived contestant project green | E2E | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-perm-unnominated-entities --no-db-reset --no-watch --project perm-unnominated-entities` (+ every derived contestant project) | ✅ spec, ❌ new tests | ✅ green |
| 199-02-01 | 02 | 1 | FIX-06 | T-199-04 | Prop change after mount with no value does not throw (ordered, unordered); unknown ids dropped | component | `cd apps/frontend && yarn vitest run src/lib/components/input/` | ❌ W0 (created in task) | ✅ green |
| 199-02-02 | 02 | 1 | FIX-06 | — | Journey profile steps raise no `reading 'map'` error (red via a locked swap-run-restore) | E2E | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-02-contestant-journey --no-db-reset --no-watch --project contestant-journey` (+ every project derived from `Input`'s importers) | ✅ extend | ✅ green |
| 199-03-01 | 03 | 1 | FIX-07 | — | Profile phone tests at 320/390, translations hidden and shown; red at 320, and every test green before the fix red on a recorded negative control (deliberate working-tree layout regression, locked edit-run-revert) | E2E | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-red --no-db-reset --no-watch --project contestant-entry-phone` (+ `199-03-red-control`) | ✅ spec, ❌ new tests | ✅ green |
| 199-03-02 | 03 | 1 | FIX-07 | T-199-06 | Rows fit; label stays in the a11y tree; 1280 px layout measured unchanged | E2E | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-contestant-entry-phone --no-db-reset --no-watch --project contestant-entry-phone` (+ `contestant-journey`, `perm-organization-editing`) | ✅ | ✅ green |
| 199-04-01 | 04 | 2 | FIX-08 | T-199-07 | Escape closes and returns focus; nothing when closed, `defaultPrevented` or under an open modal | component | `cd apps/frontend && yarn vitest run src/lib/layouts/main/ src/lib/components/modal/` | ✅ extend | ✅ green |
| 199-04-02 | 04 | 2 | FIX-08 | — | Journey closes the drawer with Escape, focus on `nav-menu-toggle` | E2E | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-04-contestant-journey --no-db-reset --no-watch --project contestant-journey` (+ every spec project: `Layout.svelte` renders every page) | ✅ extend | ✅ green |
| 199-05-01 | 05 | 1 | FIX-09 | T-199-08 | Two links → two anchors; invalid and hostile items render no link and no handler attribute (red) | component | `cd apps/frontend && yarn vitest run src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` | ❌ W0 (created in task) | ✅ green |
| 199-05-02 | 05 | 1 | FIX-09 | T-199-08 | Same tests green; consumers green | component + E2E | `cd apps/frontend && yarn vitest run src/lib/components/infoAnswer/` (+ every project derived from `InfoAnswer`'s importers, locked) | ✅ | ✅ green |
| 199-06-01 | 06 | 2 | FIX-10 | T-199-11 | Omitted param → no `undefined` on the Paraglide path | unit | `cd apps/frontend && yarn vitest run src/lib/i18n/` | ❌ W0 (created in task) | ✅ green |
| 199-06-02 | 06 | 2 | FIX-10 | T-199-10 | Overrides: no raw `{x}`; parse/format error or missing date → `undefined` (fallback); catalogue guard over every compiled message | unit + E2E | `cd apps/frontend && yarn vitest run src/lib/i18n/` (+ every spec project: `t()` serves every page; locked) | ✅ rewrite one case | ✅ green |
| 199-07-01 | 07 | 3 | all | T-199-13 | Gate: Phase 197 green, SUMMARYs 01-06 present | check | `grep -E "^GATE=(open|waiting-for-197)$" evidence/199-07-full-run.md` | ❌ created in task | ✅ green |
| 199-07-02 | 07 | 3 | all | T-199-13, T-199-14 | Full run green and reconciled (+4 perm-unnominated-entities, +4 contestant-entry-phone); 0 `reading 'map'` in the dev-server log; unit suite green | E2E (full) | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts` plus a harness `.svelte` under `apps/frontend/src` that spreads a `$derived` props object into `Input` (FIX-06)
- [x] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (FIX-09)
- [x] `apps/frontend/src/lib/i18n/tests/wrapper.test.ts` (FIX-10)
- No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
None. FIX-09 has component proof only, by design: the fix is inside one formatting function and the component tests mount the real `InfoAnswer`, `MultipleTextQuestion`, `checkUrl` and `sanitizeHtml` (rationale in 199-05's objective). The 1280 px multi-text layout, the one manual item of the draft, is measured by a scratch Playwright probe in 199-03 Task 2 (field and buttons on one line, no overflow), with the numbers recorded in its SUMMARY.

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (each new test file is created red in the first task of its plan)
- [x] No watch-mode flags (`--no-watch` on every wrapper run; `vitest run`)
- [x] Feedback latency < 30s (unit/component)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned 2026-11-28; approved 2026-11-29. Phase 199 closed by 199-07: Phase 197 gate open (closed on evidence by operator decision, 2026-11-29); closing full run `tests/e2e-runs/199-full` at `ffe330b0e` exit 0, 758 passed, 0 failed, 0 did not run, 0 flaky, no VOID marker, every project reconciled against the 750-test baseline (`199-02-perm-closed-project`) with perm-unnominated-entities +4 and contestant-entry-phone +4; 0 `reading 'map'` lines in its dev-server log; `yarn test:unit` exit 0 (27/27 tasks). Evidence: `evidence/199-07-full-run.md`.
