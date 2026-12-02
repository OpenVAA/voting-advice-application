---
phase: 205
slug: candidate-editing-experience
status: complete
nyquist_compliant: true
wave_0_complete: true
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
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>`, plus `yarn workspace @openvaa/frontend check` for `.svelte` edits; `cd packages/dev-seed && yarn vitest run` |
| **Full suite command** | Unit: `yarn test:unit`. Red step: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/205-<plan>-red.sh` (205-01's template: trap, reverse-apply of the plan's own diff, database check, `--project perm-candidate-editing --grep <titles>`). Covering green: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-<plan>-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`. Full E2E (plan 07 only): the same with no `--project`, run dir `tests/e2e-runs/205-full` |
| **Estimated runtime** | Quick: < 30 s. A `--project perm-candidate-editing` run pulls the journeys and every earlier perm entry, and a `--project perm-closed-project` run the gate suite but `_probes`: each ~45 min on this box, close to a full run. Full E2E: ~42-45 min with `E2E_SLOW_HOST=1`. The phase makes about nine such runs (205-01 § E2E budget) |

A fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest. Docker is not started at boot: `openvaa-stack-up` (under the lock) before an E2E run.

**E2E lock (workstream convention):** every wrapper run, `openvaa-stack-up` and `yarn db:reset` runs inside `flock -o "$HOME/.openvaa-e2e-v2.lock" …`. A red step is one locked script that sets a `trap … EXIT` restore first, reverse-applies only the plan's own diff of its served files (`git diff <first>^ <last> -- F | git apply -R`), runs, and restores; never a whole-file revert, so a sibling plan's committed work is never reverted.

**Shared database:** wave B phases may run in parallel worktrees on one Supabase stack. Before every E2E run, inside the same locked shell, `tests/e2e-runs/205-db-check.sh` (205-01) checks that `supabase_migrations.schema_migrations` holds exactly the tree's migrations, and otherwise runs `yarn db:reset` and `openvaa-stack-up`.

**Baseline:** the last full run on record at execution time; currently `tests/e2e-runs/196-full`, 773/773 at `94df882d2` (760 titles).

**Tree-state rule:** a green run is evidence only if `git status --porcelain -- apps packages tests` is empty when it starts and no plan of any phase holds an open red window.

**Comment hygiene:** each source plan's verification greps the added lines for planning ids (`Phase N`, `D-NN`, `UX-NN`, `FIX-NN`, `.planning/`, plan numbers) and expects nothing.

---

## Sampling Rate

- **After every task commit:** the touched unit/component tests (< 30 s); `yarn workspace @openvaa/frontend check` after `.svelte` edits
- **After every plan:** the whole frontend unit suite (plans 02 and 04 change the shared `Input`; plan 04 the answer store; plans 05 and 06 the profile and question pages); each new E2E test red first (the plan's red script), then green in a covering `perm-closed-project` run after the plan's last code commit; two decided deferrals: 205-02's red and green runs are made by 205-03, and 205-04's covering run by 205-05, each with a check that no other code commit landed between; per-project deltas recorded against the last full run on record
- **Before `/gsd:verify-work`:** plan 07's complete full-suite run, judged against the last full run on record with the summed deltas; `yarn test:unit` green
- **Max feedback latency:** 30 s (unit/component); E2E per plan, never per task

A red or did-not-run test in a targeted run blocks the plan. Exit 8 with `VOID-host-suspend.txt` is not evidence; run again under a new run dir.

---

## Per-Task Verification Map

Waves: 01 → 02 → 03 → 04 → 05 → 06 → 07, one plan per wave. 03 follows 02 (one working tree, `use_worktrees: false`, shared fixtures and perm project); 04 follows 02 (both edit `Input.svelte`); 05 follows 04 (the foundations) and 01 (the profile page); 06 follows 05 (its helper and spec file).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 205-01-01 | 01 | 1 | UX-01 | T-205-02 | Template registered; two info and two opinion categories, nomination under no parent, no answers; built-in censuses pass | unit | `cd packages/dev-seed && yarn vitest run` | ✅ extend | ✅ green · `205-01-SUMMARY.md` |
| 205-01-02 | 01 | 1 | UX-01 | T-205-01 | Grouping helper; profile sections per category only when ≥2 (operator decision) | unit + component | `cd apps/frontend && yarn vitest run src/lib/contestant/utils/infoQuestionGroups.test.ts "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/"` | ❌ W0 (created red in task) | ✅ green · `205-01-SUMMARY.md` |
| 205-01-03 | 01 | 1 | UX-01 | T-205-02 | Grouping test and scans red without the page's grouping, green after; the gate suite green | E2E | red script `205-01-red.sh`; covering `--project perm-closed-project` (`205-01-perm-closed-project`) | ❌ new spec | ✅ green · `205-01-SUMMARY.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 205-02-01 | 02 | 2 | UX-04 | T-205-03, T-205-04 | Move buttons only when ordered and ≥2, named with the question label; reorder, focus kept (end case), announcement | component | `cd apps/frontend && yarn vitest run` | ❌ W0 | ✅ green · `205-02-SUMMARY.md` |
| 205-02-02 | 02 | 2 | UX-04 | T-205-03 | Reorder by pointer (click) and keyboard, stored order, shown after reload, rows fit at 320 px | E2E (listed; runs in 03) | `cd tests && npx playwright test --list --project perm-candidate-editing` | ❌ new spec | ✅ green · `205-02-SUMMARY.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 205-03-01 | 03 | 3 | UX-03 | T-205-05, T-205-06 | `entityPageOf('questions/all')`; pageview entry (entity type only); one-view page: inputs, Save gated by validity, one save; lock → display only | unit + component | `cd apps/frontend && yarn vitest run` | ❌ W0 | ✅ green · `205-03-SUMMARY.md` |
| 205-03-02 | 03 | 3 | UX-03, UX-04 | T-205-06 | One red run for 02 and 03 (both diffs reverse-applied); covering green run for both | E2E | red script `205-03-red.sh`; covering `--project perm-closed-project` (`205-03-perm-closed-project`) | ❌ new spec | ✅ green · `205-03-SUMMARY.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 205-04-01 | 04 | 4 | UX-02 | T-205-08 | Textarea commit after 1 s pause, at change, at destroy; report to the `onChange` read at the keystroke; text as typed despite a replaced prop; caller `oninput` forwarded; default unchanged | component | `cd apps/frontend && yarn vitest run src/lib/components/input/` | ❌ W0 | ✅ green · `205-04-SUMMARY.md` |
| 205-04-02 | 04 | 4 | UX-02 | T-205-07, T-205-08 | Write queue order; a rejected write does not block; `saveAnswers` and `save` remove only sent-and-unchanged drafts; same-entity `init` keeps written answers; `resetUnsaved({ keep })` | unit | `cd apps/frontend && yarn vitest run src/lib/contexts/contestant/` | ✅ extend | ✅ green · `205-04-SUMMARY.md` |
| 205-04-03 | 04 | 4 | UX-02 | — | Covering run deferred to 205-05 (recorded) | check | `cd apps/frontend && yarn vitest run` | ✅ | ✅ green · `205-04-SUMMARY.md` |
| 205-05-01 | 05 | 5 | UX-02 | T-205-09, T-205-10 | Helper status, coalescing, `handles`/`keptIds` by draft equality; status line; messages in seven locales | unit + component | `cd apps/frontend && yarn vitest run src/lib/contestant/ src/lib/i18n/tests/` | ❌ W0 | ✅ green · `205-05-SUMMARY.md` |
| 205-05-02 | 05 | 5 | UX-02 | T-205-15 | Profile long text autosaved; guard and Cancel leave a draft alone only while it is what was staged | component | `cd apps/frontend && yarn vitest run` | ✅ extend | ✅ green · `205-05-SUMMARY.md` |
| 205-05-03 | 05 | 5 | UX-02 | T-205-09 | Biography stored after pause; mid-sentence leave stored with no prompt and shown on return; refused write kept and said; gate suite green with 04 and 05 | E2E | red script `205-05-red.sh`; covering `--project perm-closed-project` (`205-05-perm-closed-project`) | ❌ new spec | ✅ green · `205-05-SUMMARY.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 205-06-01 | 06 | 6 | UX-02 | T-205-12, T-205-16, T-205-17 | Open answer autosaved only beside a stored, unchanged choice; a later choice change asked about and dropped by Cancel (B1); a pending report goes to the question it was typed for (B2) | component | `cd apps/frontend && yarn vitest run` | ✅ extend | ✅ green · `205-06-SUMMARY.md` |
| 205-06-02 | 06 | 6 | UX-02 | T-205-11, T-205-17 | Open answer stored as typed; choice change after it asked and dropped; a11y scan draft moved to a choice (negative control); base candidate unchanged | E2E | red script `205-06-red.sh`; `205-06-a11y-red.sh`; covering `--project perm-closed-project` (`205-06-perm-closed-project`) | ❌ new tests | ✅ green · `205-06-SUMMARY.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 205-07-01 | 07 | 7 | all | — | Docs bullets; regenerated component pages; tests/README and dev-seed README; todos moved | check | `yarn format:check` | ✅ | ✅ green · `205-07-SUMMARY.md`, `evidence/205-07-full-run.md` |
| 205-07-02 | 07 | 7 | all | T-205-13, T-205-14 | Full run green and reconciled (`perm-candidate-editing` +28, its setup and teardown +1 each, others +0); unit suite green | E2E (full) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'` | ✅ | ✅ green · `205-07-SUMMARY.md`, `evidence/205-07-full-run.md`; `tests/e2e-runs/waveB-final-full` 872/872; reconciled: `perm-candidate-editing` +28, setup +1, teardown +1, others +0; frontend unit 10133 passed |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Each new test file is created red in the first task of its plan; no framework install is needed.

- [x] `apps/frontend/src/lib/contestant/utils/infoQuestionGroups.test.ts` (UX-01)
- [x] `apps/frontend/src/lib/components/input/Input.reorder.svelte.test.ts` (UX-04)
- [x] `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/page.svelte.test.ts` (UX-03)
- [x] `apps/frontend/src/lib/components/input/Input.textareaCommit.svelte.test.ts` (UX-02, plan 04); `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts`, `.../autosaveStatus/AutosaveStatus.svelte.test.ts` (UX-02, plan 05); the question page's B1/B2 tests in its existing `page.svelte.test.ts` (UX-02, plan 06)
- [x] `tests/tests/specs/perm/perm-candidate-editing/{profile-categories,ordered-choices,answer-all,autosave}.spec.ts` with the triad (UX-01..04)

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

**Approval:** approved 2026-12-02

**Sign-off (2026-12-02):** every row green with its evidence, on the merged wave B tree's full run `tests/e2e-runs/waveB-final-full` 872/872 (exit 0, 0 failed, 0 did not run, no void marker), reconciled against `tests/e2e-runs/196-full` (773) with the summed wave B deltas (see the phase-close evidence file). The perm-chain red-first browser runs are not shown (operator ruling 2026-12-02 § 5).
