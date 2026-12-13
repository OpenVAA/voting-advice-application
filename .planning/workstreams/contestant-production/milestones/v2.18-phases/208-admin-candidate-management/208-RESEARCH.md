# Phase 208: Admin Candidate Management - Research

**Researched:** 2026-12-02
**Domain:** Admin App routes (SvelteKit 3 / Svelte 5), Supabase schema + RPCs (PostgreSQL 15+, pgTAP), a service-role Edge Function (Deno), Playwright E2E
**Confidence:** HIGH for the codebase map, the gates and the database facts (all read from the tree); MEDIUM for the service-route shape and the version-guard UX (design recommendations); LOW only where tagged `[ASSUMED]`

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Scope and shape
- **D-01:** One generic contestant feature covers candidates and organizations (parties): one list, one page and a per-type column map. Where a candidate row shows its party, a party row shows its alliance. Alliances and factions are not shipped, but must be able to slot in without restructuring.
- **D-02:** The list has one tab per type, Candidates and Parties, built on Phase 200's APG Tabs. The URL holds the tab.

#### List and search
- **D-03:** Columns:
  - name;
  - account state: no invitation, invited, signed in, or identity provider;
  - confirmed;
  - email;
  - the bank-authentication identifier, masked (D-09);
  - `external_id` in its own column when set;
  - **one nomination column per election.**
- **D-04:** A nomination cell shows:
  - `nominations.election_symbol`;
  - the parent party (or, for a party, its alliance) when there is one;
  - the constituency;
  - a check mark when the nomination is confirmed.

  When an entity has several nominations in one election, the cell shows "{n} nominations".
- **D-05:** Search matches every displayed column. From the nominations it matches only the election symbol; party, alliance and constituency names do **not** match. The masked identifier is searched as rendered (D-09).
- **D-06:** Search, filters and paging all run on the server: 50 rows per page, with query, filters, tab and page in the URL. Filters: account state, confirmed, election and constituency. Addresses and identifiers are read server-side through a service-role path and are never sent to the browser in bulk beyond the page shown.

#### Account fixes (contestant page)
- **D-07:** The admin sees a support summary of the account:
  - address, and whether it is confirmed;
  - whether a password is set;
  - sign-in method (email or identity provider);
  - last sign-in;
  - preferred locale (Phase 203).

  No other identity-provider data is shown beyond the masked identifier.
- **D-08:** Actions:
  - **change address** (D-10);
  - **send a sign-in link** by mail;
  - **copy a sign-in link** to send by hand (D-11);
  - **invitation state**: see whether the invitation is open, claimed or expired; re-issue it; change the invited address of an unclaimed one;
  - **detach the account** (D-12).

  Anything that writes `auth.users`, or reads it beyond what the existing RPCs give, goes through a service-role route behind an admin-grant check. Extending `account-access` or adding a sibling Edge Function is the researcher's and planner's choice. The frontend server has no service-role client today, and none is to be added casually.
- **D-09:** **Identifier masking.**
  - The bank-authentication identifier is the account's `identity_match_value`, kept in `private.identity_match_values`. It may be a Finnish personal identity code.
  - It is shown masked in the list and on the page, e.g. `010190-***X`.
  - The full value is revealed only on the contestant page, by a click that is audit-logged.
  - Search runs against the rendered (masked) string.
  - The mask structure is an option in the identity-provider configuration, so a deployment can change it.
  - Masking never throws: unexpected input (another length, another format, or null) still renders a safe masked or empty value.
- **D-10:** **Address change.**
  - Applied at once, with the new address set confirmed. The admin is trusted to have verified the person out of band.
  - A notice is mailed to both the old and the new address.
  - The change is refused when the new address belongs to another account.
- **D-11:** **Sign-in links.**
  - The kind of link follows the account state: an unclaimed invitation gets its invitation sign-in link; an existing account gets a recovery link, which leads to the set-password gate.
  - Every link goes through `/auth/confirm` and lands in the Contestant App.
  - A copied link is one-time and has the normal expiry. Each copy is audit-logged with the admin, contestant and time, never the link itself.
  - The copy dialog warns that the link is equivalent to a password.
  - Copied and mailed links share one throttle.
- **D-12:** **Detach** removes only the user's editor grant on the entity.
  - The auth user, the entity and its answers stay.
  - A confirmation dialog names the person and the contestant.
  - Afterwards the admin can invite a new address in the same flow.

#### Entity fields (contestant page)
- **D-13:** The admin page edits only the fields a contestant cannot edit themselves:
  - names: first, last and short name for a candidate; name and short name for a party. These are editable also when the entity is confirmed (`entity.edit_immutable`);
  - the confirmed flag;
  - the portrait or image.

  Everything the contestant can edit (info questions, opinion answers, nominations) is done through act-as (Phase 208.1), so each field has one editor.
- **D-14:** The confirmed flag can be set both ways, behind a confirmation dialog that says what voters will see, under `entity.confirm`.

#### Concurrent edits
- **D-15:** Saves are guarded like NOM-09. Every save carries the version (`updated_at`) it was built on. A save over a newer row is refused, and the saver is told and shown the current state. This holds on both sides: the admin page, and the contestant's profile editor including Phase 205's autosave.
- **D-16:** There is no locking and no presence indicator; D-15 is the whole rule, also between act-as and the contestant.

#### Audit
- **D-17:** A database audit-log table gets one row per admin action, recording:
  - who, which entity, which action, which fields, and when;
  - **no values** of personal fields.

  It covers field edits, confirmation changes, address changes, link sends and copies, invitation actions, detaches and identifier reveals. Project admins read it as a short history on the contestant page. Act-as writes (208.1) are logged too.

#### Access
- **D-18:** Only a holder of an admin grant reaching the project reaches the screens, enforced by the existing protected layout and `requireAdminAction`. Every write is also enforced in the database or the service-role route, never only by the page. The E2E refusals cover a candidate and another project's admin, for both the pages and the action and endpoint calls.

#### Act-as — context for Phase 208.1 (NOT this phase; recorded for seams only)
- D-30..D-36 (act-as mode, reach, lock bypass, entry/exit, read-only names in act-as, keyed on the entity, conflicts and audit) belong to Phase 208.1. This phase plans none of them; § "Seams Phase 208 must leave for 208.1" below lists what 208 must not close off.

### Claude's Discretion
- The service-role route: an `account-access` extension or a new Edge Function, and its contract shape.
- The audit-log table's exact schema, retention, and how the "fields" are recorded.
- The column map's code structure, and how the per-election nomination columns behave with many elections.
- The default mask pattern for a Finnish identity code, and the config key's name and location (provider config under `apps/frontend/src/lib/api/utils/auth/providers/` and/or `identity-callback`'s config).
- The wording of the notice mails, which joins the native-review pass.

### Deferred Ideas (OUT OF SCOPE)
- Alliances and factions in the contestant admin: the code is generic, but the screens are not shipped in this phase.
- Phase 208.1, act-as mode: a split, not deferred, but planned separately (D-30..D-36).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ADMIN-04 | An administrator can list, search and open the project's contestants (candidates and parties) in the Admin App, and fix a contestant's account and entity data | § Service route contract (list/search/account/link/address ops), § Database design (page function, `admin_update_entity`, audit log, mask), § Admin App routes, § Version guard, § E2E design (SC1 list/search/open, SC2 fix + FIX-05 refresh, SC3 refusals) |

Roadmap success criteria (read "contestant" for "candidate"): SC1 list/search/open; SC2 fix account + entity data and the contestant sees it on next navigation (FIX-05); SC3 E2E refusal of a candidate and of another project's admin.
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing or "did not run" E2E test blocks every plan. No flaky exemptions. Within the phase: targeted `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project <p>` runs (one `--project` per run; the wrapper keeps only the last), each new/rewritten test red first then green; the phase's final plan makes one full-suite run judged against the last full run with summed deltas. A void run (exit 8, `VOID-host-suspend.txt`) is re-made, never diagnosed.
- **Cloud box:** run `openvaa-stack-up` before any `yarn db:*`/E2E; `E2E_SLOW_HOST=1` is set; every E2E/stack/db-reset command runs under `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'` (STATE.md lock convention; never the old `~/.openvaa-e2e.lock`).
- **Schema changes:** edit `apps/supabase/supabase/schema/` AND append a new migration `migrations/000NN_<name>.sql` (next number at execution; 00012 is the latest, so 00013 unless a sibling wave-C phase lands one first), add its line + sha256 to `migrations.manifest.json`, run `yarn check:schema-equivalence`, `yarn db:types`, `yarn db:lint:sql`. The closing run of a phase that adds a migration must reset the DB or check `supabase_migrations.schema_migrations` first (Phase 198 lesson).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no historical narrative, no planning refs beyond `see phase N`, nothing addressed to the reviewer; gated by `assert:comment-hygiene`.
- **Svelte 5 context rule:** never destructure a reactive accessor (`appSettings`, `dataRoot`, `locale`, …); never alias `dataRoot`. `t` and `getRoute` are safe to destructure.
- **Localization:** every user-facing string in all 7 catalogue locales (`en`, `fi`, `sv`, `da`, `et`, `fr`, `lb`); a new namespace file must be registered in `apps/frontend/project.inlang/settings.json` `pathPattern` and exist in every locale (`translations.test.ts`, `assert:i18n-catalog-namespaces`).
- **WCAG 2.1 AA:** axe-scanned in light and dark through `tests/tests/utils/themedAxeScans.ts` / `axeScan.ts`.
- **TypeScript strictly, no `any`.** Exported symbols have TSDoc.
- **Code review checklist:** `.agents/code-review-checklist.md`.
- **Svelte warnings:** fix; accept only with `// svelte-warning: accepted — <rationale>`.
- **Never commit secrets.** No service-role client on the frontend server "casually" (D-08).
- **Downstream rule** (deploy-nuortenvaalikone `.claude/rules/nuorten-2027.md`): the downstream mirror may only *add* files under an allowlist. So any per-deployment knob this phase introduces (the identifier mask) must be settable by configuration (env / Terraform variable / `instance/`), not by editing an upstream constant.

## Summary

The Admin App today is a thin shell: `routes/admin/(protected)/` holds a home page with four buttons, two LLM feature subtrees and jobs. Admission is decided in `routes/admin/(protected)/+layout.server.ts:32-66` (session → an `ADMIN_GRANTS` grant that reaches this project via `get_user_project_grants` → user-level data → gate), and form actions open with `requireAdminAction` (401/403 split, `lib/server/admin/requireAdminAction.ts:32-50`), whose decision `requireAdminIdentity` asks the database `user_can('project', PUBLIC_PROJECT_ID, 'project.edit_questions')` through the caller's own client. There is no list/table component, no contestant route and no service-role client in the frontend.

Everything ADMIN-04 needs that touches `auth.users` (addresses, password state, last sign-in, preferred locale), `private.identity_match_values` (REVOKEd from **every** API role including `service_role`, `506-invitation-rpcs.sql:1306-1320`), `public.grants` (REVOKEd from `authenticated`, `300-auth-tables.sql:65`) or link minting must go through a privileged path. The cleanest fit with the codebase is a **new sibling Edge Function** (`contestant-admin`), modelled on `send-email`'s gate (getUser → `user_can` via the caller's token → deployment-project check, `send-email/index.ts:73-121`), calling **service-role-only SECURITY DEFINER SQL functions** for reads and the auth admin API for writes, and reusing `account-access`'s link-building, mail rendering and transport modules after moving them to `functions/_shared/`. `account-access` should not be extended: its whole contract (`contract.ts:1-8`) is that no answer depends on whether an address or account exists, it serves anonymous callers behind a per-IP limit, and its `flowConformance` tests pin that — admin operations violate all three.

Entity writes that RLS already admits (names, `confirmed`, image; admin grants hold `project.edit_entities`, `entity.edit_immutable`, `entity.confirm`, `301-auth-functions.sql:193-218`) should go through one new **SECURITY INVOKER RPC** `admin_update_entity` that applies D-15's version guard (new SQLSTATE `OV007`, unused today) and writes the audit row in the same transaction. D-15 also binds the contestant side: today the contestant's answers go through `upsert_answers` (`503-entity-rpcs.sql:597`) and the profile's image/name through a direct PostgREST `UPDATE` (`supabaseDataWriter.ts:712-793`), neither of which carries a version, and `get_entity_user_data` (`503-entity-rpcs.sql:315`) does not even return `updated_at`. That is the largest and riskiest slice of the phase, because it changes the write path every contestant spec drives.

**Primary recommendation:** Build in five layers — (1) one migration with the audit log, the never-throwing mask function, the service-role page/account/link SQL functions, `admin_update_entity` with `OV007`, and the detach/invitation-replace RPCs; (2) the contestant-side version guard on `upsert_answers` + a property-write RPC + `updated_at` in `get_entity_user_data`; (3) the `contestant-admin` Edge Function; (4) the Admin App list and contestant pages with a per-type column map; (5) a new non-perm E2E project `admin-contestants` (leaf on `data-setup-base`, added to `PERM_CHAIN_ANCHOR`) carrying the SC1–SC3 proofs and axe scans, plus a `--project perm-closed-project` covering run for the contestant write-path change.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Admission to `/admin/contestants/**` | Frontend Server (SSR) — existing `(protected)/+layout.server.ts` | Database (`get_user_project_grants`) | Already decides admission per request; the new pages inherit it |
| List/search/filter/page over contestants incl. emails + masked identifier | Database (service-role-only SECURITY DEFINER page function) | API (Edge Function gate) → SSR load | `auth.users` and `private.identity_match_values` are unreadable by API roles; search must run where the masked string is computed (D-05/D-09) |
| Identifier masking | Database (IMMUTABLE SQL function) | Edge Function passes the mask spec | Search on the rendered string forces SQL; one implementation avoids drift |
| Account support summary, reveal | Database (service-role-only definer function) | Edge Function | Reads `auth.users` + `private.*` |
| Address change, sign-in link send/copy, notice mails | API / Backend (Edge Function, service role, auth admin API, SMTP) | Database (throttle `email_link_slots_take`, audit) | Writes `auth.users`; mints tokens; mails |
| Invitation re-issue / change address | Database (SECURITY INVOKER RPC under caller RLS) | — | `public.invitations` RLS already admits a `project.edit_entities` holder to read/delete unclaimed/insert (`305-invitations.sql:261-370`) |
| Detach (delete editor grant) | Database (SECURITY DEFINER RPC with in-body `user_can`) | — | `public.grants` is REVOKEd from `authenticated`; must be enforced in DB (D-18) |
| Names / confirmed / image edits with version guard | Database (SECURITY INVOKER `admin_update_entity`) | Storage (`public-assets`, `storage_path_can`) | RLS + `enforce_entity_immutability` already authorize; RPC adds OV007 + audit atomically |
| Contestant-side version guard | Database (`upsert_answers`, property RPC) | Browser (`EntityUserDataState` chains versions) | D-15 both sides |
| Audit log write/read | Database (table, definer insert helper, RLS read) | Edge Function passes verified actor for service-role ops | No API role may insert directly |
| UI (Tabs, table, dialogs, URL state) | Browser / SSR | — | `+page.server.ts` loads from URL; actions gate with `requireAdminAction` first |
| Contestant sees the change (FIX-05) | Browser (`invalidate(CONTESTANT_ENTITY_DEPENDENCY)`) | SSR entity load | Already built in Phase 199; 208 only proves it |

## Findings: The Codebase Today (with evidence)

### 1. Admin App structure

| Thing | Evidence | What it means for 208 |
|---|---|---|
| Protected layout server load | `apps/frontend/src/routes/admin/(protected)/+layout.server.ts:32-66` | Session → `hasAnyGrant(readSessionGrants(session), ADMIN_GRANTS)` → `getProjectGrants()` (DB) → `getBasicUserData()` → gate. It reads no `url`/`params`, so admin page navigations do not rerun it. New routes under `(protected)/contestants/` inherit admission with no change. |
| Universal layout | `(protected)/+layout.ts:23-61` | Not-admitted contestant-only user → `ContestantAppHome`; anyone else signed out with `userNotAuthorized`. This is the page-level refusal SC3 asserts for a candidate and for another project's admin. |
| `ADMIN_GRANTS` | `apps/frontend/src/lib/auth/roles.ts:68-73` | global admin, account admin, **project admin, project editor**. A project editor reaches the screens. |
| `requireAdminIdentity` | `lib/server/admin/requireAdminIdentity.ts:41-65` | `safeGetSession` → `getUserData().role === 'admin'` → `createAdminWriter(...).callerMayOnProject('project.edit_questions')`. Project admin and editor both hold `project.edit_questions` and `project.edit_entities`. |
| `requireAdminAction` / `requireVerifiedAdmin` | `requireAdminAction.ts:32-50`, `requireVerifiedAdmin.ts:18-35` | Form actions: `fail(401|403, {type:'error', error})`; endpoints: JSON 401/403. **Call first in every new action**, before reading the form. |
| Server loads pattern | `question-info/+layout.server.ts` + `+layout.ts` | Feature subtrees rebuild a universal client from filtered `sb-*` cookies to avoid serialising behind the root load. For 208, prefer a plain `+page.server.ts` load using `locals.supabase` (server-only, never returns personal data in bulk; reads `url.searchParams` deliberately so the load reruns on query/page/tab change). |
| Admin home | `(protected)/+page.svelte:15-41` | Add a "Contestants" `Button` with `href={getRoute.current('AdminAppContestants')}` and a localized label (the existing "Jobs Monitoring" is a hard-coded string; do not copy that). |
| Route constants | `apps/frontend/src/lib/routes/route.ts:189-198` (`AdminApp*` under `ADMIN_PROT`) | Add `AdminAppContestants: \`${ADMIN_PROT}/contestants\`` and `AdminAppContestant: \`${ADMIN_PROT}/contestants/[entityType]/[entityId]\`` (param matchers in `apps/frontend/src/params.ts`; `servedEntityType`/`uuid` matchers already exist on contestant routes). `routeConsistency.test.ts` checks constants against the route tree. |
| Admin writer | `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts:45-167` | Has `callerMayOnProject`, `updateQuestion`, `insertJobResult`, `sendEmail` (invokes `send-email` with `project_id`). New admin contestant methods belong here (or a sibling `contestantAdmin` adapter); `assert:project-scoped-queries` requires every RPC/function call to carry the project. |
| APG Tabs | `lib/components/tabs/Tabs.svelte`, `Tabs.type.ts`, `tabPanel.ts`; URL-driven consumer at `routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte:59-96` | `tabs`, `activeTab`, `onChange`; panel via `tabPanelAttributes(id, tabs, activeKey)`; a tab-driven `goto()` passes `keepFocus: true` (STATE Phase 200). |
| No table component | `apps/frontend/src/lib/components/` (no `table`) | A new accessible table is needed (caption, `<th scope>`, scrollable region focusable). |
| Admin strings | `apps/frontend/messages/<locale>/adminApp.*.json` (9 namespaces, 7 locales) | Add `adminApp.contestants.json` × 7 + `pathPattern` entry. |

### 2. Database facts

| Fact | Evidence |
|---|---|
| `candidates`: `first_name`, `last_name` (text NOT NULL), `short_name` jsonb, `image` jsonb, `confirmed`, `updated_at`, `external_id`, `answers`; `organizations`: `name`/`short_name` jsonb (localized) | `schema/102-entities.sql:1-91` |
| `set_updated_at` BEFORE UPDATE on every entity table (bumps on **every** update, including an answers-only write) | `102-entities.sql:31-33, 76-78`; `010-utility-functions.sql:9-16` |
| `enforce_entity_immutability`: rule 1 `confirmed` change needs `entity.confirm`; rule 2 a confirmed row's names need `entity.edit_immutable`; binds `authenticated` only; OV001 | `011-validation-functions.sql:686-748`; triggers `102-entities.sql:41-45, 86-91` |
| Admin UPDATE policy on candidates/organizations: `user_can('project', project_id, 'project.edit_entities')` | `302-rls.sql:560, 688-700` |
| Column grants admit `first_name`, `last_name`, `short_name`, `image`, `confirmed` (+ `name` for orgs) to `authenticated` | `303-column-grants.sql:36-48, 70-81` |
| Permission matrix: project admin & project editor hold `project.edit_entities`, `project.read_entities`, `entity.edit_immutable`, `entity.confirm`; `project.manage_editors` is project admin only | `301-auth-functions.sql:135-262` |
| `public.grants`: REVOKE ALL from `authenticated`, `anon`; `service_role_manage_grants` policy; `idx_grants_scope_target (scope, target_type, target_id)`; `idx_grants_one_candidate_editor` (≤1 editor per candidate; organizations may have **several** editors) | `300-auth-tables.sql:12-70` |
| `user_can` reads `public.grants` live (not the token claim) | `301-auth-functions.sql:536`; `enforce_entity_immutability` comment `011:698` |
| Invitations: email XOR code_hash; `claimed_at` marks claimed; `expires_at` nullable; no UPDATE grant (change = delete unclaimed + insert); RLS: SELECT needs `project.read_entities`, INSERT/DELETE(unclaimed) need `project.edit_entities` for entity-editor promises; unique `(project_id,email,scope,target_type,target_id)` over **unclaimed** rows incl. expired ones | `schema/305-invitations.sql:113-370` |
| `create_invitations(p_project_id, p_invitations, p_confirm_entity)` SECURITY INVOKER; returns plaintext code once for code rows | `506-invitation-rpcs.sql:65-100` |
| `private.identity_match_values(user_id PK, match_value)`, REVOKE ALL incl. `service_role`; written by trigger `sync_identity_match_value` on `auth.users.raw_app_meta_data` | `506-invitation-rpcs.sql:1296-1375` |
| `identity_entity_find_or_create` answers `gone` (and creates nothing) when the user's editor grant on the registered entity was removed — so a **detach is sticky** against the identity provider re-creating it | `506-invitation-rpcs.sql:1396-1426` |
| Placeholder address of an IdP account = `<identity_match_value>@bank-auth.placeholder` | `functions/_shared/placeholderEmail.ts:12-26`; `identity-callback/claimConfig.ts:35` |
| Throttle: `private.email_link_slots_take(project, email)` = 1/min/address/project + 20/day/address; taken by `invitation_link_request` and `recovery_link_request`; given back by `invitation_link_release` | `506-invitation-rpcs.sql:696-736, 1008-1170` |
| `private.user_password_set(uuid)` definer, no API role | `301-auth-functions.sql:909-919` |
| Preferred locale = `auth.users.raw_user_meta_data->>'preferred_locale'` (validated `^[a-z]{2,3}(-[A-Z]{2})?$`) | `migrations/00012_candidate_mail_locale_and_brand.sql:58-69` |
| Lock: `upsert_answers` refuses OV002 only when caller lacks `project.edit_entities`; `set_entity_nominations` refuses OV002/OV006 only when caller lacks `project.edit_nominations`; project-scope policies ignore `project_contestant_editing` | `503-entity-rpcs.sql:589-620, 1037`; `301-auth-functions.sql:654-666` |
| NOM-09 guard pattern: `p_expected_versions` jsonb id→updated_at, compared `(r.value->>'updated_at')::timestamptz IS DISTINCT FROM x.value::timestamptz`, OV003, every UPDATE/DELETE conditional on the read `updated_at`, shortfall → `nomination_change_raised` | `503-entity-rpcs.sql:703-787, 1037-1047, 1188-1199` |
| Refusal SQLSTATEs in use: OV001–OV006; **OV007 is free** | `grep OV0` over `schema/`; frontend map `supabaseDataWriter.ts:175-182` (`REFUSAL_CODES`) |
| `get_entity_user_data` returns no `updated_at`, no `confirmed`; filtered by the caller's editor grants (`caller_entity_ids`) | `503-entity-rpcs.sql:303-372` |
| Nominations: `candidate_id`/`organization_id`/`faction_id`/`alliance_id`, `election_id`, `constituency_id`, `election_symbol`, `parent_nomination_id`, `confirmed`, `updated_at`, `entity_type` generated; indexes on each FK | `104-nominations.sql:1-60`; `200-indexes.sql:23-51` |
| Storage: project-scope admin may write `public-assets/<project>/<table>/<id>/…`; entity-scope writes refused under the lock, project-scope not | `400-storage.sql:71-87` |
| Latest migration `00012_candidate_mail_locale_and_brand.sql`; latest pgTAP prefix `63-candidate-mail-locale.test.sql` | `apps/supabase/supabase/migrations/`, `tests/database/` |
| Definer-function census pinned in `07-rpc-security.test.sql` (anon/authenticated-executable vs service-role-only) | `tests/database/07-rpc-security.test.sql:1-12` |

### 3. Service-role path today

| Thing | Evidence |
|---|---|
| `account-access`: anonymous endpoint; operations `check-code`, `request-link`, `request-recovery`, `code-sign-in`, `confirm-address`; per-caller IP limit; answers never depend on existence | `functions/account-access/index.ts:1-24, 100-170`; `contract.ts:1-8` |
| Link minting: `createPasswordlessUser` (`generateLink invite`), `mintToken` (`magiclink`), `mintRecoveryToken` (`recovery`) → `hashed_token` → `buildSignInLink({siteUrl, locale, tokenHash, type, app})` → `/auth/confirm?…` | `account-access/index.ts:345-362`; `linkIssue.ts:182-201`; `signInLink.ts:17-104` |
| Admin email set confirmed: `admin.auth.admin.updateUserById(userId, { email, email_confirm: true })` already used | `account-access/index.ts:478-483` |
| Mail rendering in 7 locales + project overrides (`account_access_mail_settings`) | `mailTemplates.ts:14-446`; `migrations/00012…:4` |
| Admin-gated Edge Function pattern: getUser with caller token → `callerMayOnProject(callerClient, project_id, 'project.edit_entities')` → `isDeploymentProject` → service-role client | `send-email/index.ts:73-121`; `send-email/callerAuthority.ts:1-75` (its header says a second consumer moves it to `_shared/`) |
| Edge config: `[functions.account-access] verify_jwt = false`; `send-email` has no entry (gateway verifies JWT) | `config.toml:433-445` |
| Function secrets in Terraform: `PUBLIC_PROJECT_ID`, `SITE_URL`, SMTP_*, IDENTITY_PROVIDER_* | `infra/modules/supabase/function-secrets.tf` |
| Guards that name functions: `scripts/assert-project-scoped-queries.mjs:298-302` (`PROJECT_SCOPED_EDGE_FUNCTIONS`), `scripts/assert-edge-function-env.mjs` (derives required env from `requireEnv` calls), `assert-hosted-settings-parity.mjs:447`, `apps/supabase/scripts/edgeFunctionPins.test.ts`, `.claude/cloud-environment/setup.sh:75` (warm loop) | — |
| The E2E wrapper runs `supabase functions serve identity-callback --no-verify-jwt --env-file <edge file>` for the run; `account-access` keeps answering during the run, so the serve covers the whole functions directory | `tests/scripts/e2e-run.sh:41, 993-1030` (and green `candidate-mail` runs) — see Assumption A3 |
| Identity-provider config: `PROVIDER_CONFIGS` (`identityMatchProp: 'sub'` for both `signicat-ftn` and `idura-ftn`); frontend twin `AuthConfig.identityMatchProp`; agreement test `claimConfigAgreement.test.ts` | `identity-callback/claimConfig.ts:41-52`; `apps/frontend/src/lib/api/utils/auth/providers/types.ts` |

**Consequence for D-09:** with both shipped providers the stored `identity_match_value` is the provider's **`sub`** (Signicat: a hashed persistent subject; Idura: a persistent pseudonym), not a Finnish identity code. The mask must therefore be safe and useful for an opaque string of arbitrary length as well as for a `DDMMYY-NNNC` code a future provider config might key on.

### 4. Contestant write path today (D-15 target)

| Write | Path | Version? |
|---|---|---|
| Answers (opinion + info, incl. Phase 205 autosave, one question per call) | `EntityUserDataState.saveAnswers` / `#save` → `dataWriter.updateAnswers` → `rpc('upsert_answers')` | none (`entityUserDataState.svelte.ts:415-510`; `supabaseDataWriter.ts:657-710`) |
| Image, first/last name, org name/short name/colour | `#save` → `updateEntityProperties` → `scopedFrom(table).update(...).eq('id', id).select(...).single()` | none (`supabaseDataWriter.ts:712-793`) |
| Nominations | `set_entity_nominations` with `p_expected_versions` | yes (NOM-09) |
| Entity read | `get_entity_user_data` | does not return `updated_at` |
| Autosave | `lib/contestant/utils/answerAutosave.svelte.ts:49-90` → `userData.saveAnswers([questionId])`; states `idle/saving/saved/failed` | — |
| Writes are serialized per state via `#enqueue` | `entityUserDataState.svelte.ts:421, 450` | allows version chaining |

### 5. FIX-05 (SC2)

`CONTESTANT_ENTITY_DEPENDENCY = 'app:contestant-entity'` (`lib/contestant/utils/entityDependency.ts`); the entity layout server load `depends()` on it (`routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts`), and the entity layout calls `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` from `afterNavigate` on every in-app navigation inside one entity (`+layout.svelte:21, 44-64`), not on enter/leave/Back-Forward (operator "keep as built"). So an admin's name/confirmed/image change is visible to the contestant after their next in-entity navigation **with no 208 code** — 208 must only prove it in E2E. An address change is visible on the next sign-in (new address works, old fails).

## Standard Stack

No new external packages. Everything is already in the tree.

### Core
| Library | Version (catalog) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@sveltejs/kit` | ^3.4.0 | Routes, server loads, form actions | Project framework [VERIFIED: .yarnrc.yml catalog] |
| `svelte` | ^5.57.1 | Runes components | Project framework [VERIFIED: .yarnrc.yml] |
| `@supabase/supabase-js` | ^2.119.2 (frontend); `npm:@supabase/supabase-js@2.119.2` (Edge) | RPC, `functions.invoke`, auth admin API | Already pinned; `edgeFunctionPins.test.ts` keeps Edge pins aligned [VERIFIED: codebase] |
| `nodemailer` (Edge) | `npm:nodemailer@10.6.1` | Notice mails | Already used by `account-access`/`send-email` [VERIFIED: codebase] |
| pgTAP via `supabase test db` | Supabase CLI (workspace devDep) | DB tests | Existing 71 test files [VERIFIED: codebase] |
| vitest | ^5.1.1 | Frontend + Edge pure-module unit tests | Existing [VERIFIED] |
| `@playwright/test` + `@axe-core/playwright` | ^1.63.0 / ^4.11.3 | E2E + axe scans | Existing [VERIFIED] |
| Deno | 2.9.6 (npm devDep of `@openvaa/supabase`) | `deno check .` over functions | Existing [VERIFIED] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| New Edge Function `contestant-admin` | Extend `account-access` with admin operations | Breaks `account-access`'s non-disclosure contract and per-IP-limit model; mixes anonymous and admin-authenticated code paths in one entry point; its flow-conformance tests would need carve-outs. Rejected. |
| New Edge Function | Service-role client in the SvelteKit server | D-08 forbids adding one casually; would put the service key in the ECS task. Rejected. |
| Service-role-only SQL page function behind the Edge Function | `authenticated`-callable SECURITY DEFINER page RPC with an in-body `user_can` check | Fewer hops and equally enforced in the DB, but contradicts D-06/D-08's "service-role path" wording. Use only if the operator relaxes that wording (Open Question 1). |
| SQL mask | TS mask in the Edge Function + client-side search | Search on the rendered string at several thousand rows needs SQL; a second (TS) implementation would drift. |
| Row version `updated_at` (locked by D-15) | Per-field compare-and-swap | Not available: D-15 is locked. Pitfall 3 describes the cost. |

**Installation:** none.

## Package Legitimacy Audit

This phase installs no external packages. Slopcheck not run (nothing to check).

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| — | — | — | — | — | — | No new packages |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
Admin browser
  │  GET /admin/contestants?tab=candidate&q=…&state=…&confirmed=…&election=…&constituency=…&page=N
  ▼
SvelteKit server
  ├─ (protected)/+layout.server.ts ── admission (ADMIN_GRANTS reaching project) ──► refuse → login / Contestant home
  └─ contestants/+page.server.ts load(url)
        │ adminWriter.listContestants(...)  (locals.supabase, caller's JWT)
        ▼
Edge Function `contestant-admin`   [POST, operation + project_id]
  1. getUser(caller token) ── 401
  2. user_can(project, 'project.edit_entities') via caller client ── 403
  3. isDeploymentProject(project_id, PUBLIC_PROJECT_ID) ── 400
  4. service-role client
        │
        ├─ list ─────────► SQL admin_contestant_page(project, type, q, filters, limit 50, offset, mask)
        │                     entities ⋈ grants(editor) ⋈ auth.users ⋈ identity_match_values ⋈ invitations ⋈ nominations
        │                     mask_identity_value() → masked string → strpos search → count(*) OVER () → page
        ├─ account ──────► SQL admin_contestant_account(project, type, id, mask)  (summary + invitations + audit tail)
        ├─ reveal ───────► SQL admin_identifier_reveal(project, type, id, user, actor) → audit 'identifier.reveal'
        ├─ change-address► pre-check (taken / placeholder domain) → auth.admin.updateUserById(email, email_confirm)
        │                   → notice mail old + new (SMTP) → audit 'address.change'
        └─ send-link / copy-link ► SQL admin_link_request(project, type, id, user?, actor) (kind + email_link_slots_take + audit)
                            → generateLink(magiclink|recovery) → buildSignInLink(app:'contestant')
                            → send: mail;  copy: return link once (never logged, never stored)
                            → on failure: invitation_link_release (give the slot back)

SvelteKit form actions (requireAdminAction FIRST) on /admin/contestants/[entityType]/[entityId]
  ├─ saveFields / setConfirmed ─► RPC admin_update_entity(type, id, changes, expected_version)  [INVOKER: RLS + triggers]
  │                                 OV007 → "changed" + current state; audit row in same txn
  ├─ uploadImage ──────────────► storage public-assets/<project>/<table>/<id>/<uuid>.<ext> → admin_update_entity(image)
  ├─ detach ───────────────────► RPC admin_detach_entity_editor(type, id, user)  [DEFINER + user_can(project.edit_entities)]
  ├─ replaceInvitation ────────► RPC admin_replace_invitation(invitation_id, email?, expires_at?)  [INVOKER: invitations RLS]
  └─ changeAddress / sendLink / copyLink / reveal ─► Edge Function (above)

Contestant browser (unchanged flow, new guard)
  answers/profile save ─► upsert_answers(..., p_expected_version) / update_entity_properties(..., p_expected_version)
                          OV007 → refusal: keep draft, reload entity, tell + show current state
  in-entity navigation ─► invalidate(CONTESTANT_ENTITY_DEPENDENCY) → sees admin's change (FIX-05)
```

### Recommended Project Structure
```
apps/supabase/supabase/
├── schema/
│   ├── 110-admin-audit-log.sql          # table, RLS read, private insert helper (new file; next free 1xx)
│   ├── 507-admin-contestant-rpcs.sql    # mask fn, page/account/link/reveal (service_role), admin_update_entity,
│   │                                    #   admin_detach_entity_editor, admin_replace_invitation
│   └── 503-entity-rpcs.sql              # upsert_answers + get_entity_user_data + property RPC gain the version
├── migrations/00013_admin_contestant_management.sql (+ 00014 for the contestant guard if split)
├── functions/
│   ├── contestant-admin/                # index.ts (Deno), contract.ts, operations as pure DI modules + *.test.ts
│   └── _shared/                         # callerAuthority.ts (moved from send-email), signInLink.ts, mailTemplates.ts
│                                        #   (moved from account-access, re-imported there), identityMask.ts (spec parse)
└── tests/database/64-admin-audit-log.test.sql, 65-identity-mask.test.sql,
                   66-admin-contestant-page.test.sql, 67-admin-entity-writes.test.sql, 68-entity-version-guard.test.sql

apps/frontend/src/
├── routes/admin/(protected)/contestants/
│   ├── +page.server.ts                  # load from url.searchParams; no actions
│   ├── +page.svelte                     # Tabs + search + filters + table + pager
│   └── [entityType=servedEntityType]/[entityId=uuid]/
│       ├── +page.server.ts              # load account summary + entity + history; actions (each requireAdminAction first)
│       └── +page.svelte
├── lib/admin/contestants/
│   ├── columns.ts                       # per-type column map (candidate/organization; alliance/faction slots)
│   ├── listQuery.ts                     # parse/serialize URL state (tab, q, filters, page) — pure, unit-tested
│   └── components/ (ContestantTable, NominationCell, AccountSummary, CopyLinkDialog, …)
├── lib/api/adapters/supabase/adminWriter/ # new methods: listContestants, getContestantAccount, … (project-scoped)
└── messages/<7 locales>/adminApp.contestants.json

tests/
├── tests/specs/admin/admin-contestants.spec.ts
├── tests/fixtures/admin/adminContestants*.fixture.ts
└── playwright.config.ts                 # project `admin-contestants` (leaf on data-setup-base, in PERM_CHAIN_ANCHOR)
packages/dev-seed/src/templates/e2e/base.ts  # reserved unconfirmed rows test-e2e-base-ca-admin-contestants-*, an org
```

### Pattern 1: Service-role-only SECURITY DEFINER read, trusted arguments, gate in the Edge Function
**What:** A definer function that reads `auth.users`/`private.*`, takes the project from the Edge Function (already checked against `PUBLIC_PROJECT_ID` and the caller's `user_can`), and is executable by `service_role` alone — the exact shape of `recovery_link_request`, `identity_account_find`, `resolve_email_variables`.
**When:** list page, account summary, reveal, link eligibility.
```sql
-- Source: pattern of 506-invitation-rpcs.sql:1130-1170 (recovery_link_request) and 1377 (identity_account_find)
CREATE OR REPLACE FUNCTION public.admin_contestant_page (
  p_project_id uuid, p_entity_type public.entity_type, p_query text, p_filters jsonb,
  p_limit integer, p_offset integer, p_mask jsonb
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$ ... $$;
REVOKE EXECUTE ON FUNCTION public.admin_contestant_page (...) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_contestant_page (...) TO service_role;
```
Add each to the service-role-only census in `07-rpc-security.test.sql`.

### Pattern 2: The page query (D-05/D-06)
```sql
-- Sketch; candidates arm. Organizations: name/short_name jsonb values, parent = alliance via parent nomination.
WITH e AS (
  SELECT c.id, c.first_name, c.last_name, c.short_name, c.confirmed, c.external_id, c.updated_at
  FROM public.candidates c WHERE c.project_id = p_project_id
), acct AS (           -- 0..n editors (organizations may have several)
  SELECT g.target_id AS entity_id, u.id AS user_id,
         CASE WHEN private.is_placeholder_email(u.email) THEN NULL ELSE u.email END AS email,
         (u.raw_app_meta_data ? 'identity_provider') AS via_idp,
         private.mask_identity_value(m.match_value, p_mask) AS masked_id
  FROM public.grants g
  JOIN auth.users u ON u.id = g.user_id
  LEFT JOIN private.identity_match_values m ON m.user_id = u.id
  WHERE g.scope = 'entity' AND g.target_type = p_entity_type AND g.role = 'editor'
    AND g.target_id IN (SELECT id FROM e)
), inv AS (            -- open = unclaimed and (expires_at IS NULL OR > now())
  SELECT i.target_id AS entity_id, i.email, i.claimed_at, i.expires_at
  FROM public.invitations i
  WHERE i.project_id = p_project_id AND i.scope = 'entity' AND i.target_type = p_entity_type AND i.role = 'editor'
), noms AS (
  SELECT n.candidate_id AS entity_id, n.election_id, n.election_symbol, n.confirmed,
         n.constituency_id, n.parent_nomination_id
  FROM public.nominations n WHERE n.project_id = p_project_id AND n.candidate_id IN (SELECT id FROM e)
), rows AS (
  SELECT e.*, <account_state>, <haystack text> FROM e ...
)
SELECT ... FROM rows
WHERE (q IS NULL OR strpos(lower(haystack), lower(q)) > 0)     -- no LIKE: no %/_ escaping problem
  AND <filters>
ORDER BY last_name, first_name, id
LIMIT p_limit OFFSET p_offset;   -- plus count(*) OVER () for the total
```
The haystack is `first_name || ' ' || last_name`, every value of `short_name`/`name` (via `jsonb_each_text`, **never** `col::text`, which would match the locale keys), every non-placeholder email, every masked identifier, `external_id`, and every `election_symbol`. At several thousand rows this is a few index probes plus one in-memory filter; no trigram index is needed (Assumption A5). Return localized names as jsonb and localize in TS with the request locale.

### Pattern 3: Version-guarded invoker write (D-15) — `OV007`
```sql
-- Mirrors set_entity_nominations' guard (503-entity-rpcs.sql:1188-1199) for one row.
UPDATE public.candidates c
SET first_name = COALESCE(p_changes->>'first_name', c.first_name), ...
WHERE c.id = p_entity_id AND c.updated_at = p_expected_version
RETURNING c.updated_at INTO v_new_version;
IF NOT FOUND THEN
  IF EXISTS (SELECT 1 FROM public.candidates c WHERE c.id = p_entity_id) THEN   -- visible under caller's RLS
    RAISE EXCEPTION 'admin_update_entity: the entity has changed since it was read' USING ERRCODE = 'OV007';
  END IF;
  RAISE EXCEPTION 'admin_update_entity: entity not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'entity.update', <changed keys>);
```
Under READ COMMITTED an `UPDATE … WHERE updated_at = $v` re-evaluates the predicate against a row a concurrent transaction just committed, so a lost update is impossible without an explicit lock [CITED: postgresql.org/docs/current/transaction-iso.html, "Read Committed Isolation Level"]. Version values travel as the exact string PostgREST returned and are compared as `timestamptz` in SQL; never round-trip them through JS `Date` (microseconds are lost).

### Pattern 4: Audit log (D-17)
```sql
CREATE TABLE public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  entity_type public.entity_type NOT NULL,
  entity_id uuid NOT NULL,            -- no FK: four tables, as grants.target_id; history outlives a detach
  action text NOT NULL CHECK (action IN ('entity.update','entity.confirm','entity.unconfirm','entity.image',
          'address.change','link.send','link.copy','invitation.reissue','invitation.address',
          'invitation.create','editor.detach','identifier.reveal',
          'answers.write','nominations.write')),  -- last two reserved for 208.1 act-as
  fields text[] NOT NULL DEFAULT '{}', -- column names only, never values
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_admin_audit_log_entity ON public.admin_audit_log (project_id, entity_type, entity_id, created_at DESC);
-- + index on actor_id (lint-schema unindexed-FK advisor)
ALTER TABLE ... ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_audit_log TO authenticated;
CREATE POLICY admin_read_audit ON public.admin_audit_log FOR SELECT TO authenticated
  USING ((SELECT user_can('project', project_id, 'project.edit_entities')));
```
Writers: `private.audit_record(...)` SECURITY DEFINER that stamps `actor_id := auth.uid()` (for invoker RPCs, the verified caller) and refuses a NULL actor; a service-role-only `public.admin_audit_record(p_actor, …)` (or the service-role SQL functions themselves) for Edge-Function operations, where the actor is the user id `getUser()` verified. Retention: none automatic in 208 (rows hold ids only); cascade with the project; entity deletion keeps history (no FK). The "short history" read can be a plain RLS select from the admin's client, or part of `admin_contestant_account` if actor emails are shown (actor email is an admin's address; showing it to fellow project admins is reasonable but is Open Question 4).

### Pattern 5: Identifier mask that cannot throw (D-09)
Recommended spec: `{ "keepStart": 7, "keepEnd": 1, "mask": "***" }`, applied as:
- NULL/blank → `''`;
- `length(v) >= keepStart + keepEnd + 1` → `left(v, keepStart) || mask || right(v, keepEnd)` (a fixed mask hides the length);
- otherwise → `mask` alone.

For a Finnish identity code `010190-123X` (11 chars) this renders `010190-***X`; for an opaque 40-char `sub` it renders its first 7 and last 1 characters around `***`. Write it as a pure `LANGUAGE sql IMMUTABLE` function using only `left`, `right`, `length`, `coalesce`, `greatest` — never `substr(v, a, b)` with a computed count (a negative count raises `negative substring length not allowed`) and never a plpgsql `EXCEPTION` block (one subtransaction per row across the whole page). Clamp spec values in SQL (`greatest(0, least(keepStart, 64))`) and fall back to the default spec when `p_mask` is not an object of the expected types, so a malformed configuration cannot throw either. pgTAP: NULL, `''`, 1 char, exactly `keepStart+keepEnd` chars, 11-char codes with every century sign (`+`, `-`, `A`–`F`, `U`–`Y`) [ASSUMED: the 2023 century-sign extension], 1000 chars, multibyte, malformed specs.

Config location: an optional `identityMatchMask` field on the provider config (`identity-callback/claimConfig.ts` `PROVIDER_CONFIGS` and frontend `AuthConfig`, held equal by `claimConfigAgreement.test.ts`) gives the per-provider default; an optional Edge env `IDENTITY_MATCH_MASK` (JSON) overrides it per deployment, sent by Terraform from an optional attribute of the `identity_provider` object in `infra/modules/supabase/function-secrets.tf`. Read it **without** `requireEnv` (optional; `assert:edge-function-env` derives the required set from `requireEnv` calls only). The Edge Function passes the resolved spec to every SQL function that masks.

### Pattern 6: Sign-in link for the admin (D-11)
`admin_link_request(p_project_id, p_entity_type, p_entity_id, p_user_id, p_actor, p_kind 'send'|'copy')` (service-role only) decides:
- the entity has an editor grant for `p_user_id` whose address is confirmed and not a placeholder → `{email, mail:'recovery'}`;
- no such grant and an open, unexpired **email** invitation on the entity → `{email, mail:'sign-in'}`;
- otherwise (code invitation, IdP-only placeholder account, nothing) → null with a reason word the UI can show;
then takes `private.email_link_slots_take(project, email)` (the same slots the anonymous path takes, so mailed and copied links — and the contestant's own requests — share one throttle) and writes the audit row (`link.send`/`link.copy`, no link). The Edge Function then mints exactly as `linkIssue.ts:182-201` does (`createPasswordlessUser`+`magiclink` for sign-in, `recovery` for an account), builds the link with `app: 'contestant'`, and either mails it in the recipient's locale (`preferred_locale`, else project default) or returns it once in the response. A failure after the slot was taken calls `invitation_link_release`. The token is single-use, its expiry is `[auth.email] otp_expiry = 3600` (`config.toml:267`), and a later link of either kind stops an earlier unopened one (`506-invitation-rpcs.sql:1030-1035`).

### Pattern 7: URL-driven admin list load
```ts
// routes/admin/(protected)/contestants/+page.server.ts — sketch
export async function load({ fetch, locals, url }) {
  const query = parseContestantListQuery(url.searchParams);   // pure, unit-tested; clamps page, whitelists tab/filters
  const page = await createAdminWriter({ fetch, locals }).listContestants(query);  // invokes contestant-admin 'list'
  return { query, page };   // one page only; never the session
}
```
Tab change: `goto(buildListUrl({ ...query, tab, page: 1 }), { keepFocus: true, noScroll: true })`. Search is a GET `<form>` (works without JS, URL holds `q`). Admin pages are not under `(located)`, so reading `url` here is intended.

### Anti-Patterns to Avoid
- **Showing or searching the raw `auth.users.email` of an identity-provider account.** It is `<identity_match_value>@bank-auth.placeholder` — the full unmasked identifier. Treat placeholder addresses as "no address" everywhere (list, search, summary, mails, link eligibility) and refuse an admin address change **to** the placeholder domain.
- **`col::text ILIKE` on localized jsonb** (matches `"fi"`, `"en"` keys) and **`ILIKE '%' || q || '%'`** without escaping (`%`/`_` in a query). Use `jsonb_each_text` values and `strpos(lower(h), lower(q)) > 0`.
- **A second mask implementation in TS** for display. Display the string SQL returned.
- **Version through `new Date()`.** Keep the PostgREST string.
- **Putting the gate after the form read** in an action (`requireAdminAction` must be first; `requireAdminAction.ts:25-27`).
- **Logging a copied link, a token hash, an address or the full identifier** (follow `linkIssue.ts:246-252`'s `describeFailure`).
- **Returning the full identifier from the list or summary**; only `reveal` returns it, one value, audit-logged.
- **Extending `get_entity_user_data` to admins** for this phase's admin page — read the admin page's entity through the admin's own RLS (project admins can select entities) and keep `get_entity_user_data` the contestant's read (208.1 decides its own read).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Authority decision | A TS check of the `grants` claim | `user_can` via the caller's client (`callerMayOnProject`, moved to `_shared/`) | The matrix lives once in the DB (`send-email/callerAuthority.ts:1-10`) |
| Admin page admission | A new layout check | The existing `(protected)/+layout.server.ts` | Already covers candidate / other-project admin |
| Action gate | Inline session/role checks | `requireAdminAction` first | 401/403 split already agreed across 8 sites |
| Link minting & URL | String concatenation | `generateLink` + `buildSignInLink` + `confirmPageUrl` | Redirect allowlist, locale prefix, `app` map, token type rules (`signInLink.ts`) |
| Mail rendering | New HTML assembly | `mailTemplates.ts` renderers + `account_access_mail_settings` overrides | Escaping, 7 locales, project app name |
| Throttle | A new counter | `private.email_link_slots_take` / `invitation_link_release` | D-11 shared throttle; advisory-locked |
| Invitation create | Direct inserts | `create_invitations` (code returned once) inside `admin_replace_invitation` | RLS map, code hashing, nominations |
| Tabs | A new tab widget | `lib/components/tabs` + `tabPanelAttributes` | APG keyboard model, tested in Phase 200 |
| Confirm dialogs | Ad-hoc `<div>` modals | `lib/components/modal` / `buttonWithConfirmation` | Focus trap, top-layer, `openDialogs` registry (FIX-08) |
| Axe scans | Custom axe builder | `declareLightAndDarkScans` (`themedAxeScans.ts`) | Same gate for every family |
| Test users | SQL inserts | `SupabaseAdminClient.forceRegisterAdmin/forceRegisterUser`, `OTHER_PROJECT_ID` (as `admin-account-flows.spec.ts:325-341`) | Proven fixtures for both refusal personas |

## Seams Phase 208 Must Leave for 208.1 (note only — do not plan)

1. **Entity read keyed on the user's grants.** The entity layout server load takes membership from the user-level `entities` list and reads via `get_entity_user_data`, which filters `private.caller_entity_ids` (editor grants) — an admin holds none. 208.1 needs a variant keyed on an entity id with admin authority. 208 should not hard-wire new behaviour into `get_entity_user_data` beyond adding `updated_at`.
2. **Lock bypass already exists in the DB for admin grants**: `upsert_answers` skips OV002 for `project.edit_entities` holders; `set_entity_nominations` skips OV002/OV006 for `project.edit_nominations`; project-scope policies ignore `project_contestant_editing`; storage project-scope writes ignore the lock. D-32 needs no DB change for writes; only the Contestant App's own gates/banners.
3. **Version guard**: once `upsert_answers` and the property write carry `p_expected_version` (this phase), act-as reuses them unchanged (D-36).
4. **Audit**: keep `action` values `answers.write` / `nominations.write` reserved and the insert helper generic over action + fields, so 208.1 logs act-as writes without a schema change.
5. **Context**: `contestantContext` and `EntityUserDataState` should keep taking the entity as an argument (they already do: `saved.entity.{type,id}`), so 208.1 can pass an admin-chosen entity.
6. **Admin contestant page** route is the act-as entry point ("Open in Contestant App"); reserve space in the page layout, add no button in 208.

## Runtime State Inventory

Not a rename/refactor phase. One runtime-state note: the access token's `grants` claim is a snapshot. After a **detach**, the database refuses the detached user at once (`user_can` reads `public.grants` live), but the user's app-entry gates read the claim until the token refreshes (default JWT expiry). The E2E must assert the database refusal and a fresh sign-in, not an instant UI change on an open session.

## Common Pitfalls

### Pitfall 1: The placeholder address leaks the identifier
**What goes wrong:** The email column / search / summary shows `010190-123X@bank-auth.placeholder` or `<sub>@bank-auth.placeholder`.
**Why:** IdP accounts are created on `placeholderEmailFor(matchValue)` (`_shared/placeholderEmail.ts:24-26`).
**How to avoid:** One SQL predicate `private.is_placeholder_email(text)` (domain `bank-auth.placeholder`), held equal to the two TS copies by extending the existing agreement test (`placeholderEmail.test.ts` header: "ONE DOMAIN, TWO COPIES" becomes three). Null the address in every admin read; exclude it from the haystack; refuse it as a new address.
**Warning signs:** a pgTAP/E2E row for an IdP user whose email cell is non-empty.

### Pitfall 2: `private.identity_match_values` is unreadable even by `service_role`
**What goes wrong:** An Edge Function query `from('identity_match_values')` (wrong schema anyway) or a service-role SQL select fails with permission denied.
**Why:** `REVOKE ALL … FROM PUBLIC, anon, authenticated, service_role` (`506:1314-1320`).
**How to avoid:** Read it only inside SECURITY DEFINER functions owned by the migration role.

### Pitfall 3: D-15's row version refuses saves on disjoint fields
**What goes wrong:** An admin toggles `confirmed` or fixes a name; the contestant's next answer autosave (Phase 205) is refused with OV007 though nobody touched that answer. Equally, every one of the contestant's own answer writes bumps `updated_at` (`set_updated_at` fires on every UPDATE), so the next write must carry the version the previous write returned.
**Why:** `updated_at` is one per row; D-15 locks it as the version.
**How to avoid:** (a) every write returns the new `updated_at` and `EntityUserDataState` stores it before the next queued write runs (writes are already serialized by `#enqueue`); (b) on OV007 the autosave status shows a distinct "changed elsewhere" state, the draft is **kept** (never cleared), the entity is reloaded (`reloadEntityData`, which must now carry `updated_at`), and one user action re-saves; (c) FIX-05's refresh on every in-entity navigation refreshes the version, so the window is the time on one page. Flag the UX to the operator (Open Question 2).
**Warning signs:** autosave "failed" states in contestant specs after any admin write; the contestant's second consecutive autosave refused (version not chained).

### Pitfall 4: Contestant write-path change ripples through most of the suite
**What goes wrong:** Changing `upsert_answers`'s signature/return or the property write breaks `perm-candidate-editing`, `perm-organization-editing`, `contestant-journey`, autosave specs, a11y scans, and `tests/tests/fixtures/contestant/perm-candidate-editing.ts` (which calls `upsert_answers`), plus pgTAP files 19, 33, 36, 55.
**How to avoid:** Change `upsert_answers` by `DROP FUNCTION … ; CREATE …` with the new required `p_expected_version timestamptz` (PostgREST resolves overloads by named arguments — do not leave a 4-arg overload beside a 5-arg one), return `{ "answers": …, "updated_at": … }`, regenerate `packages/supabase-types`, update every caller in the same plan, and close the plan with a `--project perm-closed-project` covering run (STATE Phase 198: covers 129 of 130 projects, ~42 min here).

### Pitfall 5: Organizations have several editors; one user may edit several entities
**What goes wrong:** A one-email-per-row model; detach without naming the user; "account state" undefined for a party with two accounts.
**Why:** Only candidates are limited to one editor (`idx_grants_one_candidate_editor`, `300:36-40`).
**How to avoid:** Model `accounts: Array<…>` per row; list shows the first address + "+n"; search matches any; the page lists each account with its own summary and actions; detach takes `(entity, user)`.

### Pitfall 6: Code invitations have no address and no retrievable code
**What goes wrong:** "Send/copy sign-in link" offered for a code invitation; "show the code" impossible (only `code_hash` is stored, `305:120-123`).
**How to avoid:** For a code invitation show "open / claimed / expired"; "re-issue" deletes the unclaimed row and creates a new code shown **once** in the action result; offer "invite by address" instead.

### Pitfall 7: Expired unclaimed invitations still hold the unique slot
**What goes wrong:** Re-inviting the same address after expiry fails with 23505.
**Why:** `invitations_email_target_key` covers unclaimed rows regardless of `expires_at` (`305:150-154`).
**How to avoid:** `admin_replace_invitation` deletes the old unclaimed row and inserts the new one in one transaction under the caller's RLS.

### Pitfall 8: Address change edge cases
- New address already used by another account → refuse before calling the auth API (lower-cased compare in a service-role SQL check) and also handle the auth API's error (Assumption A2).
- Address change for an IdP account moves it off the placeholder; `identity_account_find` still finds it by match value (`506:1377-1410`), so bank sign-in keeps working — assert in E2E only if the IdP projects are in the covering run.
- Pending self-service change (`email_change` columns) should be cleared/overridden; verify with the auth API's behaviour (Assumption A2).
- Notice mails go to **both** addresses in the recipient's locale; neither contains a link; a failed mail does not roll back the change but is reported to the admin.
- The change does not sign the user out; their sessions keep working.

### Pitfall 9: SvelteKit form actions called directly in E2E
Direct POSTs to `?/action` need an `Origin` header equal to the app origin (CSRF check) and `x-sveltekit-action: true` to get the JSON action result. The refusal assertions are `401` (no session) / `403` (candidate, other-project admin) per `requireAdminAction`.

### Pitfall 10: `assert:*` gates that name functions and env
New Edge Function → add to `PROJECT_SCOPED_EDGE_FUNCTIONS` (`assert-project-scoped-queries.mjs:298`), keep npm pins equal (`edgeFunctionPins.test.ts`), decide `verify_jwt` (recommend no `config.toml` entry, as `send-email`, so the gateway verifies the user JWT) and check `assert-hosted-settings-parity.mjs` accepts it, add to the warm loop in `.claude/cloud-environment/setup.sh` (infra file, exempt from hygiene), and to the hosted probe only if wanted. `deno check .` in `apps/supabase/supabase/functions` covers the new directory.

### Pitfall 11: The audit write must not be skippable
If the audit row is written by the frontend after a successful RPC, a crash between the two loses it. Write it inside the same SQL transaction as the change (invoker RPCs) or inside the service-role SQL function the Edge Function calls before acting (reveal, link). For the auth-API address change (not transactional with SQL), write the audit row immediately after the auth update succeeds, and on audit failure report an error to the admin and log (no personal data).

### Pitfall 12: Base dataset additions shift counts
Reserved rows added to `packages/dev-seed/src/templates/e2e/base.ts` must be **unconfirmed** (voters never see them) and must not change any spec that counts base entities (dev-seed template tests, contestant entity-selection counts if granted). Give them their own external-id stems (`test-e2e-base-ca-admin-contestants-*`, `test-e2e-base-or-admin-contestants`).

## Code Examples

### Edge Function gate (copy `send-email`'s order)
```ts
// Source: apps/supabase/supabase/functions/send-email/index.ts:73-121
const callerClient = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), {
  global: { headers: { Authorization: authHeader } }
});
const { data: { user }, error } = await callerClient.auth.getUser();
if (error || !user) return jsonAnswer({ error: 'unauthenticated' }, 401);
if (!(await callerMayOnProject(callerClient, body.project_id, 'project.edit_entities')))
  return jsonAnswer({ error: 'forbidden' }, 403);
if (!isDeploymentProject(body.project_id, requireEnv('PUBLIC_PROJECT_ID', Deno.env.get('PUBLIC_PROJECT_ID')?.trim())))
  return jsonAnswer({ error: 'bad-request' }, 400);
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
// operations get { admin, actorId: user.id, mask: resolvedMaskSpec } — the actor comes from getUser, never the body
```

### Admin address change (existing proven call)
```ts
// Source: account-access/index.ts:478-483 (restoreAddress)
const { error } = await admin.auth.admin.updateUserById(userId, { email: newEmail, email_confirm: true });
```

### Frontend refusal mapping (extend the existing table)
```ts
// Source: supabaseDataWriter.ts:175-182
export const REFUSAL_CODES = { ..., nominationsLocked: 'OV006', entityChanged: 'OV007' } as const;
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Support fixes in the Supabase dashboard | Admin App contestant pages | This phase | Audit trail, no dashboard access needed |
| Last-write-wins on entity row | Row-version guard (OV007) like NOM-09 | This phase | Contestant write path changes |
| `send-email`-local authority helper | `_shared/callerAuthority.ts` | This phase (second consumer) | Move as its header instructs |

**Deprecated/outdated:** none relevant. The legacy anon/service-role keys are retired (OPS-01); use `publishableKey()`/`secretKey()` from `_shared/apiKeys.ts`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `auth.admin.generateLink` magiclink/recovery tokens are single-use and expire after `otp_expiry` (3600 s here) | Pattern 6, D-11 | Copied link could be reused / outlive the stated expiry; E2E should open a copied link twice and assert the second fails |
| A2 | `auth.admin.updateUserById(id, { email, email_confirm: true })` refuses an address another account holds (error code such as `email_exists`), updates the email identity so password sign-in works with the new address, and clears a pending self-service change | Pitfall 8 | Duplicate accounts or broken sign-in; mitigate with the SQL pre-check and an E2E sign-in with new/old address |
| A3 | `supabase functions serve identity-callback …` in the wrapper serves every function in the directory (evidence: `account-access` specs pass inside wrapper runs) and the new function gets its env from the same edge env file | Environment, Validation | New function 404s during E2E; verify with the first targeted run (OPTIONS probe as in `setup.sh:75-81`) |
| A4 | Finnish identity codes since 2023 may carry century signs `+`, `-`, `A`–`F`, `U`–`Y` | Pattern 5 tests | Only affects pgTAP vectors; mask is format-agnostic anyway |
| A5 | A single SQL page query over several thousand entities with joins to grants/users/invitations/nominations and an in-memory `strpos` filter answers well under 200 ms | Pattern 2 | Slow list; measure with a 5k seeded set via `EXPLAIN ANALYZE` in a plan task, add a trigram index only if needed |
| A6 | A project editor (in `ADMIN_GRANTS`) should have the same contestant-support powers as a project admin (`project.edit_entities`) | Access | If the operator wants admins only, gate operations on `project.manage_editors` instead |
| A7 | Showing an admin's email as the actor in the history is acceptable to fellow project admins | Pattern 4 | Use "an administrator" / "you" instead |

## Open Questions (RESOLVED)

All seven were resolved by the orchestrator's planning resolutions; each entry names the plans that carry its answer.

1. **RESOLVED — "Service-role path" for reads (D-06/D-08).** Service-role-only SQL behind the new `contestant-admin` Edge Function, following the wording (208-03 contract and shared modules, 208-04 SQL, 208-06 function).
   - Known: the list, summary and reveal read `auth.users`/`private.*`; D-08 routes such reads through a service-role route.
   - Unclear: whether an `authenticated`-callable definer RPC with an in-body `user_can` check would satisfy the operator (it is "enforced in the database" per D-18 and saves an Edge hop).
   - Recommendation: follow the wording — service-role-only SQL behind `contestant-admin`. Revisit only if the operator asks.
2. **RESOLVED — D-15 on disjoint fields (Pitfall 3).** Guard accepted as locked with the keep-draft / "changed elsewhere" / reload / one-action re-save UX, flagged to the operator (208-05, 208-07; flag recorded in 208-05 and 208-11 SUMMARYs). The locked rule refuses a contestant's answer autosave after any admin write to the row. Recommend the "keep draft, reload, one-press re-save" UX and confirming it with the operator during planning; no alternative versioning is proposed because D-15 is locked.
3. **RESOLVED — Organizations with several accounts:** the list shows the first account's address and "+n"; the page lists every account with its own summary and actions (208-04, 208-08, 208-10). Original note: list presentation ("first + n") and per-account actions are a recommendation, not a decision.
4. **RESOLVED — History actor display:** the acting admin's address is shown to fellow project admins; a deleted actor reads as null (208-04, 208-10). Original note: admin email vs "an administrator" (A7).
5. **RESOLVED — TOU-F01:** out of scope; the todo stays open and the SUMMARY says so (208-10, 208-11). Original note: **TOU-F01** (`.planning/todos/pending/2026-10-06-172-admin-confirm-requires-editor-acceptance.md`): D-14's confirmation dialog "says what voters will see"; the todo asks for a warn-or-refuse when no editor accepted the terms. Not in 208's decisions — the planner should either add the warning text to the dialog (cheap, app-only) or leave the todo open and say so.
6. **RESOLVED — Default mask** confirmed as `{keepStart: 7, keepEnd: 1, mask: '***'}`, attribute `identity_provider.identity_match_mask` → `IDENTITY_MATCH_MASK` (208-01, 208-03). Original note: **Default mask** `{keepStart: 7, keepEnd: 1, mask: '***'}` (renders `010190-***X`) is proposed; confirm, and confirm the Terraform attribute name (`identity_provider.identity_match_mask` → `IDENTITY_MATCH_MASK`).
7. **RESOLVED — Many elections:** one nomination column per election in a labelled, focusable, horizontally scrollable region; only the filtered election's column when a filter is set (208-08, 208-09). Original note: recommend one nomination column per election inside a horizontally scrollable, focusable region (`tabindex="0"`, labelled) and, when an election filter is set, only that election's column.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, tests | ✓ | v24.21.0 | — |
| Docker + local Supabase | pgTAP, `db:types`, schema equivalence, E2E | ✗ at research time (not started at boot) | — | `openvaa-stack-up` (under the E2E lock) |
| Supabase CLI | `supabase test db`, functions serve | ✓ (`node_modules/.bin/supabase`) | workspace | — |
| Deno | `deno check .` | ✓ (`node_modules/.bin/deno`) | 2.9.6 | — |
| Playwright | E2E | ✓ | ^1.63.0 | `yarn playwright install` if browsers missing |
| flock | E2E lock | ✓ | /usr/bin/flock | — |

**Missing dependencies with no fallback:** none. **With fallback:** Docker/Supabase via `openvaa-stack-up`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest ^5.1.1 (frontend, `apps/supabase` Edge pure modules); pgTAP via `supabase test db`; Playwright ^1.63.0 + axe |
| Config files | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/*.test.sql`, `tests/playwright.config.ts` |
| Quick run (frontend) | `cd apps/frontend && npx svelte-kit sync && yarn test:unit -- src/lib/admin src/routes/admin src/lib/contexts/contestant src/lib/api/adapters/supabase` |
| Quick run (Edge) | `yarn workspace @openvaa/supabase test:unit` and `cd apps/supabase/supabase/functions && npx deno check .` |
| pgTAP | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && yarn workspace @openvaa/supabase test:db'` (check `supabase_migrations.schema_migrations` first) |
| Static gates | `TURBO_ENV_MODE=loose yarn lint:check`, `yarn workspace @openvaa/frontend check`, `yarn check:schema-equivalence`, `yarn db:lint:sql` |
| Targeted E2E (admin) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-NN-<name> --no-db-reset --no-watch --project admin-contestants'` |
| Covering E2E (contestant path / SC2 / both chains) | same wrapper with `--project perm-closed-project` |
| Full suite (phase end) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-full --no-db-reset --no-watch` after a DB reset that applies the new migration(s) |

### Phase Requirements → Test Map
| Req / Decision | Behavior | Test Type | Automated Command / File | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ADMIN-04 SC1, D-02/D-03/D-06 | List per tab, 50/page, URL state, open a contestant | E2E | `admin-contestants.spec.ts` "lists candidates and parties by tab, pages, and opens one" | ❌ Wave 0 |
| D-05 | Search matches name, email, masked id, external_id, election symbol; not party/constituency names | pgTAP + E2E | `66-admin-contestant-page.test.sql`; E2E search by symbol and by masked id | ❌ |
| D-06 | Filters (state, confirmed, election, constituency); page size 50; total | pgTAP + unit | `66-…`; `lib/admin/contestants/listQuery.test.ts` | ❌ |
| D-09 | Mask never throws; renders `010190-***X`; placeholder email never shown | pgTAP + unit | `65-identity-mask.test.sql`; Edge `identityMask.test.ts` (spec parse) | ❌ |
| D-09 reveal | Full value only via reveal; audit row | pgTAP + E2E | `66-…`; E2E reveal + history row | ❌ |
| D-07 | Support summary fields | E2E + Edge unit | spec; `contestant-admin/*.test.ts` | ❌ |
| D-10 | Address change confirmed at once; notice to both; refused when taken / placeholder | Edge unit + E2E | E2E sign-in with new address, mails in Mailpit for both, refusal for taken | ❌ |
| D-11 | Send/copy link by account state; single use; shared throttle; audit without link | Edge unit + pgTAP + E2E | `admin_link_request` pgTAP; E2E copy → open → second open fails; send-then-copy inside 60 s refused | ❌ |
| D-08 invitations | Open/claimed/expired state; re-issue; change address of unclaimed | pgTAP + E2E | `67-admin-entity-writes.test.sql`; E2E | ❌ |
| D-12 | Detach removes only the grant; DB refuses detached user; IdP does not recreate | pgTAP + E2E | `67-…` (incl. `identity_entity_find_or_create` → `gone`) | ❌ |
| D-13/D-14 | Names editable on confirmed entity; confirm both ways behind dialog | pgTAP + E2E | `67-…`; E2E | ❌ |
| D-15 admin | Stale admin save → OV007, told + shown current | pgTAP + E2E | `68-entity-version-guard.test.sql`; E2E two contexts | ❌ |
| D-15 contestant | Profile save and autosave carry version; chained; stale → refusal keeps draft | unit + pgTAP + E2E | `entityUserDataState.svelte.test.ts`, `answerAutosave.svelte.test.ts`, `68-…`; E2E admin edit then contestant autosave | ✅ files exist, cases ❌ |
| D-17 | One row per action, fields not values; readable by project admins only | pgTAP + E2E | `64-admin-audit-log.test.sql` (RLS: candidate/other-project admin read nothing; no API insert) | ❌ |
| D-18 / SC3 | Candidate and other-project admin refused: pages, form actions (401/403), Edge Function (401/403), RPCs (42501) | E2E + pgTAP + unit | spec "refuses a candidate…", "refuses another project's admin…"; `07-rpc-security` census; `requireAdminAction` tests | ❌ |
| SC2 / FIX-05 | Contestant on a question page sees admin's name change after next in-entity navigation | E2E | spec with two browser contexts | ❌ |
| WCAG | Axe light+dark: list (each tab, empty, search no-results), contestant page, each dialog | E2E | `declareLightAndDarkScans` entries in the spec | ❌ |
| i18n | 7 catalogues complete | unit | `apps/frontend/src/lib/i18n/tests/translations.test.ts` | ✅ |

### Sampling Rate
- **Per task commit:** the quick vitest / deno / pgTAP subset the task touches.
- **Per plan:** red-first then green targeted E2E for every new/rewritten test (`--project admin-contestants`); a plan touching the contestant write path ends with `--project perm-closed-project`.
- **Phase gate:** one full-suite run, judged against the last full run with summed deltas.

### Baseline for deltas
Last full run on disk: `tests/e2e-runs/merge-kit3-full` — 872 expected, 0 unexpected, 0 flaky, 0 skipped, wrapper exit 0, head `5808a4e68` (SvelteKit 3 merge; later than STATE.md's `waveB-final-full`, same count). Each plan records its project test-count deltas against it.

### Wave 0 Gaps
- [ ] `tests/tests/specs/admin/admin-contestants.spec.ts` + fixtures under `tests/tests/fixtures/admin/`
- [ ] Playwright project `admin-contestants` (leaf, `dependencies: ['data-setup-base']`, empty or admin storage state per test, `testMatch` anchored to its file, `fullyParallel: false`) and its entry in `PERM_CHAIN_ANCHOR` (`tests/playwright.config.ts:277-294`) with the config's written rationale comment; it must not be collected by `admin-access`/`admin-account-flows`
- [ ] Reserved base rows in `packages/dev-seed/src/templates/e2e/base.ts` (unconfirmed candidate(s) with nominations in ≥2 elections, an organization, one with an IdP-style account via `app_metadata.identity_match_value`)
- [ ] pgTAP 64–68 (renumber at execution to highest + 1)
- [ ] Edge unit tests under `functions/contestant-admin/`
- [ ] `apps/frontend/messages/*/adminApp.contestants.json` × 7 + `project.inlang/settings.json`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Supabase Auth; `safeGetSession` (verified) on the frontend; `getUser()` in the Edge Function |
| V3 Session Management | yes | No session minted for a contestant (copied link is a normal one-time token); address change does not touch sessions |
| V4 Access Control | yes | `ADMIN_GRANTS` admission + `requireAdminAction` + `user_can(project.edit_entities)` in DB/Edge; RLS on invitations/entities/audit; definer functions service-role-only or self-checking |
| V5 Input Validation | yes | Edge `contract.ts` parsers (uuid/email/length bounds as `account-access`); SQL argument checks raising 22023; whitelisted columns in `admin_update_entity` |
| V6 Cryptography | no new | Token minting by the auth service; nothing hand-rolled |
| V7 Error/Logging | yes | `describeFailure` (name/code only); no address, link, token or identifier in logs; audit log holds ids and field names only |
| V8 Data Protection | yes | One page at a time; masked identifier; reveal audit-logged; placeholder addresses never shown; copied link returned once and not stored |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Other-project admin calls the Edge Function or RPC with its own token | Elevation | `user_can` on the deployment project + `isDeploymentProject`; pgTAP + E2E refusals |
| Candidate posts to an admin form action | Elevation | `requireAdminAction` first (403) |
| Caller supplies `actor` in the body to forge audit rows | Spoofing/Repudiation | Actor from `getUser()` / `auth.uid()` only |
| Bulk scraping of addresses/identifiers | Information disclosure | Page size fixed at 50 server-side; no export; masked id; per-request gate |
| Copied link leaks (screen share, logs) | Information disclosure | Warning dialog; single-use; normal expiry; never logged; later link revokes earlier |
| Link-request flooding of a victim's inbox by an admin | DoS | Shared `email_link_slots_take` throttle |
| Address change to an address on the placeholder domain (account takeover of another IdP identity) | Spoofing | Refuse placeholder-domain addresses |
| Lost update between admin and contestant | Tampering | OV007 version guard |

## Suggested Plan Decomposition (for the planner; discretionary)

1. **DB foundation** — audit table + helpers, mask fn, `is_placeholder_email`, service-role page/account/link/reveal functions, `admin_update_entity` (OV007), `admin_detach_entity_editor`, `admin_replace_invitation`; migration 00013; pgTAP 64–67; census update; `db:types`.
2. **Contestant version guard** — `upsert_answers` (DROP/CREATE, required version, `{answers, updated_at}`), property-write RPC, `get_entity_user_data` + `updated_at`; writer + `EntityUserDataState` chaining + OV007 UX in profile/autosave; pgTAP 68; migration 00014; covering `perm-closed-project` run.
3. **`contestant-admin` Edge Function** — `_shared/` moves (callerAuthority, signInLink, mailTemplates + notice templates ×7), contract, operations, mask config, guards/config updates; vitest + deno check.
4. **Admin list page** — routes/constants, column map, URL query module, table, Tabs, search/filters/pager, home entry, catalogues ×7.
5. **Admin contestant page** — summary, accounts, invitations, actions + dialogs (copy warning, detach, confirm), fields form with version guard + image upload, history, reveal.
6. **E2E** — project, base rows, SC1–SC3 + D-10/D-11/D-12/D-15 proofs + axe scans; red-first per test; phase-closing full run (DB reset first).

Plans 2 and 3 can run in parallel after 1; 4 after 3; 5 after 2–4; E2E tests can be written alongside 4–5 with their red halves shown before each fix commit.

## Sources

### Primary (HIGH confidence — read in this session)
- `apps/frontend/src/routes/admin/(protected)/+layout.server.ts`, `+layout.ts`, `+layout.svelte`, `+page.svelte`, `question-info/*`
- `apps/frontend/src/lib/server/admin/requireAdminAction.ts`, `requireAdminIdentity.ts`, `requireVerifiedAdmin.ts`
- `apps/frontend/src/lib/api/adminWriter.ts`, `adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `adapters/supabase/dataWriter/supabaseDataWriter.ts`
- `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts`, `lib/contestant/utils/answerAutosave.svelte.ts`, `entityDependency.ts`, contestant entity layout
- `apps/frontend/src/lib/auth/roles.ts`, `lib/routes/route.ts`, `lib/components/tabs/*`, `messages/README.md`
- `apps/supabase/supabase/schema/102, 104, 109, 300, 301, 302, 303, 305, 400, 503, 506`, `migrations/00012`, `config.toml`, `tests/database/07-rpc-security.test.sql`, `apps/supabase/README.md`
- `apps/supabase/supabase/functions/account-access/{index,contract,linkIssue,mailTemplates,signInLink}.ts`, `send-email/{index,callerAuthority}.ts`, `identity-callback/{claimConfig,appMetadata,index}.ts`, `_shared/placeholderEmail.ts`
- `tests/playwright.config.ts`, `tests/tests/specs/admin/*.spec.ts`, `tests/tests/utils/{adminCredentials,themedAxeScans}.ts`, `tests/scripts/e2e-run.sh`, `tests/e2e-runs/merge-kit3-full/results.json`
- `infra/modules/supabase/function-secrets.tf`, `scripts/assert-project-scoped-queries.mjs`, `scripts/assert-edge-function-env.mjs`
- `.planning/workstreams/contestant-production/{STATE,ROADMAP,REQUIREMENTS}.md`, `208-CONTEXT.md`, `.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md`, `.planning/todos/pending/2026-10-08-…`, `2026-10-06-172-…`

### Secondary (MEDIUM)
- PostgreSQL READ COMMITTED UPDATE re-check semantics — postgresql.org/docs/current/transaction-iso.html [CITED, from training knowledge of the official docs; not fetched this session]

### Tertiary (LOW)
- Supabase auth admin API behaviours A1, A2 — training knowledge; the calls themselves are verified in-tree.

## Metadata

**Confidence breakdown:**
- Codebase map (gates, schema, write paths, E2E wiring): HIGH — read directly with line evidence.
- Service-route design: MEDIUM — a recommendation built on in-tree patterns (`send-email`, `recovery_link_request`).
- Version guard UX on the contestant side: MEDIUM — mechanism certain, UX needs operator confirmation.
- Auth admin API edge behaviour: LOW–MEDIUM — Assumptions A1/A2, to be proven by E2E.

**Research date:** 2026-12-02
**Valid until:** 2027-01-01 (stable tree; re-check migration and pgTAP numbering at execution)
