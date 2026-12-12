---
phase: 209
slug: admin-nomination-review-and-party-confirmation
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-04
---

# Phase 209 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `209-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, `apps/supabase` Edge pure modules), pgTAP via `supabase test db`, Playwright + axe (E2E) |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>` · `yarn workspace @openvaa/supabase test:unit` · `cd apps/supabase/supabase/functions && npx deno check .` · `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset && yarn workspace @openvaa/supabase test:db'` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-NN-<name> --no-db-reset --no-watch --project admin-nomination-review'` |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-full --no-db-reset --no-watch'` after `yarn db:reset` (final plan only), judged against `208.1-full` (926) plus the summed deltas |
| **Estimated runtime** | unit ~60 s · pgTAP ~90 s · targeted E2E ~5–10 min · perm-chain project ~45 min · full E2E ~42 min |

---

## Sampling Rate

- **After every task commit:** the Vitest / deno / pgTAP subset the task touches.
- **Per plan:** red then green `--project admin-nomination-review` for each new or rewritten test; one green `--project admin-contestants` run for the plan that generalises the table and extends the contestant page; one green `--project perm-candidate-editing` run for each plan that changes the contestant profile or nominations page (06, 12, 13); a covering `--project perm-closed-project` run for plans whose change is served to nearly every project (01, 08, 14).
- **Phase gate:** the final plan's full run, green and non-void.
- **Max feedback latency:** ~90 s for unit and pgTAP.

---

## Per-Task Verification Map

Filled by the planner per plan task (16 plans, 13 waves); the requirement map is in `209-RESEARCH.md` § Phase Requirements → Test Map. pgTAP files are 71 (requests), 72 (actions) and 73 (queue and claim), replacing the 71/72 split proposed below. Expected E2E deltas against `208.1-full` (926): `admin-nomination-review` +47 (209-14 +25, 209-15 +22), every other project +0; full-run total 973 when no other phase merged. Covering `--project perm-closed-project` runs (209-01, 209-08, 209-14) are targeted runs whose closure is every project but `_probes`, not the phase's full run (208.1-03, 208.1-06 precedent).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 209-01-T1 | 01 | 1 | ADMIN-08, ADMIN-05, ADMIN-06 | T-209-01, T-209-02, T-209-07a | request gate, anon reads nothing, notices/panel read gated; admin-made parent is not a placeholder | pgTAP (RED) | `test:db` → `71-contestant-requests` | ✅ | ✅ green |
| 209-01-T2 | 01 | 1 | ADMIN-08, ADMIN-05, ADMIN-06 | T-209-02..05, T-209-07 | table without write policies; audit CHECK; no forward reference to `508` in `111` | grep + schema | `grep` gates on `111-contestant-requests.sql` | ✅ | ✅ green |
| 209-01-T3 | 01 | 1 | ADMIN-08, ADMIN-05, ADMIN-06 | T-209-01, T-209-06, T-209-07a, T-209-07b | definer search_path; census; placeholder predicate in `509` after `508`, EXECUTE revoked from API roles (pinned in 07); [BLOCKING] 00021 applied | pgTAP + gates + E2E covering | `test:db`; `db:lint:sql`; `check:schema-equivalence`; `assert:project-scoped-queries`; `--project perm-closed-project` (delta 0) | ✅ | ✅ green |
| 209-02-T1 | 02 | 2 | ADMIN-05, ADMIN-06, ADMIN-08 | T-209-08..14, T-209-14a | nomination.confirm gate, versions, per-row atomic; delete unconfirms children; admin-made parent linked; placeholder helper refuses non-holders; merge/delete reach it as INVOKER | pgTAP (RED) | `test:db` → `72-admin-nomination-actions` | ✅ | ✅ green |
| 209-02-T2 | 02 | 2 | ADMIN-05, ADMIN-06, ADMIN-08 | T-209-08..14, T-209-14a | INVOKER writes through the gated DEFINER helper; helper grants pinned in 07; [BLOCKING] 00022 applied | pgTAP + gates | `test:db` (72, 07); `db:lint:sql`; `assert:migrations-frozen` | ✅ | ✅ green |
| 209-03-T1 | 03 | 3 | ADMIN-05, ADMIN-08 | T-209-15..19 | queue gate, clamp, claim once; admin-made parent in kind 4 | pgTAP (RED) | `test:db` → `73-admin-pending-tasks` | ✅ | ✅ green |
| 209-03-T2 | 03 | 3 | ADMIN-05, ADMIN-08 | T-209-15..19, T-209-19a | service-role-only claim; census; [BLOCKING] 00023 applied; claim-before-send accepted | pgTAP + gates | `test:db` (73, 07); `db:lint:sql` | ✅ | ✅ green |
| 209-04-T1 | 04 | 1 | ADMIN-05, ADMIN-08 | T-209-21, T-209-22 | escaped html, subject app name only | unit | `yarn workspace @openvaa/supabase test:unit -- mailTemplates`; `deno check .` | ✅ (extend) | ✅ green |
| 209-04-T2 | 04 | 1 | ADMIN-05, ADMIN-08 | T-209-20, T-209-23, T-209-24, T-209-24a | gate unchanged; mail after commit; no PII in logs; no retry accepted | unit + E2E | `test:unit -- contestant-admin`; `--project admin-contestants` | ✅ (extend) | ✅ green |
| 209-05-T1 | 05 | 1 | ADMIN-05 | T-209-25 | no @html | unit | `vitest run src/lib/admin/components/table` | ✅ | ✅ green |
| 209-05-T2 | 05 | 1 | ADMIN-05 | T-209-25, T-209-26 | contestant list unchanged | unit + E2E | `vitest run` (whole); `--project admin-contestants` (delta 0) | ✅ | ✅ green |
| 209-06-T1 | 06 | 1 | ADMIN-05, ADMIN-08 | T-209-28 | no contestant context in component | unit | `vitest run src/lib/contestant/components/entityProfileFields` | ✅ | ✅ green |
| 209-06-T2 | 06 | 1 | ADMIN-08 | T-209-27 | profile unchanged | unit + E2E | `vitest run` (whole); `check`; `--project perm-candidate-editing` (delta 0) | ✅ | ✅ green |
| 209-07-T1 | 07 | 4 | ADMIN-05, ADMIN-06 | T-209-29, T-209-30 | strict parsing | unit | `app-shared vitest run src/data/schemas`; `vitest run src/lib/api/adapters/supabase/adminWriter` | ✅ | ✅ green |
| 209-07-T2 | 07 | 4 | ADMIN-08 | T-209-31 | project-scoped queries | unit + gates | `vitest run`; `assert:project-scoped-queries`; `assert:adapter-casts` | ✅ (extend) | ✅ green |
| 209-07-T3 | 07 | 4 | ADMIN-05, ADMIN-06, ADMIN-08 | T-209-07 | audit list parity with the CHECK | unit (E2E via 209-08 covering) | `vitest run src/lib/admin`; `assert:i18n-catalog-namespaces` | ✅ (extend) | ✅ green |
| 209-08-T1 | 08 | 5 | ADMIN-05, ADMIN-08 | T-209-33 | URL values parsed to known values | unit | `vitest run src/lib/admin/pendingTasks src/lib/routes` | ✅ | ✅ green |
| 209-08-T2 | 08 | 5 | ADMIN-05, ADMIN-08 | T-209-32, T-209-34, T-209-35 | admission; no @html; no session in loads | unit + E2E covering | `vitest run`; `check`; `assert:no-session-in-loads`; `--project perm-closed-project` (delta 0) | ✅ | ✅ green |
| 209-09-T1 | 09 | 6 | ADMIN-05, ADMIN-08 | T-209-36..38 | gate before formData; bounded actions; no plain reject when parent required | unit | `vitest run src/lib/admin/pendingTasks src/routes/admin/(protected)/pending-tasks` | ✅ | ✅ green |
| 209-09-T2 | 09 | 6 | ADMIN-05 | T-209-40 | selection only for nomination.confirm holders | unit (E2E via 209-14) | `vitest run`; `check` | ✅ | ✅ green |
| 209-10-T1 | 10 | 7 | ADMIN-05 | T-209-41, T-209-43 | no literal default locale; text rendering; upload only after a successful create | unit | `vitest run src/lib/admin/pendingTasks/components` | ✅ | ✅ green |
| 209-10-T2 | 10 | 7 | ADMIN-05, ADMIN-08 | T-209-42, T-209-43a | controls hidden without mayResolve; upload action gated | unit (E2E via 209-14) | `vitest run`; `check` | ✅ | ✅ green |
| 209-11-T1 | 11 | 8 | ADMIN-06 | T-209-44..46 | gate first; no contestantEditing dependency; changed re-read | unit | `vitest run src/routes/admin/(protected)/contestants` | ✅ | ✅ green |
| 209-11-T2 | 11 | 8 | ADMIN-06 | T-209-44, T-209-47 | read-only for project editor | unit + E2E | `vitest run`; `--project admin-contestants` (delta 0) | ✅ | ✅ green |
| 209-12-T1 | 12 | 9 | ADMIN-08 | T-209-51 | editor vs admin read | unit | `vitest run src/lib/contestant/utils` | ✅ | ✅ green |
| 209-12-T2 | 12 | 9 | ADMIN-08 | T-209-48..50, T-209-51a | no act-as request; reason as text | unit + E2E | `vitest run` (whole); `check`; `--project perm-candidate-editing` (delta 0) | ✅ | ✅ green |
| 209-13-T1 | 13 | 10 | ADMIN-05 | T-209-51b..51d | reason as text; dismiss writes no nomination; no act-as dismiss | unit | `vitest run` (whole); `check` | ✅ (extend) | ✅ green |
| 209-13-T2 | 13 | 10 | ADMIN-05 | T-209-51b | nominations page green on its projects | E2E | `--project perm-candidate-editing` (closure holds `perm-contestant-nominations`; delta 0) | ✅ | ✅ green |
| 209-14-T1 | 14 | 11 | ADMIN-05 | T-209-52..55, T-209-55a | refusals with positive control; isolation | E2E (RED) | `tests/e2e-runs/209-14-red.sh` (`--project admin-nomination-review`) | ✅ | ✅ green |
| 209-14-T2 | 14 | 11 | ADMIN-05 | T-209-52..55 | queue green; every project green | E2E + covering | `--project admin-nomination-review` (25); `--project perm-closed-project` | ✅ | ✅ green |
| 209-15-T1 | 15 | 12 | ADMIN-06, ADMIN-08 | T-209-56..59 | refuse-and-show; act-as read-only | E2E (RED) | `tests/e2e-runs/209-15-red.sh` | ✅ | ✅ green |
| 209-15-T2 | 15 | 12 | ADMIN-06, ADMIN-08 | T-209-56..59 | panel, conflicts, names green | E2E | `--project admin-nomination-review` (47) | ✅ | ✅ green |
| 209-16-T1 | 16 | 13 | ADMIN-05, ADMIN-06, ADMIN-08 | T-209-60 | docs without secrets | grep + format | `yarn format:check` | ✅ | ✅ green |
| 209-16-T2 | 16 | 13 | ADMIN-05, ADMIN-06, ADMIN-08 | T-209-61, T-209-62 | full suite on a reset database | full E2E + unit + pgTAP | `yarn test:unit`; `test:db`; `e2e-run.sh --run-dir tests/e2e-runs/209-full` (926 + 47 = 973) | ✅ | ✅ green (`209-full`: 973/973, wrapper exit 0, non-void; `test:db` 81 files, 3774 tests) |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `apps/supabase/supabase/tests/database/71-contestant-requests.test.sql` — name requests, notices, dismissal triggers, panel read, name key
- [x] `apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql` — every action, authority, versions, per-row atomicity
- [x] `apps/supabase/supabase/tests/database/73-admin-pending-tasks.test.sql` — queue kinds, grouping, accept effect, claim
- [x] `tests/playwright.config.ts` — project `admin-nomination-review`, leaf on `data-setup-base`, in `PERM_CHAIN_ANCHOR`
- [x] `packages/dev-seed/src/templates/e2e/base.ts` — reserved `test-e2e-base-*-admin-review-*` rows
- [x] `tests/tests/specs/admin/admin-nomination-review.spec.ts` with its data util and fixture
- [x] Unit tests: generalised admin table, queue query parse/serialize, nominations panel, notice mail templates, `notify` op and contract

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 90 s for unit and pgTAP
- [x] `nyquist_compliant` set to true in the frontmatter

**Approval:** approved 2026-12-05 (209-16: every row green; the full run `tests/e2e-runs/209-full` 973/973, see `evidence/209-16-full-run.md`)
