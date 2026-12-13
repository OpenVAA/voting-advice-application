---
phase: 201-nomination-editor-integrity
plan: 01
subsystem: database
tags: [supabase, plpgsql, pgtap, nominations, concurrency]
requires: []
provides: [compare-and-set set_entity_nominations, early 22023 refusals, version-map bound, migration 00008]
affects: [201-03, 209]
tech-stack:
  added: []
  patterns: [statement-level compare-and-set on updated_at, planted interleaving triggers in pgTAP]
key-files:
  created:
    - apps/supabase/supabase/tests/database/61-nomination-write-integrity.test.sql
    - apps/supabase/supabase/migrations/00008_nomination_write_integrity.sql
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-01-db.md
  modified:
    - apps/supabase/supabase/schema/503-entity-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/43-set-entity-nominations.test.sql
    - apps/supabase/supabase/tests/database/50-nomination-write-guards.test.sql
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
decisions:
  - "D-201-01: compare-and-set on each statement, no row lock"
  - "D-201-02: a parent need not be among the listed options (operator ruling 2026-12-01); no refusal built"
  - "D-201-03: no byte bound on the jsonb arguments"
  - "D-201-04: private.nomination_versions_checked holds the version-map bound and shape"
  - "Shortfall classification lives in private.nomination_change_raised (OV003 only for a row the caller reads with another updated_at; else 42501)"
  - "Constituency check runs as the caller; no definer helper needed"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 01: set_entity_nominations write integrity Summary

`set_entity_nominations` now writes only rows whose `updated_at` matches its own comparison read (OV003 on another writer's change, 42501 kept for the lock), bounds `p_expected_versions` at 1000 keys, and refuses a foreign election, an out-of-election or foreign constituency (new or moved) and a foreign parent with 22023 before any write. This ships as migration **00008** (`00008_nomination_write_integrity.sql`, the highest migration on the branch + 1; it may be renumbered at merge in wave order).

## Tasks

| Task | Commit | Result |
|---|---|---|
| 1 pgTAP file 61, red on the current function | 9816f6503 | 11 of 14 red as planned (W1, W2, VERSIONS-1001, E1-E5); W3, VERSIONS-1000, E6 green as guards |
| 2 schema change, helpers, migration, cells, skill docs | ed11907b2 | (with 3) |
| 3 apply, types, lint, green, W3 planted red | ed11907b2 | test:db 67 files PASS; db:types empty diff; db:lint:sql 0 errors; schema-equivalence EQUAL; W3 red under a planted classification, then restored |

## Cells changed in files 43/46/50/54

- 43 `ARG: an election_id that names no election is refused`: message changed to `... no election of the entity's project the caller can read` (22023 both sides).
- 50 `CONST: a move ...` and `CONST: a new nomination ...`: 23514 trigger message changed to 22023 `p_nominations[0] names a constituency_id that is no constituency of its election`.
- 46 and 54: no change needed.

## Deviations from Plan

- **[Rule 3] New private helper `private.nomination_change_raised (p_read jsonb)`** instead of the plan's suggested `(p_row_id uuid, p_read_at timestamptz)`. The DELETE path names several rows, so the helper takes an id-to-updated_at map. It raises only OV003 and returns otherwise, so `c_unwritten` stays in one place.
- **db:types ordering:** running `db:types` after `test:db` picks up the pgTAP helper functions. I discarded that diff and regenerated types right after a reset, which gave an empty diff.
- **E2E deferred (wave-B rules):** see below.

## Deferred E2E

- Command: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-01-perm-contestant-nominations --no-db-reset --no-watch --project perm-contestant-nominations'`
- No new or rewritten specs. Expected count delta: 0 (perm-contestant-nominations 106 on the last full run, plus the deltas of later plans).
- This run also covers 201-02's projects (perm-unnominated-entities, contestant-journey) on a tree that holds 201-02 (D-201-20).
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
