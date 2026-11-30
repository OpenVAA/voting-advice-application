---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 02
subsystem: database
tags: [privacy, retention, feedback, rate-limit, migration, pgtap, db]
requires: []
provides:
  - "check_feedback_rate_limit deletes other addresses' expired rows of private.feedback_rate_limits (FOR UPDATE SKIP LOCKED)"
  - "migration 00006_feedback_rate_limit_expiry.sql: the function replaced, the expired backlog deleted once"
  - "pgTAP 60-feedback-rate-limit-expiry.test.sql"
affects: [211-13]
tech-stack:
  added: []
  patterns:
    - "In-trigger expiry of rate-limit rows, as access_caller_take (no pg_cron)"
key-files:
  created:
    - apps/supabase/supabase/migrations/00006_feedback_rate_limit_expiry.sql
    - apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql
  modified:
    - apps/supabase/supabase/schema/107-feedback.sql
    - apps/supabase/supabase/migrations.manifest.json
decisions:
  - "Feedback rate-limit addresses expire in the trigger: each feedback insert deletes every other address's row whose five-minute window has passed; rows of the last window stay until the next insert (residue for the 211-13 operator checklist)"
metrics:
  duration: "~25 min"
  completed: 2026-11-30
---

# Phase 211 Plan 02: Feedback rate-limit addresses expire Summary

`public.check_feedback_rate_limit` now deletes every other client address's row in `private.feedback_rate_limits` whose five-minute window has passed (`FOR UPDATE SKIP LOCKED`, never the caller's own row), and appended migration `00006` replaces the function and deletes the expired backlog once.

## What was done

- **Schema** (`schema/107-feedback.sql`): after the caller's upsert, a `DELETE ... WHERE ip_address IN (SELECT ... WHERE ip_address <> p_client_ip AND window_start + p_window_secs <= now() FOR UPDATE SKIP LOCKED)`. `SECURITY DEFINER` and `SET search_path = ''` are unchanged; the table gains a comment stating a row lives until the next feedback insert after its window ends.
- **Migration** `00006_feedback_rate_limit_expiry.sql`: a `WHAT IT CHANGES.` and a `WHAT IT LEAVES.` paragraph, the `CREATE OR REPLACE FUNCTION` extracted byte for byte from the schema file (diffed: identical), then `DELETE FROM private.feedback_rate_limits WHERE window_start + interval '5 minutes' <= now();`. The function has no `REVOKE`/`GRANT`/`COMMENT` in the schema, and `CREATE OR REPLACE` keeps privileges, so none are re-issued. Manifest line appended with sha256 `82ac82ea…b3da02`.
- **pgTAP** `60-feedback-rate-limit-expiry.test.sql` (6 assertions, TEST-NET-2 only): Test A, an expired `198.51.100.7` row is gone after an anon insert from `198.51.100.8`, which has its own row; Test B (control), a `198.51.100.9` row 4 minutes old keeps its count; Test C, the caller's own expired row is reset to count 1 and a new window, not deleted.

## Verification

- **Red first:** on the unchanged schema the new file failed exactly Test A ("a row whose window has passed is deleted by the next insert from another address"), 5 of 6 passing.
- **Applied locally:** `yarn db:reset` from `migrations/`; `npx supabase test db`: 66 files, 3025 tests, all pass, `60-feedback-rate-limit-expiry.test.sql .. ok`.
- `yarn assert:migrations-frozen`: 6 migrations, match the manifest.
- `yarn db:lint:sql`: 0 errors (3 pre-existing FK-index warnings, not from this change), exit 0.
- `yarn check:schema-equivalence`: EQUAL (CREATE FUNCTION 163 on both sides).
- `yarn db:types`: no diff after a fresh `db:reset` (a first run after the pgTAP run picked up the helpers `00-helpers.test.sql` leaves behind — `create_test_data`, `reset_role`, … — so that output was discarded and types regenerated on a clean reset).
- `yarn build`, `yarn lint:check`, `yarn test:unit`: exit 0.
- **Targeted E2E** (both projects whose specs submit feedback):
  - `tests/e2e-runs/211-02-feedback`, `--project voter-journey`: exit 0, 4 passed (setup, 2 tests, teardown), no void marker.
  - `tests/e2e-runs/211-02-feedback-mobile`, `--project voter-journey-mobile`: exit 0, 3 passed (setup, 1 test, teardown), no void marker.
  - **Count deltas** against the last full run `review-fix-861-889-full3`: voter-journey 2 → 2, voter-journey-mobile 1 → 1 (delta 0 each). No titles changed.

## Commits

- `51638702d` feat(211-02): expire feedback rate-limit addresses [db]

Tasks 1 and 2 share this one `[db]` commit as the plan directs; Task 2 produced no file changes (types no-op).

## Deviations from Plan

- **Stack lock:** per the orchestrator's override, stack commands ran under `flock -o tests/e2e-runs/.stack-run.lock` rather than `flock tests/e2e-runs/.stack.lock` (that lock is held by the running dockerd).
- **Second E2E project:** the plan expected `voter-journey`; `voter-journey-mobile` also submits feedback, so it got its own run.
- Otherwise none — plan executed as written.

## Residue

Rows of a window that has not yet ended, and a row whose window ends after the last feedback insert, stay until the next feedback insert. Recorded for the operator checklist in 211-13.

## Requirements

PRIV-08 is **not** ticked: the feedback-expiry half is done here and the retention deployment setting by 211-01, but "shown in the texts" lands with the notice texts (211-06 and the privacy pages of 211-10..12).

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/migrations/00006_feedback_rate_limit_expiry.sql
- FOUND: apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql
- FOUND: commit 51638702d
