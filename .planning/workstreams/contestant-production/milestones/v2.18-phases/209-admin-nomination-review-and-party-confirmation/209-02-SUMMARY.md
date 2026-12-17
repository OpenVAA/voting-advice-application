---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 02
subsystem: database
tags: [supabase, postgres, pgtap, rpc, admin, nominations, audit]
requires:
  - phase: 209-01
    provides: public.contestant_requests, private.requested_name_key, private.nomination_is_placeholder, admin_get_nomination_panel, the eight review audit actions
  - phase: 208.1
    provides: private.parent_nomination_resolved, private.nomination_parent_target, the SET CONSTRAINTS form of set_entity_nominations
  - phase: 208
    provides: private.audit_record, public.admin_update_entity (OV007)
provides:
  - public.admin_nomination_actions(p_project_id uuid, p_actions jsonb), SECURITY INVOKER, per-action sub-transactions
  - private.contestant_notice_record, private.name_request_decided, private.nomination_placeholder_checked (DEFINER, each gated on nomination.confirm)
  - SQLSTATE OV008 (parent required) and OV010 (ambiguous accept)
  - migration 00022_admin_nomination_actions.sql
affects: [209-03, 209-07, 209-09, 209-10, 209-11, 209-12, 209-14, 209-15]
tech-stack:
  added: []
  patterns:
    - "Batch RPC with one PL/pgSQL BEGIN … EXCEPTION sub-transaction per action, mapping SQLSTATE to a per-row outcome; the deferred parent rule forced IMMEDIATE then DEFERRED inside each block"
    - "Per-row batch id: generated before the block, published to the call only when the block lands, so a rolled-back row never leaves a batch id behind"
    - "INVOKER RPC reaches a no-API-role definer predicate only through a private definer wrapper that asks the permission itself"
key-files:
  created:
    - apps/supabase/supabase/migrations/00022_admin_nomination_actions.sql
    - apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql
  modified:
    - apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - scripts/assert-project-scoped-queries.mjs
key-decisions:
  - "SECURITY INVOKER: every write meets the policies, column grants and triggers exactly as a direct write would; the two contestant_requests writes go through private DEFINER helpers that check nomination.confirm themselves"
  - "link and merge take a parent entity id and resolve its nomination per contest with private.parent_nomination_resolved"
  - "A created party is inserted confirmed = true; its new nomination is unconfirmed (kind 4, separate confirm)"
  - "accept matches private.requested_name_key over every locale value of name (not short_name) of the project's organizations (alliances for an organization member)"
  - "merge and delete act only where private.nomination_placeholder_checked is true, else P0002 (not-found); a parent nomination this RPC creates carries the admin's created_by and is never a placeholder"
  - "delete sets every child parentless and unconfirmed, audits nomination.unconfirm for each child that was confirmed, and records a removed notice per child"
  - "create answers created_entity_id, created_entity_type and created_entity_version (ISO string, as PostgREST)"
  - "Notices: linked/created/rejected per member, removed per deleted placeholder's child; placeholder confirm and merge, panel confirm, unconfirm and symbol write none; batch_id is null when no notice landed"
  - "link, create, accept and reject act only on members that ask for a parent (nomination_requests_parent); a member without a request answers not-found"
  - "Results index from 0; confirm/unconfirm/symbol that change nothing write and audit nothing and answer done"
  - "A confirm on a nomination with a pending request answers failed (the trigger raises P0001); a symbol over 50 characters refuses the whole call with 22023"
  - "OV010 is the ambiguous code; 23514 is read as parent-required only when its message is the parent rule's"
requirements-completed: []
duration: 1h05m
completed: 2026-12-04
---

# Phase 209 Plan 02: The admin nomination action RPC Summary

**`public.admin_nomination_actions` is the one admin write for every resolution and correction of the phase: link, create, accept, reject, confirm, unconfirm, symbol, merge, delete, approve-name and reject-name. Each action is its own sub-transaction, version-guarded, audited with ids or column names only, and answered with its own outcome; the decided notices share one batch id. Migration `00022`, pgTAP `72` (97 assertions), all green.**

## Performance

- **Duration:** about 1 h 05 min (21:08 to 22:10 UTC), of which 39 min was the targeted E2E run
- **Tasks:** 2
- **Files:** 2 created, 5 modified

## Accomplishments

- `public.admin_nomination_actions(p_project_id, p_actions)`: the `nomination.confirm` gate first (42501), then the whole-argument shape check (22023: not an array, 0 or over 1000 actions, unknown action, member without a uuid id or a version, duplicate members, a reason over 1000 characters, a symbol over 50 after the trim, a malformed `entity`), then one `BEGIN … EXCEPTION` block per action mapping OV007 `changed`, OV008 or the parent rule's 23514 `parent-required`, 42501 `forbidden`, 23505 `duplicate`, OV010 `ambiguous`, P0002 `not-found`, anything else `failed`.
- `link`/`create`/`accept` resolve the party's nomination at each member's own contest with `private.parent_nomination_resolved` and clear the key with `private.nomination_parent_target('entity', …)`; `reject` pre-checks `nomination_shape_rule(...) = 'parent_required'` (OV008) and clears with `'none'`; `merge`/`delete` first require `private.nomination_placeholder_checked`; `approve-name` calls `public.admin_update_entity` then `private.name_request_decided`.
- Every block ends with `SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE; … DEFERRED;`, so the deferred rule fires inside the row it belongs to.
- Three private DEFINER helpers in 509, each gating on `nomination.confirm`: `contestant_notice_record` (decided parent notice, checks the nomination is that entity's in the project), `name_request_decided` (OV007 on a stale request, P0002 when not a pending name row of the project), `nomination_placeholder_checked` (project-scoped read, answers `private.nomination_is_placeholder`).

## Task Commits

1. **Task 1: RED pgTAP 72**: `841e9a1fe` (test)
2. **Task 2: GREEN RPC, helpers, migration 00022, 07 pins, types, gate entry**: `f4942273a` (feat)

## Evidence

**RED (Task 1)**: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db'` → `72-admin-nomination-actions`: `ERROR: function public.admin_nomination_actions(unknown, jsonb) does not exist` (10 tests run, 9 failed, exit 3). On that database, which held earlier E2E audit rows, `66` (test 56) and `67` (test 78) also failed: the state-dependent pair plan 01 recorded. Both passed on the freshly reset database below. Every other file passed.

**[BLOCKING] local apply**: under the lock, `openvaa-stack-up && yarn db:reset` (exit 0), then `psql … -Atc "select version from supabase_migrations.schema_migrations order by version desc limit 2"` printed:
```
00022
00021
```

**GREEN (Task 2)** on the freshly reset database: `bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db` → `Files=80, Tests=3683, Result: PASS` (72: 97/97, 71, 07 `plan (50)`, 66, 67 all passing).

**Gates**, all exit 0: `yarn db:lint:sql` (0 errors; its 3 warnings are the existing FK-index ones plan 01 recorded), `yarn check:schema-equivalence` (EQUAL; CREATE FUNCTION 215, GRANT 792), `yarn assert:migrations-frozen` (22 migrations), `yarn assert:project-scoped-queries` (0 violations), `yarn assert:comment-hygiene` (0 violations), `yarn assert:rpc-nullability` (0 violations), `npx prettier --check` on every touched file, `yarn build --filter=@openvaa/supabase-types`.

**Acceptance greps:**
- `72`: `ACTIONS:` 98 lines (97 assertions + the header); the action-name regex 71; `organization_list'` 1; `ambiguous` 4; `parent-required` 8; `nomination_placeholder_checked` 13.
- `00022`: `SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE` 1; `'nomination.confirm'` 4; `SECURITY INVOKER` 3.
- `git diff a4569c417 -- …/503-entity-rpcs.sql …/011-validation-functions.sql | wc -l` → 0.
- `grep -c "FUNCTION private.nomination_placeholder_checked" 509` → 3: one `CREATE OR REPLACE FUNCTION` plus the `REVOKE`/`GRANT EXECUTE ON FUNCTION` lines (`grep -c "CREATE OR REPLACE FUNCTION private.nomination_placeholder_checked"` → 1).
- In the body of `admin_nomination_actions`, `nomination_is_placeholder` occurs 0 times (`sed -n '/^CREATE OR REPLACE FUNCTION public.admin_nomination_actions/,/^\$\$;/p' 509 | grep -c nomination_is_placeholder` → 0).
- `07`: `nomination_placeholder_checked` 2.
- The only `confirmed` writes in the function body:
```
314:              VALUES (p_project_id, v_name, v_short_name, v_color, true)    -- the created organization
318:              VALUES (p_project_id, v_name, v_short_name, v_color, true)    -- the created alliance
410:            SET confirmed = v_confirm                                       -- confirm / unconfirm
477:                  confirmed = false                                         -- delete: the children stand alone, unconfirmed
```
  No `link`, `create`, `accept` or `reject` statement writes a nomination's `confirmed` (pinned in 72: "link confirms nothing", "create confirms neither the member nor the new parent nomination").

**Recorded outcomes the plan left open:** a confirm on a nomination with a pending request answers **`failed`** (rule 1 of `enforce_nomination_confirmation` raises P0001); a symbol of 51 characters refuses **the whole call with 22023**.

**Browser proof.** No served change (no frontend file; the RPC has no caller yet); browser proof of the actions is by 209-14/209-15. Because the migration changes the shared schema, one targeted run covered the projects on the same tables and triggers. On a clean `git status --porcelain -- apps packages tests`:
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up >/dev/null 2>&1; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-02-perm-contestant-nominations --no-db-reset --no-watch --project perm-contestant-nominations'`
Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), HEAD `f4942273a`, 694 passed in 38.7 min**, 0 failed, 0 flaky, 0 skipped, 0 did not run. Restore ok.

| Project | 208.1-full | 209-02-perm-contestant-nominations | Delta |
|---|---|---|---|
| perm-contestant-nominations | 164 | 164 | 0 |
| admin-contestants (closure) | 46 | 46 | 0 |
| admin-account-flows (closure) | 25 | 25 | 0 |
| perm-unnominated-entities (closure) | 76 | 76 | 0 |
| perm-organization-editing (closure) | 47 | 47 | 0 |
| every other project in the closure (103 projects in all) | 336 | 336 | 0 |
| **run total** | 694 | 694 | 0 |

Every one of the 103 projects in the run has the same count as `208.1-full`, and its file and title set is identical (compared programmatically). No test was added, removed or renamed. `admin-account-flows.spec.ts:161`, the open deferred item, ran and passed; it did not recur.

## Files Created/Modified

- `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql`: header list and dependencies, the three private helpers and `public.admin_nomination_actions` with their grants.
- `apps/supabase/supabase/migrations/00022_admin_nomination_actions.sql`: banner (`WHAT IT ADDS`, `WHAT IT CHANGES`, `WHAT IT LEAVES`) and the same four functions, byte-identical to 509's block; manifest line (sha256 `38741cd5…`).
- `apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql`: `plan (97)`.
- `apps/supabase/supabase/tests/database/07-rpc-security.test.sql`: one pin of the three helpers (prosecdef, `search_path=""`, EXECUTE for authenticated and service_role, not anon), `plan (49)` → `plan (50)`.
- `packages/supabase-types/src/database.ts`: one line, `admin_nomination_actions`.
- `scripts/assert-project-scoped-queries.mjs`: `admin_nomination_actions: 'requires p_project_id'`.

## Decisions Made

The plan's decisions, and those made during execution, are in the frontmatter's `key-decisions`. The ones made during execution:
- link/create/accept/reject require every member to ask for a parent; a member that does not answers `not-found` (a stale queue row whose version did not change).
- Members of one action must all be candidates or all organizations, and an accept's members must share one `requested_name_key`; otherwise the row is `failed`.
- A merge into the placeholder's own party is `failed` (22023 inside the block).
- A created party's name values are trimmed and blank ones dropped; name values are capped at 200 characters, as `request_entity_name_change` caps them. Accept's created name is the first member's request, trimmed and with inner white space collapsed.
- `removed` notices carry `requested: null` and the deleted placeholder's party as `parent_entity_type`/`parent_entity_id`.
- `index` counts from 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The RED test counted audit rows across the whole table**
- **Found during:** Task 2 (first GREEN run against the shared database)
- **Issue:** "stale rows write no audit row" read 137 audit rows left by earlier E2E runs in other projects.
- **Fix:** the counts in 72 are scoped to project A.
- **Commit:** `f4942273a`

**2. [Rule 3 - Blocking] `db:lint:sql` and comment hygiene**
- plpgsql_check flagged a never-read `v_decided`; the decision calls are now `PERFORM`. The hygiene guard refused a multi-line fixture comment in 72; it is now one line. Both are in `f4942273a`.

**3. Generated types:** `yarn db:types` on a freshly reset database drops the pgTAP helpers (`create_test_data`, `reset_role`, the witness functions) that every committed `database.ts` carries. The types were regenerated after the suite had installed them, so the diff is the one new RPC line.

## Issues Encountered

None beyond the deviations. RED failed as expected, GREEN passed, and the targeted run was green on its first attempt.

## Known Stubs

None. The RPC has no caller yet: plans 07 (writer), 09, 10 and 11 call it. This is the planned order.

## Threat Flags

None. Every surface is in the register: T-209-08 (gate first, in the RPC and in all three helpers; pgTAP refuses the project editor, `candidate_a` and `admin_b`), T-209-09 (every read `project_id = p_project_id`; the placeholder helper P0002 for project B), T-209-10 (version compare plus `AND updated_at = version`), T-209-11 (bounds checked before any read), T-209-12 (audit per affected row in the same block), T-209-13 (reason only in `contestant_requests.reason`; pgTAP asserts no audit row carries it), T-209-14 (the two-row case), T-209-14a (helper refusals in 72, grants in 07).

## TDD Gate Compliance

RED `841e9a1fe` (`test(209-02)`) precedes GREEN `f4942273a` (`feat(209-02)`). No refactor commit.

## Notes for Later Plans

- **Plan 07 (writer):** map the outcomes `done|changed|parent-required|forbidden|duplicate|ambiguous|not-found|failed` per row; call-level errors are 42501 and 22023 only. `OV008` and `OV010` never reach the client as errors (they are per-row outcomes), so `REFUSAL_CODES` needs them only if the writer wants to name them. `index` is 0-based. Versions are compared as timestamptz, so any ISO string of the exact value works, but pass the PostgREST string untouched (microseconds).
- **Plan 07/09:** a confirm on a requested nomination answers `failed`, not `forbidden`; the queue should not offer it (kind 4 excludes requested rows).
- **Plan 10 (create-party dialog):** `created_entity_version` is the ISO `updated_at` of the new party, for the guarded image write. Only `name`, `short_name` and `color` are accepted in `entity`; the image is not.
- **Plan 03 (claim):** parent notices are `status` `approved` (outcome `linked`/`created`), `rejected` or `removed`; `details.requested` is null for `removed`, and `parent_entity_id` names the party in every outcome but `rejected`. Name decisions are the request row itself, now `approved`/`rejected` with the batch id.
- **Plans 14/15 (E2E):** an accept creates a confirmed party (Pitfall 7: never confirm its nomination in E2E). A merge or delete on an admin-made parent answers `not-found`.

## Self-Check: PASSED

- FOUND: `apps/supabase/supabase/migrations/00022_admin_nomination_actions.sql`
- FOUND: `apps/supabase/supabase/tests/database/72-admin-nomination-actions.test.sql`
- FOUND: `tests/e2e-runs/209-02-perm-contestant-nominations/results.json`
- FOUND commit `841e9a1fe`
- FOUND commit `f4942273a`
