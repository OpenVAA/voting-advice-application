---
phase: 270-edge-functions-per-project
plan: 03
subsystem: supabase schema (project_domains)
tags: [database, migration, multi-tenant, project-domains, edge-functions]
requires: [270-02]
provides:
  - public.project_primary_host(p_project_id uuid) RETURNS text, the verified primary host of a non-archived project, service_role only
  - migration 00046_project_primary_host.sql (manifest entry), pgTAP 97, three census lines in 07
  - packages/supabase-types knows project_primary_host
affects: [270-04, 270-05, 270-08, 270-10]
tech-stack:
  added: []
  patterns:
    - "an invoker-rights SQL lookup for the service role, REVOKE from PUBLIC, anon, authenticated; refusals pinned both behaviourally (97) and by privilege census (07)"
key-files:
  created:
    - apps/supabase/supabase/migrations/00046_project_primary_host.sql
    - apps/supabase/supabase/tests/database/97-project-primary-host.test.sql
  modified:
    - apps/supabase/supabase/schema/306-project-domains.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
decisions:
  - "Operator round Q2 at its star: a SQL function, migration 00046, pgTAP 97 (both numbers free on the tip, as the plan said)."
  - "07 gains three assertions (anon refused, authenticated refused, service_role allowed) in the form of account_access_mail_settings's neighbouring triad, rather than a two-assertion pair; plan count 51 -> 54."
metrics:
  duration: ~30 min
  completed: 2026-12-17
---

# Phase 270 Plan 03: project_primary_host Summary

The database now has `public.project_primary_host(uuid)`, a single read that tells an Edge Function which host to put a project's links on. It answers the project's primary host when that host is verified and the project is not archived. It answers NULL for a project with no host, an unverified primary host, an archived project, an unknown project and a NULL argument. It answers a suspended project's host. Only the service role can execute it. The function was added to `schema/306-project-domains.sql` beside `project_for_host` and in migration `00046`, which is frozen in the manifest. pgTAP 97 pins every case, and the regenerated types include it.

## Operator round

This plan applies Q2 ★: a SQL function, executable by the service role only. `00046` and `97` were free on the tip (the latest migration was `00045` and the latest pgTAP file `96`). No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | pgTAP first, then the function, the migration and the types | `f733794c7` | `schema/306-project-domains.sql`, `migrations/00046_project_primary_host.sql`, `migrations.manifest.json`, `tests/database/97-project-primary-host.test.sql`, `tests/database/07-rpc-security.test.sql`, `packages/supabase-types/src/database.ts` |

The commit was pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## Red first

- **Before the function existed:** `yarn db:reset`, then `test:db`, gave 105 files and 4927 tests with Result FAIL.
  - In 97, tests 1–4 failed ("…project_primary_host(uuid) exists", "…is STABLE", "…runs with its caller's rights", "…answers text"), and the file aborted with `function public.project_primary_host(uuid) does not exist`.
  - In 07, tests 15–17 failed ("project_primary_host is NOT executable by anon", "…by authenticated", "…is executable by service_role").
- **Planted controls.** Each variant was applied to the running database with a scratch `CREATE OR REPLACE`, then files 97 and 07 were run:
  1. **Without `d.verified_at IS NOT NULL`:** only 97 test 6 failed, "PROJECT-PRIMARY-HOST: project B, whose primary host is unverified, answers NULL".
  2. **Without `p.status <> 'archived'`:** only 97 test 8 failed, "PROJECT-PRIMARY-HOST: project D, archived, answers NULL".
  3. **The correct body plus `GRANT EXECUTE … TO anon`:** only 07 test 15 failed, "project_primary_host is NOT executable by anon".
     - 97's anon `throws_ok` stayed green under this control. The function runs with its caller's rights, and `anon` has no privilege on `public.project_domains`, so the call still raises 42501, from the table read this time.
     - So the privilege census in 07 is what pins the grant itself, and 97 pins that `anon` cannot read hosts.
  - After the controls, the grant was revoked, 97 and 07 were green again (68/68), and a fresh `yarn db:reset` restored the committed function.

## Verification

Each gate below ran on a fresh `yarn db:reset`:

| Gate | Result |
|---|---|
| `yarn workspace @openvaa/supabase test:db` | PASS, 105 files / 4937 tests. At plan start the tip had 104 files / 4920 tests: one more file and 17 more tests (14 in 97, 3 in 07). |
| `yarn db:types` | adds exactly one line, `project_primary_host: { Args: { p_project_id: string }; Returns: string }` (the same form as `project_for_host`) |
| `yarn db:lint:sql` | exit 0, 0 errors; the 3 warnings are existing foreign keys without indexes in unrelated tables |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn assert:migrations-frozen` | 46 migrations, frozen |
| `yarn assert:rpc-nullability` | 0 violations |
| `DENO_CERT=… yarn test:unit` | exit 0 |
| `deno check .` (`yarn workspace @openvaa/supabase typecheck`) | exit 0 |
| `yarn typecheck`, `yarn lint:check`, `yarn format:check` | exit 0 |

`git diff --name-only 2387df234..HEAD -- apps/supabase/supabase/migrations` lists exactly one new file, `00046_project_primary_host.sql`. Before every `db:reset` and `test:db`, the three `pgrep` checks found no other process.

`.env`'s `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` were compared with `supabase status -o env` without printing either. Both already matched, so `.env` was not changed.

## E2E

**Skipped per operator ruling 2026-12-17.** No served code reads the function yet; 270-04/05 add the callers. The phase-end full run is in 270-10.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 1 - Bug] The first `db:types` run picked up the pgTAP helpers.** I ran `db:types` after `test:db`, which leaves the `00-helpers` functions (`create_test_data`, `set_test_user`, …) in the database. The generated file gained about 30 lines of test helpers. I discarded it, ran `yarn db:reset`, and regenerated: the diff is the one line for `project_primary_host`.
   - **Hand-over (270-10):** run `db:types` only on a fresh reset, never after `test:db`.

### Pending operator review

1. **The 07 census has three assertions, not a pair.** It follows the `account_access_mail_settings` triad beside it, and the plan count went from 51 to 54.
2. **The generated type is `Returns: string`, though the function answers NULL in five cases.** That is the generator's output, the same as for `project_for_host`. 270-04/05 should treat a null answer as "no host" (the `resolveServedProject` lookup in 270-01 already accepts null). No override was added to `database.merged`.
3. **97's anon refusal is also caused by the table privilege**, as described under planted control 3. Only the 07 census pins the EXECUTE grant itself.
4. **The orchestrator's instructions overrode the plan's execution constraints.**
   - The commit was pushed, though the constraints say not to push.
   - STATE/ROADMAP were updated by hand, though the constraints say not to edit them.
   - The E2E run was skipped per the 2026-12-17 ruling.

## Known Stubs

None.

## Threat Flags

None. The function is the plan's planned surface. The plan's threats are mitigated as follows:

- **T-270-08:** the REVOKE, pinned by 07 and 97.
- **T-270-09:** the unverified case, pinned with a planted control.
- **T-270-10:** invoker rights, pinned by `isnt_definer`.

## Self-Check: PASSED

- `00046_project_primary_host.sql` and `97-project-primary-host.test.sql` exist.
- Commit `f733794c7` is on `origin/feat/multi-tenant-foundations`.
- The manifest's last entry is `00046_project_primary_host.sql`.
