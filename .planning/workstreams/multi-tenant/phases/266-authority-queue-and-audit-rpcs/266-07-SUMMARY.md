---
phase: 266
plan: 07
requirements: [ACC-01, ACC-02, ACC-03, ACC-04, ACC-05, ACC-06, ACC-07]
status: complete
completed: 2026-12-14
---

# 266-07 Summary: E2E on the integrated tip

Run by the orchestrator on `feat/multi-tenant-foundations` at `487fa2765` (plans 266-01 to 266-06 merged; no other wave-B phase merged), on a quiet host (load average 1.30 before the full run).

## Preconditions

- `yarn install --immutable` (no change), `yarn build` (cached), `openvaa-stack-up`, then `yarn db:reset`, which applied 31 migrations, `00031_authority_queue_and_audit.sql` included.
- Probe after the reset: `t|t|4` (`private.audit_append` exists, `public.admin_pending_tasks_across` exists, four `record_audit` triggers).
- `yarn assert:migrations-frozen`: 31 migrations, frozen migrations match the manifest.

## Migration number

| Ref | Three highest migrations |
|---|---|
| `origin/feat/voter-production-readiness` (v2.20) | `00024_own_nomination_not_placeholder`, `00025_name_request_clear_short_name`, `00026_preference_order_questions` |
| `origin/feat/admin-content-editing` (v2.21) | `00033_question_drafts`, `00034_question_integrity_guards`, `00035_bulk_import_question_scope_links` |
| integrated tip | `00029_tenancy_data_model`, `00030_feedback_refused_when_archived`, `00031_authority_queue_and_audit` |

This phase's migration stays `00031`: no wave-B phase merged a migration first. It collides with v2.21's numbering (that branch has reached `00035`), and the rebase onto `origin/akita-ship-wip` renumbers this branch's `00029` onward anyway, as STATE.md records. `00029`, `00030` and `00031` are all renumbered at that rebase.

## Rebase notes

**`claim_invitations` hunk check:** `git diff HEAD...origin/akita-ship-wip -- apps/supabase/supabase/schema/506-invitation-rpcs.sql` has hunks at merge-base lines 3, 613, 623, 650, 679, 735, 769, 918, 928, 1365 and 1392. `claim_invitations` starts at line 1660 of the merge base, so no hunk reaches it. The last two hunks fall in `identity_account_find` (1377), not in `identity_entity_find_or_create` (1427).

**From 266-01:**
- In migration 00031, the action constraint's `DROP`/`ADD` (and its `schema/110` text) must gain `name.approve`, giving 24 entity actions.
- The read policy's comment will conflict in `302-rls.sql`.
- The base's `72-admin-nomination-actions.test.sql` "stale rows write no audit row" needs `AND entity_id IS NOT NULL`. The same applies to the base's versions of `64` #13 (`WHERE project_id = test_id ('project_a')`) and `66` #56 (`entity_id IS NOT NULL AND (...)`), and to any other unfiltered whole-table audit count the base adds.

**From 266-03:** if the base changed `admin_pending_tasks`' rules (it rewrites `509`), file 87's equality assertions #27–#38 go red; re-derive the combined body from the base's function with the same replacements.

**From 266-05:** fold the new `ADMIN_RPC_CODES` keys (`invalidLabel` OV101, `reservedLabel` OV102, `noTenantZone` OV103, `ownAuthority` OV106, `invalidLocales` 23514) into the base's `utils/refusalCodes.ts`.

## Baseline

`tests/e2e-runs/264-full`: 1034 passed at `363314e97`. No phase merged since, so the baseline total is 1034. This phase's delta is 0.

## Runs

| # | Run directory | Exit | Passed / failed / did not run | Baseline | Delta | Title pin |
|---|---|---|---|---|---|---|
| 1 | `266-invitation-contract` | 0 | 16 / 0 / 0 | 16 | 0 | passed |
| 2 | `266-admin-account-flows` | 0 | 25 / 0 / 0 | 25 | 0 | passed |
| 3 | `266-contestant-email-registration` | 0 | 17 / 0 / 0 | 17 | 0 | passed |
| 4 | `266-contestant-code-registration` | 0 | 6 / 0 / 0 | 6 | 0 | passed |
| 5 | `266-admin-contestants` | 0 | 47 / 0 / 0 | 47 | 0 | passed |
| 6 | `266-admin-nomination-review` | 0 | 47 / 0 / 0 | 47 | 0 | passed |
| 7 | `266-candidate-mail` | 0 | 3 / 0 / 0 | 3 | 0 | passed |
| 8 | `266-storage-cleanup` | 0 | 3 / 0 / 0 | 3 | 0 | passed |
| 9 | `266-voter-journey` | 0 | 3 / 0 / 0 | 3 | 0 | passed |
| 10 | `266-full` | 0 | 1034 / 0 / 0 (skipped 0, flaky 0) | 1034 | 0 | — |
| 11 | `266-full-consent-free` | 0 | 7 / 0 / 0 | 7 | 0 | — |

Counts are each project's own tests; each run's totals also include its setup and teardown projects. No run has a void marker. Operator round Q4 was at the ★, so `contestant-identity-provider` and `bank-auth` were not added as targeted runs; both are green inside run 10.

**Audit rows with no entity after runs 1–9** (`select action, count(*) from admin_audit_log where entity_id is null group by 1`): `customization.write` 2, `grant.claim` 18, `invitation.delete` 30, `invitation.insert` 30, `project.create` 3, `settings.write` 17. The triggers and the claim's row fired under the specs' writes.

## Operator round

All ★. ACC-02 is met at the Q2 narrowing: a project admin does not see an open project-admin invitation in `admin_project_people`. ACC-06 is met at the A7 narrowing: `project_for_host` has no admin-writer method and is left to Phase 265.

## Carried forward

- The header comment of pgTAP `64-admin-audit-log.test.sql` still says audit rows are written only through `private.audit_record`; it should say an *entity* row is. This is comment-only, outside every plan's file list. Fix it with the next change to that file.
- Phase 265: the "fourteen scoped tables" comment in `supabaseAdapter.ts` is now fifteen and should lose its count.
