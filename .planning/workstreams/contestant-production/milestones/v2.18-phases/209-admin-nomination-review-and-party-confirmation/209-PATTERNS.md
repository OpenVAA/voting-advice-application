# Phase 209: Admin Nomination Review and Party Confirmation - Pattern Map

**Mapped:** 2026-12-04
**Files analyzed:** 52 new or modified files, grouped below by layer
**Analogs found:** 49 / 52. The 3 without an exact analog are listed under § No Analog Found.
**Builds on:** `208-PATTERNS.md` and `208.1-PATTERNS.md`. Patterns stated there are cited, not repeated: the form-action gate, the service-role census, the comment hygiene, the Edge Function DI shape and the Mailpit subject constants.

## File Classification

### Layer 1: Database (`apps/supabase/supabase/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `schema/111-contestant-requests.sql` (new table `public.contestant_requests`, indexes, grants, `set_updated_at` trigger) | model (table) | CRUD, writes through RPCs only | `schema/110-admin-audit-log.sql:1-58` (header that states the deviation, REVOKE ALL then GRANT SELECT) + `schema/104-nominations.sql` (four entity FKs, generated `entity_type`) | exact |
| `schema/302-rls.sql` (SELECT policies `admin_select_contestant_requests`, `entity_select_contestant_requests`) | config (RLS) | read | `302-rls.sql:1551-1563` (`admin_select_admin_audit_log`) | exact |
| `schema/110-admin-audit-log.sql` (CHECK += `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create`, `name.reject`) | config (constraint) | — | itself, lines 16-34 | exact |
| `schema/509-admin-nomination-review-rpcs.sql` (new): `private.requested_name_key`, `admin_pending_tasks`, `admin_nomination_actions`, `request_entity_name_change`, `dismiss_contestant_notice`, `get_entity_notices`, `admin_get_entity_notices` + private projection | service (SQL RPC) | request-response; batched per-row write | `507-admin-contestant-rpcs.sql:170-317` (`admin_update_entity`, INVOKER, OV007) and `503-entity-rpcs.sql:1880-1926` (`set_entity_nominations` tail: SET CONSTRAINTS + audit) | exact |
| `schema/508-admin-contestant-service-rpcs.sql` (+ `admin_request_notice_claim`, service-role only) | service (SQL RPC) | outbox claim, reads `auth.users` | same file `:676-740` (`admin_address_change_check`) | exact |
| `schema/503-entity-rpcs.sql` (`admin_get_entity_nominations` gains admin-only parent-status keys) | model (read RPC) | request-response | same file `:415-486` (projection) + `:715-754` (admin read) | exact |
| `migrations/00021_admin_nomination_review.sql` | migration | batch DDL | `migrations/00020_admin_act_as.sql:1-32` (WHAT IT ADDS/CHANGES/LEAVES header, DROP + ADD CHECK) | exact |
| `migrations.manifest.json` (+1 entry) | config | — | its `00020` entry (last 4 lines) | exact |
| `tests/database/71-admin-nomination-review.test.sql` (+ optional `72-contestant-requests.test.sql`) | test (pgTAP) | — | `tests/database/70-act-as.test.sql:1-60` (header, `plan`, `create_test_data`, project-editor user insert) | exact |
| `tests/database/07-rpc-security.test.sql` (§ 8c authenticated + service-role census strings and descriptions) | test | — | itself, lines 425-470 | exact |
| `packages/supabase-types/RPC-NULLABILITY.md`, `scripts/assert-project-scoped-queries.mjs` | config (gate) | — | `assert-project-scoped-queries.mjs:254-311` (`admin_get_entity_nominations: 'requires p_project_id'`) | exact |

### Layer 2: Edge Function (`apps/supabase/supabase/functions/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `contestant-admin/contract.ts` (+ `notify` operation, request type, result type) + `contract.test.ts` | utility (parser) | transform | itself, `:10-22` (operations list), `:96-103` (`ChangeAddressRequest`), `:324` (parser branch) | exact |
| `contestant-admin/operations.ts` (+ `notify`) + `operations.test.ts` | service | request-response + mail | itself, `:173-221` (`changeAddress`: RPC → render → per-recipient send → `noticeFailed`) | exact |
| `contestant-admin/deps.ts` (`ContestantAdminRpc` += `admin_request_notice_claim`) | config (type) | — | `operations.ts:39-46` (the union) | exact |
| `_shared/mailTemplates.ts` (+ `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES`, `renderRequestOutcomeNotice`) + test | utility (template) | transform | itself, `:275-323` (`ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES`), `:405-433` (`renderAddressChangeNotice`) | exact |

### Layer 3: Shared package and adapters

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts` (`CONTESTANT_AUDIT_ACTIONS` += 8; queue page, action result and notice schemas) | model (zod) | — | itself, `:29-48` and the strict-object convention `:1-8` | exact |
| `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (+ `listPendingTasks`, `nominationActions`, `notifyOutcome`, `getContestantNominations`, `getContestantNotices`) + test | service (adapter) | request-response | itself, `:87-98` (`ADMIN_RPC_CODES`), `:486-507` (`updateEntity`), `:602-622` (`createInvitation`), `:635-658` (`#invokeContestantAdmin`) | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` (+ `requestNameChange`, `getNotices` with `asAdmin`, `dismissNotice`) + `dataWriter.type.ts` | service (adapter) | request-response | itself, `:174-182` (`REFUSAL_CODES`), `:620-645` (`asAdmin` read switch), `:817-851` (refusal → result) | exact |

### Layer 4: Frontend lib and routes (`apps/frontend/src/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `lib/admin/components/table/{AdminTable.svelte, AdminTable.type.ts, AdminTable.svelte.test.ts, index.ts}` (new, generic) | component | render | `lib/admin/contestants/components/ContestantTable.svelte:1-127` + `lib/components/tabs/Tabs.svelte:30-45` (`generics=`) | exact (D-64 extraction) |
| `lib/admin/contestants/components/ContestantTable.svelte` (thin wrapper, same DOM and test ids) | component | render | itself | exact |
| `lib/contestant/components/entityProfileFields/{EntityProfileFields.svelte, .type.ts, .svelte.test.ts, index.ts}` (new, D-67) | component | render + change callbacks | the identity, image and colour sections of `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte:126-203, 283-302, 429-546` | exact (extraction) |
| `routes/contestant/(protected)/…/(nominated)/profile/+page.svelte` (render the extracted component; request action, pending, notice) | component (page) | event-driven | itself | exact |
| `lib/admin/pendingTasks/{queueQuery.ts, columns.ts, labels.ts}` (+ tests) | utility | transform (URL ⇄ query, kind → columns) | `lib/admin/contestants/listQuery.ts:1-117`, `columns.ts:1-105`, `labels.ts:1-75` | exact |
| `lib/admin/pendingTasks/components/{BulkActionBar, BulkResultReport, ResolveRequestDialog, CreatePartyDialog, MergePlaceholderDialog}.svelte` | component | render + confirm | `routes/admin/(protected)/contestants/[…]/+page.svelte:198-230` (`ButtonWithConfirmation` with hidden form) | role-match |
| `lib/admin/contestants/components/NominationsPanel.svelte` (+ test) | component | render + form actions | `lib/admin/contestants/components/EntityFieldsForm.svelte:1-122` (version-carrying enhanced form, `changed` alert) + `NominationCell.svelte` | role-match |
| `lib/admin/contestants/labels.ts` (`HISTORY_ACTION_KEYS` += 8) + `labels.test.ts` | utility | — | itself, `:24-40` | exact |
| `routes/admin/(protected)/pending-tasks/{+page.server.ts, +page.svelte}` (new) | route (load + actions), component (page) | request-response, URL-driven | `routes/admin/(protected)/contestants/+page.server.ts:1-23`, `+page.svelte:1-244`; actions from `[…]/+page.server.ts:78-285` | exact |
| `routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/{+page.server.ts, +page.svelte}` (panel load + 3 actions) | route, component | request-response | itself, `:56-108` (load, `setConfirmed`), `:232-285` (answer helpers); `+page.svelte:74-120` (`submit`) | exact |
| `lib/routes/route.ts` (`AdminAppPendingTasks`), `lib/dynamic-components/navigation/admin/AdminNav.svelte`, `routes/admin/(protected)/+page.svelte` | config, component | — | `route.ts:195-198`, `AdminNav.svelte:45`, `+page.svelte:20-24` | exact |
| `routes/contestant/(protected)/…/nominations/+page.svelte` (outcome notice + Dismiss) | component (page) | event-driven | itself, `:246-280` (`rowsOf`, `line` under the parent row) | exact |
| `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.pendingTasks.json` (new) + additions to `adminApp.contestants.json`, `contestantApp.*.json`; `project.inlang/settings.json` | config (i18n) | — | `messages/en/adminApp.contestants.json` (`history.actions.*`) | exact |

### Layer 5: Tests and seed

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `tests/tests/specs/admin/admin-nomination-review.spec.ts` (new) | test (E2E) | — | `tests/tests/specs/admin/admin-contestants.spec.ts:1-70, 145-200, 360-420` | exact |
| `tests/tests/fixtures/admin/adminPendingTasks.fixture.ts` (new, < ~150 lines) | fixture | — | `fixtures/admin/adminContestants.fixture.ts:195-277, 537-641, 649-700` | exact |
| `tests/tests/utils/adminNominationReviewData.ts` (new) | test data | — | `tests/tests/utils/adminContestantsData.ts` (`ADDRESS_CHANGE_NOTICE_SUBJECT`, reserved rows) | exact |
| `tests/playwright.config.ts` (project `admin-nomination-review`, `PERM_CHAIN_ANCHOR` entry + rationale, line-1093 summary) | config | — | itself, `:767-778`, `:275`, `:279-296` | exact |
| `packages/dev-seed/src/templates/e2e/base.ts` (reserved `ca-admin-review-*`, `or-admin-review`, nominations with `custom_data.requestedParentOrganization`; header line 22-23) + dev-seed tests | config (seed) | batch | itself, `:1136-1170` (reserved candidates), `:1874-1930` (reserved nominations) | exact |
| `tests/tests/specs/perm/perm-contestant-nominations/concurrent.spec.ts` | reference only | — | the existing proof of OV003 refuse-and-show (Conflict mechanics) | n/a |

## Pattern Assignments

### Layer 1: Database

#### `schema/111-contestant-requests.sql` (model, writes through RPCs only)

**Analog:** `schema/110-admin-audit-log.sql`. Copy its header form, which states that no API role writes, says where the RLS lives and why, and gives the retention rule. Copy its grant block (lines 50-58):

```sql
REVOKE ALL ON TABLE public.admin_audit_log
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.admin_audit_log TO authenticated;
```

Index form (lines 40-48): a leading-`project_id` composite serves the project FK; each other FK gets its own B-tree (`idx_admin_audit_log_actor`). The table shape is RESEARCH § Pattern 4 (four entity FKs, `num_nonnulls(...) = 1`, partial unique index `contestant_requests_one_pending_name`). Copy the `entity_type` generated column's `CASE` from `104-nominations.sql`, not retyped.

#### `schema/302-rls.sql`: SELECT policies

**Analog:** `302-rls.sql:1551-1563`.

```sql
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Read by whoever may administer the project's contestants. There is no INSERT, UPDATE or DELETE policy: …
CREATE POLICY "admin_select_admin_audit_log" ON public.admin_audit_log FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_entities')
    )
  );
```

The editor policy uses the editor-grant read. That is the `get_entity_nominations` gate (`503:497-499`), not `user_can … 'nomination.read'`:

```sql
p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
```

#### `schema/110-admin-audit-log.sql` + migration CHECK swap

The CHECK is in the table (lines 16-34). The migration repeats the whole list in the `00020_admin_act_as.sql:11-32` form:

```sql
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check,
ADD CONSTRAINT admin_audit_log_action_check CHECK (
    action IN (
      'entity.update',
      …
      'profile.write'
    )
  );
```

In the same plan, mirror every new action in `CONTESTANT_AUDIT_ACTIONS` (`contestantAdminResult.schema.ts:29-45`) and `HISTORY_ACTION_KEYS` (`labels.ts:24-40`), with labels in the seven catalogues (RESEARCH Pitfall 10).

#### `schema/509-…`: `admin_nomination_actions` (INVOKER, per-row atomic, versioned, audited)

**Analog 1, the version guard and refusal:** `507-admin-contestant-rpcs.sql` `admin_update_entity`.

The in-body authority check comes first. Copy the form of lines 248-251, but the permission is `nomination.confirm` on `p_project_id` (D-51; RESEARCH Pitfall 2):

```sql
IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_entities'), false) THEN
  RAISE EXCEPTION 'admin_update_entity: the entity cannot be edited by the caller'
    USING ERRCODE = '42501';
END IF;

IF (v_old ->> 'updated_at')::timestamptz IS DISTINCT FROM p_expected_version THEN
  RAISE EXCEPTION 'admin_update_entity: the entity has changed since it was read'
    USING ERRCODE = 'OV007';
END IF;
```

Guarded UPDATE plus the zero-row disambiguation (lines 268-298):

```sql
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING updated_at INTO v_version;
  …
  IF v_version IS NULL THEN
    -- No row was written: a newer version answers OV007, and a row that still holds the version was refused by a policy.
    v_version := CASE p_entity_type … END;
    IF v_version IS NOT NULL AND v_version <> p_expected_version THEN
      RAISE EXCEPTION '…' USING ERRCODE = 'OV007';
    END IF;
    RAISE EXCEPTION '…' USING ERRCODE = '42501';
  END IF;
```

Audit with column names only (lines 300-311): `PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'entity.update', v_names);`. `approve-name` calls `public.admin_update_entity` itself, as the same invoker, or shares its body through a private helper. Do not write a third rename path (RESEARCH Don't Hand-Roll).

**Analog 2, the deferred rule and the nomination audit:** `503-entity-rpcs.sql:1899-1906`. Put this inside each per-row `BEGIN … EXCEPTION` block (RESEARCH Pitfall 1):

```sql
  -- Raise the end-of-transaction parent rule inside this call, and leave the constraint deferred.
  SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
  SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;
  …
    PERFORM private.audit_record(v_project_id, p_entity_type, p_entity_id, 'nominations.write', v_changed_ids);
```

**Helpers to call, not rewrite:**

- `private.parent_nomination_resolved(p_project_id, p_parent_type, p_parent_entity_id, p_election_id, p_constituency_id, p_election_round, p_prefix, p_label)` at `503:1371-1412`. It is INVOKER, refuses 22023 for a parent outside the project, and answers `(nomination_id, created)`.
- `private.nomination_parent_target(p_kind, p_stored_parent, p_stored_custom, p_requested_name)` at `503:1454-1474`. Kind `'entity'` or `'none'` clears `requestedParentOrganization` and keeps the other keys.
- `public.nomination_requests_parent`, `public.nomination_shape_rule`, `private.nominations_listed_under`, `private.nomination_writable` (`503:384`).

Function header convention: copy the `admin_update_entity` comment block's paragraph order (`507:170-184`):

1. what the arguments are;
2. the version;
3. what it returns;
4. its refusals with SQLSTATEs;
5. what it records;
6. why INVOKER or DEFINER.

#### `schema/509-…`: `admin_pending_tasks`, `get_entity_notices` / `admin_get_entity_notices` (DEFINER reads that return NULL)

**Analog:** the 208.1 pair `get_entity_nominations` / `admin_get_entity_nominations` over one private projection (`503:415-486`, `:715-754`).

```sql
CREATE OR REPLACE FUNCTION public.admin_get_entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_nominations_projection(p_project_id, p_entity_type, p_entity_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_entity_nominations (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_entity_nominations (uuid, public.entity_type, uuid) TO authenticated;
```

The private projection is revoked from every API role (`503:465-470`). For the queue, clamp `p_limit` to 1..50 as `admin_contestant_page` does (`508:158`).

#### `schema/503`: admin-only parent-status keys

Do **not** touch the editor projection's allow-list (pgTAP 42 pins it; documented at `503:478`). Add a flag argument to `private.entity_nominations_projection` or a second private projection used only by `admin_get_entity_nominations`. The projection's join already reaches the parent nomination `p` (`503:441-446`), so `p.confirmed` and `p.created_by IS NOT NULL` are available there.

#### `schema/508`: `admin_request_notice_claim` (service-role-only DEFINER)

**Analog:** `admin_address_change_check` (`508:676-740`), which returns `old_email` and `preferred_locale` for one account; `operations.ts:189-206` consumes it. Follow the census rule from 208-PATTERNS § "Service-role-only definer + census". Null out placeholder addresses with `private.is_placeholder_email` (`507:105`).

#### `migrations/00021_admin_nomination_review.sql`

**Analog:** `00020_admin_act_as.sql:1-9`. Use one `-- ---` banner and a title line, then the paragraphs `WHAT IT ADDS.`, `WHAT IT CHANGES.` and `WHAT IT LEAVES.`. Then the CHECK swap, then each function in schema order with its REVOKE/GRANT applied again. Add the manifest entry in the `00020` form: `{ "file": "00021_admin_nomination_review.sql", "sha256": "…" }`.

#### `tests/database/71-…test.sql`

**Analog:** `70-act-as.test.sql:1-60`.

- A header paragraph saying what is proved, with every description prefixed (`REVIEW: `).
- The `updated_at` note: "a stale version is the current one less a second".
- `BEGIN; SET search_path = public, extensions; SELECT plan (N); SELECT create_test_data (); SELECT test_seed_fixture_grants ();`.
- The project-editor `auth.users` insert at `cccccccc-…-0000000000e1`. Use a fresh id if it collides.

Census update: `07-rpc-security.test.sql:442-443` (authenticated list and its description sentence) and `:467-468` (service-role list and "exactly the twenty-two"). Both strings are alphabetical, comma-joined, and sit in prose that counts them.

### Layer 2: Edge Function

#### `contestant-admin/contract.ts` + `operations.ts`: `notify`

- **Operations list:** `contract.ts:10-19`. Append `'notify'` and update the doc sentence that lists them in order.
- **Request type:** copy the form of `ChangeAddressRequest` (`contract.ts:96-103`). The parser branch goes beside `:324`.
- **Dispatcher:** `operations.ts:99-122`. Add `case 'notify': return await notify(request, actorId, deps);`.
- **Body:** mirror `changeAddress` (`operations.ts:173-221`): RPC → `refusalOf` → shape check → `readMailSettings` → render per recipient with `resolveMailLocale(row.preferred_locale, settings.defaultLocale)` → a try/catch per `deps.sendMail` that sets `noticeFailed` and calls `say(deps, '…; the resolution stands', describeFailure(error))`.

```ts
  const settings = await readMailSettings(request.projectId, deps);
  const notice = renderAddressChangeNotice({
    locale: resolveMailLocale(check.preferred_locale, settings.defaultLocale),
    settings
  });
  …
  let noticeFailed = false;
  for (const to of recipients) {
    try {
      await deps.sendMail({ to, ...notice });
    } catch (error) {
      noticeFailed = true;
      say(deps, 'an address-change notice could not be mailed; the change stands', describeFailure(error));
    }
  }
```

#### `_shared/mailTemplates.ts`: `renderRequestOutcomeNotice`

**Analog:** `renderAddressChangeNotice` (`mailTemplates.ts:414-433`) and its `NoticeSentences` record (`:275-323`, seven frozen locales).

```ts
  const resolved = resolveMailLocale(locale);
  const appName = settings.appNames[resolved] ?? DEFAULT_APP_NAMES[resolved];
  const shipped = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[resolved];
  const [subject, body, unexpected] = [shipped.subject, shipped.body, shipped.unexpected].map((sentence) =>
    sentence.replace(/\{appName\}/g, () => appName)
  );
  return {
    locale: resolved,
    subject,
    text: `${body}\n\n${unexpected}\n`,
    html: `<div lang="${resolved}"><p>${escapeHtml(body)}</p><p>${escapeHtml(unexpected)}</p></div>`
  };
```

`{name}`, `{party}` and `{reason}` must go through replacer functions, as `{appName}` does. The subject carries `{appName}` only (RESEARCH Security).

### Layer 3: Shared package and adapters

#### `supabaseAdminWriter.ts`

- **RPC call + SQLSTATE mapping:** copy `updateEntity` (`:486-507`). Extend `ADMIN_RPC_CODES` (`:87-98`) with `parentRequired: 'OV008'` if the RPC raises for the whole call. Per-row outcomes arrive in the JSON result and are parsed with a strict zod schema from app-shared.

```ts
    const { data, error } = await this.supabase.rpc('admin_update_entity', {
      p_entity_type: type,
      p_entity_id: id,
      p_changes: changes,
      p_expected_version: expectedVersion
    });
    if (error) {
      if (error.code === ADMIN_RPC_CODES.changed) return { type: 'changed' };
      reportRpcFailure('admin_update_entity', error.code);
      if (error.code === ADMIN_RPC_CODES.forbidden) return { type: 'forbidden' };
      return { type: 'failure' };
    }
    const reply = AdminEntityUpdateReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_update_entity', reply.error);
```

- **`notifyOutcome(batchId)`:** `this.#invokeContestantAdmin('notify', Schema, { batch_id })` (`:635-658`). The project id is appended last by the helper.
- **Load-time permission for D-51/D-70:** `callerMayOnProject('nomination.confirm')` (`:215-222`), which fails closed.
- Logging is by call and code only: `reportRpcFailure` (`:726-728`).

#### `supabaseDataWriter.ts`

- **The `asAdmin` switch** (`:626-637`) is the model for `getNotices({ asAdmin })`: `get_entity_notices` vs `admin_get_entity_notices`. Keep literal RPC names, because `assert-project-scoped-queries` reads them.
- **Refusals:** add any new code to `REFUSAL_CODES` (`:174-182`; e.g. a request under `locked` is `answersLocked: 'OV002'`, already there) and map refusals to typed results as `_setEntityNominations` does (`:837-843`).

### Layer 4: Frontend

#### D-67: `EntityProfileFields`, the profile's fields as one reusable component (KEY EXTRACTION)

**Where the profile fields live today:** `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte` (625 lines). The fields are inline in the page and bound to the contestant context and the `userData` store, so nothing is reusable yet.

| Part | Lines | Bound to the context? |
|---|---|---|
| Per-type descriptor and text type | 94-97 | `contestantCtx.selectedEntity` → replace with a `type` prop |
| Name state and sentence | 99-124 | `contestantCtx.answersLocked`, `actAs` → stays in the page; the component takes `nameEditable: boolean` and an optional `nameNoteId` |
| Localized vs single-line field split | 126-130 | pure over `descriptor.identityFields` → moves into the component |
| `singleLineName` / `localizedName` / `isRequired` | 170-195 | read `userData.current` → the component takes `values` |
| `handleNameChange` / `handleColorChange` / `handleImageInputChange` | 274-302 | write `userData` → stay in the page, passed as `onNameChange(property, value)`, `onColorChange(value)`, `onImageChange(value)` |
| Identity section markup (localized `Input type="text-multilingual"`, single-line `Input type="text"` inside `InputGroup`) | 429-501 | the locked info questions (`QuestionInput`, 489-498) are passed in as a `children`/`lockedRows` snippet so the page keeps them |
| Image `Input type="image"` with `imageAction` snippet | 511-532 | optional in the component (`image?: { value, onChange, action? }`); the create dialog can omit it |
| Colour `Input type="color"` | 534-546 | `descriptor.colorField.offered` decides; value + `onColorChange` as props |

**What already works outside the Contestant App:**

- `Input` needs only `getComponentContext()` (`lib/components/input/Input.svelte:93,160`), and `routes/+layout.svelte:49` initialises that context for every app. `routes/admin/login/+page.svelte` already renders `Input` in the Admin App.
- The descriptor (`lib/contestant/utils/entityDescriptor.ts:52-105`) and `requiredNameLocale` (`lib/contestant/utils/nameRule.ts:76`) are pure.
- The component reads `t` via `getAppContext()`, as `EntityFieldsForm.svelte:27,37` does. It must not call `getContestantContext()`.

**Extracted props (recommended shape):**

```ts
export type EntityProfileFieldsProps = SvelteHTMLElements['div'] & {
  type: ServedEntityType;                       // → entityDescriptorOf(type)
  values: { text: { firstName?: string; lastName?: string }; byLocale: { name?: LocalizedString; shortName?: LocalizedString }; color?: string | null };
  nameEditable: boolean;                        // the page passes isNameEditable(...); the dialog passes true
  fieldsLocked?: boolean;                       // the colour/image lock (answersLocked on the profile)
  nameNoteId?: string;                          // aria-describedby target the page renders
  onNameChange: (property: IdentityFieldDescriptor['property'], value: unknown) => void;
  onColorChange?: (value: unknown) => void;
  image?: { value: unknown; onChange: (value: unknown) => void; action?: Snippet };
  lockedRows?: Snippet;                         // the profile's locked info questions
};
```

**Acceptance (the D-64 rule applied to D-67):** the profile keeps its DOM and every test id: `contestant-profile-identity`, `profile-first-name`, `profile-last-name`, `profile-name`, `profile-short-name`, `profile-image-upload`, `profile-image-remove`, `profile-color`, `profile-color-hex`. Then `(nominated)/profile/page.svelte.test.ts` and the `perm-candidate-editing` specs pass unchanged. Field test ids come from the descriptor (`testId`). If the dialog needs distinct ids, add an optional `testIdPrefix` that defaults to none.

**The Admin App dialog (`CreatePartyDialog.svelte`):**

1. Holds its own `$state` values, prefilled with `{ byLocale: { name: { [defaultLocale]: requestedName } } }`. The default locale comes from the project settings, never a literal (checklist: no hard-coded default locale).
2. Renders `<EntityProfileFields type="organization" nameEditable …>` inside `Modal`.
3. Posts to the queue page's `?/createParty` action through hidden inputs or one JSON field. Version strings travel unchanged (RESEARCH Pitfall 8).

The image needs an entity id, so the create dialog should omit it, or upload after create through `uploadEntityImage` (`supabaseAdminWriter.ts:519`). That is a planner decision; flag it in the UI spec.

**Component conventions:** copy the folder shape of `lib/contestant/components/notEditableNote/` (`X.svelte`, `X.type.ts`, `X.svelte.test.ts`, `index.ts` exporting the default and the props type), the `@component` doc block form of `EntityFieldsForm.svelte:1-24`, `concatClass(restProps, …)`, and add a row to `lib/contestant/components/README.md`.

**Relation to `EntityFieldsForm` (208):** the admin contestant page's names form (`lib/admin/contestants/components/EntityFieldsForm.svelte`) is a plain-`<input>` POST form with `name="{column}.{locale}"` and its own test ids (`admin-contestant-field-*`), pinned by `EntityFieldsForm.svelte.test.ts` and `admin-contestants.spec.ts`. D-67 names the *contestant profile* as the source. The create dialog should therefore use `EntityProfileFields`, and `EntityFieldsForm` stays as it is in this phase. If the planner wants the dialog to post through `name=` inputs like `EntityFieldsForm`, it can reuse that page's parser `localizedInputs`/`mergeLocalizedField` (`[…]/+page.server.ts:351-360`; `lib/admin/contestants/localizedField.ts`).

#### `AdminTable.svelte` (generic, D-64)

**Analog:** `ContestantTable.svelte`. Keep the region, caption, sticky first column and row-header behaviour verbatim (lines 69-90):

```svelte
<!-- svelte-warning: accepted — a region that scrolls sideways must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...concatClass(restProps, 'overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary')}
  role="region"
  tabindex="0"
  aria-label={t('adminApp.contestants.columns.nominationsRegion')}
  data-testid="admin-contestants-scroll-region">
  <table class="table" data-testid="admin-contestants-table">
    <caption class="text-start font-bold">{caption}</caption>
```

Make `regionLabel` and the test ids props. `ContestantTable` passes exactly today's values (`admin-contestants-scroll-region`, `admin-contestants-table`, `admin-contestants-row`, `admin-contestants-nomination-header`, `admin-contestants-cell-*`).

The generic-component header follows `Tabs.svelte:30-40`:

```svelte
<script lang="ts" generics="TTab extends Tab = Tab">
  …
  let { id, tabs = [], activeTab = $bindable(), onChange, …restProps }: TabsProps<TTab> = $props();
```

Cells become `Snippet<[TRow]>` per column (RESEARCH § Pattern 6). `ContestantTable` builds its `AdminColumn<ContestantListRow>[]` from `contestantColumns(...)` (`columns.ts:234-258`) and renders the same `NominationCell` and `<th scope="row">` name link (`ContestantTable.svelte:95-121`). Its `.type.ts` follows `ContestantTable.type.ts` (`SvelteHTMLElements['div'] & {…}`, TSDoc per prop). Proof that it is unchanged: `ContestantTable.svelte.test.ts` (213 lines) unchanged and `--project admin-contestants` with a 0 delta.

#### `lib/admin/pendingTasks/queueQuery.ts`, `columns.ts`, `labels.ts`

**Analog:** `listQuery.ts`. Copy:

- the interface with a doc that names the keys (`:5-26`);
- `parse…` that drops unknown values to defaults (`:50-68`);
- `serialize…` that omits defaults and returns `?` alone (`:77-87`);
- the helpers `oneOf`, `pageOf`, `uuidOf` (`:89-105`; export or copy them);
- the `PAGE_SIZE = 50` constant with an agreement test (`:107-117`).

Queue keys: `kind` (one of the five), `election`, `q`, `page`.

`columns.ts`: a `Record<QueueKind, …>` map in the `CONTESTANT_COLUMNS` style (`columns.ts:213-218`). `labels.ts`: refusal and outcome keys as a `Readonly<Record<Union, TranslationKey>>` plus an `isKeyOf` guard (`labels.ts:11-28, 72-75`). Per-row outcomes: `changed`, `parent-required`, `forbidden`, `duplicate`, `ambiguous`, `not-found`, `failed`.

#### `routes/admin/(protected)/pending-tasks/+page.server.ts` and `+page.svelte`

- **Load:** copy `contestants/+page.server.ts:11-23`: the header that justifies the tracked `url.searchParams` read, `parent()` → `admitted`, and `{ query, page: null, error }`. Add `mayResolve: await writer.callerMayOnProject('nomination.confirm')`, or take `may_resolve` from the RPC answer.
- **Actions:** copy the contestant page's action skeleton (`[…]/+page.server.ts:78-97`). The first line is `const denied = await requireAdminAction(event); if (denied) return denied;`, then `formData()`, explicit parsers (`versionOf`, `uuidOf`, `booleanOf` at `:293-309`), and answer helpers (`refused`, `forbidden`, `badInput`, `internalError` at `:270-285`). A bulk action returns `{ type: 'done', results, batchId, noticeFailed }`. Call `notifyOutcome` only after the RPC returned a batch with decided rows.
- **Page:** copy `contestants/+page.svelte`:
  - the GET search/filter forms with hidden `keptParams` (`:87-92, 124-204`);
  - `navigate` via `goto(..., { reset: false })` (`:94-96`);
  - `role="alert"` for load failure and `aria-live="polite"` for the total (`:206-213`);
  - the empty / no-result split (`:214-220`);
  - the pager `nav` (`:221-240`).

  Hold selection in `$state(new Set<string>())` or a `SvelteSet`, and clear it when `data.query` changes.
- **Enhanced form result handling:** copy `submit` from the contestant page (`[…]/+page.svelte:74-120`). It covers the `changed` → `invalidateAll()` → announce order and the `refused` → `refusalKey`, 401/403, 400 branches, and announces into one `role="status" aria-live="polite"` line (`:147-149`).

#### Admin contestant page: Nominations panel

- **Load:** add `writer.getContestantNominations(type, id)` to the `Promise.all` at `[…]/+page.server.ts:62-65`, and `mayConfirm` via `callerMayOnProject('nomination.confirm')`.
- **Actions:** `setNominationConfirmed`, `saveNominationSymbol` and `confirmAllNominations` follow `setConfirmed` (`:99-108`). After `changed`, return `fail(409, { type: 'changed', current: <nominations re-read> })` as `entityWriteAnswer` does (`:235-254`).
- **Confirm dialog:** copy the hidden-form + `ButtonWithConfirmation` pattern (`[…]/+page.svelte:198-230`):

```svelte
          <!-- The form holds no button: the confirmation outside it submits it, so no button of the dialog can. -->
          <form method="POST" action="?/setConfirmed" use:enhance={submit} bind:this={confirmForm} class="hidden">
            <input type="hidden" name="expectedVersion" value={entity.version} />
            <input type="hidden" name="confirmed" value={entity.confirmed ? 'false' : 'true'} />
          </form>
          <ButtonWithConfirmation
            text={…} modalTitle={…} confirmLabel={…}
            onConfirm={() => confirmForm?.requestSubmit()}
            data-testid="admin-contestant-confirm">
            <p data-testid="admin-contestant-confirm-body">{t('…dialogs.confirm.body', { contestant: contestantName })}</p>
          </ButtonWithConfirmation>
```

- **Section form:** `<section aria-labelledby="{uid}-…" class="gap-md flex flex-col" data-testid="admin-contestant-…">` with an `h2` (`:157-158, 234-235`). Place it between Details and Accounts. Wrap the panel in `{#key}` over its versions, as `EntityFieldsForm` is wrapped (`:160-162`).
- **"Edit nominations"** is the act-as link (`:129-137`) with `route: 'ContestantAppNominations'` (`route.ts:148`).

#### Contestant pages

- **Nominations page notice:** `rowsOf` (`nominations/+page.svelte:249-280`) already places a `line: { text, testId }` under the parent row. Add the outcome or rejection line there. Render the reason as text, never `@html`. Dismiss calls `dismissNotice` and then `invalidate(CONTESTANT_ENTITY_DEPENDENCY)`.
- **Profile request action:** shown only when `currentNameState === 'locked-confirmed'` (`profile/+page.svelte:106, 113-118`; D-68), beside the `ContactSupport` sentence (`:437-443`). The request `Modal` reuses `EntityProfileFields` with `nameEditable` true and other fields omitted. Under act-as (`'locked-act-as'`), show the pending request and notices read-only.

#### Navigation and route

`route.ts:195-198` gives the doc-commented constant form:

```ts
  /** The contestant list: candidates and parties, … */
  AdminAppContestants: `${ADMIN_PROT}/contestants`,
```

Add `AdminAppPendingTasks: \`${ADMIN_PROT}/pending-tasks\``. Add a nav entry after `AdminNav.svelte:45`:

```svelte
      <NavItem href={getRoute.current('AdminAppContestants')} icon="list" text={t('adminApp.contestants.title')} />
```

Add a home `Button` after `routes/admin/(protected)/+page.svelte:20-24`. Do not add a count to the protected layout (RESEARCH § Pattern 1, navigation count).

### Layer 5: E2E and seed

- **Project:** copy `playwright.config.ts:767-778`: a LEAF prose comment, `testDir: './tests/specs/admin'`, a `testMatch` of its own file, `fullyParallel: false`, an empty `storageState`, and `dependencies: ['data-setup-base']`. Add the project to `PERM_CHAIN_ANCHOR` (`:279-296`) with a reason paragraph like `:275`, and to the project summary near `:1093`.
- **Spec:** copy the shape of `admin-contestants.spec.ts`:
  - fixture imports (`:1-30`);
  - `beforeAll`/`afterAll` that restore reserved rows (`:145-153`);
  - the second browser context for the contestant (`:370-381`; also the SC2 two-context conflict proof);
  - `declareLightAndDarkScans({ name, routeId, contentTestId, open, reach, proveReach }, test)` (`:403-418`).
- **Fixture:** keep the new fixture under ~150 lines. Reuse `signInToAdminApp`, `accessTokenOf`, `rpcAs` and the `rowsByExternalId` / `restoreReservedRows` pattern from `adminContestants.fixture.ts:195-277, 649-670` instead of copying them.
- **Seed:** use the reserved candidate form of `base.ts:1136-1143` (unconfirmed, the next free `sort_order`, a comment that says why it can never be public) and the reserved nomination form of `:1874-1930` (unconfirmed, distinct symbols). New: `custom_data: { requestedParentOrganization: 'E2E Review Party' }` in two constituencies of one election, with no `parent_nomination`. Update the header list at lines 22-23.

## Shared Patterns

### Authority (D-51, D-70)
**Source:** `507-admin-contestant-rpcs.sql:248-251` (in-body `user_can` with `COALESCE(…, false)`); `supabaseAdminWriter.ts:215-222` (`callerMayOnProject`, fails closed).
**Apply to:** every write RPC, gated on `nomination.confirm`, and every read, gated on `project.edit_entities` / `project.edit_nominations` and returning NULL. The page loads hide actions with `callerMayOnProject('nomination.confirm')`. The RPC still refuses.

### Form-action gate
**Source:** `[…]/+page.server.ts:79-82`. `requireAdminAction(event)` is the first statement, before `formData()`. Already a 208 shared pattern; it applies to every new action, queue and panel.

### Version guard (D-60)
**Source:** `507:255-258`, `:268-298` (SQL); `EntityFieldsForm.svelte:77` (`<input type="hidden" name="expectedVersion" value={entity.version} />`); `[…]/+page.server.ts:293-297` (`versionOf` keeps the string untouched).
**Apply to:** every panel and queue write. The versions are the exact PostgREST strings.

### Audit (D-17/D-44)
**Source:** `507:28-53` (`private.audit_record`, actor = `auth.uid()`, names only).
**Apply to:** every admin action, one row per affected entity or nomination, with `fields` = column names or nomination ids. A reason or a name is never audited.

### Refusal → page answer
**Source:** `[…]/+page.server.ts:235-285` (`entityWriteAnswer`, `refused`, `forbidden`, `badInput`, `internalError`); `labels.ts:63-67` (`refusalKey`).
**Apply to:** both admin pages. The queue adds per-row result keys in `pendingTasks/labels.ts`.

### Mail after commit
**Source:** `operations.ts:204-220`. The write commits first, then the per-recipient send. A failure sets `noticeFailed` and the write stands.
**Apply to:** `notify`, and the form actions that call it.

### Svelte context reads
**Source:** `ContestantTable.svelte:38-40` (`const ctx = getAppContext(); const { t, getRoute } = ctx;`, then `ctx.locale` at the read site). The profile page reads `contestantCtx.X` (`profile/+page.svelte:60-64`).
**Apply to:** every new component. `EntityProfileFields` takes data as props and reads only `t`.

### Generated and gate files touched by most plans
`yarn db:types`, `yarn workspace @openvaa/frontend generate:translation-key-type`, `assert-project-scoped-queries.mjs`, `RPC-NULLABILITY.md`, `07-rpc-security` census, `60-function-hardening` (`search_path = ''`).

## No Analog Found

| File | Role | Data Flow | Reason / What to use |
|---|---|---|---|
| Per-row `BEGIN … EXCEPTION` loop inside `admin_nomination_actions` | SQL control flow | batch with per-row sub-transactions | No function in the tree catches per row. Use the RESEARCH "Code Examples" loop. `set_entity_nominations` supplies the SET CONSTRAINTS lines and the zero-row → OV007/42501 disambiguation, but it aborts the whole call. |
| `private.requested_name_key` (NFKC + trim + collapse + lower) | utility (SQL, IMMUTABLE) | transform | There is no name-normalisation function. Use the RESEARCH Pattern 1 body, and verify that `normalize` is immutable first (A1). |
| `BulkActionBar` / `BulkResultReport` (selection count, per-row outcome list) | component | render | There is no bulk UI. Compose it from `ButtonWithConfirmation` (`lib/components/buttonWithConfirmation`) or `Modal` (`lib/components/modal/Modal.svelte`), with a polite live region as on the list page (`contestants/+page.svelte:211`). Move focus to the report heading. |

## Metadata

**Analog search scope:** `apps/supabase/supabase/{schema,migrations,tests/database,functions/contestant-admin,functions/_shared}`, `apps/frontend/src/{lib/admin,lib/contestant,lib/components,lib/api/adapters/supabase,lib/routes,routes/admin,routes/contestant}`, `packages/app-shared/src/data/schemas`, `packages/dev-seed/src/templates/e2e/base.ts`, `tests/{playwright.config.ts,tests/specs/admin,tests/fixtures/admin,tests/utils}`, `scripts/assert-project-scoped-queries.mjs`
**Files scanned:** ~45 read or grepped
**Pattern extraction date:** 2026-12-04
