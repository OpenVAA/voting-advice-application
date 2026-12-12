---
phase: 208-admin-candidate-management
reviewed: 2026-12-03T12:00:00Z
depth: standard
files_reviewed: 132
files_reviewed_list:
  - .github/trufflehog-exclude-paths.txt
  - apps/frontend/src/lib/admin/contestants/columns.test.ts
  - apps/frontend/src/lib/admin/contestants/columns.ts
  - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte
  - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte.test.ts
  - apps/frontend/src/lib/admin/contestants/components/ContestantHistory.svelte
  - apps/frontend/src/lib/admin/contestants/components/ContestantPage.type.ts
  - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte
  - apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte.test.ts
  - apps/frontend/src/lib/admin/contestants/components/ContestantTable.type.ts
  - apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte
  - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
  - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
  - apps/frontend/src/lib/admin/contestants/components/InvitationList.svelte
  - apps/frontend/src/lib/admin/contestants/components/NominationCell.svelte
  - apps/frontend/src/lib/admin/contestants/components/index.ts
  - apps/frontend/src/lib/admin/contestants/labels.ts
  - apps/frontend/src/lib/admin/contestants/listQuery.test.ts
  - apps/frontend/src/lib/admin/contestants/listQuery.ts
  - apps/frontend/src/lib/admin/contestants/localizedField.test.ts
  - apps/frontend/src/lib/admin/contestants/localizedField.ts
  - apps/frontend/src/lib/analytics/pageviewRoutes.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.integration.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
  - apps/frontend/src/lib/api/base/dataWriter.type.ts
  - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte
  - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte.test.ts
  - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
  - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/contestantContext.type.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
  - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
  - apps/frontend/src/lib/routes/route.ts
  - apps/frontend/src/lib/server/auth/mailedLink.test.ts
  - apps/frontend/src/lib/server/contestant/identityProviderRegistration.test.ts
  - apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts
  - apps/frontend/src/routes/admin/(protected)/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/contestants/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/contestants/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
  - apps/frontend/src/routes/api/contestant/identity-provider/+server.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte
  - apps/supabase/supabase/functions/.env.example
  - apps/supabase/supabase/functions/_shared/callerAuthority.test.ts
  - apps/supabase/supabase/functions/_shared/callerAuthority.ts
  - apps/supabase/supabase/functions/_shared/failureDetail.test.ts
  - apps/supabase/supabase/functions/_shared/failureDetail.ts
  - apps/supabase/supabase/functions/_shared/identityMask.test.ts
  - apps/supabase/supabase/functions/_shared/identityMask.ts
  - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
  - apps/supabase/supabase/functions/_shared/mailTemplates.ts
  - apps/supabase/supabase/functions/_shared/placeholderEmail.test.ts
  - apps/supabase/supabase/functions/_shared/placeholderEmail.ts
  - apps/supabase/supabase/functions/_shared/signInLink.test.ts
  - apps/supabase/supabase/functions/_shared/signInLink.ts
  - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
  - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
  - apps/supabase/supabase/functions/account-access/contract.ts
  - apps/supabase/supabase/functions/account-access/index.ts
  - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
  - apps/supabase/supabase/functions/account-access/linkIssue.ts
  - apps/supabase/supabase/functions/contestant-admin/contract.test.ts
  - apps/supabase/supabase/functions/contestant-admin/contract.ts
  - apps/supabase/supabase/functions/contestant-admin/deps.ts
  - apps/supabase/supabase/functions/contestant-admin/flowConformance.test.ts
  - apps/supabase/supabase/functions/contestant-admin/index.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.ts
  - apps/supabase/supabase/functions/send-email/flowConformance.test.ts
  - apps/supabase/supabase/functions/send-email/index.ts
  - apps/supabase/supabase/migrations/00013_admin_contestant_writes.sql
  - apps/supabase/supabase/migrations/00014_admin_contestant_reads.sql
  - apps/supabase/supabase/migrations/00015_entity_version_guard.sql
  - apps/supabase/supabase/schema/110-admin-audit-log.sql
  - apps/supabase/supabase/schema/302-rls.sql
  - apps/supabase/supabase/schema/503-entity-rpcs.sql
  - apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql
  - apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql
  - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
  - apps/supabase/supabase/tests/database/10-schema-migrations.test.sql
  - apps/supabase/supabase/tests/database/21-entity-organization.test.sql
  - apps/supabase/supabase/tests/database/33-entity-type-collision.test.sql
  - apps/supabase/supabase/tests/database/36-entity-identity.test.sql
  - apps/supabase/supabase/tests/database/55-answers-lock.test.sql
  - apps/supabase/supabase/tests/database/64-admin-audit-log.test.sql
  - apps/supabase/supabase/tests/database/65-identity-mask.test.sql
  - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql
  - apps/supabase/supabase/tests/database/67-admin-contestant-reads.test.sql
  - apps/supabase/supabase/tests/database/68-entity-version-guard.test.sql
  - infra/envs/example/supabase/variables.tf
  - infra/envs/scratch/supabase/variables.tf
  - infra/envs/staging/supabase/variables.tf
  - infra/modules/supabase/function-secrets.tf
  - infra/modules/supabase/tests/settings.tftest.hcl
  - infra/modules/supabase/variables.tf
  - packages/app-shared/src/data/schemas/contestantAdminResult.schema.test.ts
  - packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts
  - packages/app-shared/src/data/schemas/index.ts
  - packages/dev-seed/src/templates/e2e/base.ts
  - packages/dev-seed/tests/templates/base.test.ts
  - packages/supabase-types/src/database.overrides.ts
  - scripts/assert-a11y-scan-wiring.mjs
  - scripts/assert-project-scoped-queries.mjs
  - tests/playwright.config.ts
  - tests/tests/fixtures/admin/adminContestants.fixture.ts
  - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
  - tests/tests/fixtures/contestant/perm-candidate-editing.ts
  - tests/tests/specs/admin/admin-contestants.spec.ts
  - tests/tests/specs/perm/perm-candidate-editing/version-guard.spec.ts
  - tests/tests/specs/perm/perm-organization-editing.spec.ts
  - tests/tests/utils/adminContestantsData.ts
  - tests/tests/utils/invitationConstants.ts
  - tests/tests/utils/testIds.ts
  - tests/tests/utils/themedAxeScans.ts
findings:
  critical: 2
  warning: 6
  info: 4
  total: 12
status: issues_found
---

# Phase 208: Code Review Report

**Reviewed:** 2026-12-03T12:00:00Z
**Depth:** standard
**Files Reviewed:** 132
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

The review covered the diff `933ac44a0..HEAD` for the listed files. The focus was the `contestant-admin` Edge Function, the SECURITY DEFINER and INVOKER SQL in `507`/`508` and migrations 00013–00015, the row-version guard (OV007/OV002/42501) in the contestant writer and state, and the admin form actions.

The basics hold:
- The Edge Function checks authority before it creates the service-role client, through `user_can` on the caller's own token.
- The service-role RPCs are revoked from `anon`/`authenticated`.
- `private.audit_record_as` cannot be executed by any API role.
- Every DEFINER function sets `search_path = ''`.
- Migrations 00013/00014/00015 match the schema files except for formatting.
- The log lines carry only fixed messages plus a failure name and code.

Two defects need fixing before this ships:

1. **Privilege escalation.** The "privileged account" guard looks only at grants the account already holds. It does not look at open invitations bound to the account's address. Copying a link, and changing an address to one that is set confirmed with no proof of ownership, therefore let a project admin take over an address and claim invitations meant for it, including project-admin invitations in other projects.
2. **Lost update on the admin fields form.** After a 409 "changed", the "Save again" path writes the stale values of every field the admin did not touch over the newer row. The version guard exists to prevent exactly that.

The warnings cover a spurious-conflict bug in the contestant state, gaps in the audit trail, and unscoped invitation actions.

## Critical Issues

### CR-01: The admin can take over an address and claim its open invitations, including in other projects

**Files:**
- `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql:32-50` (`private.admin_account_privileged`)
- `:582-632` (`admin_link_request`)
- `:656-705` (`admin_address_change_check`)
- `apps/supabase/supabase/functions/contestant-admin/deps.ts:53-60` (`email_confirm: true`)
- `apps/supabase/supabase/functions/contestant-admin/operations.ts:220-257` (copy-link)

**Issue:** The SQL header says links, address changes and reveals are refused for a privileged account, "so a recovery link or a new address would hand the administrator an account with more authority than the contestant's". The check reads only `public.grants`. It ignores `public.invitations`. Yet `claim_invitations(p_project_id)` (`506-invitation-rpcs.sql:1660`) grants every open, email-bound invitation for the caller's confirmed address in **any project the caller names**, project-scope admin invitations included. Two paths follow from this.

**Path 1: copy-link.**
1. A project-A admin calls `copy-link` for contestant X (or for an open invitation to address E).
2. X or E also has an open project-scope invitation in project B, for example as an org contact who was invited as an admin there.
3. The admin opens the copied recovery or magic link, is signed in as X/E, and calls `claim_invitations('<B>')` through PostgREST.
4. The admin now holds project-B grants.

**Path 2: change-address.** `admin_address_change_check` refuses only an address that another `auth.users` row holds. `updateUserEmail` then sets the new address **confirmed**, with no proof of ownership (D-10).
1. The admin changes X's address to any address E that has no account yet but has open invitations, now or in the future.
2. The admin copies a recovery link for X, which now carries the confirmed address E.
3. The admin claims E's invitations in any project.

The notice that goes to E comes after the fact and does not undo the claim.

**Fix:** Treat an address with open, non-contestant invitations as privileged, and check it in all three RPCs:
```sql
-- in private.admin_account_privileged (or a sibling used by all three RPCs)
OR EXISTS (
  SELECT 1 FROM public.invitations i
  JOIN auth.users u ON u.id = p_user_id
  WHERE private.invitation_is_open(i)
    AND (i.email = lower(btrim(u.email)) OR i.pending_email = lower(btrim(u.email)))
    AND NOT (i.scope = 'entity' AND i.role = 'editor' AND i.project_id = p_project_id
             AND i.target_type IN ('candidate','organization'))
)
```
In addition:
- Apply the same address-based check to the invitation path of `admin_link_request` and to the **new** address in `admin_address_change_check`, refused as `privileged`.
- Consider not setting a changed address confirmed, or blocking `copy-link` on an account whose address an admin changed until the owner has proved it.

Add pgTAP cases to `67-admin-contestant-reads.test.sql` for both paths.

### CR-02: "Save again" after a 409 writes stale values of untouched fields over the newer row

**Files:**
- `apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte:43,81,111-141`
- `apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts:79-96,362-385`
- `.../[entityId=uuid]/+page.svelte:102-104,144-146`

**Issue:** The form submits every field: `first_name`, `last_name`, and each `short_name.<locale>` / `name.<locale>`. After a refused save, the page sets `fieldsCurrent` and leaves `data` alone. `{#key entity.version}` does not re-run, so the inputs still hold the values of the original, stale `entity`. Only the hidden `expectedVersion` moves to `current.version`. On "Save again":
1. `fieldChanges(stored, form)` compares every submitted value with the **current** row.
2. Every field the other writer changed differs from the stale input, so it lands in `changes`.
3. `admin_update_entity` runs against the fresh version and succeeds.

Example: a contestant corrects their `last_name` while the admin edits `first_name`. The admin's retry reverts the contestant's correction with no warning. This is the lost update D-15 was meant to prevent. The same holds for a localized name in every submitted locale.

**Fix:** Send only what the admin edited. Either:
- the client sends the original values as hidden `orig.<field>` inputs and the action applies only the fields where `form[field] !== orig[field]` (a three-way merge), or
- the form re-keys on `current` after a 409 and pre-fills from `current`, keeping only the inputs the user made dirty.

Also refresh `entity.version` for the image and confirm forms after a 409 (call `invalidateAll()`). Otherwise they keep posting the stale version and fail with 409 too.

## Warnings

### WR-01: `init` replaces a newer version it was given with the store's older `#writtenVersion`, which causes false "changed" refusals

**File:** `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts:357-365` (with the caller at `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte:146-152`)

**Issue:** When the same entity is re-`init`ed, `data.version` is replaced by `#writtenVersion` without checking which is newer. Sequence:
1. The contestant autosaves, so `#writtenVersion` holds V1.
2. An admin edits names, so the row is at V2.
3. The contestant navigates. The layout re-reads and calls `init` with V2, but V2 is overwritten with V1.
4. The next save carries V1, gets OV007, reloads, and the user sees "changed elsewhere" even though the page already showed the current data.

The guard holds `#writtenVersion` only to protect against a read that *started before* the write. It should not override a read that is newer.

**Fix:** Keep `#writtenVersion` only when the incoming row is older. Compare the parsed instants: both strings come from Postgres `to_json`, so `Date.parse` ordering is valid at ms precision. Use `>` when the instants differ, and fall back to the incoming version when they are equal. Alternatively, clear `#writtenVersion` once a read issued after the last write has resolved.

### WR-02: An address change that landed can go unaudited

**File:** `apps/supabase/supabase/functions/contestant-admin/operations.ts:189-199`

**Issue:** `updateUserEmail` commits the change in auth first. If `admin_audit_record` then throws, the outer catch answers `internal`. The address has changed, a confirmed address has been set, and no audit row exists. This breaks D-17 for the most sensitive action. The admin also sees a failure and may retry, which then succeeds against the already-changed account.

**Fix:** Write the audit row before the auth update, in a form that can be compensated: for example an `address.change` row with a `pending` field that is removed or rewritten on failure. At minimum, retry the audit write, and on final failure log a fixed `audit-missing` event that names the action. Answer success, since the change stands, with a flag such as `auditFailed` so the UI tells the admin.

### WR-03: `link.copy` / `link.send` are audited before any link exists

**File:** `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql:641`; `operations.ts:238-270`

**Issue:** `admin_link_request` writes the audit row in its own transaction, and that transaction commits before the token is minted or the mail is sent. When minting or mailing fails, `release` returns the throttle slots, but the audit row stays. The history then shows "link copied/sent" for a link that never existed.

**Fix:** Return the eligibility without auditing, and call `admin_audit_record` from the function after a successful mint (copy) or after `sendMail` resolves (send). Alternatively, have `invitation_link_release` also delete the matching just-written audit row.

### WR-04: `replaceInvitation` is not bound to the contestant in the URL or to the deployment's project

**File:** `apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts:147-160`; `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql:390-464`

**Issue:** The action ignores `type`/`id` from `target(event)` and replaces any invitation id the form posts. `admin_replace_invitation` checks only `project.edit_entities` on the invitation's own project. From contestant X's page, a crafted post can reissue or redirect an invitation of contestant Y. An admin who holds grants in several projects can also reach an invitation outside this deployment's project. The other admin RPCs share the gap: they never compare against `PUBLIC_PROJECT_ID`. The audit row is filed under Y, so the admin sees a "done" notice on X's page while nothing changed for X.

**Fix:** Pass `p_entity_type`/`p_entity_id` (and the project) into `admin_replace_invitation`. Refuse with 42501 when `v_inv.target_type/target_id/project_id` do not match. In the action, pass `type` and `id` from the route.

### WR-05: The identity-provider name write reads the version just before it writes, so the guard can never fire

**File:** `apps/frontend/src/routes/api/contestant/identity-provider/+server.ts:32-37`

**Issue:** The organization's names are written over a version read moments earlier. Any admin rename made before that read is silently overwritten. Only the millisecond window between the two calls is protected. This contradicts D-15/D-16, which say each save carries the version it was built on.

**Fix:** Take the version from the same read that decided the write. `saveNames` already reads `getUserEntities()` and checks `confirmed === false`, so have that read carry `updated_at` and pass it on. Alternatively, skip the write when the organization already has a non-empty `name`.

### WR-06: An uploaded contestant image is left in storage when the guarded write is refused

**File:** `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:641-650,720-745`

**Issue:** `uploadEntityImage` runs before `update_entity_properties` / `upsert_answers`. With the version guard, `changed` and `locked` are now expected outcomes, and every such refusal leaves an object in `public-assets` that no row names. A retry uploads it again under a new uuid. The admin writer removes the file on a non-`saved` outcome (`supabaseAdminWriter.ts:538-540`); the contestant writer does not.

**Fix:** Mirror the admin writer and remove the uploaded paths, best effort, when the RPC answers `changed`, `locked`, `nameRefused` or an error.

## Info

### IN-01: The contestant-admin contract types say `masked_identifier: string`, but the SQL returns `null`

**File:** `apps/supabase/supabase/functions/contestant-admin/contract.ts:153-158,203`

**Issue:** The SQL emits `NULLIF(mask, '')`, so the value is `null` for an account without an identifier, and the app-shared schema has it `.nullable()`. The function's own types and doc ("empty when the account has no identifier") are wrong. The frontend checks `!== null`, so a consumer typed against `contract.ts` would make the opposite choice.

**Fix:** Type the field `string | null` and update the doc comment.

### IN-02: Reissuing an invitation drops its expiry

**File:** `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql:445-452`; `+page.server.ts:156`

**Issue:** The action never sends `p_expires_at`, so every reissued or re-addressed invitation becomes one that never expires, whatever the original's expiry was.

**Fix:** Carry over `v_inv.expires_at` (or a fresh window of the same length) when `p_expires_at` is NULL.

### IN-03: A copied link can arrive after its dialog was closed

**File:** `apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte:52-81,93-101`

**Issue:** If the dialog is closed while `showLink` is pending:
- the link is assigned into state afterwards and is shown on the next open;
- `shown` becomes true too late for `handleClose`, so the audit history is not refreshed;
- a 401 is reported as a generic failure.

**Fix:** Track an `open` flag or an abort controller, and discard the result when the dialog has closed. Treat 401 like 403.

### IN-04: The "Reveal" control is offered for privileged accounts that the server always refuses

**File:** `apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte:102-108`

**Issue:** The reveal form sits outside the `{#if account.privileged}` branch, so the admin gets a control that always answers "privileged".

**Fix:** Render the reveal form only when `!account.privileged`.

## Fix Log

Applied 2026-12-03 on `feat/v2.18-contestant-production`, one commit per finding. All 12 findings are fixed; none was skipped.

| Finding | Commit(s) | Status |
| --- | --- | --- |
| CR-01 | `2e6d79d22` | Fixed. `private.admin_address_privileged(project, email)` is the one place the rule lives: an open invitation in any project that names the address (`email` or `pending_email`) and promises anything other than an entity-scope editor grant on a candidate or organization of this project. `admin_account_privileged`, the link request (both paths), the address-change check (the new address is refused `privileged`) and the reveal all use it. Migration 00016; pgTAP 69 (22 assertions); the privileged strings are updated in all seven locales. Residual: a session already opened through a link copied before such an invitation existed is not revoked. |
| CR-02 | `1d94587c3`, `26ebac45b` | Fixed. A `changed` refusal reloads the page data (`invalidateAll`), and every form (fields, image, confirm) remounts on the current row and version; the draft is dropped and the form says so. The follow-up announces the refusal only after the reload has landed. Before that, an action taken on the announcement still carried the stale version: one targeted run caught it, and the E2E now slows the reload to keep the race reproducible. E2E red `208-fix-cr02-red` and `208-fix-cr02-race-red`, green `208-fix-cr02-green` and `208-fix-cr02-race-green`. |
| WR-01 | `954b4f728` | Fixed. `init` clears the written version once the data it is given is the same or newer (`compareVersions`, microsecond-precise; an unparseable version keeps the old protection). Unit tests, with a red proof. |
| WR-02 | `38b28b403` | Fixed. The audit write of a landed address change is retried 3 times. If every attempt fails, the function logs a fixed `audit-missing` line and the answer carries `auditFailed`, which the page shows as its own notice (seven locales). |
| WR-03 | `13f4d3787` | Fixed. `admin_link_request` writes no audit row and takes no actor (migration 00019). The Edge Function records `link.send` after the mail is sent; a record that cannot be written is logged as `audit-missing` and the send stands. It records `link.copy` before the link is shown; if that record cannot be written, the link is withheld and its slots are given back. pgTAP 67 asserts no row at request time; unit tests cover the order and the failure paths. |
| WR-04 | `a911e217a` | Fixed. `admin_replace_invitation` takes the project and the URL's entity and refuses (42501) an invitation of another target or project (migration 00017). The action passes the page's type and id, and the writer passes the deployment project. pgTAP 66 adds 3 refusal cases; the E2E adds a 403 cross-page post. No separate E2E red run was made for this finding. |
| WR-05 | `7b06c405a` | Fixed without SQL. The registration reads the organization's names and version in one read. It refuses when the organization already has a default-locale name, and otherwise writes with that read's version, so an admin rename is never overwritten. |
| WR-06 | `0a2447c3f` | Fixed. An image uploaded for a write that does not land (refused or failed) is removed, best effort, with a fixed log line on failure. 6 unit tests. |
| IN-01 | `9a136518d` | Fixed. `masked_identifier: string \| null` in the contestant-admin contract, as the SQL and the app-shared schema already have it. |
| IN-02 | `43d16b56a` | Fixed. A reissue with no explicit expiry keeps the old invitation's lifetime (`now() + (expires_at - created_at)`). Migration 00018; pgTAP 66 adds 3 assertions. |
| IN-03 | `60122dda0` | Fixed. The dialog counts its closes, ignores an answer from an earlier opening (and reloads the page data if that answer made a link), and treats 401 like 403. New unit tests, red on the old component. |
| IN-04 | `a6e9ea865` | Fixed. The reveal form moved into the non-privileged branch; the unit test asserts no reveal for a privileged account. |

**Verification** (after the last code commit unless noted):
- pgTAP: 77 files, 3409 tests passed after `db:reset`.
- Database gates: `assert:migrations-frozen` passed (19 migrations); `check:schema-equivalence` EQUAL; `db:lint:sql` 0 errors (the 3 warnings were already there).
- Unit tests:
  - frontend: 10644 passed;
  - `@openvaa/supabase`: 1546 passed;
  - `@openvaa/app-shared`: 242 passed.
- Typecheck and lint:
  - `deno check .` exit 0;
  - frontend `check` 0 errors;
  - `lint:check` 0 errors (the warnings were already there);
  - `format:check` clean.
- E2E, against `208-full` (911 total, admin-contestants 35):
  - admin-contestants: 37 passed (35 tests plus setup and teardown; delta 0). Titles changed: `version: …` and `invitation: …, and is refused from another contestant's page`. Run `tests/e2e-runs/208-fix-final2-admin-contestants`.
  - contestant-identity-provider: 791 passed. Run `tests/e2e-runs/208-fix-final2-contestant-identity-provider`. The earlier run `208-fix-final-contestant-identity-provider` went red on the CR-02 race that `26ebac45b` fixes.
  - perm-closed-project: 911 passed, the same count as `208-full`, so no test was lost. Run `tests/e2e-runs/208-fix-final2-perm-closed-project`.

---

_Reviewed: 2026-12-03T12:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
