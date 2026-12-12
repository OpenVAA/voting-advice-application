---
phase: 217
slug: theme-derivation-foundation
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-12
---

# Phase 217 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `217-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared through the root `vitest.config.ts` project list; frontend `apps/frontend/vitest.config.ts`, with node-environment files at the app root), Playwright + axe (E2E), the pinned Playwright container for screenshots |
| **Config file** | `vitest.config.ts`, `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts`, `tests/scripts/visual-container.sh` |
| **Quick run command** | `yarn workspace @openvaa/app-shared test:unit` · `yarn build --filter=@openvaa/app-shared && cd apps/frontend && yarn vitest run <paths>` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-NN-<project> --no-db-reset --no-watch --project <project>'` |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-full --no-db-reset --no-watch'` (plan 06 only), judged against `s936-on-stack-1` (1027 passed) plus the summed deltas (expected 0) |
| **Visual** | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/217-06-visual-rebaseline --update-snapshots-all`, then a check run `--run-dir tests/e2e-runs/217-06-visual-check` (plan 06) |
| **Estimated runtime** | unit ~60 s per workspace · targeted E2E 5–15 min · visual ~10 min · full E2E ~42 min (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the Vitest files the task touches, after `yarn build --filter=@openvaa/app-shared` when app-shared changed.
- **Per plan:** 01 and 03 no E2E (app-shared additions no served module imports yet); 02 one green `--project admin-access` (the Admin App pages whose markup it edits); 04 green `--project a11y-smoke`, `--project contestant-a11y-scan`, `--project contestant-entry-scan`, `--project voter-dark-mode` (the projects that measure colour, in both schemes); 05 green `--project contestant-entry-scan` and `--project contestant-a11y-scan` (the cheap importers of the changed `nonTextContrast` helper). Projects served by 04/05 that do not measure colour, and `voter-prefs-tracking` (perm-chain tail closure), are proven by plan 06's full run on a served tree byte-identical to 05's last code commit (`git diff --stat` recorded).
- **Phase gate:** plan 06's visual check run green, then the full run green and non-void.
- **Max feedback latency:** ~60 s for unit.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 217-01-T1 | 01 | 1 | THEME-01, THEME-02 | T-217-01 | hex parse rejects non-colours | unit (RED→GREEN) | `yarn workspace @openvaa/app-shared vitest run src/utils/color` | ❌ created by task | ⬜ pending |
| 217-01-T2 | 01 | 1 | THEME-01 | — | N/A | unit | same + `yarn workspace @openvaa/app-shared typecheck` | ❌ created by task | ⬜ pending |
| 217-02-T1 | 02 | 1 | THEME-03 | — | N/A | unit guard (RED→GREEN) | `cd apps/frontend && yarn vitest run fontUtilities.test.ts` | ❌ created by task | ⬜ pending |
| 217-02-T2 | 02 | 1 | THEME-03 | — | N/A | unit + E2E | `yarn vitest run` (frontend), `check`; `--project admin-access` | ✅ | ⬜ pending |
| 217-03-T1 | 03 | 2 | THEME-02, THEME-04 | T-217-02 | pair table, map one-to-one | unit (RED→GREEN) | `yarn workspace @openvaa/app-shared vitest run src/settings/theme` | ❌ created by task | ⬜ pending |
| 217-03-T2 | 03 | 2 | THEME-01, THEME-02 | T-217-02, T-217-03 | brand inputs never altered; failures named | unit (RED→GREEN) | same | ❌ created by task | ⬜ pending |
| 217-04-T1 | 04 | 3 | THEME-01, THEME-02 | T-217-01, T-217-03 | strict input schema; overlay contrast failure fails the build | unit | `yarn workspace @openvaa/app-shared test:unit` | ✅ (extend) | ⬜ pending |
| 217-04-T2 | 04 | 3 | THEME-01, THEME-04 | T-217-04 | exactly-once per scheme; values only from validated hex | unit + E2E | `cd apps/frontend && yarn vitest run vite.instanceTheme.test.ts src/lib/utils/color`; four targeted projects | ✅ (extend) | ⬜ pending |
| 217-05-T1 | 05 | 4 | THEME-01 | — | one contrast source | unit + E2E | `yarn test:unit`; `yarn typecheck:tests`; two targeted projects | ✅ | ⬜ pending |
| 217-05-T2 | 05 | 4 | THEME-01, THEME-02, THEME-04 | — | N/A | docs | `yarn workspace @openvaa/docs build` | ✅ | ⬜ pending |
| 217-06-T1 | 06 | 5 | THEME-01 (SC1, D-02) | — | N/A | visual | `visual-container.sh … --update-snapshots-all`, then check run | ✅ | ⬜ pending |
| 217-06-T2 | 06 | 5 | THEME-01..04 | — | N/A | full E2E | full run, 1027 + 0 | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements. New test files are created by their own tasks, test first.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The before/after palette table is reviewed | SC1 (D-01/D-02) | a design judgement, not a measurable pass/fail | Read `217-PALETTE.md` (plan 06) beside the regenerated baselines at verify-work / PR review |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 90s (unit)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
