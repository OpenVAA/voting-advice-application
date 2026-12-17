---
phase: 209-admin-nomination-review-and-party-confirmation
reviewed: 2026-12-05T08:25:30Z
depth: deep
files_reviewed: 41
files_reviewed_list:
  - apps/supabase/supabase/migrations/00021_contestant_requests.sql
  - apps/supabase/supabase/migrations/00022_admin_nomination_actions.sql
  - apps/supabase/supabase/migrations/00023_admin_pending_tasks.sql
  - apps/supabase/supabase/schema/110-admin-audit-log.sql
  - apps/supabase/supabase/schema/111-contestant-requests.sql
  - apps/supabase/supabase/schema/302-rls.sql
  - apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql
  - apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql
  - apps/supabase/scripts/lint-schema.mjs
  - apps/supabase/supabase/functions/_shared/mailTemplates.ts
  - apps/supabase/supabase/functions/contestant-admin/contract.ts
  - apps/supabase/supabase/functions/contestant-admin/operations.ts
  - apps/supabase/supabase/functions/contestant-admin/index.ts
  - packages/app-shared/src/data/schemas/nominationReview.schema.ts
  - packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/adminWriter.ts
  - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
  - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte
  - apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts
  - apps/frontend/src/lib/admin/pendingTasks/queueQuery.ts
  - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte
  - apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte
  - apps/frontend/src/lib/admin/pendingTasks/components/RowActions.svelte
  - apps/frontend/src/lib/admin/components/table/AdminTable.svelte
  - apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte
  - apps/frontend/src/lib/admin/contestants/components/NominationCell.svelte
  - apps/frontend/src/lib/admin/contestants/labels.ts
  - apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte
  - apps/frontend/src/lib/contestant/components/entityProfileFields/EntityProfileFields.svelte
  - apps/frontend/src/lib/contestant/utils/entityNotices.svelte.ts
  - apps/frontend/src/lib/contestant/nominations/parentNotice.ts
  - apps/frontend/messages/*/adminApp.contestants.json (key/placeholder parity only)
  - apps/frontend/messages/*/adminApp.pendingTasks.json (key/placeholder parity only)
  - apps/frontend/messages/*/contestantApp.basicInfo.json (key/placeholder parity only)
  - apps/frontend/messages/*/contestantApp.nominations.json (key/placeholder parity only)
findings:
  critical: 1
  warning: 5
  info: 7
  total: 13
status: issues_found
---

# Phase 209: Code Review Report

**Reviewed:** 2026-12-05T08:25:30Z
**Depth:** deep
**Files Reviewed:** 41
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

Reviewed the phase's diff `a4569c417..HEAD`, leaving out `.planning/`, generated types and Paraglide output. The review covered the three migrations and their schema files (contestant_requests with its RLS and triggers, the 509 review RPCs, the 508 notice claim), the `contestant-admin` Edge Function's `notify` operation and its mail template, the app-shared schemas, the admin and data writers, the `/admin/pending-tasks` route and its actions, the contestant page's Nominations panel actions, and the contestant-side name-change request and notices. Note: the `notify` operation lives in `contestant-admin`, not `account-access`. `account-access` is unchanged in this range.

The definer functions all pin `search_path = ''`, qualify every name and gate before they read. EXECUTE grants are consistent: authenticated-only for the public RPCs, service_role-only for `admin_request_notice_claim`, and no API role on the bare placeholder predicate and the projection. Project scoping is enforced on every row read. The Edge Function checks authority before the service-role client exists, and the notice claim is limited to the rows the verified caller decided. Mail values are HTML-escaped and kept out of the subject. In the frontend, reasons are rendered as text. All seven locales have the same keys and the same placeholders in the four touched message catalogues.

The main defect is in the placeholder predicate. It also matches an organization's own nomination made by that organization's editor. The queue then offers that nomination for removal as a "contestant-made party", and a plain bulk Reject deletes it without telling anyone. There are also several correctness and robustness gaps:
- An organization cannot ask to have its short name cleared.
- Requested-party groups with more than 1000 members can never be resolved.
- A stuck-promise race in the apply path.
- A comment-hygiene gate violation.
- A stale Edge Function contract header.

## Critical Issues

### CR-01: The placeholder predicate also matches an organization's own nomination, so a bulk Reject deletes a party's real nomination

**File:** `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql:31-41` (same body in `migrations/00021_contestant_requests.sql:268`). Consumers: `509:1497-1498` (`admin_pending_tasks` placeholder rows), `509:1515-1518` (`unconfirmed` rows exclude it), `509:1127-1224` (`delete` / `merge` in `admin_nomination_actions`), `509:422-427` (panel status)

**Issue:** `private.nomination_is_placeholder` is true for any unconfirmed organization or alliance nomination whose `created_by` is a non-privileged account. That does not separate the two cases:
- **Meant:** a parent nomination that `set_entity_nominations` / `parent_nomination_resolved` created for a candidate's nomination.
- **Also matched:** an organization's own nomination, which its own editor inserts through `set_entity_nominations` (`503-entity-rpcs.sql:1797-1806`, where `created_by` defaults to `auth.uid()`, `confirmed` is false and `organization_id` is set).

The phase docs define the kind as "a parent nomination a contestant made for their own nomination" (`admin-app/+page.md`). A self-registered party's own nomination is not that. The consequences:

- The nomination is listed as a **placeholder** ("Created by the contestant, not yet confirmed"), never as **unconfirmed**. If it also asks for an alliance, it appears **twice**: once in a `requested-alliance` group and once as a placeholder. The placeholder SELECT does not exclude `noms.requests`.
- `planBulk` reject maps every placeholder row to `{ action: 'delete' }` (`bulkPlan.ts:101-106`). Select all, then Reject, therefore **deletes the organization's own nomination**.
- Notices are recorded only for the deleted row's *children* (`509:1188-1206`). The organization itself gets no notice and no mail, so its nomination disappears without trace on the contestant side.
- `merge` on such a row moves the party's candidates to another party and deletes the party's own nomination.

The pgTAP fixture avoids this case: the organization nomination 404 in `73-admin-pending-tasks.test.sql:270-281` is inserted with `created_by = NULL`. No test covers an organization editor's own unconfirmed nomination.

**Fix:** Require that the creator is not an editor of the nomination's own entity, or that the row really is someone else's parent. Then exclude requesting rows from the placeholder kind:

```sql
CREATE OR REPLACE FUNCTION private.nomination_is_placeholder (n public.nominations) RETURNS boolean ...
  SELECT COALESCE(
    (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed
    AND n.created_by IS NOT NULL
    AND NOT private.admin_account_privileged(n.project_id, n.created_by)
    -- not the entity's own nomination made by its own editor
    AND NOT EXISTS (
      SELECT 1 FROM public.grants g
      WHERE g.scope = 'entity' AND g.role = 'editor' AND g.user_id = n.created_by
        AND g.target_type = n.entity_type
        AND g.target_id = COALESCE(n.organization_id, n.alliance_id)),
    false);
```

and in `admin_pending_tasks`, `WHERE noms.placeholder AND NOT noms.requests`. Add a pgTAP case for an organization editor's own unconfirmed nomination, both with and without an alliance request. It should be classified `unconfirmed` and refused by `delete` / `merge` as `not-found`.

## Warnings

### WR-01: An organization cannot ask to have its short name cleared, yet the approval reports success

**File:** `apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte:116-117`, `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql:196-220`, `509:1256-1258`

**Issue:** `namesOf` drops `short_name` when every entry is blank (`...(shortName && { short_name: shortName })`). Clearing the short name in the dialog therefore produces a request with no `short_name` key. `sameNames` counts that as a change, so Send is enabled. The RPC also refuses `short_name: null` (`p_names ? 'short_name' AND NOT is_localized_string(...)`). On approval, `admin_update_entity(..., v_request.details, ...)` leaves `short_name` untouched, because the key is absent. The contestant is then told "approved" while the old short name stays.

**Fix:** Accept a JSON `null` for `short_name` in `request_entity_name_change`, store it as `"short_name": null`, and send `short_name: null` from `namesOf` when the held short name is non-empty and the edited one is blank. `admin_update_entity` already takes `null` for `short_name` (`507:232`). Widen `OrganizationNamesSchema.short_name` to `.nullable().optional()`.

### WR-02: Requested-party groups with more than 1000 members can never be resolved, and they fail every other row of a bulk call too

**File:** `apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts:123-125`, `apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:65-69`, `packages/app-shared/src/data/schemas/nominationReview.schema.ts:155-162`, `509:766-783`

**Issue:** `admin_pending_tasks` aggregates every member of a group into one row with no cap (`509:1416-1424`). Both the bulk plan and the resolve dialog put all of a group's members into a single action. `MembersSchema` (`.max(1000)`) and the RPC's shape check (`NOT BETWEEN 1 AND 1000`, raised as 22023 *before the loop*) refuse such an action. Because that check runs before any action, the whole call answers `bad-input`, including every other row in the same bulk selection. A real case: a project whose parties are not imported yet, where every candidate of a large party types its name. Such a group can be neither accepted nor rejected from the queue. `MAX_ACTIONS_LENGTH` (512 KiB, `pending-tasks/+page.server.ts:31`) also caps a few thousand members.

**Fix:** In `planBulk` and in `ResolveRequestDialog`/`CreatePartyDialog`, split a group's members into chunks of at most 1000 and send one action per chunk. A `create` should send the create for the first chunk and `link` to `created_entity_id` for the rest. Map each chunk's result back to the row in `rowIdOfAction`. Alternatively, have the RPC accept larger member lists.

### WR-03: `apply()` can leave a caller's promise unresolved forever

**File:** `apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte:176-186, 236-241`

**Issue:** `apply` guards on `applying`, but `applying` only becomes true inside the enhance callback, after `await tick()` and `requestSubmit()`. A second `apply` in that window overwrites `sending`, so the first call's `settle` is lost:
- **Example triggers:** a row action fired while a resolve dialog's submit is pending, or a bulk Apply followed quickly by a row action.
- **Effect:** whoever awaited the first call never gets an answer. `CreatePartyDialog` keeps `pending = true` and `holdOpen`, so the dialog cannot be closed. `ResolveRequestDialog` stays disabled.

**Fix:** Claim the slot synchronously:

```ts
async function apply(plan: BulkPlan) {
  if (applying || sending || !applyForm) return undefined;
  applying = true;
  ...
}
```

or settle the previous `sending` with `undefined` before replacing it.

### WR-04: The comment-hygiene gate fails on decision ids in `bulkPlan.ts`

**File:** `apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts:37, 39`

**Issue:** The TSDoc cites `(D-65, D-66)`, `(D-55)`, `(D-62)` and `(D-49, D-70)`. CLAUDE.md § Comment Hygiene forbids `D-NN` decision ids in code under `apps/`. `hygiene-grep-report.sh --assert-clean` matches `\bD-\d{2,3}\b`, so these comments fail the ship gate.

**Fix:** Delete the parenthesised ids. The sentences already state the rule.

### WR-05: The `contestant-admin` handler's contract header still says six operations

**File:** `apps/supabase/supabase/functions/contestant-admin/index.ts:4`

**Issue:** The header still reads "one of the six operations of `contract.ts`: `list`, `account`, `reveal`, `change-address`, `send-link` and `copy-link`". `contract.ts` and `operations.ts` were updated to seven operations with `notify`, which takes no `entity_type`, but the handler's own contract doc was not. That doc is where a reader learns the wire contract and the gate order. The checklist requires the docs a change touches to be updated.

**Fix:** List `notify` (body `{ operation, project_id, batch_id }`). Also state that its gate is `project.edit_entities`, and that the claim limits it to rows the caller decided.

## Info

### IN-01: Project editors can learn whether a nomination's creator holds a privileged grant

**File:** `509:27-29` vs `509:403-441` and `509:1331-1349`

**Issue:** The predicate's header says a non-definer caller reaches `nomination_is_placeholder` only through a helper that checks `nomination.confirm`. Two definer reads gate lower:
- `admin_get_nomination_panel`, on `project.edit_nominations`.
- `admin_pending_tasks`, on `project.edit_entities`.

Both are held by `ProjEditor`, which lacks `nomination.confirm`. The derived `placeholder` / `unconfirmed` split therefore tells a project editor whether the creator of a nomination is a privileged account.

**Fix:** Either accept this and reword the header, or compute the placeholder status only when `user_can(..., 'nomination.confirm')` holds.

### IN-02: Contestants can read the deciding administrator's user id and the batch id

**File:** `apps/supabase/supabase/schema/302-rls.sql:1581-1594`, `111-contestant-requests.sql:114-116`

**Issue:** `entity_select_contestant_requests` grants a table-wide SELECT. Any entity editor can query `contestant_requests` directly through PostgREST and read `decided_by`, `created_by`, `batch_id` and `mailed_at`. The supported reads go through `entity_notices_projection`, which leaves these out.

**Fix:** Use column-level grants, giving `authenticated` only the projected columns, or drop the entity policy and rely on `get_entity_notices`.

### IN-03: `create` does not require a name in the project's default locale

**File:** `509:812-836`

**Issue:** The RPC accepts a party name with any one non-blank locale. `request_entity_name_change` (`509:198`) and the dialog (`CreatePartyDialog.svelte:80`) both require the default locale. A direct RPC call can create a confirmed party with no default-locale name.

**Fix:** Add `OR COALESCE(btrim(v_entity -> 'name' ->> public.project_default_locale(p_project_id)), '') = ''` to the shape check.

### IN-04: An organization's name request stores blank locale entries

**File:** `509:214-220`

**Issue:** Values are only `btrim`-ed, so `{ "en": "  " }` is stored as `{ "en": "" }`. Approval then writes an empty-string locale into `organizations.name` or `short_name`. The frontend normalises this, so only direct RPC callers are affected.

**Fix:** Filter `WHERE btrim(v.value) <> ''` in the two `jsonb_object_agg` calls.

### IN-05: The Nominations panel actions do not check that the nomination belongs to the page's entity

**File:** `apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts` (`setNominationConfirmed`, `saveNominationSymbol`, `confirmAllNominations`)

**Issue:** The posted `nominationId` is checked only against the project, inside the RPC. A stale or forged form confirms another contestant's nomination. The audit row lands on that contestant, while the answer re-reads and reports the page's entity. This is not a privilege escalation: the caller holds `nomination.confirm` anyway.

**Fix:** Check that every posted id is in `readNominations(writer, type, id)` before calling `nominationActions`.

### IN-06: `CreatePartyDialog` passes a deep `$state` proxy into `Input`, which `structuredClone`s its initial value

**File:** `apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte:70, 98`, `apps/frontend/src/lib/components/input/Input.svelte:238`

**Issue:** This works today only because the fields mount while `values.byLocale` is empty, so nothing proxied is cloned. `NameChangeRequest` documents the hazard and uses `$state.raw` for exactly this reason. If the fields were rendered only while the modal is open, the proxy would be cloned and `structuredClone` would throw `DataCloneError`.

**Fix:** Use `$state.raw` with whole-object replacement, as `NameChangeRequest.svelte:91, 153-163` does.

### IN-07: The party and alliance lists for link and merge are unordered

**File:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:795-808`

**Issue:** `select('id, name')` has no `order`, so the `<select>` in `ResolveRequestDialog` and `RowActions` lists parties in whatever order the heap returns.

**Fix:** Sort the parsed list by the localized name in the UI locale before rendering, or order the query by `id` for a stable order.

---

_Reviewed: 2026-12-05T08:25:30Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
