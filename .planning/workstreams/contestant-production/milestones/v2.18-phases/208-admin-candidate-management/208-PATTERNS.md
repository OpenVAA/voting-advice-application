# Phase 208: Admin Candidate Management - Pattern Map

**Mapped:** 2026-12-02
**Scope:** D-01..D-18 only (D-30..D-36 belong to Phase 208.1; seams listed in RESEARCH § "Seams Phase 208 Must Leave for 208.1")
**Files analyzed:** 41 new/modified files (grouped below into 34 rows)
**Analogs found:** 32 / 34 rows (2 have no in-tree analog)

All paths are relative to the repo root `/home/user/voting-advice-application`. Line numbers are as read on 2026-12-02 (HEAD of `feat/v2.18-contestant-production`); re-grep at execution if a sibling wave-C plan has landed first.

## File Classification

### Database (`apps/supabase/supabase/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `schema/110-admin-audit-log.sql` (new) | model (table + RLS) | CRUD (append-only) | `schema/108-admin-jobs.sql` + its policies in `schema/302-rls.sql:1517-1549` | exact |
| `schema/507-admin-contestant-rpcs.sql` (new): `admin_contestant_page`, `admin_contestant_account`, `admin_identifier_reveal`, `admin_link_request`, `admin_audit_record` (service-role-only definers) | service (SQL RPC) | request-response, read of `auth.users`/`private.*` | `schema/506-invitation-rpcs.sql:1115-1155` (`recovery_link_request`) + grant block `:1605-1632` | exact |
| same file: `private.mask_identity_value(text, jsonb)` IMMUTABLE, `private.is_placeholder_email(text)` | utility (SQL) | transform | `schema/506-invitation-rpcs.sql:687-707` (`private.email_hash`, `email_link_slot_key`: `LANGUAGE sql IMMUTABLE`) | role-match |
| same file: `admin_update_entity` (SECURITY INVOKER, OV007) | service (SQL RPC) | CRUD write, version-guarded | `schema/503-entity-rpcs.sql:586-659` (`upsert_answers` invoker shape) + `:1188-1199` (OV003 guard) | exact |
| same file: `admin_detach_entity_editor` (DEFINER + in-body `user_can`) | service (SQL RPC) | CRUD delete | `schema/503-entity-rpcs.sql:108-152` (`get_entity_basic_data`: definer + `user_can` gate, `authenticated` only) | role-match |
| same file: `admin_replace_invitation` (INVOKER) | service (SQL RPC) | CRUD delete+insert | `schema/506-invitation-rpcs.sql:97-` (`create_invitations`, invoker, called from inside) | role-match |
| `schema/503-entity-rpcs.sql` (modify): `upsert_answers` gains required `p_expected_version`, returns `{answers, updated_at}`; `get_entity_user_data` returns `updated_at`; new `update_entity_properties` RPC | service (SQL RPC) | CRUD write, version-guarded | same file `:597-659` + `:1188-1199`; drop/recreate shape from `migrations/00012_…sql:1-12` | exact |
| `migrations/00013_admin_contestant_management.sql` (+ `00014_…` if the contestant guard is split) | migration | batch DDL | `migrations/00012_candidate_mail_locale_and_brand.sql` (header WHAT IT ADDS/CHANGES/LEAVES, `DROP FUNCTION` then `CREATE`) | exact |
| `migrations.manifest.json` (modify) | config | — | its own last entry (`00012`, sha256) | exact |
| `tests/database/64..68-*.test.sql` (new; renumber to highest+1 at execution) | test (pgTAP) | — | `tests/database/63-candidate-mail-locale.test.sql:1-30` (header, plan, fixtures); OV-code asserts from `61-nomination-write-integrity.test.sql:300-310` | exact |
| `tests/database/07-rpc-security.test.sql` (modify: census lines 442, 469 and plan count) | test (pgTAP) | — | itself, `:446-471` | exact |
| `config.toml` (no change recommended for `contestant-admin`) | config | — | `config.toml:433-445` (only `verify_jwt=false` functions get an entry; `send-email` has none) | exact |

### Edge Functions (`apps/supabase/supabase/functions/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `contestant-admin/index.ts` (new) | controller (Deno handler) | request-response, admin-gated | `send-email/index.ts:30-121, 268-287` | exact |
| `contestant-admin/contract.ts` (+ `.test.ts`) | utility (parsers, closed answer set) | transform | `account-access/contract.ts:1-60` | exact |
| `contestant-admin/operations/*.ts` (list, account, reveal, changeAddress, link) as DI modules + tests | service | request-response | `account-access/linkIssue.ts:45-75` (`LinkIssueDeps`), `:170-200` (mint → build → mail → release on failure) | exact |
| `contestant-admin/identityMask.ts` (+ test): parse `IDENTITY_MATCH_MASK` / provider default | utility | transform (never throws) | `account-access/mailTemplates.ts:296-319` (`parseMailSettings`: never throws, falls back to empty) | role-match |
| `_shared/callerAuthority.ts` (moved from `send-email/`), `_shared/signInLink.ts`, `_shared/mailTemplates.ts` (moved from `account-access/`, + notice templates x7) | utility | — | the files themselves; the move is instructed by `send-email/callerAuthority.ts:10` | exact |
| `_shared/placeholderEmail.test.ts` (modify: "two copies" becomes three incl. SQL `private.is_placeholder_email`) | test | — | `_shared/placeholderEmail.ts:1-37` | exact |
| `identity-callback/claimConfig.ts` (modify: optional `identityMatchMask`) and frontend twin `apps/frontend/src/lib/api/utils/auth/providers/types.ts` | config | — | `claimConfig.ts:17-52` (`ProviderClaimConfig`, `PROVIDER_CONFIGS`), held equal by `claimConfigAgreement.test.ts` | exact |
| `infra/modules/supabase/function-secrets.tf` (modify: optional `identity_provider.identity_match_mask` → `IDENTITY_MATCH_MASK`) | config | — | same file `:12, 32-37` | exact |
| `scripts/assert-project-scoped-queries.mjs` (modify `:298-302`), `.claude/cloud-environment/setup.sh:75` warm loop | config | — | the existing entries | exact |

### Frontend (`apps/frontend/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/routes/admin/(protected)/contestants/+page.server.ts` (new; load only) | route (server load) | request-response, URL-driven | `src/routes/admin/(protected)/+layout.server.ts:32-65` (writer over `locals`, log + fail shape) | role-match |
| `src/routes/admin/(protected)/contestants/+page.svelte` (new) | component (page) | URL state → `goto` | `src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte:18-113` (Tabs + panel + URL-driven change) | role-match |
| `src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts` (new; load + actions) | route (form actions) | request-response | `src/routes/admin/(protected)/question-info/+page.server.ts:13-83` | exact |
| same dir `+page.svelte` (new) | component (page with forms + dialogs) | form → action result | `src/routes/admin/(protected)/question-info/+page.svelte:7-141` (`use:enhance`), `ButtonWithConfirmation` | role-match |
| `src/routes/admin/(protected)/+page.svelte` (modify: Contestants entry) | component | — | itself `:15-40` | exact |
| `src/lib/routes/route.ts` (modify `:188-198`) | config (route constants) | — | `AdminAppJob: \`${ADMIN_PROT}/jobs/[jobId]\`` | exact |
| `src/lib/admin/contestants/listQuery.ts` (+ test) | utility | transform (URL ⇄ query) | `src/lib/admin/utils/loginError.ts` (pure, address-bar input is "any text at all", `Record<Union, …>` map) | role-match |
| `src/lib/admin/contestants/columns.ts` (+ test) | utility (per-type column map) | transform | no table/column map exists; nearest shape `LOCALIZED_NAME_TYPES` / `ENTITY_PROPERTY_COLUMNS` in `supabaseDataWriter.ts:165-172` | partial |
| `src/lib/admin/contestants/components/ContestantTable.svelte`, `NominationCell.svelte` | component | render | **none** (no table component in `src/lib/components/`) | no analog |
| `src/lib/admin/contestants/components/{AccountSummary,CopyLinkDialog,DetachDialog,ConfirmToggle}.svelte` | component | render + confirm | `src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.svelte`, `src/lib/components/modal/confirmation/ConfirmationModal.svelte` | role-match |
| `src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (modify: `listContestants`, `getContestantAccount`, `revealIdentifier`, `changeAddress`, `sendSignInLink`, `copySignInLink`, `updateEntity`, `detachEditor`, `replaceInvitation`) + its test | service (adapter) | request-response | same file `:64-71` (`callerMayOnProject` RPC), `:121-166` (`sendEmail` → `functions.invoke` with `project_id`, schema-validated result union) | exact |
| `src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` (modify: `REFUSAL_CODES.entityChanged: 'OV007'`, version arg on `_setAnswers` / `_updateEntityProperties`, `isEntityChangedRefusal`) | service (adapter) | CRUD write | same file `:174-190`, `:795-818` (`_setEntityNominations` passes versions + maps refusals), `:1048-1055` | exact |
| `src/lib/contexts/contestant/entityUserDataState.svelte.ts` (modify: hold and chain `updatedAt`; `changed` result) + test | store | event-driven (serialized writes) | same file `:228-232` (`#enqueue`), `:416-441` (`saveAnswers`), `:452-537` (`#save`, `nameRefused` arm) | exact |
| `src/lib/contestant/utils/answerAutosave.svelte.ts` (modify: `'changed'` state) + test | hook | event-driven | same file `:9, 63-87` | exact |
| `messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json` (new x7) + `project.inlang/settings.json` (`pathPattern`, lines 11-19) | config (i18n) | — | `messages/en/adminApp.jobs.json` | exact |
| `packages/supabase-types/` (regenerated by `yarn db:types`) | generated | — | — | n/a |

### Tests and seed

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `tests/tests/specs/admin/admin-contestants.spec.ts` (new) | test (E2E) | — | `tests/tests/specs/admin/admin-account-flows.spec.ts:1-90, 325-366` | exact |
| `tests/tests/fixtures/admin/adminContestants*.fixture.ts` (new) | test fixture | — | `tests/tests/fixtures/admin/admin-account-flows.ts`, `adminLoginPage.fixture.ts` | exact |
| `tests/playwright.config.ts` (modify: project `admin-contestants` + `PERM_CHAIN_ANCHOR` entry + rationale paragraph) | config | — | same file `:751-762` (`admin-account-flows` project), `:273, 277-294` (anchor + paragraph) | exact |
| `packages/dev-seed/src/templates/e2e/base.ts` (modify: reserved unconfirmed rows + header line 23) | config (seed) | batch | same file `:1119-1127` (`test-e2e-base-ca-admin-flows`) | exact |
| Edge unit tests `functions/contestant-admin/*.test.ts` | test (vitest) | — | `functions/send-email/callerAuthority.test.ts:1-50` | exact |

## Pattern Assignments

### `schema/110-admin-audit-log.sql` (model, append-only)

**Analog:** `apps/supabase/supabase/schema/108-admin-jobs.sql:1-34` and `schema/302-rls.sql:1517-1549`

Table header and per-column comment style (108-admin-jobs.sql:1-7):
```sql
-- Admin jobs: job result persistence for admin features
--
-- Records are immutable -- no UPDATE policy. ...
CREATE TABLE public.admin_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
```
RLS read policy (302-rls.sql:1519-1531) — copy with `project.edit_entities`, and add **no** INSERT/UPDATE/DELETE policy (writes only through the definer helper):
```sql
ALTER TABLE public.admin_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_select_admin_jobs" ON public.admin_jobs FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_questions')
    )
  );
```
Deviations required by D-17 / RESEARCH Pattern 4: `entity_id` has no FK (history outlives a detach), `fields text[]` holds column names only, `actor_id` FK `ON DELETE SET NULL` needs its own index (lint-schema unindexed-FK advisor), `action` CHECK reserves `answers.write` / `nominations.write` for 208.1. Policies may live in `302-rls.sql` (as `admin_jobs` does) or in the new file; pick one and keep `check:schema-equivalence` green.

---

### `schema/507-admin-contestant-rpcs.sql` — service-role-only definers (page, account, reveal, link, audit insert)

**Analog:** `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1115-1155` (`recovery_link_request`)

Header-comment contract + signature (506:1115-1133): a block comment stating returns, every outcome, what it writes, and "SECURITY DEFINER because …":
```sql
CREATE OR REPLACE FUNCTION public.recovery_link_request (p_project_id uuid, p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_mail text;
BEGIN
  IF p_project_id IS NULL OR v_email IS NULL THEN
    RETURN NULL;
  END IF;
  IF private.email_holds_grant_in_project(p_project_id, v_email) THEN
    v_mail := 'recovery';
  ELSIF private.email_holds_allowed_invitation(p_project_id, v_email) THEN
    v_mail := 'sign-in';
  ELSE
    RETURN NULL;
  END IF;
  IF NOT private.email_link_slots_take(p_project_id, v_email) THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;
```
`admin_link_request` copies this body almost verbatim, keyed on `(entity, user)` instead of an address, plus the audit row (`link.send` / `link.copy`). It must take the **same** `private.email_link_slots_take` (D-11 shared throttle).

Grant block (506:1605-1632) — one REVOKE naming `PUBLIC, anon, authenticated`, one GRANT `TO service_role`, with the comment explaining why each is unsafe for API roles:
```sql
REVOKE
EXECUTE ON FUNCTION public.invitation_code_status (uuid, text),
...
public.email_invitation_hold (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated;
GRANT
EXECUTE ON FUNCTION ... TO service_role;
```
Then add each new definer name to the service-role census string in `tests/database/07-rpc-security.test.sql:469` (alphabetical, comma-separated) and update its description count.

Placeholder-address rule (Pitfall 1): every read nulls an address where `private.is_placeholder_email(u.email)`; mirror `_shared/placeholderEmail.ts:32-37` exactly (trim, lower, last `@`, domain `bank-auth.placeholder`).

---

### `private.mask_identity_value(text, jsonb)` (utility, transform, never throws)

**Analog:** `schema/506-invitation-rpcs.sql:687-707` (`private.email_hash`, `private.email_link_slot_key`: pure `LANGUAGE sql IMMUTABLE` helpers in `private`, `search_path = ''`)

Rules to apply (RESEARCH Pattern 5): `left`/`right`/`length`/`coalesce`/`greatest`/`least` only; no `substr` with a computed count; no plpgsql `EXCEPTION`; malformed spec → default `{keepStart: 7, keepEnd: 1, mask: '***'}`; NULL/blank → `''`; too short → mask alone.

---

### `admin_update_entity` (INVOKER, OV007) and the contestant-side guard in `503-entity-rpcs.sql`

**Analog:** `apps/supabase/supabase/schema/503-entity-rpcs.sql:586-659` (`upsert_answers`) and `:1188-1199` (NOM-09 guard)

Invoker shape, project read as caller, lock check, typed CASE per table (503:597-652):
```sql
CREATE OR REPLACE FUNCTION public.upsert_answers (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_answers jsonb,
  p_overwrite boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
...
  v_project_id := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;
...
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entity not found or access denied: %', p_entity_id;
  END IF;
```
Version comparison idiom (503:1189-1199) — compare as `timestamptz`, refuse with a function-prefixed message:
```sql
      OR (r.value ->> 'updated_at')::timestamptz IS DISTINCT FROM x.value::timestamptz
  ) THEN
    RAISE EXCEPTION 'set_entity_nominations: the nominations have changed since they were read'
      USING ERRCODE = 'OV003';
```
For one row the guard is `UPDATE … WHERE id = p_entity_id AND updated_at = p_expected_version RETURNING updated_at`, then on `NOT FOUND` distinguish visible-row (OV007) from hidden/missing (42501) — RESEARCH Pattern 3.

Signature change (Pitfall 4): `DROP FUNCTION public.upsert_answers (public.entity_type, uuid, jsonb, boolean);` then `CREATE` with the new required parameter, exactly as `migrations/00012_…sql:11-12` does for `resolve_email_variables`; re-apply its `GRANT … TO authenticated` (503:658-659). Never leave two overloads.

---

### `admin_detach_entity_editor` (DEFINER + in-body gate, authenticated-callable)

**Analog:** `apps/supabase/supabase/schema/503-entity-rpcs.sql:108-134` (`get_entity_basic_data`)

```sql
CREATE OR REPLACE FUNCTION public.get_entity_basic_data (
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
...
  IF p_entity_id IS NULL OR NOT public.user_can('entity', p_entity_id, 'nomination.read', p_entity_type) THEN
    RETURN NULL;
  END IF;
```
For detach: gate on `user_can('project', <entity's project>, 'project.edit_entities')`, refuse with `42501` (a write must raise, not return null), delete only `grants WHERE scope='entity' AND target_type=p_entity_type AND target_id=p_entity_id AND user_id=p_user_id AND role='editor'`, audit `editor.detach`. Add to the **authenticated** definer census at `07-rpc-security.test.sql:442`.

---

### Migration `00013_admin_contestant_management.sql`

**Analog:** `apps/supabase/supabase/migrations/00012_candidate_mail_locale_and_brand.sql:1-12`

```sql
--------------------------------------------------------------------------------
-- A candidate's mail in the candidate's language, and the settings the account-access mails read
--
-- WHAT IT ADDS. ...
--
-- WHAT IT CHANGES. ... the function is dropped and recreated with the same four-argument signature, and its REVOKE and GRANT are applied again.
--
-- WHAT IT LEAVES. Every table, policy and other function; auth.users is read, never written.
--------------------------------------------------------------------------------
DROP FUNCTION public.resolve_email_variables (uuid, uuid[], text, text);
```
Then append `{ "file": "00013_….sql", "sha256": "…" }` to `migrations.manifest.json` after the `00012` entry; run `yarn check:schema-equivalence`, `yarn db:types`, `yarn db:lint:sql`.

---

### pgTAP `64..68-*.test.sql`

**Analog:** `apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql:1-30`

```sql
-- 63-candidate-mail-locale.test.sql: <one-line subject>
--
-- <what is asserted, per section; every description begins with `CANDIDATE-MAIL: `>
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, reset_role)
-- - 502-email-helpers.sql (...)
BEGIN;
SET
  search_path = public,
  extensions;
-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;
SELECT
  plan (30);
SELECT
  create_test_data ();
SELECT
  test_seed_fixture_grants ();
```
SQLSTATE assertions follow `61-nomination-write-integrity.test.sql:300-310` (`throws_ok (…, 'OV003', …, 'WINDOW: …')`) — use `'OV007'`.

---

### `functions/contestant-admin/index.ts` (controller, admin-gated)

**Analog:** `apps/supabase/supabase/functions/send-email/index.ts`

Imports (1-10), with `callerAuthority` now from `_shared`:
```ts
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import nodemailer from 'npm:nodemailer@10.6.1';
import { publishableKey, secretKey } from '../_shared/apiKeys.ts';
import { BASE_CORS_HEADERS, jsonAnswer } from '../_shared/cors.ts';
import { isDeploymentProject } from '../_shared/deploymentProject.ts';
import { requireEnv } from '../_shared/envConfig.ts';
import { configuredSender, smtpTransportConfig } from '../_shared/mailTransport.ts';
import { callerMayOnProject } from './callerAuthority.ts';
```
Gate order (send-email/index.ts:32-39, 78-120): OPTIONS → 405 → parse body (400) → Authorization header (401) → `callerClient.auth.getUser()` (401) → `callerMayOnProject(callerClient, project_id, 'project.edit_entities')` (403) → `isDeploymentProject(project_id, requireEnv('PUBLIC_PROJECT_ID', …))` (400) → service-role client:
```ts
    const callerClient = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), {
      global: { headers: { Authorization: authHeader } }
    });
    const {
      data: { user: callerUser },
      error: userError
    } = await callerClient.auth.getUser();
    if (userError || !callerUser) {
      return jsonAnswer({ error: 'Invalid or expired authentication token' }, 401);
    }
    const mayBulkSend = await callerMayOnProject(callerClient, project_id, 'project.edit_entities');
    if (!mayBulkSend) {
      return jsonAnswer({ error: 'Forbidden: caller may not send bulk email for this project' }, 403);
    }
    const supabaseAdmin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey());
```
RPC argument naming (130-136): argument keys are exactly the SQL `p_*` names. Error arm (268-272): log the error, answer a fixed literal — never interpolate:
```ts
  } catch (err) {
    console.error('send-email error:', err);
    return jsonAnswer({ error: 'Internal server error' }, 500);
  }
```
Tighten for this function: log via `describeFailure` (see below) rather than the raw `err`, since addresses can appear in auth errors. The actor id passed to SQL is `callerUser.id`, never a body field. `IDENTITY_MATCH_MASK` is read with plain `Deno.env.get` (optional), not `requireEnv`.

Address change (existing proven call, `account-access/index.ts` restore path ~`:478-483`):
```ts
const { error } = await admin.auth.admin.updateUserById(userId, { email: newEmail, email_confirm: true });
```

---

### `contestant-admin/contract.ts` and `operations/*.ts` (pure, DI, vitest-importable)

**Analog:** `functions/account-access/contract.ts:1-60` and `functions/account-access/linkIssue.ts:45-75, 170-200`

Contract module header rule (contract.ts:1-4): "Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest." Request types as discriminated unions on `operation`, guards from `../_shared/guards.ts` (`isUuid`, `isPlainObject`).

Dependency-injection interface (linkIssue.ts:45-72) — model `ContestantAdminDeps` on it:
```ts
export interface LinkIssueDeps {
  siteUrl: string;
  mailSettings(projectId: string): Promise<MailSettings>;
  recoveryEligibility(request: { projectId: string; email: string }): Promise<RecoveryEligibility | null>;
  createPasswordlessUser(address: string): Promise<void>;
  mintToken(address: string): Promise<string>;
  mintRecoveryToken(address: string): Promise<string>;
  sendMail(mail: OutgoingMail): Promise<void>;
  release(slot: { projectId: string; address: string; code: string | null }): Promise<void>;
  /** Write one log line. It never receives an address, a code, a token hash, a link, a locale or a request. */
  log(message: string, detail?: LogDetail): void;
}
```
Mint → link → mail → release-on-failure (linkIssue.ts:174-200):
```ts
    if (mail === 'recovery') {
      tokenHash = await deps.mintRecoveryToken(address);
    } else {
      await deps.createPasswordlessUser(address);
      tokenHash = await deps.mintToken(address);
    }
    const link = buildSignInLink({ siteUrl: deps.siteUrl, locale, tokenHash,
      type: mail === 'recovery' ? 'recovery' : 'magiclink', app: request.app });
    ...
  } catch (error) {
    say(deps, 'a link could not be issued or mailed; its slot is given back', describeFailure(error));
    try { await deps.release({ projectId: request.projectId, address, code }); } catch (releaseError) { ... }
```
For `copy`: the same up to `link`, then return it once in the response (no mail, no log of the link). Use `app: 'contestant'` (`signInLink.ts:17` `APP_NEXT`). Deps wiring in `index.ts` copies `account-access/index.ts:336-374` (`admin.rpc('recovery_link_request', { p_project_id, p_email })`, `generateLink({ type: 'recovery' | 'magiclink' | 'invite' })`, `invitation_link_release`).

Log sanitizer to reuse (linkIssue.ts `describeFailure`): only `name`/`code` matching `SAFE_LOG_TOKEN` are logged.

---

### `contestant-admin/identityMask.ts` (spec parse; never throws)

**Analog:** `functions/account-access/mailTemplates.ts:296-319` (`parseMailSettings`)
```ts
export function parseMailSettings(raw: unknown): MailSettings {
  if (!isPlainObject(raw)) return EMPTY_MAIL_SETTINGS;
  const defaultLocale = typeof raw.defaultLocale === 'string' ? raw.defaultLocale : null;
```
Same discipline: `unknown` in, typed default out, every field type-checked and clamped. Provider default comes from an optional `identityMatchMask` on `ProviderClaimConfig` (`identity-callback/claimConfig.ts:17-24, 41-52`); keep the frontend twin `AuthConfig` (`apps/frontend/src/lib/api/utils/auth/providers/types.ts:44`) and `claimConfigAgreement.test.ts` in step. Notice-mail locale via `resolveMailLocale(preferred, projectDefault)` (`mailTemplates.ts:282-286`); new notice templates follow `ADDRESS_CONFIRMATION_MAIL_TEMPLATES` (`:223`) in all 7 `SIGN_IN_MAIL_LOCALES` (`:14`), with **no link** in them.

---

### Edge unit tests (`contestant-admin/*.test.ts`)

**Analog:** `functions/send-email/callerAuthority.test.ts:1-50`
```ts
import { describe, expect, it } from 'vitest';
import { callerMayOnEntity, callerMayOnProject } from './callerAuthority.ts';
import type { EntityType, RpcClient } from './callerAuthority.ts';
function fakeClient(answer: { data: unknown; error: unknown }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const client: RpcClient = {
    rpc: (fn, args) => { calls.push({ fn, args }); return Promise.resolve(answer); }
  };
  return { client, calls };
}
```
When `callerAuthority.ts` moves to `_shared/`, move its test with it and update `send-email/index.ts:8` import.

---

### `routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts` (form actions)

**Analog:** `apps/frontend/src/routes/admin/(protected)/question-info/+page.server.ts`

Imports (1-8) — `#lib/...` subpath imports with `.ts` extensions:
```ts
import { log } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import type { Actions } from '@sveltejs/kit';
```
Gate-first + fixed-literal error arm (13-18, 77-81):
```ts
export const actions: Actions = {
  default: async ({ fetch, request, locals }) => {
    try {
      const denied = await requireAdminAction({ fetch, locals });
      if (denied) return denied;
      const formData = await request.formData();
      ...
      if (!electionId) {
        return fail(400, { type: 'error', error: 'Missing electionId' });
      }
      ...
    } catch (err) {
      log.error(`[Admin App question info] ${err instanceof Error ? err.message : String(err)}`);
      return fail(500, { type: 'error', error: 'Internal server error' });
    }
  }
};
```
Use named actions (`saveFields`, `setConfirmed`, `uploadImage`, `detach`, `replaceInvitation`, `changeAddress`, `sendLink`, `copyLink`, `reveal`), each opening with the same two gate lines. OV007 returns `fail(409, { type: 'changed', current })`. The writer is `createAdminWriter({ fetch, locals })` (`src/lib/api/adminWriter.ts:14-16`). Refusal statuses are those of `requireAdminAction.ts:41-49` (401 / 403) — the E2E SC3 asserts them.

The `load` here reads `params.entityType` / `params.entityId` like `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts:33-45`, but reads the entity through the admin's own RLS (not `get_entity_user_data`, which is filtered on editor grants).

---

### `routes/admin/(protected)/contestants/+page.server.ts` (URL-driven list load)

**Analog:** `apps/frontend/src/routes/admin/(protected)/+layout.server.ts:32-65`
```ts
export async function load({ fetch, locals }) {
  const lang = getLocale();
  const dataWriter = createDataWriter({ fetch, locals });
  ...
  const user = await dataWriter.getBasicUserData().catch((e) => {
    log.error(`Error fetching basic user data: ${e?.message ?? 'No error message'}`, { err: e });
    return undefined;
  });
```
Differences: take `url` (admin pages are not under `(located)`, so tracking `url.searchParams` is intended and makes the load rerun on q/tab/page/filter changes); parse with `parseContestantListQuery(url.searchParams)`; call `createAdminWriter({ fetch, locals }).listContestants(query)`; return `{ query, page }` only. No actions on this route. Admission is inherited from the protected layout — add nothing there.

---

### `routes/admin/(protected)/contestants/+page.svelte` (Tabs + search + table + pager)

**Analog:** `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte:18-112`

```svelte
<script lang="ts">
  import { tabPanelAttributes, Tabs } from '#lib/components/tabs/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  const tabsId = $props.id();
  ...
  const panel = $derived(entityTabs.length > 1 ? tabPanelAttributes(tabsId, entityTabs, activeEntityType) : {});
  function handleEntityTabChange(tab: EntityTab): void {
    ...
    goto(buildListRoute(activeElectionId, plural, page), { reset: false });
  }
</script>
<Tabs id={tabsId} tabs={entityTabs} activeTab={activeEntityType} onChange={handleEntityTabChange} data-testid="voter-results-entity-tabs" />
<div {...panel}> ... </div>
```
Tabs API: `Tabs.type.ts:3` (`TabsProps`), `:26` (`Tab`), `tabPanel.ts:10` (`tabPanelAttributes(id, tabs, activeKey)`). Use the same `goto` options the results layout uses for a tab change (keep focus on the tab). Context: `const { t, getRoute } = getAppContext();` (safe to destructure, `(protected)/+page.svelte:10-12`); never destructure `appSettings`/`locale`. Search is a GET `<form>` so `q` lives in the URL without JS.

---

### Contestant page `+page.svelte` (forms + dialogs)

**Analog:** `apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte:7-17, 98-141`
```svelte
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { enhance } from '$app/forms';
  import type { ActionResult, SubmitFunction } from '$app/forms';
  ...
    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
      if (result.type === 'failure') { status = 'error'; } else if (result.type === 'success') { status = 'success'; }
    };
  ...
<MainContent title={t('adminApp.questionInfo.title')}>
    <form method="POST" class="gap-lg grid w-full max-w-xl" use:enhance={handleSubmit}>
```
Confirmations (detach D-12, confirmed toggle D-14, copy-link warning D-11) use `ButtonWithConfirmation` (`src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.svelte`, props `modalTitle`, `onConfirm`, `confirmLabel`, `confirmationType='dialog'`) or `ConfirmationModal` (`src/lib/components/modal/confirmation/`), never an ad-hoc `<div>` modal (FIX-08 `openDialogs` registry). Every string goes through `t('adminApp.contestants.…')` — do not copy the hard-coded "Jobs Monitoring" of `(protected)/+page.svelte:20`. Reserve layout space for 208.1's "Open in Contestant App" but add no button.

---

### `(protected)/+page.svelte` and `lib/routes/route.ts`

**Analog:** themselves.
```svelte
    <Button
      href={getRoute.current('AdminAppQuestionInfo')}
      text={t('adminApp.questionInfo.title')}
      icon="create"
      iconPos="left" />
```
```ts
  AdminAppJob: `${ADMIN_PROT}/jobs/[jobId]`,
  AdminAppJobs: `${ADMIN_PROT}/jobs`,
```
Add `AdminAppContestants: \`${ADMIN_PROT}/contestants\`` and `AdminAppContestant: \`${ADMIN_PROT}/contestants/[entityType=servedEntityType]/[entityId=uuid]\`` (match the folder names exactly; `routeConsistency` tests compare constants to the tree). Matchers already exist in `src/params.ts` (`servedEntityType`, `uuid`).

---

### `lib/admin/contestants/listQuery.ts` (pure URL parser)

**Analog:** `apps/frontend/src/lib/admin/utils/loginError.ts` — input from the address bar is "any text at all"; closed unions mapped through `Record<Union, …>`; exported symbols carry TSDoc. Whitelist `tab` to `candidate|organization`, clamp `page ≥ 1`, page size fixed at 50 server-side (not from the URL), filters to their enums/uuids. Co-located `listQuery.test.ts`.

### `lib/admin/contestants/columns.ts` (per-type column map)

**Partial analog:** `supabaseDataWriter.ts:165-172` — a `ReadonlySet<ServedEntityType>` / per-type record keyed by entity type. Shape the map as `Record<EntityType, ReadonlyArray<ColumnDef>>` with `faction`/`alliance` slots typed but not served (D-01). "Parent" column: candidate → party, organization → alliance.

---

### `supabaseAdminWriter.ts` (new methods)

**Analog:** same file `:64-71`, `:121-166`
```ts
  async callerMayOnProject(permission: Enums<'grant_permission'>): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('user_can', {
      p_scope: 'project',
      p_target_id: this.projectId,
      p_permission: permission
    });
    return !error && data === true;
  }
```
```ts
    const { data, error } = await this.supabase.functions.invoke('send-email', {
      body: { templates, recipient_user_ids: recipientUserIds, project_id: this.projectId, from, dry_run: dryRun }
    });
    if (error) throw new Error(`send-email: ${error.message}`);
    const outcome = parseWithPartialPreserve<SendEmailResult>(SendEmailResultSchema, data, SEND_EMAIL_SOURCE, SEND_EMAIL_PARSE_FAILURE_MESSAGE);
    if (outcome.status !== 'ok') { ... return { type: 'failure' as const }; }
```
Every Edge invocation carries `project_id: this.projectId` (`assert:project-scoped-queries`); every result is schema-validated and returned as a `type`-discriminated union (`SendEmailOutcome`, `:31-33`). Invoker RPCs (`admin_update_entity`, `admin_detach_entity_editor`, `admin_replace_invitation`) use `this.supabase.rpc(...)` with `p_*` names and map `error.code === 'OV007'` to `{ type: 'changed' }`.

---

### `supabaseDataWriter.ts` + `entityUserDataState.svelte.ts` + `answerAutosave.svelte.ts` (contestant-side D-15)

**Analog:** the nominations path in the same files.

Refusal table (supabaseDataWriter.ts:174-190) — add one documented line:
```ts
export const REFUSAL_CODES = {
  nameImmutable: 'OV001',
  answersLocked: 'OV002',
  nominationsChanged: 'OV003',
  ...
  nominationsLocked: 'OV006'
} as const;
```
Version passed and refusal mapped (supabaseDataWriter.ts:802-814):
```ts
    const { data, error } = await this.supabase.rpc('set_entity_nominations', {
      p_entity_type: served, p_entity_id: id, p_nominations: ...,
      p_expected_versions: Object.fromEntries(readFrom.filter(...).map((n) => [n.id, n.updatedAt]))
    });
    if (error) {
      if (isAnswersLockedRefusal(error)) return { type: 'refused', reason: 'answersLocked' };
      if (isChangedRefusal(error)) return { type: 'refused', reason: 'changed' };
```
Predicate (1048-1055) — copy as `isEntityChangedRefusal`. `_setAnswers` (657-710) and `_updateEntityProperties` (712-793) gain the version argument; the property write moves from `scopedFrom(table).update(...)` (754-758) to the new `update_entity_properties` RPC so it can be guarded. Keep the version as the PostgREST string, never through `Date`.

State chaining (entityUserDataState.svelte.ts:228-232, 416-441): writes are already serialized by `#enqueue`; each write stores the returned `updated_at` on `#savedData` before the next queued write reads it. Model the new `changed` outcome on the `nameRefused` arm (`:502-536`): keep the draft, do not reset, call `reloadEntityData` (`:397-414`), return a distinct result type.

Autosave (answerAutosave.svelte.ts:9, 63-87): extend `AutosaveState` with `'changed'`; `attempt` currently collapses every non-success to `failed` — branch on the new result type before that.

---

### `messages/*/adminApp.contestants.json` x7 + `project.inlang/settings.json`

**Analog:** `apps/frontend/messages/en/adminApp.jobs.json`
```json
{
  "adminApp.jobs": {
    "title": "Admin Control Panel",
    ...
  }
}
```
Register `"./messages/{locale}/adminApp.contestants.json"` in `project.inlang/settings.json` beside lines 11-19 (alphabetical). All seven locales must exist (`translations.test.ts`, `assert:i18n-catalog-namespaces`).

---

### `tests/tests/specs/admin/admin-contestants.spec.ts` + fixtures

**Analog:** `tests/tests/specs/admin/admin-account-flows.spec.ts`

Imports and personas (1-18, 62, 71-90):
```ts
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
const OTHER_PROJECT_ID = '00000000-0000-0000-0000-000000000001';
test.use({ storageState: { cookies: [], origins: [] } });
test.describe("the Admin App's account flows", () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async ({ invitationFlow }) => { await invitationFlow.removeEverythingUnderPrefix(); ... });
  test.afterAll(async ({ invitationFlow }) => {
    expect(await invitationFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
  });
```
Refusal personas (325-366):
```ts
    await new SupabaseAdminClient(undefined, undefined, OTHER_PROJECT_ID).forceRegisterAdmin(email, CHOSEN_PASSWORD);
    ...
    await new SupabaseAdminClient().forceRegisterUser(email, CHOSEN_PASSWORD, { entityGrants: [ADMIN_FLOWS_CANDIDATE] });
```
Spec header block comment follows the same `# Title / ## The cases / ## What it scans / ## What it writes / Rigidity contract` layout (20-55). Direct action POSTs need `Origin` + `x-sveltekit-action: true` (RESEARCH Pitfall 9). Axe scans: `declareLightAndDarkScans` from `tests/tests/utils/themedAxeScans.ts:46-62` (one entry → light + `(dark)` twin), as `entryAxeScan.ts:59` uses it.

### `tests/playwright.config.ts`

**Analog:** same file `:751-762` and `:273, 277-294`
```ts
  {
    name: 'admin-account-flows',
    testDir: './tests/specs/admin',
    testMatch: /admin-account-flows\.spec\.ts/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base']
  },
```
Precede the entry with a one-paragraph `// admin-contestants — LEAF. …` comment (what it writes, why no teardown, why in the anchor), add `'admin-contestants'` to `PERM_CHAIN_ANCHOR` and a paragraph to the anchor's doc block like the `admin-account-flows` one at `:273`. `testMatch` must not be collected by `admin-access` / `admin-account-flows` (same `testDir`).

### `packages/dev-seed/src/templates/e2e/base.ts`

**Analog:** same file `:1119-1127`
```ts
      // CA-Admin-Flows is the candidate the Admin App's account-flow tests make an admin the editor of, ... Unconfirmed, with no nomination, organization, answer or editor, as CA-Recovery is, so it can never be public. Its sort order is the next no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-flows',
        first_name: 'Administering',
        last_name: 'Entity Eight',
        confirmed: false,
        sort_order: 26
      },
```
New rows `test-e2e-base-ca-admin-contestants-*` and `test-e2e-base-or-admin-contestants`, `confirmed: false`, next free `sort_order`; extend the naming list in the header (`:23`). Unconfirmed nominations in ≥2 elections are needed for D-03/D-04 (Pitfall 12: must not shift any base count a spec asserts).

## Shared Patterns

### Authorization: the database decides, through the caller's token
**Source:** `functions/send-email/callerAuthority.ts:32-39, 67-75`; frontend twin `supabaseAdminWriter.ts:64-71`
**Apply to:** `contestant-admin/index.ts`, every in-body gate in `507-…sql`
```ts
export async function callerMayOnProject(callerClient: RpcClient, projectId: unknown, permission: string): Promise<boolean> {
  if (typeof projectId !== 'string' || projectId.trim() === '') return false;
  return askUserCan(callerClient, { p_scope: 'project', p_target_id: projectId.trim(), p_permission: permission });
}
```
Never a service-role client here; never a TS copy of the matrix. Permission for every 208 operation: `project.edit_entities` (held by project admin and project editor, RESEARCH A6).

### Form-action gate: first line, 401/403 split
**Source:** `apps/frontend/src/lib/server/admin/requireAdminAction.ts:32-50`
**Apply to:** every action on the contestant page
```ts
      const denied = await requireAdminAction({ fetch, locals });
      if (denied) return denied;
```

### Service-role-only definer + census
**Source:** `schema/506-invitation-rpcs.sql:1605-1632`; `tests/database/07-rpc-security.test.sql:446-471`
**Apply to:** all `admin_contestant_*`, `admin_identifier_reveal`, `admin_link_request`, `admin_audit_record`

### Version guard (D-15)
**Source:** `schema/503-entity-rpcs.sql:1188-1199`; `supabaseDataWriter.ts:802-814, 1048-1055`
**Apply to:** `admin_update_entity`, `upsert_answers`, `update_entity_properties`, the admin page save, the contestant profile save and autosave. SQLSTATE `OV007`, message prefixed by the function name, compared as `timestamptz`, carried as the PostgREST string.

### Error and log hygiene
**Source:** `account-access/linkIssue.ts` `describeFailure` (name/code tokens only); `send-email/index.ts:268-272` (fixed literal to caller); `question-info/+page.server.ts:77-81`
**Apply to:** Edge Function, actions, adapters. Never log an address, link, token hash or full identifier; audit rows hold ids and column names only.

### Placeholder address = no address
**Source:** `functions/_shared/placeholderEmail.ts:12, 32-37` (+ frontend copy `apps/frontend/src/lib/contestant/utils/identityProviderAccount.ts`, agreement test `placeholderEmail.test.ts`)
**Apply to:** SQL page/account reads, haystack, link eligibility, address-change refusal.

### Svelte context and imports
**Source:** CLAUDE.md § Context Destructuring Rule; `(protected)/+page.svelte:7-12`
**Apply to:** all new `.svelte` files. Destructure only `t`, `getRoute`; read `ctx.appSettings` / `ctx.locale` on the context. Imports use `#lib/…/x.ts`, `#layouts/…/index.ts` with extensions; components imported from their `index.ts` barrel.

### Comment hygiene
**Apply to:** every touched file under `apps/`, `packages/`, `tests/`, `infra/`. Several analog comments quoted above carry historical narrative or plan ids (e.g. `send-email/index.ts:97, 122, 269`, `question-info/+page.server.ts:16, 78`, `adminWriter.ts:6-10`). Copy the code, not those comments: no history, no `D-NN`/plan refs, `see phase N` at most.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte` (+ `NominationCell.svelte`) | component | render | No table component in `src/lib/components/`. Build from scratch: `<table>` with `<caption>`, `<th scope="col">`, horizontally scrollable wrapper with `tabindex="0"` and an accessible name (RESEARCH Open Question 7); axe light+dark. Follow the component conventions in `Skill("components")` (`concatClass`, props via `$props()`, `*.type.ts` beside the component, `index.ts` barrel). |
| `apps/frontend/src/lib/admin/contestants/columns.ts` | utility | transform | Only a partial analog (per-type sets in `supabaseDataWriter.ts:165-172`); the column-map structure is Claude's discretion per CONTEXT. |

## Metadata

**Analog search scope:** `apps/supabase/supabase/{schema,migrations,functions,tests/database}`, `apps/frontend/src/{routes/admin,routes/contestant,routes/(voters)/(located)/results,lib/api,lib/admin,lib/components,lib/contexts/contestant,lib/contestant/utils,lib/routes,lib/server/admin}`, `apps/frontend/messages`, `tests/{playwright.config.ts,tests/specs/admin,tests/utils}`, `packages/dev-seed/src/templates/e2e/base.ts`, `scripts/`, `infra/modules/supabase/`
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-02
