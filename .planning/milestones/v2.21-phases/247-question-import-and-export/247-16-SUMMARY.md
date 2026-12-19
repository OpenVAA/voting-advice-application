---
phase: 247-question-import-and-export
plan: 16
subsystem: admin-questions-import
tags: [verification, gates, bundle, e2e, full-run]
requires:
  - phase: 247-15
    provides: "the phase's last product-code commit (XLSX) and the 247-15-green targeted baseline"
provides:
  - "247-16-gates.md: every tree and database gate exit 0 after the last code commit, the bundle attribution and the Expected line"
  - "247-16-numbers.md: migration 00039 / pgTAP 84 re-check on every coordination ref"
  - "247-16-expected.json: per-project expectation (1140), generated before the run"
  - "247-16-full-run.md: green full run 247-full and the IO-02..IO-08 / D-01..D-21 trace"
affects: [phase-247-verification]
tech-stack:
  added: []
  patterns:
    - "A/B attribution of voter-bundle growth by building without the phase's message catalogue"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-16-gates.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-16-numbers.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-16-measure.json
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-16-expected.json
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-16-full-run.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "Phase 247 closes on 247-full: 1140/1140 = 246-full 1114 + 26 (admin-questions 66 -> 92), wrapper exit 0, not void"
  - "Voter-bundle growth (+156,110 B raw) is the adminApp.import message catalogue (+155,522 B) reaching the voter closure through t() by design, as in 241/245/246; +588 B shared-registry residue; no import/export or XLSX code in any voter chunk"
  - "Migration 00039 / pgTAP 84 still collide with origin/feat/multi-tenant-foundations: recorded as the open operator merge-order item, not renumbered"
metrics:
  duration: "2h11m"
  completed: 2026-12-16
  tasks: 2
  files: 7
requirements-completed: [IO-02, IO-03, IO-04, IO-05, IO-06, IO-07, IO-08]
---

# Phase 247 Plan 16: Gates, numbers, bundle and the full run `247-full` Summary

**Every gate green after the last code commit, the shared numbers and the voter bundle cleared, and one complete green full E2E run `247-full` of 1140 tests equal to `246-full` (1114) plus the phase's 26 recorded admin-questions tests, per project.**

## Performance

- Started 2026-12-16T12:15:11Z, ended 2026-12-16T14:26:20Z (about 2 h 11 min; the full run took 1.5 h of it).
- 2 tasks, 3 commits plus this summary's.

## Task 1: gates, numbers, bundle, expectation (`6e8653a4b`, `805200a9b`)

**Gate exits (final):** `yarn build` 0, `yarn lint:check` 0, `yarn format:check` 0, `yarn workspace @openvaa/frontend check` 0 (4590 files, 0 errors, 0 warnings), `yarn test:unit` 0 (27/27 turbo tasks), `assert:comment-hygiene` 0, `assert:admin-kit-markup` 0, `assert:migrations-frozen` 0, `assert:unit-coverage` 0, `assert:project-scoped-queries` 0, `assert:rpc-nullability` 0, `assert:a11y-scan-wiring` 0, `assert:i18n-catalog-namespaces` 0, `deno check .` 0; in one stack hold `yarn db:reset` 0, `test:db` 0 (92 files, 4148 tests PASS), `db:lint:sql` 0 (the 3 pre-existing FK advisories), `check:schema-equivalence` 0 (EQUAL), applied-gate `last 00039` ok. D-20: terraform not installed; infra unchanged since 247-01, `test:unit:infra` passed.

**First-pass reds:** `lint:check` and `test:unit` failed on Deno npm resolution (turbo's strict env drops `DENO_CERT`, cold Deno cache in this container); the standalone `deno check .` filled the cache and both reruns passed, no code change. `format:check` failed on stray untracked root `frontend/.svelte-kit` / `docs/.svelte-kit` (moved into the session scratchpad) and on the 247-01 docs table (fixed, below).

**Numbers:** v2.20 (`8a34b0bbe`) and akita (`77965c408`) moved and were re-checked fresh: `00039` and `84` free. `origin/feat/multi-tenant-foundations` (`6cdbfd79a`, merge base still `f297d2c68`) still has `00038_tenancy_data_model`, `00039_feedback_refused_when_archived` and `84-project-domains.test.sql` — the collision 247-01 recorded; recorded again, not renumbered (operator merge-order item). No remote branch carries a `(248-…)` commit.

**Bundle** against `247-01-measure-pre.json`: voter JS +156,110 B raw / +39,292 gzip; admin-only static JS +94,825 / +27,351; app.css +324. An A/B build without the seven `adminApp.import.json` files attributes +155,522 / +39,126 of the voter growth to the message catalogue (the whole Paraglide catalogue reaches the voter closure through `t()`, by design, as 241/245/246 recorded), leaving +588 / +166 of shared-registry residue (the `upload` icon registry entry is verified in the voter root chunk). `voter-grep` finds no import/export module and no XLSX library marker in any voter chunk.

**Expectation:** `247-16-expected.json`, 140 projects, generated with `node -e` from `246-18-expected.json` (= `246-full` per project; `246-full` itself is absent from this container) plus the recorded deltas: admin-questions +4 (247-12), +5 (247-13), +14 (247-14), +2 (247-17), +1 (247-15) = 92; every other project 0. `Expected: 1140`.

## Task 2: full run and verdict (`8feecf779`)

- `tests/e2e-runs/247-full` via `$HOLD 247-full` at HEAD `805200a9b`: wrapper exit 0, not void, preflight ok, restore ok.
- 1140 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run; all 140 projects equal to the expectation; admin-questions 92/92.
- `project-pins.mjs` exit 0 against `247-15-green` (+0) and `247-13-green` (+17, exactly the 247-14/17/15 titles), 0 REMOVED. The 26 `import and export` titles in `247-full` are exactly the union of the `247-*-e2e.md` lists; the other 66 admin-questions tests equal `246-full`'s count. Against `246-full` itself `project-pins` exits 2 (directory absent), as in 247-13 … 247-17; `247-16-full-run.md` states what each comparison was made against.
- `247-16-full-run.md` traces IO-02 … IO-08 and D-01 … D-21 (D-21: the two 247-17 unserved-locale tests; D-20: the gate record, no >512 KB E2E exists).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Docs page table not prettier-formatted**
- **Found during:** Task 1 (`yarn format:check`)
- **Issue:** the `BODY_SIZE_LIMIT` table 247-01 added to the environment-variables docs page was not aligned, so the docs workspace's format check failed.
- **Fix:** `prettier --write` on that one file (alignment only).
- **Files modified:** `apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md`
- **Commit:** `6e8653a4b`. No E2E project serves the docs site, so no targeted run was owed; the full run was made after it.

**2. [Rule 3 - Blocking] Stray untracked root `frontend/.svelte-kit` and `docs/.svelte-kit`**
- Untracked `svelte-kit sync` output from an earlier session made `format:check` report 123 files. Moved into the session scratchpad (not deleted, no tracked file touched; the tracked `docs/key-generation.md` stays in place).

### Other notes

- `246-full` is absent from this container, so the expectation's per-project source is `246-18-expected.json` (verified equal to `247-baseline.md`'s list generated from `246-full`'s `summary.json`) and the title pins use the latest targeted runs present.
- The plan text mentions both 1140 and a stale 1138; the recorded deltas give 1140.
- The plan forbids editing STATE.md / ROADMAP.md / REQUIREMENTS.md, while the orchestrator asked for the state update; the state update follows the orchestrator, through the `gsd-sdk` state handlers as in 247-15.

## Known Stubs

None (no product code beyond the docs formatting).

## Threat Flags

None. T-247-60 (expectation committed before the run, generated not hand-written), T-247-61 (numbers re-checked; the known collision recorded for the operator), T-247-62 (bundle measured and grepped) are all mitigated as planned.

## Self-Check: PASSED

- All five evidence files and this summary exist; `tests/e2e-runs/247-full/summary.json` exists.
- Commits `6e8653a4b`, `805200a9b`, `8feecf779` are in `git log`.
