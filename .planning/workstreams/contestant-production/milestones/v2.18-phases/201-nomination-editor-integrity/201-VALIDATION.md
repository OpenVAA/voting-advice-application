---
phase: 201
slug: nomination-editor-integrity
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-30
---

# Phase 201 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`) for the write path; Vitest (jsdom) for the frontend; `svelte-check` for NOM-12's type error; Playwright + @axe-core/playwright through the wrapper for E2E |
| **Config file** | `apps/supabase/supabase/tests/database/`, `apps/frontend/vitest.config.ts`, `apps/frontend/tsconfig.json`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/supabase test:db` (needs the local stack, reset under the lock); `yarn workspace @openvaa/frontend vitest run src/lib/contestant` ; `yarn workspace @openvaa/frontend typecheck` |
| **Targeted E2E command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>'`, one run per project (the wrapper keeps only its last `--project`). Every `openvaa-stack-up` and `yarn db:reset` runs under the same lock; a red step's scratch edit, its run and its restore (`trap … EXIT`) go inside one locked `bash -c` |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-full --no-db-reset --no-watch'`, at phase close only, on a database whose applied migrations are exactly the tree's (201-01's migration included; checked, or `yarn db:reset && openvaa-stack-up` under the lock first) |
| **Baseline** | the last full run on record at execution time; currently `tests/e2e-runs/196-full`, 773/773 at 94df882d2 (760 titles): perm-contestant-nominations 106, perm-unnominated-entities 76, contestant-journey 3 |
| **Shared database** | wave B phases may execute in parallel worktrees on one Supabase stack: before every `test:db`, pgTAP run and E2E run, `supabase_migrations.schema_migrations` must hold exactly the tree's migrations, else `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && openvaa-stack-up'` |
| **Estimated runtime** | pgTAP suite: about 2-4 min. Frontend vitest of one folder: under 1 min; whole frontend suite: several min. One targeted perm project: about 45 min, close to a full run — a `--project perm-contestant-nominations` (or `perm-unnominated-entities`) run pulls in the perm chain before it and the chain's anchor list in `tests/playwright.config.ts`, and a `--grep` red run still runs those dependencies. Full suite: about 42-45 min (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the task's own `<automated>` command (pgTAP, vitest of the touched folder, or `typecheck`).
- **After every plan:** its targeted E2E runs, one per project, each new or rewritten test seen red first, then green.
- **Before `/gsd:verify-work`:** plan 201-07's full-suite run, green and reconciled with the summed deltas against the last full run on record at execution time.
- **Max feedback latency:** about 4 min for a task (pgTAP suite); about 45 min for a targeted E2E run, which is why E2E runs are batched per plan and not per task.

### E2E lock budget (near-full runs under the shared lock)

| Plan | Runs | Notes |
|------|------|-------|
| 201-01 | 1 green | also 201-02's targeted run when D-201-20's ancestry check holds |
| 201-02 | 0-1 green | own `perm-unnominated-entities` run only if 201-01's run does not cover it; the separate `contestant-journey` run is dropped (anchor list) |
| 201-03 | 2 red + 1 green | red A (real tree) and red B (guard defeated) need different trees, so they cannot share a run |
| 201-04 | 1 red | all seven planted breaks in one shell; green deferred to 201-05's run (D-201-21) |
| 201-05 | 1 red + 1 green | scans and phone red breaks share one run; the green run also covers 201-04 |
| 201-06 | 1 red + 1 green | kept: the plan may change markup or strings |
| 201-07 | 1 full | phase close |

Total: 10-11 near-full runs, about 8 hours of lock time, sequential (the waves are 1 → 6). Phases 202-205 share the lock: before each run, an executor takes the lock with `flock` (it waits; it never skips or breaks it), and the orchestrator schedules this phase's runs against the siblings' so no plan holds an open red window while another phase's green run starts (tree-state rule).

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 201-01-01 | 01 | 1 | NOM-09, NOM-10 | T-201-01..04 | the planted interleaving and the five new refusals are seen red on today's function | pgTAP | `yarn workspace @openvaa/supabase test:db` | ❌ W0 (file 61 created by the task) | ✅ green · `evidence/201-01-db.md` |
| 201-01-02 | 01 | 1 | NOM-09, NOM-10 | T-201-01..04 | compare-and-set statements; early 22023 refusals; version-map bound | schema + migration | `yarn assert:migrations-frozen` | ✅ | ✅ green · `evidence/201-01-db.md` |
| 201-01-03 | 01 | 1 | NOM-09, NOM-10 | T-201-05 | applied locally; types, lint, equivalence, pgTAP green; W3 seen red on a planted classification; editor E2E green | pgTAP + E2E | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence` | ✅ | ✅ green · `evidence/201-01-db.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 201-02-01 | 02 | 1 | NOM-12 | — | omission is a type error (guard seen red while the field is optional) | typecheck | `yarn workspace @openvaa/frontend typecheck` | ✅ | ✅ green · `evidence/201-02-types.md` |
| 201-02-02 | 02 | 1 | NOM-12 | T-201-06 | every caller passes the value; accessor added | typecheck + unit | `yarn workspace @openvaa/frontend typecheck && yarn workspace @openvaa/frontend test:unit` | ✅ | ✅ green · `evidence/201-02-types.md` |
| 201-02-03 | 02 | 1 | NOM-12 | — | task-state consumers unchanged in the browser | E2E | wrapper `--project perm-unnominated-entities` (pulls in `contestant-journey`), or 201-01's run under D-201-20 | ✅ | ✅ green · `evidence/201-02-types.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 201-03-01 | 03 | 2 | NOM-09 | T-201-07 | three concurrency tests seen red (unchosen election and other constituency of a chosen election: today's page; all three: planted guard defeat) | E2E | wrapper `--project perm-contestant-nominations --grep "concurrent:"` | ❌ W0 (spec created by the task) | ✅ green · `evidence/201-03-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 201-03-02 | 03 | 2 | NOM-09 | T-201-07 | appeared nominations rebuilt as kept where stored, never removed or moved | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contestant/nominations "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations"` | ✅ | ✅ green · `evidence/201-03-e2e.md` |
| 201-03-03 | 03 | 2 | NOM-09 | — | concurrency tests green | E2E | wrapper `--project perm-contestant-nominations` | ✅ | ✅ green · `evidence/201-03-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 201-04-01 | 04 | 3 | NOM-11 | T-201-08 | component-only states reached in a browser, each seen red | E2E | wrapper `--project perm-contestant-nominations` | ❌ W0 (spec created by the task) | ✅ green · `evidence/201-04-states.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 201-04-02 | 04 | 3 | NOM-11 | — | forwarded refusal carries its message (held before the re-read), or is recorded as a limit | unit + E2E | vitest of the details page; wrapper | ✅ | ✅ green · `evidence/201-04-states.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 201-04-03 | 04 | 3 | NOM-11 | — | green run deferred to 201-05's covering run (D-201-21) | docs | `grep -c "^DEFERRED_GREEN=" evidence/201-04-states.md` | ✅ | ✅ green · `evidence/201-04-states.md` |
| 201-05-01 | 05 | 4 | NOM-11 | — | unscanned states have scan entries in both themes (red in 201-05-02's run, on the named part); a held save is aborted | E2E (axe) | `yarn assert:a11y-scan-wiring`, `yarn typecheck:tests` | ✅ | ✅ green · `evidence/201-05-scans.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 201-05-02 | 05 | 4 | NOM-11 | — | phone-width measurements; one red run for scans and phone tests; covering green run (also 201-04's) | E2E | wrapper `--project perm-contestant-nominations` | ✅ | ✅ green · `evidence/201-05-scans.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 201-06-01 | 06 | 5 | NOM-11 | — | 320 px in six locales; accessible-name and live-region assertions | E2E | wrapper `--project perm-contestant-nominations` | ✅ | ✅ green · `evidence/201-06-reads.md`; `tests/e2e-runs/waveB-final-full` 872/872; browser red not shown (operator ruling 2026-12-02 § 5); unit/component red first |
| 201-06-02 | 06 | 5 | NOM-11 | — | the reads no browser can make are carried to Phase 206 by name | docs | `grep -c "Carried from Phase 201" .planning/workstreams/contestant-production/ROADMAP.md` | ✅ | ✅ green · `evidence/201-06-reads.md`; rows carried to Phase 206 by name |
| 201-07-01 | 07 | 6 | all | T-201-09 | full run green and reconciled; 00008 applied | E2E full | full suite command | ✅ | ✅ green · `evidence/201-07-full-run.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 201-07-02 | 07 | 6 | all | — | todos closed with resolutions | docs | `ls .planning/todos/completed/ | grep -c "177-a-save-built\|177-nomination-write-path\|177-states-held\|177-reads-the-ui\|nominationseditable"` | ✅ | ✅ green · `evidence/201-07-full-run.md` |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky (no flaky status is acceptable under the cardinal rule)*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements. The new files (pgTAP file 61, `concurrent.spec.ts`, `states.spec.ts`) are created by the tasks that first need them, red first.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| What a screen reader announces for the parent group, Keep/Remove, the message region and the two hints; the lists under VoiceOver in Safari; whether a `Button` with `href` should be announced as a button | NOM-11 (todo rows 4-10) | No automated screen reader; the suite has no WebKit project | Carried to Phase 206's keyboard and screen-reader walk (A11Y-08) by plan 201-06, listed by row in ROADMAP Phase 206 "Carried from Phase 201" |
| One ruling for `role="status"` on the constituency step's and the election step's hints | NOM-11 (todo row 8) | An operator ruling, not a test | Carried to Phase 206's sitting |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 600 s for every task's own automated check (E2E runs, about 45 min each, are batched per plan; see the lock budget)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-02

**Sign-off (2026-12-02):** every row green with its evidence, on the merged wave B tree's full run `tests/e2e-runs/waveB-final-full` 872/872 (exit 0, 0 failed, 0 did not run, no void marker), reconciled against `tests/e2e-runs/196-full` (773) with the summed wave B deltas (see the phase-close evidence file). The perm-chain red-first browser runs are not shown (operator ruling 2026-12-02 § 5).
