---
phase: 266-authority-queue-and-audit-rpcs
plan: 06
subsystem: frontend-adapter
tags: [admin-writer, integration-test, ci, docs, audit-log, supabase]
requires:
  - phase: 266-04
    provides: "grant.assign rows from the operator grant scripts (described in the database skill)"
  - phase: 266-05
    provides: "the eight project administration methods of SupabaseAdminWriter"
provides:
  - "supabaseAdminWriter.integration.test.ts: every new admin-writer method through signed-in sessions against a live stack"
  - "ADMIN_WRITER_INTEGRATION_REQUIRED, set by the CI job dev-seed-integration, which now runs the file"
  - "API README section, Admin App developer guide section 'Project administration', database skill item 14"
affects: [266-07, 265]
tech-stack:
  added: []
  patterns:
    - "live-stack writer test: service-role setup, users signed in after their grants, the writer over each user's own client, a teardown that fails the run on leftovers"
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
  modified:
    - .github/workflows/main.yaml
    - apps/frontend/src/lib/api/README.md
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - .claude/skills/database/SKILL.md
key-decisions:
  - "The test creates its own project with the writer itself (case 1) and tears it down by deleting the project, which cascades its settings, invitations and audit rows and fires the grant cleanup trigger"
  - "The CI job's timeout stays at 10 minutes: the new file runs in about 1.5 s locally"
requirements-completed: [ACC-01, ACC-02, ACC-03, ACC-04, ACC-05, ACC-06, ACC-07]
duration: 13min
completed: 2026-12-13
---

# Phase 266 Plan 06: Admin writer live proof and documentation Summary

**`supabaseAdminWriter.integration.test.ts` drives all eight project administration methods of `SupabaseAdminWriter` through signed-in users' own sessions against the local stack: 9 cases green, every refusal an API session can provoke observed as its typed outcome, the invitation audit rows read back through the read policy, nothing left behind. It runs in the CI job `dev-seed-integration` under `ADMIN_WRITER_INTEGRATION_REQUIRED=1`. The API README, the Admin App developer guide and the database skill describe the calls, their authority and the audit log.**

## Performance

- **Started:** 2026-12-13T22:50Z (plan start `634c849f7`)
- **Completed:** 2026-12-13T23:03Z
- **Tasks:** 2, one commit each
- **Files modified:** 5

## Operator round

Every item is at its ★ and no alternative was applied. The test asserts the ★ answers where they are visible through the API: Q2 (a project admin's people list holds the editor invitation and not the admin one), Q3 (`PE` is refused the people list), A3 (a global admin reads the project rows), P2 (the cross-project methods are called through a writer built on another project).

## Cases run (local stack, `yarn db:reset` first)

`G` global admin; `PA`, `PA2` project admins and `PE` project editor of `P`; each a user created with `email_confirm` and signed in after its grant.

| # | Case | Outcome |
|---|---|---|
| 1 | `G.createProject` | `ok`, uuid `P` |
| 2 | subdomain `'one'` on the stock stack (no tenant zone) · `PA.createProject` · unknown account · `locales: ['en']`, default `'fi'` · blank name | `no-tenant-zone` · `forbidden` · `not-found` · `invalid-locales` · `invalid` |
| 3 | `G` suspends and reactivates `P` · `PA` archives · `G` on a random id | `ok`, `ok` (stored status `active`) · `forbidden` · `not-found` |
| 4 | `PA.listMyProjects` · `PE.listMyProjects` | `P` with `{project, admin}` and `project.manage_editors` · `P` with `{project, editor}` without it |
| 5 | `PA` invites an editor · same again · `PA` invites an admin · bad address · `G` (on `P`) invites an admin | `ok` · `duplicate` · `forbidden` · `invalid` · `ok` |
| 6 | `PA.listProjectPeople` · `PE.listProjectPeople` | grants exactly `PA`, `PA2`, `PE` with their addresses (total 3, `G` absent); editor invitation present, admin invitation absent · `forbidden` |
| 7 | `G` reads `P`'s audit rows; `PA` deletes the editor invitation, again; `PE` deletes the admin invitation | 1 `project.create`, 2 `project.status`, 2 `invitation.insert`; `ok`, `not-deleted`, `not-deleted`; then 1 `invitation.delete`; no `details`/`fields` holds `@` |
| 8 | `PA` revokes `PE`'s grant · `PA2`'s grant · a random id | `ok` with one `grant.revoke` row whose subject is `PE` · `forbidden` · `not-found`; `PA2`'s grant still there |
| 9 | `G.listPendingTasksAcross([P])` · fresh `PE2` (editor of `P`) on `[default project]` | `ok`, `rows: []`, `total: 0`, `projects` = `[P]` · `{ rows: [], total: 0, projects: [] }` |

Run: `Test Files 1 passed (1)`, `Tests 9 passed (9)`, about 1.5 s. Run twice on the same reset stack, both green. After each run `select count(*) from auth.users where email like 'admin-writer-integration-%'` is `0` and `public.projects` holds the seed's one project; the only rows without an entity left in `admin_audit_log` are the seed's own `project.create` and `settings.write` of the default project.

## Refusals: where each is proven

- **Observed live here:** `forbidden` (42501), `not-found` (P0002), `invalid` (22023 and the pre-call address check), `duplicate` (23505), `invalid-locales` (23514), `no-tenant-zone` (OV103), `not-deleted`.
- **Not provokable by an API session on a stock stack:**
  - `invalid-label` (OV101) and `reserved-label` (OV102) need a tenant zone, which only the owner writes. The case branches on the outcome: with a zone it asserts both. Proven by pgTAP file 81 and the unit tests.
  - `own-authority` (OV106): no grant of a project is what authorises its own holder to revoke it under today's matrix. Proven by pgTAP file 86 (matrix replaced inside the test transaction) and the unit tests.
  - `host-taken` (23505 from `create_project`) needs a tenant zone too; pgTAP file 81 and the unit tests.

## Controls

**Argument-name drift (red first).** `p_grant_id` renamed to `p_grant` in `revokeGrant`'s call, the file run, then `git checkout --` of the adapter (diff empty afterwards):

```
× 8. a project admin revokes an editor's grant and not another admin's
AssertionError: expected { type: 'failure' } to deeply equal { type: 'ok' }
Tests  1 failed | 8 passed (9)
```

PostgREST's reply to that argument set, asked directly: `{"code":"PGRST202","details":"Searched for the function public.admin_revoke_grant with parameters p_grant, p_project_id ... but no matches were found in the schema cache."}`. The unit tests, over a mocked client, accept the renamed argument.

**No-silent-skip flag** (from a shell that never sourced `.env`):

1. `env -u SUPABASE_URL ADMIN_WRITER_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration` → **exit 1**:
   `Error: ADMIN_WRITER_INTEGRATION_REQUIRED=1 but SUPABASE_URL is unset. This file is required to EXECUTE in this run; ...` / `Test Files 1 failed (1)` / `Tests no tests`
2. `env -u SUPABASE_URL -u ADMIN_WRITER_INTEGRATION_REQUIRED yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration` → **exit 0**: `Test Files 1 skipped (1)` / `Tests 9 skipped (9)`

## CI change

`.github/workflows/main.yaml`, job `dev-seed-integration`: one env line `ADMIN_WRITER_INTEGRATION_REQUIRED: "1"` with a one-line comment beside `CONTESTANT_WRITER_INTEGRATION_REQUIRED`; the frontend step now runs `vitest run supabaseDataWriter.integration supabaseAdminWriter.integration`, its name is "Run the frontend data and admin writer integration tests" and its comment names both files. The diff is only those added lines and the step's command, name and comment. `timeout-minutes: 10` is unchanged (the comment's measured 4 min 7 s plus about 1.5 s still fits). `grep -c` of the flag and the file in `main.yaml`: 3. `yarn test:unit:infra`: 30 files, 990 tests passed.

## Docs changed

- `apps/frontend/src/lib/api/README.md`: a new section, "Project administration in the admin writer" (added lines only): the four per-project methods and the four cross-project ones with what each asks and what it reaches, the outcome-to-code table, and `invitations` as a project-scoped table for `scopedFrom`.
- `apps/docs/.../developers-guide/admin-app/+page.md`: a new section, "Project administration", before "Tools": each call and who may make it (the invitation and revocation maps in prose, OV106 as "nobody revokes the grant that authorises the call"), that the upstream ships no screen, and a subsection "The audit log" listing the actions without an entity, the NULL actor of service-role and owner writes, the no-address rule and the four reader arms (including the accepted A3 point that a project admin reads that an open admin invitation exists).
- `.claude/skills/database/SKILL.md`: item 14 of "RLS and Auth Patterns", tying together the access RPCs in `511`, the tenancy RPCs in `510`, the invitation policy map, `audit_append` and the triggers, the four arms, OV106, the pinned queue equality, the operator scripts' `grant.assign` rows and the integration test.

## Gate results (final tree)

- Integration test: 9/9 green on a reset stack; teardown clean.
- `yarn lint:check`: exit 0 (includes typecheck and `assert:comment-hygiene`, 0 violations).
- `yarn format:check`: exit 0.
- `yarn typecheck`: exit 0, 25 of 25 tasks.
- `yarn test:unit`: only the base's known red, `labelWrap.test.ts > the label wrap rule > is not copied into any component as a utility beside label`. Frontend 1 failed, 12412 passed, 42 skipped (the new file's 9 skip in the plain unit run); 26 of 27 tasks green.
- `yarn test:unit:infra`: 990 passed.
- Docs: `yarn workspace @openvaa/docs lint` exit 0, and `yarn build --filter=@openvaa/docs` exit 0 (the page renders).
- `grep -n "26[0-9]-\|ACC-0"` on the docs page, the README and the test file: no match.
- Every changed comment and doc line was read against CLAUDE.md § Comment Hygiene: no history, no plan or requirement id, nothing addressed to the reviewer.
- No E2E run and no `yarn dev`, as the plan says. No `supabaseAdapter.ts`, `dataProvider.ts`, `hooks.server.ts` or layout change.

## Task Commits

1. **Task 1: live-stack integration test and its CI step** – `1ed108b60` (test)
2. **Task 2: developer docs and the database skill** – `b4e898b97` (docs)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `.env` cannot be sourced, so the verify command's `. ./.env` was replaced**
- **Found during:** Task 1, the first run.
- **Issue:** `.env` line 44 (`PUBLIC_IDENTITY_PROVIDER_CLIENT_ID=<provider-client-id>`) is a bash syntax error, so `set -a; . ./.env` stops before exporting anything.
- **Fix:** the Supabase lines alone (`SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`) were exported from a scratch file made with `grep`; the test command is otherwise the plan's. No repository file changed.

**2. [Rule 1 - Bug] A type error of my own draft**
- **Found during:** Task 1, `yarn typecheck`.
- **Issue:** the draft wrote `Enums<'grant_role'>`; the enum is `grant_role_type`.
- **Fix:** corrected before the commit; the run was repeated green.

### Test-design choices within the behaviour list

- Case 1 creates `PA`, `PE` and `PA2` after `P` exists, as the plan says; case 9 creates `PE2` inside the case, because `PE`'s grant is revoked in case 8.
- Case 3 also reads the stored status back (`active`); case 6 also pins `grants.total` to 3; case 8 also checks that `PA2`'s grant is still stored after the refusal.

## Deferred Issues

- **pgTAP file 64's header** still says a row of `admin_audit_log` is written only through `private.audit_record` (true of the entity rows the file tests, no longer of the table). Plan 01 left it to this plan, but this plan's files are the README, the docs page and the skill, and its constraints say to touch only those, so it is left for plan 266-07 or the phase's review. Suggested wording: "an entity row is written only through `private.audit_record`".

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. T-266-50: the teardown in `afterAll` deletes the run's projects, grants and users and fails the run on any leftover, checked by the `auth.users` count above. T-266-51: the flag control, both ways. T-266-52: the argument-name control. T-266-53: addresses are `admin-writer-integration-<label>-<run uuid>@example.test` and no key is logged. T-266-54: the docs' maps were written from the policies in `305-invitations.sql`, the functions in `510`/`511` and the live outcomes above.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
- FOUND: 1ed108b60, b4e898b97
