---
phase: 208-admin-candidate-management
verified: 2026-12-03T05:35:00Z
status: passed
score: 3/3 roadmap success criteria verified; 64/64 plan must-have truths verified
overrides_applied: 0
deferred:
  - truth: "fi/sv wording of the address-change notice mail and of the contestant's 'changed elsewhere' message is native-reviewed"
    addressed_in: "Phase 206"
    evidence: "ROADMAP Phase 206 SC2: 'the Contestant App's fi and sv strings are reviewed by native speakers the operator arranges' (I18N-10); 208-VALIDATION § Manual-Only routes it there"
  - truth: "Migrations 00013-00015 are applied to the hosted project"
    addressed_in: "Phase 210"
    evidence: "208-11-SUMMARY: 'No hosted schema push in this phase: Phase 210, or the operator, applies migrations 00013, 00014 and 00015'; Phase 210 covers the pre-launch checks on the production project"
---

# Phase 208: Admin Candidate Management Verification Report

**Phase Goal:** An administrator handles the contestant (candidate and party) support cases of a running election in the Admin App instead of the Supabase dashboard.
**Verified:** 2026-12-03T05:35:00Z
**Status:** passed
**Re-verification:** No (initial verification)
**Tree:** `feat/v2.18-contestant-production` at `86ac9f4aa` (= origin). The closing full run ran at `e048af022`; `git diff e048af022 HEAD` touches only `.planning/**` and one docs page (`apps/docs/.../hosted-settings/+page.md`), which no E2E project serves.

## Goal Achievement

### Roadmap Success Criteria

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| SC1 | An administrator lists the project's contestants, searches them, and opens one | VERIFIED | `routes/admin/(protected)/contestants/+page.server.ts` loads `listContestants(parseContestantListQuery(url.searchParams))` → `contestant-admin` `list` → `public.admin_contestant_page` (real query over `candidates`/`organizations`, grants, `auth.users`, nominations; `strpos` search on a haystack built from the masked identifier). Entry from Admin home and `AdminNav.svelte` (`ROUTE.AdminAppContestants`). E2E `list:`, `search:`, `filters:`, `open:` tests green in `208-full`. |
| SC2 | An administrator fixes account data (address) and entity data (name), and the contestant sees the change on their next navigation (FIX-05) | VERIFIED | Entity: `saveFields` → `adminWriter.updateEntity(…, expectedVersion)` → `public.admin_update_entity` (OV007-guarded UPDATE, audit in same tx). Account: `changeAddress` → `contestant-admin` `change-address` (check RPC → `updateUserEmail` confirmed → `admin_audit_record` → notices). SC2 visibility: commit `0c714557d` (ancestor of the run HEAD) makes `#selectedEntity` take its names from `page.data.contestantUserData.entity`, which the in-entity `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` reruns. E2E `fields: an admin renames the contestant, and the contestant sees it in the profile, the menu heading and the home greeting without a reload` asserts profile input, menu heading, home h1 and a `__notReloaded` window mark; green. `address: a changed address is confirmed at once, both addresses get a notice, and only the new one signs in` green. |
| SC3 | Only a holder of an admin grant on the project reaches the screens; E2E refusal of a candidate and of another project's admin | VERIFIED | Pages: protected layout admits only `ADMIN_GRANTS` reaching the project; both loads return nothing when `!admitted`. Actions: all ten open with `const denied = await requireAdminAction(event)` before `formData()`. Edge: `contestant-admin/index.ts` gates 401/403 via `callerMayOnProject(callerClient, projectId, 'project.edit_entities')` before the service-role client exists, then pins the deployment project. DB: the four invoker/definer write RPCs check `user_can(... 'project.edit_entities')`; the six service RPCs are `service_role` only. E2E: list-page refusal (candidate, other admin), function 401/403/403 with a 200 control, contestant-page refusal + every one of the 10 actions → 403 + the 4 admin RPCs → 42501, each with an admin control; all green. |

**Score:** 3/3 roadmap criteria verified.

### Plan must-have truths (all 11 plans)

| Plan | Truths | Status | Key evidence |
|------|--------|--------|--------------|
| 208-01 | 6 | VERIFIED | `schema/110-admin-audit-log.sql` (append-only table, `fields text[]`, no values; SELECT-only grant + `admin_select_admin_audit_log` policy); `507-admin-contestant-rpcs.sql` (`mask_identity_value` never-raise SQL; `admin_update_entity` with `updated_at = p_expected_version` and `OV007`; `admin_detach_entity_editor` deletes the one editor grant; replace/create invitation); migration `00013`; pgTAP 64/65/66. |
| 208-02 | 4 | VERIFIED | `admin-contestants` project in `tests/playwright.config.ts`, reserved base rows, personas under prefix with `leftoversUnderPrefix()` → `{0,0,0}` asserted in `afterAll`; the two `dataset:` tests green. |
| 208-03 | 4 | VERIFIED | `_shared/{callerAuthority,signInLink,mailTemplates,identityMask}.ts` + tests; `infra/modules/supabase/function-secrets.tf` sends `IDENTITY_MATCH_MASK` only when `identity_provider.identity_match_mask` is set (variable validation: JSON object); `contestant-admin/contract.ts` Deno-free. |
| 208-04 | 8 | VERIFIED | `508-admin-contestant-service-rpcs.sql`: page/account/reveal/link/address-check/audit wrapper, all `REVOKE … FROM PUBLIC, anon, authenticated` + `TO service_role`; `admin_link_request` → `private.email_link_slots_take`; privileged refusal on account and invitation paths; pgTAP 67 (privileged reveal/link/address, invitation to a project admin's address refused for send and copy, no slot taken, no audit row). |
| 208-05 | 5 | VERIFIED | `503-entity-rpcs.sql` `upsert_answers`/`update_entity_properties` require `p_expected_version`, OV002 before OV007 via `private.entity_write_refused`; `supabaseDataWriter` passes `p_expected_version` and calls `rpc('update_entity_properties')`; `entityUserDataState.svelte.ts` chains versions and keeps the draft on `changed`; migration `00015`; pgTAP 68. |
| 208-06 | 5 | VERIFIED | `contestant-admin/index.ts` gate order; `operations.ts` six operations; links via `buildSignInLink({ app: 'contestant' })`; logging only through `log(fixedMessage, describeFailure(e))` (name/code tokens only). Vitest: 5 files / 180 tests pass (run here). |
| 208-07 | 4 | VERIFIED | `answerAutosave.svelte.ts` `'changed'` state; `perm-candidate-editing/version-guard.spec.ts` (4 tests) green in `208-full`. |
| 208-08 | 4 | VERIFIED | `lib/admin/contestants/{listQuery,columns,localizedField}.ts`; `supabaseAdminWriter.ts` (759 lines) with `invoke('contestant-admin')` carrying `project_id`; `adminApp.contestants.json` in all 7 locales. Vitest (admin contestants + contestant context): 7 files / 185 tests pass (run here). |
| 208-09 | 6 | VERIFIED | List page, `ContestantTable.svelte`, tabs in URL; 6 tests + 3×2 axe scans green. |
| 208-10 | 12 | VERIFIED | Contestant page + ten actions; 13 tests + 4×2 axe scans green (rename/SC2, portrait + stale upload, confirm dialog, version, address, taken/placeholder, copy-once, shared throttle, reveal in history, detach + invite, reissue, refusal). |
| 208-11 | 6 | VERIFIED | Docs, `tests/README.md`, database skill (`OV007`, `REFUSAL_CODES.entityChanged`, audit log, RPCs), todo progress note; full run and unit results below. |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/supabase/supabase/schema/110-admin-audit-log.sql` | VERIFIED | 57 lines, table + grants |
| `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql` | VERIFIED | 539 lines, contains `OV007`, `private.audit_record` |
| `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql` | VERIFIED | 794 lines, `TO service_role` |
| `apps/supabase/supabase/migrations/00013/00014/00015_*.sql` | VERIFIED | applied before and after the run (evidence) |
| `apps/supabase/supabase/functions/contestant-admin/{index,operations,contract,deps}.ts` | VERIFIED | gate + six operations |
| `apps/frontend/src/routes/admin/(protected)/contestants/**` | VERIFIED | list + contestant page, wired to `createAdminWriter` |
| `apps/frontend/src/lib/admin/contestants/**` | VERIFIED | query, columns, localized merge, 9 components |
| `tests/tests/specs/admin/admin-contestants.spec.ts` | VERIFIED | 1001 lines, 35 tests in run |
| `tests/tests/specs/perm/perm-candidate-editing/version-guard.spec.ts` | VERIFIED | 4 tests in run |

### Key Link Verification

| From | To | Status |
|------|----|--------|
| `admin_update_entity` | `private.audit_record` (same tx) | WIRED |
| `admin_update_entity` | `UPDATE … WHERE updated_at = p_expected_version` | WIRED |
| `admin_contestant_page` | `private.mask_identity_value` before the search predicate | WIRED (haystack uses `masked_identifier`) |
| `admin_link_request` | `private.email_link_slots_take` | WIRED |
| `contestant-admin/index.ts` | `callerMayOnProject(` before `createServiceClient` | WIRED |
| link arm | `buildSignInLink({ app: 'contestant' })` | WIRED |
| `supabaseDataWriter` | `upsert_answers` / `rpc('update_entity_properties')` with `p_expected_version` | WIRED |
| `contestants/+page.server.ts` | `listContestants(` | WIRED |
| every page action | `const denied = await requireAdminAction` first | WIRED (10/10) |
| `saveFields` | `mergeLocalizedField(` → `updateEntity(…, expectedVersion)` | WIRED |
| `uploadImage` | `uploadEntityImage(type, id, file, expectedVersion)` | WIRED |
| `function-secrets.tf` | `IDENTITY_MATCH_MASK` | WIRED |
| `#selectedEntity` | `page.data.contestantUserData.entity` names (SC2) | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Contestant list | `page.rows` | `admin_contestant_page` over entities, grants, `auth.users`, `identity_match_values`, nominations | Yes | FLOWING |
| Contestant page | `summary`, `entity` | `admin_contestant_account` (service role) + entity via admin RLS | Yes | FLOWING |
| History | audit rows + actor address | `admin_audit_log` join `auth.users` (placeholder nulled) | Yes | FLOWING |
| Contestant greeting/menu | `selectedEntity` names | entity-level load, rerun by `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Edge contract, operations, mask, placeholder | `npx vitest run supabase/functions/contestant-admin …identityMask… …placeholderEmail…` (apps/supabase) | 5 files, 180 passed | PASS |
| List query, columns, localized merge, components, SC2 context | `npx vitest run src/lib/admin/contestants src/lib/contexts/contestant/contestantContext.svelte.test.ts` (apps/frontend) | 7 files, 185 passed | PASS |
| Full E2E run results | parsed `tests/e2e-runs/208-full/results.json` | stats expected 911, unexpected 0, flaky 0, skipped 0; 136 projects; `admin-contestants` 35, `perm-candidate-editing` 32; every test `expected`; `head` = `e048af022`; `wrapper-exit` 0; no `VOID-host-suspend.txt` | PASS |

pgTAP (76 files / 3,382 tests) was not re-run here (Docker not started in this session); accepted from `evidence/208-11-full-run.md`, which records it on the reset database at the run's tree.

### Probe Execution

Step 7c: no probe declared by the phase's plans; not a migration/tooling probe phase. SKIPPED.

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| ADMIN-04 | 208-01 … 208-11 (all 11) | List, search and open the project's contestants (candidates and parties) in the Admin App, and fix a contestant's account and entity data | SATISFIED | SC1-SC3 above. REQUIREMENTS.md maps no other ID to Phase 208: no orphaned requirement. (ADMIN-07, act-as, is Phase 208.1's.) |

### Decisions D-01..D-18 (and the D-30..D-36 boundary)

| Decision | Honored | Evidence |
|----------|---------|----------|
| D-01 generic contestant feature | Yes | one column map per type (`columns.ts`), `[entityType=servedEntityType]`; parent = party / alliance |
| D-02 Tabs, URL holds tab | Yes | list page Tabs + `serializeContestantListQuery`; E2E `list: the parties tab … URL holds the tab` |
| D-03 / D-04 columns, nomination cell, "{n} nominations" | Yes | `NominationCell.svelte`, `columns.ts`; E2E list test |
| D-05 search scope | Yes | SQL haystack: names, real addresses, masked identifiers, external id, election symbols only; E2E negative cases for party and constituency names |
| D-06 server-side search/filter/paging, 50 rows, service-role read | Yes | `p_limit` clamped 1..50; reads via `contestant-admin` only |
| D-07 support summary | Yes | `admin_contestant_account`; E2E `open:` |
| D-08 actions | Yes | change address, send/copy link, invitation state/reissue/address, detach; all through definer/service-role paths behind admin checks |
| D-09 masking, audited reveal, configurable, never throws | Yes | `mask_identity_value`, `_shared/identityMask.ts`, Terraform `identity_match_mask`; `identifier.reveal` audited; pgTAP 65 |
| D-10 address change confirmed, notice to both, refused when taken | Yes | `operations.ts changeAddress`; E2E address tests |
| D-11 link kinds, `/auth/confirm`, one-time, password warning, copy logged without link, shared throttle | Yes | `admin_link_request` + `buildSignInLink`; audit `link.copy` with `{}` fields; E2E copy-once and throttle tests |
| D-12 detach only the editor grant | Yes | `admin_detach_entity_editor`; E2E detach + invite |
| D-13 / D-14 admin-only fields, confirm both ways behind dialog | Yes | `admin_update_entity` allow-list (names, short name, image, confirmed); E2E confirm test |
| D-15 / D-16 version guard both sides, no locking | Yes | OV007 on admin and contestant RPCs, portrait upload carries version; no lock/presence code |
| D-17 audit log, no personal values | Yes (see security note 1) | every admin action writes one row with column names only |
| D-18 access | Yes | SC3 evidence |
| D-30..D-36 (Phase 208.1) not implemented | Confirmed | no act-as code, no "Open in Contestant App"/"Exit to Admin App", contestant context still derives the entity from grants. Only forward-compatible CHECK values `answers.write`/`nominations.write` exist in the audit table, with no writer (documented in the schema reference) |

### Security scrutiny (points raised during execution)

1. **`private.audit_record` executable by `authenticated` — forgery assessment. Severity: INFO (defence-in-depth), not a gap.**
   - The actor is always `auth.uid()`, so a caller cannot write a row as another administrator, and the function refuses a caller without `project.edit_entities` on `p_project_id`. A caller could at most append rows naming *themselves* in a project they already administer, with any allowed action and an unchecked `p_entity_id` (the function does not check that the entity belongs to `p_project_id`).
   - It is not reachable: the `private` schema is not exposed (`config.toml` `schemas = ["public", "graphql_public"]`; hosted `db_schema` `public,graphql_public`), no public function forwards a caller-chosen action to it (the three invoker RPCs derive the action from what they actually changed), and API roles have no direct SQL session. `audit_record_as` and `admin_audit_record`, which take an actor argument, are not executable by `authenticated` (the latter `service_role` only, called by the Edge Function with the verified caller id).
   - D-17 is not undermined in any deployed configuration. Optional hardening for a later phase: have `audit_record` check that `(p_entity_type, p_entity_id)` belongs to `p_project_id`, or route the invoker RPCs through a definer helper so `authenticated` needs no EXECUTE on it.
2. **Privileged-account refusal. VERIFIED.** `private.admin_account_privileged` treats any grant other than an entity editor grant on this project's candidates/organizations as privileged (project, account, global, entity admin, faction/alliance editor, another project's entity). It is applied to reveal, account links, address change (before the auth API call) and, on the invitation path, to any existing account holding the invitation's address, before a throttle slot or audit row is taken. pgTAP 67 asserts each, including send and copy for an invitation addressed to a project admin. The address-change `taken` check stops redirecting a contestant to another account's address.
3. **No personal values in audit rows or logs; links never stored; placeholders never shown. VERIFIED.** Audit rows carry column names only (`ARRAY['email']`, `'{}'`). Edge logs go through `log(message, describeFailure(e))`, which keeps only short name/code tokens. The frontend logs only call names, operation names and status codes; the copied link and revealed value are returned in the one action answer and not logged or persisted (`CopyLinkDialog.svelte` holds no storage). Every SQL answer maps `@bank-auth.placeholder` addresses to null (list, account summary, history actor, old address); invitations cannot be created to them.
4. **SC2 (0c714557d). VERIFIED.** See SC2 row; in the run's tree and covered by an E2E assertion of all three surfaces without a reload.
5. **Evidence. VERIFIED.** `tests/e2e-runs/208-full/results.json` parsed independently: 911/911 expected, 0 unexpected/flaky/skipped, 136 projects, reconciling to `merge-kit3-full` 872 + 2 + 4 + 12 + 21. `worktree-status.txt` shows only a `.planning` file modified during the run.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (155 non-planning files changed since `57287b604^`) | — | TBD / FIXME / XXX / TODO / HACK in added lines | none found | — |
| same | — | comment hygiene (`.planning/` paths, `D-NN`, plan numbers, historical narrative) in added lines | none found (only domain wording such as "changed elsewhere") | — |
| `schema/110-admin-audit-log.sql` | 30-31 | CHECK values `answers.write`, `nominations.write` with no writer | Info | reserved for 208.1; documented |

### Operator notes (informational, already recorded in ROADMAP/SUMMARY)

- D-15 consequence: the row-version guard refuses a contestant's save after any admin write to the row, disjoint fields included; the contestant keeps the draft, sees "changed elsewhere" and re-saves with one action. Flagged for the operator on the ROADMAP Phase 208 Operator line.
- TOU-F01 stays open: confirming an entity does not check terms-of-use acceptance (separate todo).

### Human Verification Required

None for this phase. The only manual item (fi/sv wording of the address-change notice and "changed elsewhere") is deferred to Phase 206's native-review sitting; see Deferred Items.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|--------------|----------|
| 1 | fi/sv native review of the notice mail and "changed elsewhere" wording | Phase 206 | Phase 206 SC2 (I18N-10) |
| 2 | Hosted application of migrations 00013-00015 | Phase 210 | 208-11-SUMMARY; Phase 210 production checks |

### Gaps Summary

No gaps. The three roadmap criteria and all 64 plan truths hold in the code at `86ac9f4aa`. The closing full suite (911/911, non-void, wrapper exit 0), the unit suites and pgTAP (as recorded) are green. The decisions D-01..D-18 are implemented and D-30..D-36 are not. The one security observation (`private.audit_record` granted to `authenticated`) cannot be reached through any API path and can only record the caller's own id; it is reported as informational hardening, not as a blocker.

---

_Verified: 2026-12-03T05:35:00Z_
_Verifier: Claude (gsd-verifier)_

## Addendum (2026-12-03): code review fixes and the closing full run

The phase code review (`208-REVIEW.md`, 2 critical, 6 warning, 4 info) found two blockers after this report was written: CR-01 (an admin could take over an address that has an open privileged invitation, in any project, through a copied link or an address change) and CR-02 ("save again" after a `changed` refusal wrote stale field values back). All twelve findings were fixed in `2e6d79d22..af2201d04` (migrations 00016–00019, pgTAP 69; fix log in `208-REVIEW.md`).

Because code changed after `208-full`, the phase's full run was made again:

- `tests/e2e-runs/208-full-2` at `af2201d04`, after `yarn db:reset` and `openvaa-stack-up` with migrations 00001..00019 applied (`208-db-check.sh` exit 0), clean tree.
- 911 expected, 0 unexpected, 0 flaky, 0 skipped, 0 did not run across 136 projects; wrapper exit 0; no void marker; stack restore ok.
- Per project against `merge-kit3-full` (872): `admin-contestants` 0 → 35, `perm-candidate-editing` 28 → 32, all other projects unchanged.
- pgTAP 77 files / 3,409 tests green after the fixes.

Remaining known limit (CR-01): a session an admin opened through a copied link *before* a privileged invitation to that address was created is not revoked.

Status remains **passed**.
