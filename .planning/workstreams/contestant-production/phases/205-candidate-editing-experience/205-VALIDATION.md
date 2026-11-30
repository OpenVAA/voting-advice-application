---
phase: 205
slug: candidate-editing-experience
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-11-30
---

# Phase 205 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (jsdom) for unit and component tests in `apps/frontend` and `packages/dev-seed`; Playwright for E2E through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`; `packages/dev-seed/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>`, plus `yarn workspace @openvaa/frontend check` for `.svelte` edits; `cd packages/dev-seed && yarn vitest run tests/templates/` |
| **Full suite command** | Unit: `yarn test:unit`. Targeted E2E: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-<plan>-<project> --no-db-reset --no-watch --project <p>'`. Full E2E (plan 06 only): `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'` |
| **Estimated runtime** | Quick: < 30 s. A `perm-candidate-editing` targeted run pulls the journeys and every earlier perm entry as dependencies (tens of minutes on this host). Full E2E: ~42 min with `E2E_SLOW_HOST=1` |

A fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest. Docker is not started at boot: `openvaa-stack-up` (under the lock) before an E2E run.

**E2E lock (workstream convention):** every wrapper run, `openvaa-stack-up`, `yarn db:reset` and red-step restore-run-restore runs inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`; a red step's source restore, the run and the restore of HEAD go in one locked shell, and restore only the plan's own served paths, so a sibling plan's committed work is never reverted.

**Tree-state rule:** a green run is evidence only if `git status --porcelain -- apps packages tests` is empty when it starts and no plan of any phase holds an open red window.

**Comment hygiene:** each source plan's verification greps the added lines for planning ids (`Phase N`, `D-NN`, `UX-NN`, `FIX-NN`, `.planning/`, plan numbers) and expects nothing.

---

## Sampling Rate

- **After every task commit:** the touched unit/component tests (< 30 s); `yarn workspace @openvaa/frontend check` after `.svelte` edits
- **After every plan:** the whole frontend unit suite (plans 02 and 04 change the shared `Input`; plan 04 the answer store; plan 05 the profile and question pages); each new E2E test red first (locked restore-run-restore of the plan's own paths), then green; one targeted green run per derived project after the plan's last code commit; per-project deltas recorded against the last full run on record
- **Before `/gsd:verify-work`:** plan 06's complete full-suite run, judged against the last full run on record with the summed deltas; `yarn test:unit` green
- **Max feedback latency:** 30 s (unit/component); E2E per plan, never per task

A red or did-not-run test in a targeted run blocks the plan. Exit 8 with `VOID-host-suspend.txt` is not evidence; run again under a new run dir.

---

## Per-Task Verification Map

Waves: 01 → (02 ∥ 03) → 04 → 05 → 06. 04 follows 02 (both edit `Input.svelte`); 05 follows 04 (it uses the foundations) and 01 (both edit the profile page).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 205-01-01 | 01 | 1 | UX-01 | T-205-02 | Template registered; two info and two opinion categories, no answers | unit | `cd packages/dev-seed && yarn vitest run tests/templates/` | ✅ extend | ⬜ pending |
| 205-01-02 | 01 | 1 | UX-01 | T-205-01 | Grouping helper; profile sections per category only when ≥2 | unit + component | `cd apps/frontend && yarn vitest run src/lib/contestant/utils/infoQuestionGroups.test.ts "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/"` | ❌ W0 (created red in task) | ⬜ pending |
| 205-01-03 | 01 | 1 | UX-01 | T-205-02 | Grouping test and scans red on the start profile, green after; every project the profile serves green | E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-01-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'` (+ derived) | ❌ new spec | ⬜ pending |
| 205-02-01 | 02 | 2 | UX-04 | T-205-03, T-205-04 | Move buttons only when ordered and ≥2; reorder, focus kept (end case), announcement | component | `cd apps/frontend && yarn vitest run` | ❌ W0 | ⬜ pending |
| 205-02-02 | 02 | 2 | UX-04 | T-205-03 | Reorder by pointer and keyboard, stored order, shown after reload; red without controls | E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-02-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'` (+ every project reaching `Input`) | ❌ new spec | ⬜ pending |
| 205-03-01 | 03 | 2 | UX-03 | T-205-05, T-205-06 | `entityPageOf('questions/all')`; one-view page: inputs, Save gated by validity, one save; lock → display only | unit + component | `cd apps/frontend && yarn vitest run` | ❌ W0 | ⬜ pending |
| 205-03-02 | 03 | 2 | UX-03 | T-205-06 | Answer all and Save stores; multi-choice limit; leave asks, Cancel discards; locked read-only; red without the route | E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-03-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'` (+ derived) | ❌ new spec | ⬜ pending |
| 205-04-01 | 04 | 3 | UX-02 | T-205-08 | Textarea commit after 1 s pause, at change, at destroy; multilingual; default unchanged | component | `cd apps/frontend && yarn vitest run src/lib/components/input/` | ❌ W0 | ⬜ pending |
| 205-04-02 | 04 | 3 | UX-02 | T-205-07, T-205-08 | Write queue order; a rejected write does not block; `saveAnswers` sends one, keeps newer typing; failure keeps draft; `resetUnsaved({ keep })` | unit | `cd apps/frontend && yarn vitest run src/lib/contexts/contestant/` | ✅ extend | ⬜ pending |
| 205-04-03 | 04 | 3 | UX-02 | — | Every existing save path unchanged across the gate suite (no new E2E test) | E2E (covering) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-04-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'` | ✅ | ⬜ pending |
| 205-05-01 | 05 | 4 | UX-02 | T-205-09, T-205-10 | Helper status and coalescing; status line; messages in seven locales | unit + component | `cd apps/frontend && yarn vitest run src/lib/contestant/ src/lib/i18n/tests/` | ❌ W0 | ⬜ pending |
| 205-05-02 | 05 | 4 | UX-02 | T-205-12 | Pages route long text and eligible open answers to autosave; guard and Cancel leave them | component | `cd apps/frontend && yarn vitest run` | ✅ extend | ⬜ pending |
| 205-05-03 | 05 | 4 | UX-02 | T-205-11 | Stored after pause; mid-sentence leave stored with no prompt and shown on return; open answer; refused write kept and said; a11y scan draft moved to a choice (negative control); base candidate unchanged | E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-05-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'` | ❌ new spec | ⬜ pending |
| 205-06-01 | 06 | 5 | all | — | Docs bullets; regenerated component pages; todos moved | check | `yarn format:check` | ✅ | ⬜ pending |
| 205-06-02 | 06 | 5 | all | T-205-13, T-205-14 | Full run green and reconciled (`perm-candidate-editing` +24, its setup and teardown +1 each, others +0); unit suite green | E2E (full) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Each new test file is created red in the first task of its plan; no framework install is needed.

- [ ] `apps/frontend/src/lib/contestant/utils/infoQuestionGroups.test.ts` (UX-01)
- [ ] `apps/frontend/src/lib/components/input/Input.reorder.svelte.test.ts` (UX-04)
- [ ] `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/page.svelte.test.ts` (UX-03)
- [ ] `apps/frontend/src/lib/components/input/Input.textareaCommit.svelte.test.ts` (UX-02, plan 04); `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts`, `.../autosaveStatus/AutosaveStatus.svelte.test.ts` (UX-02, plan 05)
- [ ] `tests/tests/specs/perm/perm-candidate-editing/{profile-categories,ordered-choices,answer-all,autosave}.spec.ts` with the triad (UX-01..04)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Screen-reader reading of the move announcement and the autosave status line | UX-02, UX-04 | the live regions' text is asserted automatically; how a screen reader voices them is Phase 206's walk (A11Y-08) | carried to Phase 206's sitting with the other new surfaces |

Every success criterion has automated verification; the row above is a carry-over to Phase 206, not a gap.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags (`--no-watch` on every wrapper run; `vitest run`)
- [x] Feedback latency < 30 s (unit/component)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned 2026-11-30; sign-off by plan 06 after the closing full run.
