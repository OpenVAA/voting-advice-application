---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 03
subsystem: database
tags: [supabase, postgres, pgtap, rpc, admin, queue, mail, outbox]
requires:
  - phase: 209-01
    provides: public.contestant_requests (mailed_at, batch_id, decided_by), private.requested_name_key, private.nomination_is_placeholder
  - phase: 209-02
    provides: public.admin_nomination_actions and the decided notices it records with one batch id
  - phase: 208
    provides: admin_contestant_page (clamp, strpos search), admin_address_change_check (service-role-only form), private.is_placeholder_email
provides:
  - public.admin_pending_tasks(p_project_id uuid, p_kind text, p_election_id uuid, p_search text, p_offset int, p_limit int) RETURNS jsonb, SECURITY DEFINER, authenticated
  - public.admin_request_notice_claim(p_actor uuid, p_project_id uuid, p_batch_id uuid) RETURNS jsonb, SECURITY DEFINER, service_role only
  - migration 00023_admin_pending_tasks.sql
affects: [209-04, 209-07, 209-08, 209-09, 209-10, 209-14, 209-15]
tech-stack:
  added: []
  patterns:
    - "Queue as a UNION ALL of five kinds projected to (kind, id, sort_at, body, haystack), filtered, counted and paged in one statement"
    - "Outbox claim: UPDATE … SET mailed_at = now() WHERE … mailed_at IS NULL AND decided_by = p_actor RETURNING, aggregated per entity in the same statement"
key-files:
  created:
    - apps/supabase/supabase/migrations/00023_admin_pending_tasks.sql
    - apps/supabase/supabase/tests/database/73-admin-pending-tasks.test.sql
  modified:
    - apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql
    - apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - scripts/assert-project-scoped-queries.mjs
key-decisions:
  - "Queue order is oldest first: sort_at is the oldest member's created_at for a group and the row's created_at otherwise, with ties broken by kind and then id. There is no navigation count: the protected layout does not rerun between admin pages, so a count there would go stale"
  - "The claim requires decided_by = p_actor, so a caller can mail only the notices it decided itself"
  - "Kind 3 is private.nomination_is_placeholder, called directly by the DEFINER queue. A parent an admin's link, create or act-as save created is kind 4"
  - "The claim sets mailed_at before the Edge Function sends, with no retry. A failed send is reported to the admin and the in-app notice stays (T-209-19a, accepted)"
  - "One mail per contestant per batch. A contestant's notices are deduplicated on the whole notice (kind, outcome, requested, parent_name, reason), which covers the plan's (kind, status, requested) case"
  - "A requested-alliance group id carries a ':alliance' suffix so it can never equal a party group's id"
  - "contestant_name is a string for a candidate and the localized name object for any other entity"
  - "Under the election filter, a name request is listed when its entity is nominated in that election"
  - "A placeholder's parent_required is true when any child stands where a parent is required"
requirements-completed: []
duration: 25min
completed: 2026-12-04
---

# Phase 209 Plan 03: The pending-tasks queue read and the notice claim Summary

**`public.admin_pending_tasks` returns the admins' queue one page at a time, at most 50 rows, oldest first. It holds five kinds: requested parties and requested alliances grouped by election and normalised name (each group with its members, `parent_required` and what an accept would do), placeholder parents, unconfirmed nominations, and name-change requests. `public.admin_request_notice_claim` is the service-role outbox claim that `notify` mails from: it claims each notice once, only for the admin who decided it, and returns one entry per contestant with the editors' real addresses and well-formed locales. The work comes with migration `00023` and pgTAP file `73` (91 assertions). The suite passed on a freshly reset database: 81 files, 3774 tests.**

## Performance

- **Duration:** about 25 min (22:05 to 22:30 UTC), of which about 6 min was the targeted E2E run
- **Tasks:** 2 (TDD: RED, then GREEN)
- **Files:** 2 created, 6 modified

## Accomplishments

- `admin_pending_tasks`:
  - **Access:** callers without `project.edit_entities` get NULL; the gate is asked first. An unknown `p_kind` raises 22023.
  - **Paging:** `v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50)` and `v_offset := GREATEST(COALESCE(p_offset, 0), 0)`.
  - **Scope:** kinds 1 to 4 cover only nominations for which `private.nomination_writable(n, e, n.entity_type)` holds.
  - **Accept effect:** a group's accept effect counts the project's organizations (alliances for kind 2) that have a `name` value in any locale with the group's key. This is the same predicate `admin_nomination_actions`' accept uses, so the queue and the action always agree.
  - **Answer:** `total` comes from the filtered set, so an offset past the end still answers the full total. `may_resolve` is `user_can(…, 'nomination.confirm')`. The answer also carries `default_locale` and `elections`.
- `admin_request_notice_claim`:
  - **The claim:** one statement runs `UPDATE … SET mailed_at = now() WHERE project_id = p_project_id AND batch_id = p_batch_id AND decided_by = p_actor AND decided_at IS NOT NULL AND mailed_at IS NULL RETURNING …` and groups the result per entity.
  - **Notice values:** `outcome` is `details.outcome` for a parent notice and `status` for a name notice. `parent_name` is looked up from `details.parent_entity_type`/`parent_entity_id` in the project.
  - **Recipients:** each entity's editors from `grants`, without placeholder or blank addresses and deduplicated by the trimmed, lower-cased address. `preferred_locale` is kept only when it matches `^[a-z]{2,3}(-[A-Z]{2})?$`.
  - **Grants:** revoked from PUBLIC, anon and authenticated, and granted to service_role.
- **Contract match with plan 04:** every entry has string `entity_type`/`entity_id`, an array `recipients` (`email` a non-empty string, `preferred_locale` a string or null) and a non-empty `notices` array. Each notice has `kind`, `outcome`, `requested` (string or null), `parent_name` (object or null) and `reason` (string or null). That is exactly the shape `claimedContestants` accepts.

## Task Commits

1. **Task 1, RED: pgTAP 73**: `99729e4d0` (test)
2. **Task 2, GREEN: the two functions, migration 00023, manifest, 07 census, types and gate entry**: `061a7b709` (feat)

## Evidence

**RED (Task 1):** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db'` gave `73-admin-pending-tasks`: `ERROR: function public.admin_pending_tasks(uuid, text, uuid, text, integer, integer) does not exist` (exit 3). On that database, which still held earlier E2E audit rows, `66` (test 56) and `67` (test 78) also failed. They are the state-dependent pair plans 01 and 02 recorded, and both pass on the freshly reset database below. Every other file passed.

**[BLOCKING] local apply:** under the lock, `openvaa-stack-up; yarn db:reset` exited 0. Then `psql … -Atc "select version from supabase_migrations.schema_migrations order by version desc limit 2"` printed:
```
00023
00022
```

**GREEN (Task 2)** on the freshly reset database: `bash tests/e2e-runs/209-db-check.sh && yarn workspace @openvaa/supabase test:db` gave `Files=81, Tests=3774, Result: PASS`. That includes 73 (91/91), 72, 71, 07 (the census strings updated), 66 and 67.

**Gates**, all exit 0:
- `yarn db:lint:sql`: 0 errors. The 3 warnings are the existing FK-index ones.
- `yarn check:schema-equivalence`: EQUAL (CREATE FUNCTION 217, GRANT 795).
- `yarn assert:migrations-frozen`: 23 migrations.
- `yarn assert:project-scoped-queries`: 0 violations.
- `yarn assert:rpc-nullability`: 0 violations.
- `yarn assert:comment-hygiene`: 0 violations.
- `npx prettier --check` on every touched file.
- `yarn build --filter=@openvaa/supabase-types`.

The types were regenerated after the suite had installed the pgTAP helpers. The diff adds only the two new RPCs.

**Acceptance greps:**
- `73`: `QUEUE:` 92 lines (91 assertions and the header). The kind regex matches 54 lines and `admin_request_notice_claim` 9.
- `07`: `admin_pending_tasks` 2, `admin_request_notice_claim` 1.
- `00023`: `LEAST(GREATEST` 1, `decided_by = p_actor` 1, `mailed_at IS NULL` 1, `requested_name_key` 4.

**Browser proof.** The plan makes no served change: no frontend file changes and neither RPC has a caller yet. Browser proof of the queue is by 209-14/209-15. Because `508`'s shared service-role grant block changed, one targeted run covered the project that drives the `contestant-admin` service RPCs. See § Targeted E2E.

## Targeted E2E

The run started on a clean `git status --porcelain -- apps packages tests`. Command:
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up >/dev/null 2>&1; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-03-admin-contestants --no-db-reset --no-watch --project admin-contestants'`

Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), HEAD `061a7b709`, 48 passed in 5.1 min.** 0 failed, 0 flaky, 0 skipped, 0 did not run. Restore ok.

| Project | 208.1-full | 209-03-admin-contestants | Delta |
|---|---|---|---|
| admin-contestants | 46 | 46 | 0 |
| data-setup-base + data-teardown-base (closure) | 2 | 2 | 0 |

The file and title sets of all three projects are identical to `208.1-full`'s (compared programmatically from both `results.json`), so no test was added, removed or renamed. `admin-account-flows` is not in this project's closure, which means the deferred `admin-account-flows.spec.ts:161` item was not exercised and did not recur.

## Files Created/Modified

- `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql`: the header list and dependencies, plus `public.admin_pending_tasks` with its grants.
- `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql`: the header list and dependency, `public.admin_request_notice_claim`, the service-role REVOKE/GRANT block extended with it, and the block's comment ("seven").
- `apps/supabase/supabase/migrations/00023_admin_pending_tasks.sql`: a banner (`WHAT IT ADDS`, `WHAT IT CHANGES`, `WHAT IT LEAVES`) and the two functions, byte-identical to the schema blocks, with their grants. There is a manifest line for it (sha256 `fd574d42…`).
- `apps/supabase/supabase/tests/database/73-admin-pending-tasks.test.sql`: `plan (91)`.
- `apps/supabase/supabase/tests/database/07-rpc-security.test.sql`: `admin_pending_tasks` joins the authenticated census string and its description. `admin_request_notice_claim` joins the service-role census ("twenty-three").
- `packages/supabase-types/src/database.ts`: the two RPCs.
- `scripts/assert-project-scoped-queries.mjs`: `admin_pending_tasks: 'requires p_project_id'`. The script scans no `functions/` directory, so the claim is not listed, as the plan directs.

## Decisions Made

The plan's decisions and those made during execution are in the frontmatter's `key-decisions`. The ones made during execution are also logged in `209-OPERATOR-DECISIONS.md` § 209-03, with alternatives and how to reverse each.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A candidate has one editor account (`idx_grants_one_candidate_editor`)**
- **Found during:** Task 1 (first RED run)
- **Issue:** the RED fixture gave candidate 320 three editor accounts. The unique index refuses a second candidate editor.
- **Fix:** before the RED commit, the three recipient cases (stored locale, malformed locale, placeholder address) were moved to three candidates (320, 319, 321), all rejected by one action. The claim then answers three entries, and the two-nominations-of-one-candidate deduplication stays on 320.
- **Commit:** `99729e4d0`

**2. [Rule 1 - Bug] Operator precedence in one 73 assertion**
- **Found during:** Task 2 (first GREEN run, 86 assertions passing before it)
- **Issue:** `claim(…) -> 0 - 'notices'` parses as `-> (0 - 'notices')`.
- **Fix:** parenthesised as `(claim(…) -> 0) - 'notices'`.
- **Commit:** `061a7b709`

**3. [Contract refinement] Alliance group id and dedup key.** These are the `:alliance` suffix and the whole-notice deduplication described above. Both are recorded as operator decisions.

## Issues Encountered

None beyond the deviations.

## Known Stubs

None. Neither function has a caller yet: plan 04's `notify` already calls the claim, and plan 07 adds the frontend reads. This is the planned order.

## Threat Flags

None. Every surface is in the register:
- **T-209-15:** the gate returns NULL, and no address or reason appears in any queue row or haystack.
- **T-209-16:** the SQL clamp, pinned at 500 → 50 and 0 → 1.
- **T-209-17:** service role only (07 census and three privilege assertions in 73), `decided_by = p_actor`, the project and batch predicates, and `mailed_at` set in the claiming UPDATE. 73 asserts that a second claim, another actor and another project claim nothing.
- **T-209-18:** `is_placeholder_email` filters recipients (73).
- **T-209-19:** the locale regex (73 asserts a malformed locale comes back null).
- **T-209-19a:** accepted.

## TDD Gate Compliance

RED `99729e4d0` (`test(209-03)`) precedes GREEN `061a7b709` (`feat(209-03)`). There is no refactor commit.

## Notes for Later Plans

- **Plan 07 (schemas):** the zod row union is discriminated on `kind`. `id` is a string: `group:<uuid>:<md5>` for a party group, the same with a `:alliance` suffix for an alliance group, the nomination id for a placeholder or an unconfirmed row, and the request id for a name change. Version fields are ISO strings, as PostgREST returns them; pass them back untouched. `contestant_name` is `string` for a candidate and `Record<locale, string>` otherwise. `children_count` is a number. `election_symbol` may be null. `accept_effect` is `{type:'create'} | {type:'ambiguous'} | {type:'link', entity_id, name}`. `current` for an organization omits `short_name` when it is null. The placeholder row also carries `created_at`. In the generated types, `p_kind`, `p_election_id` and `p_search` are typed `string`, but NULL is a valid value: the writer passes `null` through a cast or a typed wrapper.
- **Plan 09:** a group's `members` are oldest first and carry `version`, so a bulk action can send `{id: nomination_id, version}` directly. `parent_required` on a group means a reject will answer `parent-required`. On a placeholder it means delete should be offered only as merge.
- **Plan 04 / notify:** an entity without a recipient comes back with `recipients: []`, and its notices are already marked mailed, so they stay in-app only.

## Self-Check: PASSED

- FOUND: `apps/supabase/supabase/migrations/00023_admin_pending_tasks.sql`
- FOUND: `apps/supabase/supabase/tests/database/73-admin-pending-tasks.test.sql`
- FOUND: `tests/e2e-runs/209-03-admin-contestants/results.json`
- FOUND commit `99729e4d0`
- FOUND commit `061a7b709`
- No tracked file was deleted by either commit.
