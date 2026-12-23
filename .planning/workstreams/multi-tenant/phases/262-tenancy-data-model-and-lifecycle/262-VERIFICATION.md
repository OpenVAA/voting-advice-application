---
phase: 262-tenancy-data-model-and-lifecycle
verified: 2026-12-13T16:20:39Z
status: human_needed
score: 4/5 must-haves verified (1 uncertain, 0 failed)
overrides_applied: 0
deferred:
  - truth: "The literal `projectClosed` adapter member, a suspended-project E2E spec and the suspended state shown to signed-in grant holders"
    addressed_in: "Rebase onto XC-4 (operator-accepted; ROADMAP constraint 'Prerequisites are not redone')"
    evidence: "ROADMAP.md line 29: a phase that builds on XC-4 'first confirms it is in this branch's history, and otherwise waits rather than reimplementing it'. `grep projectClosed apps/frontend/src` finds nothing on this branch."
  - truth: "Locale subset entries are within `supportedLocales`"
    addressed_in: "Phase 268 (TEN-05) / Phase 269 (STATIC-06)"
    evidence: "The database checks the shape of a code only (100-tenancy.sql:27-41, comment at :21). Operator-accepted."
  - truth: "The frontend server and the Edge Functions call `project_for_host`"
    addressed_in: "Phase 265 (RES-01) and Phase 270 (EDGE-01)"
    evidence: "Phase 265 'Depends on: Phase 262 (the host lookup function)'. No caller exists under apps/frontend/src or apps/supabase/supabase/functions today."
  - truth: "Typed admin-writer methods for `create_project` and `set_project_status`"
    addressed_in: "Phase 266 (ACC-06)"
    evidence: "Phase 266 SC5: 'SupabaseAdminWriter has a typed method for every TEN and ACC RPC'."
human_verification:
  - test: "Run pgTAP files 07, 09, 80, 81 and 82 (`supabase test db`) on a database built from the 29 migrations"
    expected: "All green: 80 plans 92, 81 plans 76, 82 plans 83"
    why_human: "The verifier was told not to start or reset the database and it was not listening, so 'pinned by pgTAP' was verified by reading the assertions, not by executing them."
  - test: "Run `bash infra/scripts/check-bootstrap.sh`"
    expected: "Exit 0, all eleven assertions"
    why_human: "It starts an isolated database instance, which the verifier was told not to do. It is wired into CI at .github/workflows/main.yaml:361."
  - test: "Decide whether `dismiss_contestant_notice` and the contestant's `terms_of_use_acceptances` insert must be refused in a project that is not `active`"
    expected: "Either a status term and a pgTAP assertion for each, or an override recording that 'contestant writes' means the writes the `locked` state refuses"
    why_human: "Roadmap SC3 says a suspended project 'refuses contestant writes' without qualification; the phase equated that with the existing `locked` state, which deliberately lets these two through. A scope ruling, not a code question."
  - test: "Rule on the red baseline run `tests/e2e-runs/262-baseline-2`"
    expected: "A root cause for the `contestant-journey` 240 s timeout, or an explicit operator ruling"
    why_human: "The run has no void marker; CLAUDE.md says a red run with no marker is a failure and 'the host was probably busy' is not a void. 262-06-SUMMARY.md records the load as 'likely ... not proven'."
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 262: Tenancy Data Model and Lifecycle Verification Report

**Phase Goal:** A project, with its host and lifecycle, is created and managed entirely through the database's own authority, and a deployment's bootstrap holds only what is per deployment.
**Verified:** 2026-12-13T16:20:39Z
**Status:** human_needed
**Re-verification:** No, initial verification
**Tree verified:** `feat/multi-tenant-foundations` at `252d5d765` (working tree clean; `252d5d765` differs from the E2E-run commit `363314e97` only under `.planning/`)

## How this was verified

By reading the schema, the migration, the tests and the scripts. Nothing here rests on a SUMMARY. Two limits apply and are carried as human items: the database was not running and was not to be started, so no pgTAP file and no `check-bootstrap.sh` run was reproduced.

Checks actually executed:

| Check | Result |
| --- | --- |
| Every statement of `migrations/00029_tenancy_data_model.sql` compared, whitespace- and comment-normalised, with the `schema/*.sql` files | 46 statements; 42 found verbatim; the 4 others are the expected `ALTER TABLE ... ADD COLUMN` forms and one wider `REVOKE` on `private.dns_labels_valid` |
| `SET search_path = ''` on the migration's functions | 13 of 13 |
| `tests/e2e-runs/264-full/results.json` | `expected 1034, unexpected 0, skipped 0, flaky 0`; `exit` 0, `wrapper-exit` 0, no `VOID-*` file, `head` = `363314e97`, which contains the 262 merge |
| `node .planning/research/multi-tenant/config-audit-check.mjs` | `OK: every enumerated input has a row and no row is stale` (89 rows) |
| Debt markers (`TBD`, `FIXME`, `XXX`) in the phase's files | none |

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | `project_domains`: unique host, kind, one primary, `verified_at`; one lookup function; anon cannot read; only account and global admins write; label and reserved-list refusals | VERIFIED (static) | Table and checks `306-project-domains.sql:8-28`; label/zone/reserved refusals OV101-OV103 `:81-107`; primary rules OV104 `:116-141`, `:165-179`; `REVOKE ALL` then named grants `:261-280` (authenticated: SELECT, DELETE, INSERT of four columns, UPDATE of `is_primary` only; anon nothing; `verified_at` in no grant); four policies, writes ask `account.manage_projects` of the project's account, insert admits `kind = 'subdomain'` only `:199-259`; `project_for_host` `:291-305`. Assertions in `80-project-domains.test.sql` (plan 92), each refusal code present. |
| 2 | One create-project RPC by an account or global admin, seeded settings, usable with no further SQL; editor and other account's admin refused | VERIFIED (static), accepted deviation | `create_project` `510-tenancy-rpcs.sql:138-172`, authority before existence `:148-156`; seeding `private.project_create` `:71-118` writes `contestantApp.servedEntityTypes` from `deployment_settings.default_served_entity_types` `:98-103`. Usability asserted in `81-create-project.test.sql:1100-1175` (admin opens it through the table, anon then reads it, a candidate may register by email). Deviation: locale entries are shape-checked, not held to `supportedLocales` (deferred, accepted). |
| 3 | `suspended` closes voters and refuses contestant writes; `archived` resolves at no host; status change needs `account.manage_projects`; separate from `open_for_voters` | UNCERTAIN (WARNING) | Database core holds: `project_open_for_voters` `301-auth-functions.sql:365-372`, `project_contestant_editing` `:711-727`, `project_contestant_app_closed` `:739-755`, `storage_path_can` `400-storage.sql:179-187`, `project_for_host` `306:299`, `set_project_status` `510:14-55`, status outside the UPDATE grant `303-column-grants.sql:239-245`. Two contestant writes are not refused, see Gaps Summary W-1. The `projectClosed` member, the E2E spec and the grant-holder state are deferred (accepted). |
| 4 | Bootstrap is two idempotent steps; first-project step and RPC run the same private SQL; pgTAP holds the two equal; seeds unchanged | VERIFIED (static) | `bootstrap.sql` includes the two steps in one transaction; `bootstrap-project.sql` makes exactly one write, `SELECT private.project_create(...)`, the function `create_project` returns through (`510:158-160`). Equality asserted in `81-create-project.test.sql:1005-1076`. `seed.sql` and the dev-seed templates are untouched; dev-seed changed only `permittedKeys.ts` (adds `locales`, `status`). |
| 5 | Idempotent operator script grants `(global, admin)`; deployment guide names it; green full E2E run in `single` mode | VERIFIED | `grant-global-admin.sql` (`ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING`, address bound, never in statement text); named at `apps/docs/.../deployment/+page.md:156` and `infra/README.md:178`; `check-bootstrap.sh` assertion 11. E2E: `tests/e2e-runs/264-full`, 1034 passed, 0 failed, 0 skipped, exit 0, no void marker, at `363314e97`. |

**Score:** 4/5 truths verified, 1 uncertain, 0 failed.

### Deferred Items

| # | Item | Addressed In | Evidence |
| --- | --- | --- | --- |
| 1 | `projectClosed` adapter member, suspended-project E2E spec, suspended state for signed-in grant holders | Rebase onto XC-4 | ROADMAP.md line 29; operator-accepted |
| 2 | Locale entries within `supportedLocales` | Phases 268, 269 | `100-tenancy.sql:21`; operator-accepted |
| 3 | Callers of `project_for_host` | Phases 265, 270 | none exist today |
| 4 | Typed admin-writer methods for the two RPCs | Phase 266 | ACC-06 |

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `apps/supabase/supabase/schema/306-project-domains.sql` | table, triggers, RLS, grants, lookup | VERIFIED | 305 lines, substantive |
| `apps/supabase/supabase/schema/510-tenancy-rpcs.sql` | `set_project_status`, `private.project_create`, `create_project` | VERIFIED | 172 lines |
| `apps/supabase/supabase/schema/100-tenancy.sql` | `status`, `locales`, the CHECK | VERIFIED | `:65-70` |
| `apps/supabase/supabase/migrations/00029_tenancy_data_model.sql` | equals the schema files | VERIFIED | statement comparison above; manifest entry at `migrations.manifest.json:121`. Must be renumbered at rebase (accepted). |
| `tests/database/80`, `81`, `82` | a pgTAP assertion per refusal | VERIFIED (static) | plans 92, 76, 83; not executed here |
| `infra/scripts/bootstrap.sql`, `bootstrap-deployment.sql`, `bootstrap-project.sql` | two steps and the one command | VERIFIED (static) | |
| `infra/scripts/grant-global-admin.sql` | idempotent global admin grant | VERIFIED (static) | |
| `packages/supabase-types/src/database.ts` | regenerated | VERIFIED | `project_domains`, `create_project`, `project_for_host`, `set_project_status`, `project_status` present |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `create_project` | `private.project_create` | direct call | WIRED | `510:158` |
| `bootstrap-project.sql` | `private.project_create` | `SELECT private.project_create(...)` | WIRED | the script's only write |
| every `TO anon` SELECT policy | `project_open_for_voters` | policy conjunct | WIRED | 11 policies carry it directly; the two join-table policies (`302-rls.sql:323-335`, `:385-397`) delegate to `constituency_groups`' own policy; storage through `storage_path_is_public` (`400-storage.sql:227`) |
| entity-scope write policies and RPCs | `private.project_contestant_editing` | conjunct / refusal | WIRED | `302-rls.sql:540-920, 1203-1405`; `503-entity-rpcs.sql:882, 1043, 1604`; `509:163` |
| invitations and identity registration | `private.project_contestant_app_closed` | `invitation_mode_allowed`, `identity_provider_entity_types` | WIRED | `506:859`, `301:1165` |
| `project_for_host` | frontend server, Edge Functions | RPC | NOT YET WIRED (deferred) | Phases 265, 270 |

### Security Review (the points asked for)

| Question | Finding |
| --- | --- |
| Privileges on `project_domains` | Sound. `REVOKE ALL` from PUBLIC, anon, authenticated and service_role, then named grants. `project_id`, `kind`, `host` and `verified_at` are not updatable by any API role, so a host cannot be moved to another project, re-kinded or verified through the API. A custom host cannot be inserted by an API role (`:215`). |
| Definer functions: `search_path` and grants | Sound. All 13 functions of the migration pin `search_path = ''`. `set_project_status` and `create_project`: EXECUTE revoked from PUBLIC and anon, granted to authenticated; each checks `user_can` on the caller's own grants before anything else. `private.project_create` is invoker-rights and revoked from every API role (`510:121-127`). `private.project_domain_reserved_labels` revoked from all. The census in `07-rpc-security.test.sql:418, 442` lists `project_for_host` for anon and the two RPCs for authenticated. |
| Missing-object oracle | Closed. `set_project_status` and `create_project` report P0002 only to a caller with global authority (`510:28-36`, `:148-156`). |
| Does a voter read path escape the status check? | No row read escapes. Residual, by design and not in the criteria: `get_public_app_settings` and `project_default_locale` answer for any project id; objects of the public bucket stay fetchable by URL, as for a closed project; `anon_insert_feedback` (`302-rls.sql:1501-1503`) still accepts feedback into a suspended or archived project. See I-1. |
| Does a contestant write path escape the status check? | Two do. See W-1. |
| Account admin's direct INSERT into `projects` with `status` / `locales` | Not an escalation. `admin_insert_projects` asks `account.manage_projects` (`302-rls.sql:87-94`), the same permission `set_project_status` and `create_project` ask, and `locales` still meets the CHECK. A project inserted this way has no `app_settings` row, and `registration_mode_allowed` answers false without one (`301:1127-1141`), so the bypass opens no registration. `09-column-restrictions.test.sql:543-635` pins the UPDATE side. See I-2 for the one thing it does bypass. |

### Requirements Coverage

| Requirement | Description | Status | Evidence |
| --- | --- | --- | --- |
| TEN-01 | `project_domains`, one lookup, write authority, label rules | SATISFIED (static) | Truth 1 |
| TEN-02 | One create-project RPC, seeded settings, primary subdomain | SATISFIED (static) | Truth 2 |
| TEN-03 | Lifecycle status | SATISFIED at the database, with W-1 open and the frontend half deferred | Truth 3 |
| TEN-04 | Bootstrap split, shared private SQL, seeds unchanged | SATISFIED (static) | Truth 4 |
| TEN-06 | Global admin script, documented | SATISFIED | Truth 5 |

No requirement mapped to Phase 262 in REQUIREMENTS.md is unclaimed by a plan.

### Anti-Patterns Found

None in the phase's files: no `TBD`, `FIXME` or `XXX`, no stub bodies, no placeholder returns.

### Behavioral Spot-Checks and Probe Execution

SKIPPED for the database (not running, not to be started). The one runnable check, `config-audit-check.mjs`, passed. No `probe-*.sh` is declared by the phase.

### Human Verification Required

1. **pgTAP 07, 09, 80, 81, 82.** Run them on a database built from the 29 migrations. Expected: all green.
2. **`bash infra/scripts/check-bootstrap.sh`.** Expected: exit 0.
3. **Scope ruling on W-1.** Refuse the two writes, or record an override.
4. **Ruling on W-2**, the red baseline run.

### Gaps Summary

No blocker was found. Two warnings and two notes.

**W-1 (WARNING, SC3). Two contestant writes succeed in a project that is not `active`.**

- `public.dismiss_contestant_notice`, `509-admin-nomination-review-rpcs.sql:289-320`: SECURITY DEFINER, executable by authenticated, checks only that the caller edits the notice's entity, and updates `contestant_requests.dismissed_at`. Its header says "No lock refuses" (`:285`). It reads neither `project_contestant_editing` nor `projects.status`.
- `authenticated_insert_terms_of_use_acceptances`, `304-terms-of-use-acceptances.sql:42-48`: `WITH CHECK (user_id = auth.uid())` only; the row carries a `project_id`.
- `82-project-status.test.sql` pins `upsert_answers`, `update_entity_properties`, `set_entity_nominations`, `request_entity_name_change`, the self-update and the storage write (`:257-301`), and names neither of these two.

Neither changes an entity, an answer or a nomination, and both behave the same under the existing `locked` setting, so this reads as a scope choice rather than an oversight. It is still a contestant write that the criterion's wording covers and no test or override records. If the choice stands, add to this file's frontmatter:

```yaml
overrides:
  - must_have: "A project set to suspended serves its closed state to voters and refuses contestant writes"
    reason: "Refused writes are those the locked state refuses; dismissing a decided notice and accepting the terms of use change no entity, answer or nomination and stay allowed"
    accepted_by: "{name}"
    accepted_at: "{ISO timestamp}"
```

**W-2 (WARNING, process). The baseline run was red and its cause is unproven.** `tests/e2e-runs/262-baseline-2` at `e7bc84e87`: exit 1, `expected 497, unexpected 1, skipped 530`, no void marker. `262-06-SUMMARY.md` attributes it to host load, "not proven". The closing run `264-full` is green, so criterion 5 is met; the project's rule against undiagnosed intermittent failures is not. `tests/e2e-runs/262-baseline` has no `exit` and no `results.json`.

**I-1 (INFO). Voter-side residue of a suspended or archived project.** Feedback inserts, `get_public_app_settings`, `project_default_locale` and public-bucket URLs are unaffected by the status. None is a row read and none is in the criteria; the plan states "No change to `get_public_app_settings`". Worth a line in the Phase 265 or 270 plan, since an archived project "is not served at any host" yet still accepts feedback rows by id.

**I-2 (INFO). Two table paths sit beside the RPCs.** A direct INSERT into `projects` skips the settings seeding and can set `open_for_voters = true`, where `create_project` promises "created closed to voters, whatever the caller holds" (`510:134`). An account admin may also promote an unverified custom host to primary (`UPDATE (is_primary)`, `306:275-276`; the trigger does not look at `verified_at`), leaving a project whose primary host resolves to nothing. Neither is an escalation; the second matters once Phase 270 builds links from the primary origin.

---

_Verified: 2026-12-13T16:20:39Z_
_Verifier: Claude (gsd-verifier)_

## Orchestrator's runs after this report (2026-12-13)

On the integrated tip, after `yarn db:reset`:

- pgTAP: Files=90, Tests=4217, PASS, files 80, 81 and 82 included. (Human item 1.)
- `bash infra/scripts/check-bootstrap.sh`: exit 0, `bootstrap_check=pass`. (Human item 2.)

A first pgTAP run on the database as the E2E run left it was red on two tests outside this phase (`66-admin-entity-writes` test 56 and `67-admin-contestant-reads` test 78, both reading audit rows the E2E run had written); it is green on a reset database, which is how the suite is meant to run.

W-1 and W-2 await the operator.

## Operator rulings (2026-12-13)

- **W-1 accepted.** `dismiss_contestant_notice` and the terms-of-use acceptance stay allowed in a suspended or archived project.
- **W-2.** No re-run of the base commit was asked for.
- **Feedback note closed.** An archived project now refuses feedback: `enforce_feedback_project` raises `OV105` (migration `00030_feedback_refused_when_archived.sql`), asserted for anon and a signed-in caller in `34-feedback-project-guard.test.sql`, red before the migration and green after.
