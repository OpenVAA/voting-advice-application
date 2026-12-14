---
gsd_state_version: 1.0
milestone: v2.22
milestone_name: Multi-Tenant Foundations
status: executing
stopped_at: Completed 267-03-PLAN.md; 267-04 next
last_updated: "2026-12-14T11:46:00.000Z"
last_activity: 2026-12-14
progress:
  total_phases: 16
  completed_phases: 6
  total_plans: 32
  completed_plans: 26
  percent: 38
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `multi-tenant`): v2.22 …", updated 2026-12-13) and `.planning/workstreams/multi-tenant/ROADMAP.md`

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 267 — per project settings and admin contact

## Current Position

Phase: 267
Plan: 267-04 of 9 (267-01 to 267-03 complete)
Status: Executing phase 267
Last activity: 2026-12-14

Progress: [████████░░] 81%

## Accumulated Context

- Source audit: `.planning/research/multi-tenant/AUDIT.md` (operator rulings of 2026-12-13 in § 12).
- Prerequisites on `akita-ship-wip`: XC-4 (`projectClosed`), SRV-1 (static-file mode deleted), XC-56 (request-scoped i18n state). That branch has diverged from this one since `146c14b1d`; they arrive by rebase after it merges to `main`. Phases 260, 261, 263, 264 and 266 do not wait on them.
- 2026-12-13: Phase 260 plan 01 executed (CONFIG-AUDIT.md and its completeness check; 86 inputs: 21 per project, 64 deployment-wide, 1 per project and secret); plan 02 waits on the operator's choice of what Phase 267 moves. Phase 261 executed (GLOBAL-CONTESTANT-USERS.md, recommending a cross-project contestant home after v2.22); operator review pending.
- Rulings of 2026-12-13 on Phases 260 and 261: Phase 267 also adds an analytics-off switch (CFG-04) and an enabled-features keyword list, first keyword `llm`, written by account and global admins only (CFG-05); the cross-project contestant home is accepted for the milestone after v2.22; session cookies stay per host; the follow-up also covers joining invitation and bank-ID accounts, careful one-identification sign-up across grouped projects (same or stronger method only), shared election and constituency definitions, and possibly global entities with answers filtered per project.
- Rulings of 2026-12-13 on the review: one central host serves the Admin App and the bank-ID callback; admin contact with opt-in and copies; a project admin sees fellow admins; one shared mail sender; full admin is the global grant; per-project figures from logs (OBS-01); `host` mode is Supabase only.
- Last full E2E run: `tests/e2e-runs/266-full`, 1034/1034 on the integrated tip `487fa2765` (Phase 266 merged, delta 0), with `266-full-consent-free` 7/7; nine targeted runs `266-<project>` green with delta 0. Before it: `264-full`, 1034/1034 at `363314e97`.
- Migration `00029_tenancy_data_model.sql` must be renumbered at the next rebase: `origin/feat/admin-content-editing` now has its own `00029`.
- Known red on the base: `apps/frontend/src/lib/components/labelWrap.test.ts` fails on the unchanged branch (two admin formField components); not this workstream's.
- Earlier full E2E run on record (base branch): `tests/e2e-runs/242-full`, 1028/1028 at `32d4a3a23`. Phase 262 re-confirms the baseline on this branch's tip before its first code commit if the base has moved.
- 2026-12-13: Phase 266 plan 01 executed (`266-01-SUMMARY.md`): the audit log holds project, account and deployment rows, written by `private.audit_append`, four `record_audit` triggers and `claim_invitations`; four-arm read policy; migration `00031` created (plans 02 and 03 extend it). pgTAP 91 files, 4292 tests green. ACC-05 stays Pending until plan 02 writes `grant.revoke`.
- Decision (266-01): `private.audit_append` stores an actor who is no `auth.users` row as NULL, so the log never refuses a write of a session that outlived its user.
- Decision (266-01): a pgTAP count of a project's audit rows must filter by `entity_id` or `action`: `create_test_data()` now leaves `project.create` and `settings.write` rows. Files 64, 66 and 72 each gained one such predicate; the base's rewrites of those files need the same at the rebase.
- 2026-12-13: Phase 266 plan 02 executed (`266-02-SUMMARY.md`): `get_user_projects`, `admin_project_people` and `admin_revoke_grant` (refusal `OV106`, `grant.revoke` audit row) in `511`, migration `00031` extended. pgTAP 94 files, 4393 tests green. ACC-01, ACC-02 (at the Q2 narrowing), ACC-03 and ACC-05 complete.
- Decision (266-02): A6 held. A `STABLE` `user_can` called after the `DELETE` in `admin_revoke_grant` sees it, so the self rule is a post-delete re-check and the `private.user_can_without_grant` fallback was not built.
- 2026-12-13: Phase 266 plan 04 executed (`266-04-SUMMARY.md`): `grant-global-admin.sql` and `grant-project-admin.sql` write one `grant.assign` audit row per new grant through `private.audit_append`, behind a `to_regprocedure` probe; `infra/scripts/check-bootstrap.sh` assertions 11 to 13 green, both negative controls seen red.
- Decision (266-04): the scripts' audited branch discards its output with `\o /dev/null`, not `\gset`, because `\gset` on a second run's empty result is a psql error under ON_ERROR_STOP.
- 2026-12-13: Phase 266 plan 03 executed (`266-03-SUMMARY.md`): `admin_pending_tasks_across` in `511`, migration `00031` extended; pgTAP file 87 pins it equal to `admin_pending_tasks` per project (rows, order, total; every kind, a search, two offsets), both negative controls seen red. pgTAP 95 files, 4431 tests green. ACC-04 complete.
- Decision (266-03): operator round Q5 stays at its star: the reachable-set call over five seeded projects (6508 nominations, 3252 tasks) took 647 ms against the 4000 ms bound, about the sum of the five per-project calls (620 ms). At the rebase onto `akita-ship-wip`, a red equality assertion in file 87 means the base changed `admin_pending_tasks`' rules and the combined body is re-derived from the base's.
- 2026-12-13: Phase 266 plan 05 executed (`266-05-SUMMARY.md`): `SupabaseAdminWriter` gains `createProject`, `setProjectStatus`, `listMyProjects`, `listProjectPeople`, `revokeGrant`, `listPendingTasksAcross`, `inviteProjectMember` and `deleteInvitation`, each a typed outcome union (OV101/102/103/106, 23505, 23514, 42501, P0002, 22023 mapped); strict reply schemas in `@openvaa/app-shared` `projectAdministration.schema.ts`; `invitations` joins `ProjectScopedTable` and the guard's table list. OV106 adapter-map control seen red. Frontend unit 12412 passed (+44); only the known `labelWrap` red. ACC-06 and ACC-07 complete.
- Decision (266-05): `create_project`, `set_project_status`, `get_user_projects` and `admin_pending_tasks_across` are dispositioned `scoped-by-identity` in the scoped-query guard; the four cross-project methods never read `this.projectId`. Phase 265 note: the "fourteen scoped tables" comment in `supabaseAdapter.ts` is now fifteen and must lose its count.
- 2026-12-13: Phase 266 plan 06 executed (`266-06-SUMMARY.md`): `supabaseAdminWriter.integration.test.ts` drives all eight project administration methods through signed-in sessions against the local stack, 9/9 green, teardown clean; every refusal an API session can provoke observed live (OV101/OV102/OV106 and `host-taken` proven by pgTAP 81/86 and the unit tests). The CI job `dev-seed-integration` runs it under `ADMIN_WRITER_INTEGRATION_REQUIRED=1`; the argument-name control and the flag control were each seen failing. API README, the Admin App developer guide and the database skill document the calls, their authority and the audit log. Only the known `labelWrap` red. For 266-07: the header of pgTAP file 64 still says audit rows are written only through `private.audit_record` (out of 06's files).
- Decision (266-06): the integration test creates its own project with `createProject` and removes it by deleting the project, which cascades its settings, invitations and audit rows and fires the grant cleanup trigger.
- 2026-12-14: Phase 266 plan 07 executed by the orchestrator (`266-07-SUMMARY.md`): reset on `487fa2765` (probe `t|t|4`), nine targeted runs green with delta 0 and titles pinned, `266-full` 1034/1034 and `266-full-consent-free` 7/7, no void. Migration `00031` kept; `00029` to `00031` renumber at the `akita-ship-wip` rebase. `claim_invitations` is untouched by that branch.
- 2026-12-14: Phase 266 complete. Verification passed (5/5 criteria, ACC-01 to ACC-07, `266-VERIFICATION.md`). Code review (`266-REVIEW.md`, advisory) found 1 critical, 4 warnings and 6 info items, none fixed yet. Critical CR-01: an expired, unclaimed invitation still holds its address (`inviteProjectMember` answers `duplicate`), but `admin_project_people` lists only open invitations, so the blocking row cannot be found or deleted. Warnings: WR-01 `project_domains` trigger misses verification, move and host edits; WR-02 `grant.claim` row written with no new grant and no invitation id; WR-03 a project editor gets 42501, not P0002, for a missing grant; WR-04 every 23514 maps to `invalid-locales`. Fix with `/gsd-code-review 266 --fix --ws multi-tenant`. The verifier also saw pgTAP 66 #56 and 67 #78 fail on a database left by E2E runs (whole-table audit counts that meet leftover rows); both pass on a fresh reset.
- 2026-12-14: Phase 267 researched and planned. The operator round's ★ narrows criterion 1 (the mail sender display name is stored and answered to the mail functions, not yet set on a message) and criterion 3 (reply-to likewise); Phase 270 (EDGE-03) sets them. Q2 ★ publishes opted-in admins as `cc=` on the `mailto:` links. A13 ★ ends an opt-in when the admin's last direct project-admin grant goes. Phase 267 needs nothing from `akita-ship-wip`. Phases 265 and 268 build on XC-56 and SRV-1 and wait for them.
- 2026-12-14: Operator answered 267's Q2 differently: opt-ins are recorded but never published; they make the admin a recipient of support-ticket notifications. Phase 270.1 Support Tickets inserted (SUP-01 to SUP-10, after 270; database, queue and form waves can start once 265 to 267 are done); its research and feedback audit are `.planning/research/multi-tenant/SUPPORT-TICKETS-AUDIT.md`, open questions at ★, not yet planned. STATIC-01, EDGE-03 (reply-to never an opted-in admin), RES-02 (support writer), 267 criteria 3–4, 273 criterion 2 and 274's dependencies amended. Operator: every other 267 item at ★; fix all 266 review findings.
- 2026-12-14: Phase 267 plan 01 executed (`267-01-SUMMARY.md`): `@openvaa/app-shared` gains `analyticsSettings.ts` (the consent and visit-id modes, re-exported by the frontend's `analytics/modes.ts`), `features.ts` (`FEATURE_KEYWORDS = ['llm']`, the keyword pattern, `FeatureListSchema`) and `mailSettings.ts` (`isMailSenderName`); `StoredSettingsSchema` and `DynamicSettings` gain `analytics.enabled` (shipped `true`), `consentMode`, `visitIdMode`, `mail.senderName` and the public contact `admin.email` (`admin?: { email: string }`, no `copyTo`). `storedSettings.parity.test.ts` holds schema and type equal under svelte-check; both planted drifts seen red in typecheck, (a) green in vitest. Targeted runs `267-01-voter-journey` 3/3 and `267-01-voter-prefs-tracking-2` 26/26 (854/854 with its chain), delta 0, titles pinned; `267-01-voter-prefs-tracking` was interrupted (exit 143, the executor's tool limit) and is not evidence. Only the known `labelWrap` unit red.
- Decision (267-01): the stored `admin.email` is checked by zod 4's `z.email()`; plan 03's SQL address rule must be compared with it (plan check N2). `isMailSenderName` counts code points, so plan 04's SQL uses `char_length`.
- Decision (267-01): with the shipped `analytics.enabled: true`, the closed-project answer of `SupabaseDataProvider` carries `enabled: true`; five exact expectations in `supabaseDataProvider.test.ts` were updated in 267-01 (outside its file list; plans 05 and 08 own that file next).
- 2026-12-14: Phase 267 plan 02 executed (`267-02-SUMMARY.md`): `public.projects.features text[]` (NULL follows the deployment default; outside the UPDATE grant) and `private.deployment_settings.default_features text[] NOT NULL DEFAULT '{llm}'`, both checked by `private.feature_keywords_valid` (100); `set_project_features` (`account.manage_projects` on the project's account; 22023/42501/P0002/23514) and `project_features` (`project.read_structure`; stored, else deployment default, else `{llm}`) in the new `512-project-settings-rpcs.sql`, `authenticated` alone executing either; `record_project_audit` writes a `project.features` row, trigger `UPDATE OF status, features`; scope constraint gains `project.features`. Migration `00032_per_project_settings.sql` created (provisional). pgTAP 96 files, 4525 tests green; authority and default controls seen red; schema-equivalence EQUAL; `lint:check` green. Targeted runs `267-02-storage-cleanup` 3/3 and `267-02-admin-access` 17/17 (873/873 with its chain), delta 0, titles pinned. CFG-05's database half; plan 06 completes it.
- Decision (267-02): outside the plan's files, `81-create-project` #20/#51 expectations gained `'features', null` and dev-seed's `PASS_THROUGH_COLUMNS.projects` gained `features` (its compile-time coverage assertion); commit `ab57f5d19` alone fails dev-seed's typecheck, `f5a09f850` fixes it.
- Note for 267-03: append `'contact.opt_in'` inside the existing DROP/ADD of the scope constraint in `00032` (not a second pair). Note for 267-06: generated types make `set_project_features.p_features` non-null (`string[]`), so a reset with `null` needs a commented cast.
- 2026-12-14: Phase 267 plan 03 executed (`267-03-SUMMARY.md`). New table `private.admin_contact_opt_ins` (112): RLS on, no policy, every API role's privileges revoked. In `512`: `set_admin_contact_opt_in` (direct `(project, admin)` grant only; 22023/42501; one `contact.opt_in` audit row per change of state, no address); `private.project_contact_recipients` (invoker, no API role executes it, the only reader of an admin's address; the recipient list for the support-ticket phase 270.1); `project_admin_contact` (anon, authenticated, service_role; the explicit `settings.admin.email` when well-formed, else NULL; reads `app_settings` only); and the AFTER DELETE trigger `end_admin_contact_opt_in` on `public.grants`. The scope constraint gains `contact.opt_in` and `00032` is extended. pgTAP 97 files, 4614 tests green (89: 88 assertions). The authority, planted-leak, privilege, revoke and re-grant controls were each seen red. Schema-equivalence EQUAL; `lint:check` green. Targeted run `267-03-admin-account-flows` 25/25, delta 0, title pinned.
- Decision (267-03): `private.project_contact_recipients` is SECURITY INVOKER, so a mistaken EXECUTE grant still meets the table privileges. `project_admin_contact` also requires the stored value to be a JSON string. The SQL address rule accepts every address `z.email()` accepts, except one longer than 254 characters.
- Note for 267-04: `00032`'s `WHAT IT LEAVES.` names `get_public_app_settings` and `account_access_mail_settings`; rewrite that sentence when re-issuing them. Note for 267-08: `project_admin_contact` is typed `Returns: Json` (non-null) but answers NULL when no contact is stored. `07`'s censuses now hold 9 names (anon) and 32 (authenticated).
- Note for plans running `--project admin-access`: it pulls the perm serial chain through `voter-prefs-tracking` (873 tests, about 47 minutes here).
- Note for plans running `--project voter-prefs-tracking`: it is the tail of the perm serial chain, so the run pulls 854 tests and takes about 45 minutes here.
- Waves: A = 260, 261, 262, 263, 264; B = 265, 266, 267, 268; C = 269, 270, 271, 272, 273; D = 274.
- External dependency: Phase 269's STATIC-04/05 wait on v2.20 BRAND-01/02 reaching this branch's base.
- Operator touchpoints: 260 (confirm CFG-01 priorities), 261 (review IDP-01), 264 (Terraform/AWS and hosted Supabase applies), 272 (provider registration of the central callback), 274 (CLOSE-03 upgrade proof on scratch or hosted staging).

## Session Continuity

Last session: 2026-12-14T11:46:00.000Z
Stopped at: Completed 267-03-PLAN.md; 267-04 next
Resume file: None
