---
phase: 246-question-editor
plan: 15
subsystem: verification
tags: [gates, bundle, migration-numbers, e2e-expectation, checkpoint]
requires:
  - phase: 246-question-editor
    provides: "246-01..246-14 code and their recorded E2E deltas"
provides:
  - "Repository and database gate evidence after the phase's last code commit through 246-14 (all exit 0)"
  - "Bundle measurement against 245, with the voter-closure finding that produced ruling D-14"
  - "Final number check: migration 00037, pgTAP 83 and OV012 clash with no other ref"
  - "Expected full-run total through 246-14: 1114 (246-15-expected.json)"
affects: [246-16, 246-17, 246-18, 247]
tech-stack:
  added: []
  patterns: ["snapshot-isolated bundle measurement (A = phase start, B = A + messages, HEAD)"]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-15-gates.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-15-bundle.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-15-numbers.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-15-expected.json
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-15-full-run.md
  modified:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
key-decisions:
  - "D-14 (operator): @openvaa/app-shared builds as separate modules so admin-only code (orderKeys, 245's admin schemas) leaves the voter closure; orderKeys stays in app-shared (D-06 stands). Executed by 246-17."
  - "D-15 (operator): filling in an empty or missing choice label on an answered question is not a semantic change; changing or clearing a stored non-empty label still is choiceLabel. Executed by 246-16."
  - "The phase full run (246-full) and its verdict moved from this plan to 246-18, so the run follows the code of the two rulings."
requirements-completed: []
duration: ~45min (Task 1 and 2 committed 02:02 UTC; summary 06:50 UTC)
completed: 2026-12-15
---

# Phase 246 Plan 15: Phase Gates, Bundle, Number Check and Expectation Summary

**Every repository and database gate exits 0 after 246-14. The voter bundle carries ~1.7 KB of admin-only `@openvaa/app-shared` code, which went back to the operator as ruling D-14. Migration 00037, pgTAP 83 and OV012 clash with no other ref, and the expected full-run total through 246-14 is 1114.**

## Status

The plan was trimmed after its checkpoint. Both tasks were already committed. This execution only re-ran their `<automated>` verify commands against the trimmed plan, and both pass:

- Task 1 verify: exit 0. It checks the gate lines, `Migration: 00037` in both number files, the bundle record and the `final last:00037 … verdict=ok` line.
- Task 2 verify: exit 0. It checks that the JSON `total` equals the sum of the projects, equals `Expected:` and equals 1114, and that it was committed as `docs(246-15): full-run expectation`.

No gate, build or E2E run was repeated here. 246-18 runs the gates again after the last code commit.

## Task Commits

1. **Task 1: Gates, bundle and final number check** (`2dde2b606`, docs)
2. **Task 2: Expected total through 246-14** (`93b14db25`, docs)

## Gates (`evidence/246-15-gates.md`)

The gates were run at HEAD `cb437dddd`; the phase's last code commit is `b797fdad7`. Each of these exited 0:

- **Tree gates:** `yarn build`, `lint:check`, `format:check`, frontend `check`, `test:unit`, `assert:comment-hygiene`, `assert:admin-kit-markup`, `assert:migrations-frozen`, `assert:rpc-nullability`, `assert-a11y-scan-wiring.mjs`, `assert:project-scoped-queries` and `assert:i18n-catalog-namespaces`.
- **Database gates (one stack hold):** `db:reset`, `applied-gate final last 00037`, pgTAP (91 files, 4085 tests, PASS), `db:lint:sql` and `check:schema-equivalence` (EQUAL).

No gate needed a fix.

## Checkpoint: bundle finding (`evidence/246-15-bundle.md`)

| | Voter closure raw / gzip | Admin-only raw / gzip |
|---|---|---|
| 245 record | 2,039,590 / 606,329 | 329,322 / 109,926 |
| HEAD `cb437dddd` | 2,137,463 / 631,477 | 382,509 / 124,609 |

Most of the voter growth is expected:

- **+95.8 KB raw: the message catalogue.** By design, `t()` imports the whole Paraglide catalogue.
- **Route manifest and route constants.** Every new route adds these.
- **246-02's ordering change:** −16 bytes.

The finding is the remaining ~1.7 KB raw of admin-only code in the shared `@openvaa/app-shared` chunk: the whole `orderKeys` utility (~1,550 bytes) and the question admin schema extension (~135 bytes). No voter node imports it. The package ships as a single ESM file, so Rollup puts all of it into one chunk, and the voter root layout loads that chunk. Because there was no import edge to cut, the plan stopped at a checkpoint and the operator ruled:

- **D-14:** build `@openvaa/app-shared` as separate modules, keep `orderKeys` in app-shared (D-06 stands) and keep the package ESM-only. 246-17 executes it and is measured by this plan's method.
- **D-15** came from the same checkpoint review. Filling in a choice-label translation that was empty or missing is not a semantic change; changing or clearing a stored non-empty label still is `choiceLabel`. This amends UI-SPEC D1 and resolves RESEARCH Open Question 3. 246-16 executes it.

Both rulings are recorded in `246-CONTEXT.md`.

## Number check (`evidence/246-15-numbers.md`)

`Migration: 00037`. The refs checked were HEAD, origin/feat/admin-content-editing `cb437dddd`, origin/akita-ship-wip `6896a4cbf` (highest migration 00032) and origin/feat/voter-production-readiness `6d773006b` (highest 00027). None carries 00037, a pgTAP `83` file or another meaning for OV012. Phase 247 has pushed nothing yet. **No clash; no renumbering needed.**

## Expectation (`evidence/246-15-expected.json`, `246-15-full-run.md`)

The baseline is `245-full` with 1088 tests. The recorded deltas are admin-questions +24 (246-11 +12, 246-12 +7, 246-13 +4, 246-14 +1) and admin-a11y-scan +2 (246-14). Every other plan's recorded delta is 0.

**Expected: 1114.** The keys were generated from the baseline's `byProject`. The full run `246-full`, its judgement and the requirement/decision map moved to 246-18 Task 2. 246-18 re-derives the expectation after 246-16 and 246-17 and compares it key by key with `246-15-expected.json`.

## Carry-forward

- **UI-SPEC deviation, rangeEmpty/scaleFlat:** `editor.errors.rangeEmpty` refuses a number range whose lowest and highest values are equal. `editor.errors.scaleFlat` refuses an ordinal scale whose values are all equal. Both were added beyond the UI-SPEC (Open Question 1), as recorded in 246-01 and 246-05. A duplicate value among otherwise different values is not refused. The phase verification should report this as an accepted deviation.
- **Phase 247 owes an `invalid_number` message.** 246-03 added the interchange error code `invalid_number` and the `number` table codec, both available to 247's import. 247's import message catalogue must give `invalid_number` a user-facing message.

## Deviations from Plan

None in the committed work. The plan was trimmed after the checkpoint: Task 2 steps 2-4 (the full run and its verdict) moved to 246-18. The trimmed plan records this as plan scope, not as a deviation.

## Known Stubs

None. This plan wrote only evidence files.

## Self-Check: PASSED

- All five evidence files exist, along with `246-applied-versions.txt` and its `final last:00037 … verdict=ok` line.
- Commits `2dde2b606` and `93b14db25` are present on `feat/admin-content-editing`.
- Both `<automated>` verify commands exit 0.
