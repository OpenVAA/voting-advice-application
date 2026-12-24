# Phase 262: Tenancy Data Model and Lifecycle - Research

**Researched:** 2026-12-13
**Domain:** PostgreSQL schema, RLS, definer RPCs and operator SQL scripts in `apps/supabase/` and `infra/scripts/`
**Confidence:** HIGH for what the tree holds today (read with file:line); MEDIUM for the recommended design (nothing was executed: no stack was started, no SQL was run, no test was run in this session)

There is no CONTEXT.md for this phase, so nothing below is a locked user decision. Every design choice is a recommendation; the ones the operator should confirm are in the Assumptions Log.

## Summary

The phase is database work only, and it can close on this branch without waiting for XC-4. The key finding is that the two things "suspended" must do already have a single choke point each in SQL. Voter visibility goes through `public.project_open_for_voters` (`301-auth-functions.sql:363`), which every anon read policy calls (26 uses in `302-rls.sql`, 3 in `400-storage.sql`) and which the frontend adapter already asks to tell a closed project from an open one (`supabaseDataProvider.ts:124`). Contestant writes go through `private.project_contestant_editing` (`301:709`), which thirteen policies and four RPCs ask. Adding `AND p.status = 'active'` to those helper bodies makes a suspended project closed to voters and locked to contestants with no frontend change. The adapter's existing closed-project answer (`voterApp: false`, maintenance page) then fires today, and XC-4's `projectClosed` will be derived from the same RPC when it arrives.

XC-4 is not implemented anywhere yet. On `origin/akita-ship-wip` (`bd439c851`) it exists only as a ticked decision in `.planning/reviews/akita-ship-wip-OPENVAA-REVIEW.md:201`; `git grep projectClosed` over `apps packages tests` on that branch finds nothing. So there is no code to copy and nothing to reimplement.

The rest is new objects: two enums, two columns on `projects`, three columns on `private.deployment_settings`, one table `project_domains` with its triggers and policies, one anon-callable lookup function, one private project-seeding function shared by a public RPC and the bootstrap, one status RPC, and one operator script. One appended migration carries all of it (provisional number `00029`).

**Primary recommendation:** change the bodies of the three existing project-state helpers and `storage_path_can` to require `status = 'active'`; put `project_domains` and the lookup in a new `306-project-domains.sql` and the RPCs in a new `510-tenancy-rpcs.sql`; make `private.project_create` the one seeding function, called by `public.create_project` (definer, authority-checked) and by a new `infra/scripts/bootstrap-project.sql` (owner connection, no `auth.uid()`).

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TEN-01 | `project_domains`: unique host, kind, one primary per project, `verified_at`; one lookup function; anon cannot read; account and global admins write; subdomain label validated with a reserved list | § Schema findings 1; Pattern 1 and 2; Pitfalls 2, 3, 4 |
| TEN-02 | One create-project RPC: name, default locale, locale subset, seeded `app_settings`, primary subdomain | § Schema findings 2; Pattern 3; Assumptions A2, A3 |
| TEN-03 | Status `active`/`suspended`/`archived`, separate from `open_for_voters`; suspended is closed to voters and refuses contestant writes; archived resolves at no host; changes need `account.manage_projects` | § Schema findings 3; Pattern 4; § What waits for the rebase |
| TEN-04 | Bootstrap split into a deployment step and a first-project step sharing the RPC's private SQL; seeds unchanged | § Schema findings 2; Pattern 3; Pitfall 7 |
| TEN-06 | Idempotent script granting `(global, admin)` to a named existing user, documented | § Schema findings 4; Code Examples |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- A schema change is three parts in one commit: the `schema/` file, a new appended migration, and its `migrations.manifest.json` line with sha256 (`apps/supabase/README.md:26-36`). Then `yarn check:schema-equivalence`, `yarn db:types`, `yarn db:lint:sql`.
- Failing E2E is a cardinal failure; no flaky exemption; "did not run" counts as failed; a void run (exit 8) is not evidence. Inside a phase, plans make targeted one-project runs only (`tests/scripts/e2e-run.sh --run-dir ... --no-db-reset --project <p>`, one run per project); the full run is made once at the phase's end.
- In this cloud environment run `openvaa-stack-up` from the repo root before any `yarn db:*`, `yarn dev` or E2E command. If `supabase stop --no-backup` or a volume prune ran, run it again.
- Comment hygiene under `apps/`, `packages/`, `tests/`, `infra/`: no history, no planning references beyond `see phase N`, nothing addressed to the reviewer, concise. This binds every SQL comment and script header this phase writes.
- TypeScript strictly, no `any`; never commit secrets or `.env`.
- User-facing strings ship in all seven locales. This phase adds none (no frontend change), see Open Questions 4.
- The roadmap's standing rules add: at most one migration per phase; new RPCs are `SECURITY DEFINER` only where needed, take ids explicitly and raise coded refusals; writes go through the caller's session; a new guard counts only once seen failing; no key is added to `app_settings` without checking v2.20 and v2.21 (this phase adds no key: it seeds the existing `contestantApp.servedEntityTypes`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host to project mapping | Database (`project_domains`, `project_for_host`) | Frontend server and Edge Functions call it later (Phases 265, 270) | One source both callers share; this phase ships no caller |
| Project creation and seeding | Database (definer RPC over one private function) | Operator script (`bootstrap-project.sql`) calls the same private function | Authority is the database's; the bootstrap has no signed-in user |
| Lifecycle status | Database (column, status RPC, helper bodies, RLS) | Frontend reads it through the existing `project_open_for_voters` RPC | Suspension must hold for direct API callers, not only in the UI |
| Subdomain label rules | Database (trigger on `project_domains`) | none | TEN-01 says "validated in the database" |
| First global admin | Operator script (psql as `postgres`) | none | `public.grants` is revoked from every API role (`300-auth-tables.sql:64-68`) |
| Typed adapter methods, audit rows | not this phase | Phase 266 (ACC-05, ACC-06) | Roadmap split |

## Standard Stack

No external package is installed by this phase. Everything is already in the repository.

| Tool | Version | Purpose | Source |
|------|---------|---------|--------|
| Supabase CLI | pinned in the workspace catalog (`apps/supabase/package.json` `"supabase": "catalog:"`) | local stack, `db reset`, `test db`, `db lint`, type generation | [VERIFIED: repo] |
| pgTAP | shipped with the local stack | database tests under `apps/supabase/supabase/tests/database/` | [VERIFIED: repo] |
| psql | on PATH here (`/usr/bin/psql`) | operator scripts (`\getenv`, `\bind`, `\gset`) | [VERIFIED: probed] |
| Docker | 29.9.3 here, not started at boot | the stack and the isolated instances | [VERIFIED: probed] |

## Package Legitimacy Audit

Not applicable: the phase installs no package. `slopcheck` and `ctx7` are not installed here and were not needed.

## Schema findings (the seven questions, answered)

### 1. Where things live, and the shape of `project_domains`

**Where things live today.**

| Object | Location |
|--------|----------|
| `public.accounts` | `schema/100-tenancy.sql:4` |
| `public.projects` (`id, account_id, name, default_locale, open_for_voters, created_at, updated_at`) | `schema/100-tenancy.sql:16-27` |
| `public.grants` and its two CHECKs and `grants_user_scope_target_role_key` (NULLS NOT DISTINCT) | `schema/300-auth-tables.sql:12-30`; revoked from every API role at `:64-68` |
| `public.grant_role_permissions` (the matrix) | `schema/301-auth-functions.sql:137`; `(global, admin)` and `(account, admin)` hold `account.manage_projects` (`:146-199`), `(project, admin)` does not |
| `public.user_can(scope, target_id, permission, target_type)` | `schema/301-auth-functions.sql:577` |
| `private.project_account_id(uuid)`, executable by `authenticated` | `schema/305-invitations.sql:71-84` |
| RLS on `projects` (select `project.read_structure`; insert and delete `account.manage_projects` at account scope; update `project.edit_project_settings`) | `schema/302-rls.sql:72-119` |
| Column grant: `authenticated` may UPDATE only `name, default_locale, open_for_voters` on `projects` | `schema/303-column-grants.sql:239-245` |
| `private.deployment_settings` (singleton; closed to every API role, service role included) | `schema/109-deployment-settings.sql:14-38` |

**Recommended objects.** Types go in `000-enums.sql`; the table, its triggers, policies, grants and the lookup go in a new file `306-project-domains.sql`. The file must sort after `305-invitations.sql`, because its policies call `private.project_account_id`, and a policy is parsed when it is created. `304` and `305` already hold a table together with its own RLS, so this follows the tree's pattern.

```sql
-- 000-enums.sql
CREATE TYPE public.project_status AS ENUM('active', 'suspended', 'archived');
CREATE TYPE public.project_domain_kind AS ENUM('subdomain', 'custom');

-- 306-project-domains.sql
CREATE TABLE public.project_domains (
  host text PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  kind public.project_domain_kind NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_domains_host_shape_check CHECK (
    length(host) <= 253
    AND host ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
  )
);
CREATE UNIQUE INDEX project_domains_one_primary_key ON public.project_domains (project_id) WHERE is_primary;
CREATE INDEX idx_project_domains_project_id ON public.project_domains (project_id);
```

Notes on the shape:

- `primary` is a reserved word, so the column is `is_primary`.
- The host is stored lower-case, with no port and no trailing dot; the CHECK refuses anything else. A single label such as `localhost` and a name such as `demo.localhost` both pass, which local `host`-mode work in Phases 265 and 273 needs.
- "Exactly one primary per project" is two rules. At most one: the partial unique index. At least one: a trigger (below).
- The plain index on `project_id` is for lint advisor 0001 (unindexed foreign key, `scripts/lint-schema.mjs:123`). Whether the partial index alone would satisfy it was not checked [ASSUMED]; the plain index removes the question.

**Triggers on `project_domains`** (one `BEFORE INSERT OR UPDATE` validation function, `SECURITY DEFINER` because it reads `private.deployment_settings`, on the precedent of `check_feedback_rate_limit`; plus `set_updated_at`):

1. For `kind = 'subdomain'`: the tenant zone must be set, the host must equal `<label>.<tenant zone>`, the label must match `^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$` (one label, no dot), and the label must not be reserved. `verified_at` is set to `now()` on insert, because the wildcard DNS and certificate already cover it.
2. For `kind = 'custom'`: `verified_at` stays NULL on insert. Custom domains are a later milestone; an unverified host never resolves.
3. Primary rules: a project's first row is forced primary; inserting or updating a row to `is_primary = true` demotes the project's other primary in the same trigger (the demotion runs before the new row is written, so the partial unique index holds); setting `is_primary` false directly is refused; deleting the primary row is refused while the project has other rows (a `BEFORE DELETE` arm; a cascade from the project delete must stay allowed, so the arm passes when the project row is already gone).

**Reserved labels.** A private immutable function holds the fixed list from TEN-01 (`www`, `admin`, `auth`, `api`, `origin`, `mail`), and the trigger also refuses any label in `private.deployment_settings.reserved_subdomains`. The second list is how "the deployment hosts of RES-01" reach the database, which otherwise cannot know them.

**New `private.deployment_settings` columns** (appended last, in this order, in `109-deployment-settings.sql`):

| Column | Type and default | Written by | Why |
|--------|------------------|------------|-----|
| `tenant_zone` | `text`, NULL | bootstrap deployment step, only when its variable is set | the database must know the zone to check that a subdomain host is inside it; NULL means `single` mode and refuses every subdomain row |
| `reserved_subdomains` | `text[] NOT NULL DEFAULT '{}'` | bootstrap deployment step, only when set | the deployment hosts of RES-01 |
| `default_served_entity_types` | `jsonb NOT NULL DEFAULT '{"candidate": {"registrationModes": []}}'` | bootstrap deployment step, only when `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` is set | "the deployment's default registration modes", read by the seeding function |

The default of the third column equals what `bootstrap.sql:211-230` writes today when the variable is unset, and equals the shipped default (`packages/app-shared/src/settings/dynamicSettings.ts:92-94`).

**RLS and privileges on `project_domains`.**

| Role | Right | Predicate |
|------|-------|-----------|
| `anon`, `PUBLIC` | none: `REVOKE ALL` | table unreadable; pgTAP pins `has_table_privilege('anon', ..., 'SELECT')` false and a zero-row read |
| `authenticated` SELECT | policy | `user_can('project', project_id, 'project.edit_project_settings')`: project admins and up read their project's hosts |
| `authenticated` INSERT | policy, column grant `(host, project_id, kind, is_primary)` | `kind = 'subdomain' AND user_can('account', private.project_account_id(project_id), 'account.manage_projects')` |
| `authenticated` UPDATE | policy, column grant `(is_primary)` only | same `account.manage_projects` term in USING and WITH CHECK |
| `authenticated` DELETE | policy | same term |
| `service_role` | SELECT (bypasses RLS) | the Edge Functions' reverse lookup, project to primary host, in Phase 270 |

Two reasons the predicates are written exactly this way:

- The read uses a different permission from the write. Lint check 9001 fails a table whose read and write permission sets intersect unless it is added to `SAME_PERMISSION_ALLOW` (`scripts/lint-schema.mjs:44-56`), a list the file calls a security surface. Reading with `project.edit_project_settings` needs no entry.
- The write asks `account.manage_projects` at **account** scope through `private.project_account_id`, the way the invitation policies do (`305-invitations.sql:293`). The shorter `user_can('project', project_id, 'account.manage_projects')` gives the same answer, but `25-matrix-conformance.test.sql:856-895` takes the first discriminating policy per permission ordered by scope breadth and then by table name, and expects `account.manage_projects` at `account`. A project-scope policy on `project_domains` would sort first and turn that test red.

`verified_at` is not in any column grant, so an account admin cannot verify a custom host by hand.

**The one lookup function.**

```sql
CREATE OR REPLACE FUNCTION public.project_for_host (p_host text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.project_id
  FROM public.project_domains d
  JOIN public.projects p ON p.id = d.project_id
  WHERE d.host = rtrim(split_part(lower(btrim(p_host)), ':', 1), '.')
    AND d.verified_at IS NOT NULL
    AND p.status <> 'archived';
$$;
GRANT EXECUTE ON FUNCTION public.project_for_host (text) TO anon, authenticated;
```

**Definer function, not the secret key.** The frontend server holds no Supabase secret key: `apps/frontend/src/env.ts:39-40` declares only `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and no file under `apps/frontend/src` reads a secret or service-role key. A service-role lookup would add a new secret to the frontend task. An anon-executable definer function is how the frontend already reads the two other project facts anon may know (`project_open_for_voters`, `project_default_locale`, `301:363-393`). It discloses nothing new: the project id of a served host is already published on the HTML root as `data-project-id`. It answers NULL for an unknown host, an unverified host and an archived project alike, so the caller's 404 needs one test. A suspended project still resolves, because it must serve its closed page. The Edge Functions call the same function with their service-role client.

It normalises the host itself (lower-case, port and trailing dot stripped) so that the two callers cannot disagree. Adding it changes two pinned censuses in `07-rpc-security.test.sql` (`:419` anon list, `:443` authenticated list).

### 2. The create-project RPC and the bootstrap

**What exists today.**

- `infra/scripts/bootstrap.sql` runs one transaction (`:192-263`): the account `…0001` (`:195`), the project named by `PUBLIC_PROJECT_ID` with name, default locale and `open_for_voters` (`:200-208`), an `app_settings` row holding only `contestantApp.servedEntityTypes.candidate.registrationModes` built from `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` (`:211-230`), the two `storage_config` rows (`:232-239`) and `deployment_settings` (`:255-261`). The first three use `ON CONFLICT DO NOTHING`; the deployment rows are overwritten on every run. It connects as `postgres`; there is no `auth.uid()`.
- dev-seed's `ensureProject` (`packages/dev-seed/src/supabaseAdminClient.ts:702-742`) upserts with the service role: the project (`name: 'Project <id>'`, `default_locale: 'en'`), then sets `open_for_voters: true`, then an `app_settings` row with `settings: {}`. The E2E project belongs to account `…00e2` (`:46`), every other to `…0001` (`:56`).
- `seed.sql` creates the account and project `…0001`, open, with `registrationModes: ["email", "code"]`.

None of the three is touched. They write `projects` and `app_settings` directly and will keep working, because both new `projects` columns are optional (`status` defaults to `active`, `locales` is nullable).

**What a usable project needs.** Only two rows: `projects` and `app_settings`. `app_settings.settings` must hold a valid `contestantApp.servedEntityTypes`, because the database's registration rule answers false for a project that stores none (`301:1076-1100`: "settings that are null or store nothing ... serve the shipped default of candidates with no mode"). Storage needs no per-project row: paths are keyed by project id. No other table is required for a voter or a contestant to load the apps.

**`projects.locales` belongs in this migration.** Criterion 2 names the column, and the RPC must store the subset somewhere. Recommended shape: `locales text[]`, nullable, appended after `status`. NULL means "no subset stored: every supported locale", so existing rows, the seeds and a `single`-mode deployment are unchanged, and a project admin's existing right to update `default_locale` keeps working. A CHECK through an immutable private function requires, when the list is not NULL: at least one entry, no NULL entry, no repeat, every entry matching `^[a-z]{2,3}(-[A-Z]{2})?$` (the pattern `502-email-helpers.sql:83` already uses for locale codes), and `default_locale = ANY (locales)`. The column gets no UPDATE grant in this phase; Phase 268 decides who edits the subset.

"Entries within `supportedLocales`" cannot be enforced in SQL without a copy of a build-time list: `supportedLocales` is in `StaticSettings`, and no SQL object holds a locale list (grep of `schema/` found none). The recommendation is the format check now and the membership check in the typed adapter method (Phase 266) and in Phase 269, whose criterion 4 says "a subset entry outside it is refused". See Assumption A3.

**One private function, two callers.**

```sql
-- 510-tenancy-rpcs.sql
CREATE OR REPLACE FUNCTION private.project_create (
  p_project_id uuid,        -- the bootstrap passes the operator's id; the RPC passes gen_random_uuid()
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[],         -- NULL stores no subset
  p_open_for_voters boolean,
  p_subdomain text          -- NULL writes no project_domains row
) RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$ ... $$;
REVOKE EXECUTE ON FUNCTION private.project_create (uuid, uuid, text, text, text[], boolean, text)
FROM PUBLIC, anon, authenticated, service_role;
```

- It reads no caller identity and checks no authority. It runs as its caller, and only the owner can execute it.
- It inserts the `projects` row and the `app_settings` row with `ON CONFLICT DO NOTHING`, which keeps the bootstrap's rule that a row that exists is left as it is. The settings are `{"contestantApp": {"servedEntityTypes": <deployment_settings.default_served_entity_types>}}`.
- With a subdomain it inserts `(<label>.<tenant_zone>, project, 'subdomain', is_primary true)`; the table's trigger validates the label, so the RPC and a direct insert meet the same refusals.
- `public.create_project(p_account_id, p_name, p_default_locale, p_locales, p_subdomain) RETURNS uuid` is `SECURITY DEFINER`. It must be, because the seeding reads `private.deployment_settings` and calls an owner-only function. It refuses first with `42501` unless `user_can('account', p_account_id, 'account.manage_projects')`, then calls `private.project_create(gen_random_uuid(), ...)` with `p_open_for_voters false`. EXECUTE is revoked from `PUBLIC` and `anon` and granted to `authenticated`.
- The bootstrap's first-project step runs `SELECT private.project_create(:'project_id'::uuid, '00000000-0000-0000-0000-000000000001', ...)` as `postgres`, the owner. No `auth.uid()` is involved on that path at all, which is the answer to the roadmap's research flag.
- Return a scalar, not `RETURNS TABLE`. A table-returning RPC must be added to `packages/supabase-types/RPC-NULLABILITY.md`, which `scripts/assert-rpc-return-nullability.mjs` gates in `lint:check`.

**The operator account id `…0001`** stays fixed. dev-seed attaches every non-E2E project to it (`supabaseAdminClient.ts:56`) and `check-bootstrap.sh` asserts it. No SQL function hard-codes it: the RPC takes `p_account_id`.

**Bootstrap split: two files.** Recommended:

- `infra/scripts/bootstrap.sql` keeps its name and becomes the deployment step: the account `…0001`, the two `storage_config` rows, `deployment_settings` (now also the three new columns, each written only when its variable is set, as `access_caller_max` is at `:259-261`). It no longer requires `PUBLIC_PROJECT_ID`.
- `infra/scripts/bootstrap-project.sql` is the first-project step: requires `PUBLIC_PROJECT_ID`; reads `BOOTSTRAP_PROJECT_NAME`, `BOOTSTRAP_DEFAULT_LOCALE`, `BOOTSTRAP_OPEN_FOR_VOTERS`, and optionally a locale list and a subdomain; calls `private.project_create`. It refuses with exit 3 when the function or the account is missing ("run bootstrap.sql and push the migrations first").

An already-bootstrapped deployment is unaffected: its rows exist, and a re-run of `bootstrap.sql` to rotate a key still works with the same variables. A fresh deployment runs two commands instead of one. The alternative, one file with two transactions, keeps one command but cannot run the deployment step alone without making `PUBLIC_PROJECT_ID` optional, which would turn today's "variable not set, exit 3" into a silent skip. See Assumption A4.

Files that pin `bootstrap.sql` and must move with the split:

| File | What it pins |
|------|--------------|
| `infra/scripts/check-bootstrap.sh` | runs the script four times on an isolated instance and reads the five tables; its `PASSED_VARIABLES` list and assertions 1 to 4 |
| `apps/frontend/src/lib/server/startup/environmentReference.test.ts:25` | every `\getenv` name of `bootstrap.sql` must be in the environment reference page; extend it to both scripts |
| `scripts/tests/deploymentChecksWiring.test.ts:68,109-114` | the file exists and no script key runs it |
| `.github/workflows/main.yaml:357-360` | the bootstrap check step |
| `.prettierignore:87,91` | both SQL scripts are ignored; add the two new ones |
| `infra/README.md:14,174-175`, `apps/docs/.../deployment/+page.md:127-145`, `apps/docs/.../configuration/environmental-variables/+page.md` | prose and tables |
| `.planning/research/multi-tenant/config-audit-check.mjs:232-259` | enumerates `private.deployment_settings` columns from `schema/` and `migrations/`; the three new columns need rows in `CONFIG-AUDIT.md` (class b) |

### 3. Lifecycle status, without XC-4

**The column.** `projects.status public.project_status NOT NULL DEFAULT 'active'`, appended after `updated_at` in `100-tenancy.sql`. It is not added to the UPDATE column grant (`303:245`), so no table write by `authenticated` can change it, a project admin's included. `open_for_voters` stays in that grant: it remains the project admin's switch.

**The status RPC.** `public.set_project_status(p_project_id uuid, p_status public.project_status) RETURNS void`, `SECURITY DEFINER`, granted to `authenticated` only. It refuses with `42501` unless `user_can('account', private.project_account_id(p_project_id), 'account.manage_projects')` and with `P0002` for an unknown project (the existing `not-found` convention). Every transition is allowed, `archived` back to `active` included, since TEN-03 names no one-way rule.

**How "suspended" is delivered now, at the database.** Four function bodies change; no signature, grant or policy changes.

| Function | Today | Change | What it closes |
|----------|-------|--------|----------------|
| `public.project_open_for_voters` (`301:363`) | answers `open_for_voters` | answers `open_for_voters AND status = 'active'` | every anon SELECT policy (26 call sites in `302-rls.sql`, 3 in `400-storage.sql`); the adapter's closed-project branch |
| `private.project_contestant_editing` (`301:709`) | `'locked'` only for a missing project or the stored word | add `AND p.status = 'active'` to the project probe, so any other status reads `'locked'` | the eight entity self-update policy terms and the nomination policies (`302:540-920, 1203-1405`); `upsert_answers` and `update_entity_properties` (`503:880-884, 1041-1045`, SQLSTATE `OV002`); `set_entity_nominations` (`503:1604`); `request_entity_name_change` (`509:163`) |
| `private.project_contestant_app_closed` (`301:736`) | true for a missing project or `access.contestantApp = false` | same added term, so any other status reads closed | `identity_provider_entity_types` (`301:1160`) and `private.invitation_mode_allowed` (`506:859`): no invitation is honoured and no identity-provider registration is made |
| `public.storage_path_can` (`400-storage.sql:168-176`) | refuses an entity-scope write when the stored word is `locked`, reading `app_settings` inline | add an inline refusal when the project's status is not `active` | a contestant's image upload; it reads the setting inline on purpose ("so no second definer call is nested in this one"), so the status check is inline too |

Why this is the right place:

- The frontend already treats a false answer from `project_open_for_voters` as "closed": `_getAppSettings` reads zero settings rows as anon (the anon policy on `app_settings` is gated on the same function), asks the RPC, and on `false` returns the closed-project answer with `voterApp: false` (`supabaseDataProvider.ts:118-160`), which the voter layout renders as the maintenance page. So a suspended project shows voters its closed state today, on this branch, with no frontend edit.
- XC-4's ticked option says to "have `_getAppSettings` ... return a top-level `projectClosed: true` instead of `access.voterApp: false`". It changes the name of the member the adapter returns, not the source it derives it from. After the rebase the same RPC answer feeds `projectClosed`, and suspension follows with no further SQL.
- `suspended` overrides an open project by construction (`AND`), and `open_for_voters` is never written by a status change, so un-suspending returns the project to whatever the project admin last chose.
- A project admin or editor is not bound: the project-scope policies do not read the lock, and the RPCs exempt a holder of `project.edit_entities` (`503:880-884`). Only the entity's own editor is refused, which is what "refuses contestant writes" asks.
- An archived project is also closed and locked (the same `status = 'active'` term), and additionally resolves at no host through `project_for_host`. In `single` mode, where there is no host lookup, an archived pinned project therefore still serves its closed page rather than its data.

**An effective-openness view or a second function is not needed**, and would be worse: 29 policy call sites and the adapter would have to move to it.

#### What waits for the rebase onto XC-4

Nothing in SQL waits. These do:

1. **The literal wording of criterion 3, "(through `projectClosed`)".** The member does not exist on this branch or on `akita-ship-wip`. Until the rebase the proof is pgTAP on the four functions plus the existing adapter unit tests for the `false` branch (`supabaseDataProvider.test.ts`). After the rebase, one adapter unit test for a suspended project and one check that the four pages XC-4 names read the member.
2. **An E2E spec for a suspended project's maintenance page.** XC-4 rewrites the `perm-access-disable` and `perm-closed-project` dev-seed templates and specs. A new spec written now against `access.voterApp` would be rewritten by that change. Add it after the rebase, beside the rewritten closed-project spec.
3. **What a signed-in contestant or admin of a suspended project sees.** A grant holder reads the `app_settings` row directly (`authenticated_select_app_settings`), so the adapter never reaches the closed branch for them: an admin or a candidate of the project still gets the voter app as a preview, exactly as in a closed project today, and a contestant sees editable forms whose save is refused with `OV002`. Showing them a "suspended" state needs an adapter-derived member, which is the mechanism XC-4 introduces.
4. **Any new user-facing text for the suspended or archived state** (seven locales), for the same reason.

The roadmap says a phase that builds on a prerequisite "waits rather than reimplementing it". This design reimplements nothing of XC-4; items 1 to 4 are recorded as deferred checks for the orchestrator to carry.

### 4. TEN-06: the global admin script

`infra/scripts/grant-project-admin.sql` is the model. It reads `ADMIN_EMAIL` and `PUBLIC_PROJECT_ID` with `\getenv` after `\unset`, passes the address only as a bound parameter, checks that the project exists and that exactly one user has the address (case-insensitive), and inserts `(user, 'project', NULL, project, 'admin')` with `ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING`. It prints one line, `grants_on_project=<n>`, and exits 3 on any refusal with nothing written.

`infra/scripts/grant-global-admin.sql` is the same script with the project removed:

- reads only `ADMIN_EMAIL`;
- inserts `(user_id, 'global', NULL, NULL, 'admin')` with the same named-constraint conflict target. That constraint is `UNIQUE NULLS NOT DISTINCT` (`300-auth-tables.sql`), so two rows with NULL `target_type` and NULL `target_id` are equal and a second run inserts nothing. `grants_target_id_scope_check` requires a NULL target at global scope;
- prints `global_admin_grants=<n>` (expected 1) and never the address;
- same header rules: run by itself, connection from the libpq variables as `postgres`, no value on the command line.

The user must exist first, created in the dashboard with the address confirmed, as the guide already says for the project admin (`deployment/+page.md:141`). The deployment guide gains a paragraph naming this script as the only way the first global admin is made (an invitation cannot promise a global or account grant: the three invitation policies have no such arm, `305-invitations.sql:250-256`). Add both new scripts to `.prettierignore` and to the table in `infra/README.md`.

There is no automated test of `grant-project-admin.sql` today (grep found only prose references). Since `check-bootstrap.sh` must be reworked for the split and already builds an isolated database, add a fifth assertion there: create an auth user, run `grant-global-admin.sql` twice, expect exit 0 both times and exactly one `(global, admin)` row; and one run with an unknown address, expect exit 3 and no row.

### 5. Migration mechanics

- **One migration**, provisional name `00029_tenancy_data_model.sql`. The highest on this branch and on its base `origin/feat/admin-content-editing` (`ee1234fa1`, unchanged since the cut) is `00028`. `origin/feat/voter-production-readiness` ends at `00026`. `origin/akita-ship-wip` already has its own `00026` to `00029` with different names, so the number will be reassigned at the rebase whatever is chosen now; the roadmap rule is that numbers are taken at merge and re-checked before the phase closes.
- **Three parts, one commit** (`apps/supabase/README.md:26-36`): the `schema/` edits; the migration, opening with a `WHAT IT ADDS.` and a `WHAT IT LEAVES.` paragraph; the manifest line with `shasum -a 256`.
- **Then:** `yarn check:schema-equivalence` (Docker; builds both sides in isolated instances), `yarn db:reset`, `yarn db:types` (commit `packages/supabase-types/src/database.ts`), `yarn db:lint:sql`, `yarn lint:check` (holds `assert:migrations-frozen` and `assert:rpc-return-nullability`).
- **Equivalence rules that bite here** (`check-schema-equivalence.sh:38-39`): a column added by a migration lands last, so `schema/` must list the new columns last and in the migration's order; a function re-created by a migration must have byte-identical body text in `schema/`, comments inside the body included. Four existing functions are re-issued.
- **"Written late" and red-first pgTAP.** pgTAP runs against the applied database, which is built from `migrations/`, so a test cannot go green before the migration exists. `assert:migrations-frozen` compares each listed file with its manifest sha and fails on an unlisted file. The workable reading: the one migration file is created by the first database plan and grows in the later plans of this phase, with its manifest sha refreshed in the same commit each time; it is frozen when the phase closes. Nothing has applied it anywhere but local stacks, which `yarn db:reset` rebuilds. [ASSUMED: this reading of "written late" should be confirmed, A6.]
- **pgTAP conventions** (`README.md:292-303`): `BEGIN;` ... `ROLLBACK;`, `SET search_path = public, extensions;`, `DROP TABLE IF EXISTS __tcache__;`, `SELECT plan(n)`, `create_test_data()`, `set_test_user(...)` and `reset_role()` from `00-helpers.test.sql`, `throws_ok` with the SQLSTATE for a raised refusal, `lives_ok` plus `is` for a silent RLS denial, `finish()`. `now()` is frozen inside the transaction. Every description starts with a file-wide prefix (for example `PROJECT-DEFAULT-LOCALE: ` in `62-...`). The fixture has `admin_a`, `admin_b`, `super_admin` (global) and `account_admin_a`; it has no project editor and no admin of a second account, so those two identities are built locally in the test with direct grant inserts.
- **Where refusal codes are registered.** There is no SQL registry table. The codes are `RAISE ... USING ERRCODE` literals; `OV001` to `OV012` are in use on this branch (grep of `schema/`). They are listed in prose in `.claude/skills/database/SKILL.md:614-641`, in the docs site pages under `developers-guide/`, and as TypeScript constants in `supabaseDataWriter.ts` (`REFUSAL_CODES`) and `supabaseAdminWriter.ts:102`. `akita-ship-wip` and v2.20 stop at `OV010`; whether v2.21's remaining phases take `OV013` and up was not observed.
- **Recommended new refusals:**

| Refusal | Code | Raised by |
|---------|------|-----------|
| caller lacks `account.manage_projects` | `42501` (existing authority convention) | `create_project`, `set_project_status` |
| unknown project or account | `P0002` (existing not-found convention) | both RPCs |
| subdomain label is not one lowercase DNS label | new `OV` code | `project_domains` trigger |
| subdomain label is reserved | new `OV` code | `project_domains` trigger |
| no tenant zone is configured | new `OV` code | `project_domains` trigger |
| the primary host cannot be demoted or removed | new `OV` code | `project_domains` trigger |
| host already taken | `23505` on the primary key (existing duplicate convention) | insert |
| malformed locale list or default outside it | `23514` on the named CHECK | insert or update of `projects` |

  Four new `OV` codes. Take a block clear of the running sequence, for example `OV101` to `OV104`, so that v2.21 can keep counting from `OV013` without a collision at merge [ASSUMED, A5]. Each needs a pgTAP `throws_ok` (standing rule) and a line in the skill's code list. The adapter's typed mapping is Phase 266.

### 6. Verification

**pgTAP: new files** (next free prefix is 80):

| File | Holds |
|------|-------|
| `80-project-domains.test.sql` | table shape and privileges; anon and a no-grant user read nothing; a project editor reads nothing; a project admin reads and cannot write; another account's admin cannot write; account and global admins write; each label refusal; the reserved list including a deployment-reserved label; no tenant zone; one-primary rules; `project_for_host` properties, grants and answers (unknown, unverified, archived, suspended, mixed case, port, trailing dot) |
| `81-create-project.test.sql` | account admin and global admin create; project admin, project editor and another account's admin are refused with `42501`; the seeded rows; an RPC-created and a `private.project_create`-created project are equal in their seeded rows (the criterion 4 pin); after an admin opens the project, anon reads its settings and the registration rule answers true for the deployment's default mode; locale list refusals; `private.project_create` is executable by no API role |
| `82-project-status.test.sql` | status change refused without `account.manage_projects`; suspended while `open_for_voters` is true: anon reads zero rows from the structure tables and `project_open_for_voters` is false; a candidate's `upsert_answers` raises `OV002`, its self-update writes nothing, its entity-scope storage write is refused; a project admin still writes; un-suspending restores each; the status column is not updatable through the table by a project admin or an account admin; archived resolves at no host |

**pgTAP: existing files to update or re-run:**

| File | Why |
|------|-----|
| `07-rpc-security.test.sql:419,443` | the anon census gains `project_for_host` (seven becomes eight); the authenticated census gains `create_project`, `project_for_host`, `set_project_status`. The description strings state the count and names |
| `60-function-hardening.test.sql` | reads every `public` function's hardening; the three new ones must pass (empty `search_path`) |
| `09-column-restrictions.test.sql` | add: `status` and `locales` are not updatable by `authenticated` |
| `35-feedback-rate-limit-key.test.sql:569-600` | pins `private.deployment_settings` privileges and inserts; re-run after the three columns |
| `25-matrix-conformance.test.sql:856-895` | must stay green: see the policy-scope note in finding 1 |
| `24-legacy-removal.test.sql:386-395` | `test_rls_digest` covers every RLS table; re-run |
| `16-anon-visibility`, `30-closed-project`, `55-answers-lock`, `20-storage-authority`, `39d`, `45-registration-mode-matrix`, `56`, `59-identity-provider-entry` | they exercise the four re-issued functions; all fixture projects are `active`, so they should not change, and a red here means a body edit went wrong |

Run the whole suite, not single files: `cd apps/supabase && npx supabase test db` (`README.md:275`). `00-helpers.test.sql` installs the helpers the other files need.

**E2E.** The phase adds no spec and changes no frontend file, so the expected test-count delta is 0 and no title pin moves. The re-issued functions serve nearly every route, so the targeted green runs after the last code commit should cover one project per function:

| Project | Function it exercises |
|---------|-----------------------|
| `perm-closed-project` | `project_open_for_voters` answering false |
| `voter-journey` | `project_open_for_voters` answering true |
| `perm-answers-locked` | `project_contestant_editing` = `locked` |
| `contestant-journey` | contestant writes and image upload (`storage_path_can`) |
| `contestant-email-registration` | `project_contestant_app_closed` through the invitation path |
| `contestant-identity-provider` | `identity_provider_entity_types` |
| `storage-cleanup` | calls `ensureProject` and storage |

One wrapper run per project (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/262-<plan>-<project> --no-db-reset --no-watch --project <name>`), after `openvaa-stack-up` and a `yarn db:reset` that applied the new migration. The wrapper restarts the shared stack at its end. Whether each of these projects runs alone or needs its setup project was not checked [ASSUMED]; the Playwright config declares dependencies, so `--project` should pull them.

**Baseline.** The last full run on record is `242-full`, 1028/1028 at `32d4a3a23`. This branch's product tree is 68 commits past that (admin kit components, migration `00028`, the interchange package). The base branch planned `243-full` and `244-full`; whether they exist and are green was not observed (`tests/e2e-runs/` is not in this checkout). The roadmap requires the baseline to be re-confirmed on this branch's tip before the first code commit when the base has moved; it has. The orchestrator owns that run and the phase-closing full run.

`E2E_SLOW_HOST` is read by `tests/playwright.config.ts` on this branch, so the 3-worker, 180-second posture applies here.

### 7. Pitfalls and the plan split

See § Common Pitfalls and § Recommended plan split below.

## Architecture Patterns

### System Architecture Diagram

```
 operator (psql as postgres)                 signed-in admin (PostgREST, own session)
        |                                              |
        | bootstrap.sql            (deployment step)   | rpc create_project(account, name, locales, subdomain)
        |   -> accounts ...0001                        |   -> user_can('account', ..., 'account.manage_projects')? --no--> 42501
        |   -> storage_config                          |   -> yes
        |   -> deployment_settings                     |        |
        |        (tenant_zone, reserved_subdomains,    |        v
        |         default_served_entity_types)         |   private.project_create(...)   <---+
        |                                              |        |                            |
        | bootstrap-project.sql   (first-project step) |        |-> projects (status active) |
        +----------------------------------------------+--------+-> app_settings (default    |
                 same private function, no auth.uid() ---------+    servedEntityTypes)       |
                                                                |-> project_domains ---------+
                                                                      | BEFORE trigger: zone, label, reserved, primary
                                                                      v
 frontend server / Edge Functions (Phases 265, 270)        refusal OV1xx or row written
        | rpc project_for_host(host)  [anon-executable definer]
        v
   verified host AND project not archived?  --no--> NULL (caller answers 404)
        | yes
        v
   project id

 signed-in account/global admin: rpc set_project_status(project, status)
        v
   projects.status ----------------------------------------------+
        |                                                        |
        v                                                        v
 project_open_for_voters = open_for_voters AND active     project_contestant_editing = 'locked' unless active
        |                                                 project_contestant_app_closed = true unless active
        v                                                 storage_path_can refuses entity write unless active
 29 anon policies return no row;                                 |
 adapter's closed branch -> maintenance page                     v
 (after XC-4: projectClosed)                              contestant writes refused (RLS, OV002)
```

### Recommended file layout

```
apps/supabase/supabase/
├── schema/
│   ├── 000-enums.sql                 # + project_status, project_domain_kind
│   ├── 100-tenancy.sql               # + projects.status, projects.locales (last), locale-list check
│   ├── 109-deployment-settings.sql   # + three columns (last)
│   ├── 301-auth-functions.sql        # three helper bodies; header function list
│   ├── 306-project-domains.sql       # NEW: table, triggers, RLS, grants, project_for_host
│   ├── 400-storage.sql               # storage_path_can body
│   └── 510-tenancy-rpcs.sql          # NEW: private.project_create, create_project, set_project_status
├── migrations/00029_tenancy_data_model.sql   # NEW, number provisional
├── migrations.manifest.json
└── tests/database/80-, 81-, 82-*.test.sql    # NEW
infra/scripts/
├── bootstrap.sql                     # deployment step only
├── bootstrap-project.sql             # NEW: first-project step
├── grant-global-admin.sql            # NEW
└── check-bootstrap.sh                # reworked for two steps and the grant script
```

### Pattern 1: an anon-callable one-column definer function

**What:** a `public`, `STABLE SECURITY DEFINER` SQL function with `search_path = ''` that answers one scalar about a table anon cannot read, with an explicit `GRANT EXECUTE ... TO anon, authenticated`.
**When:** the frontend's anon client needs one fact and must not read the row.
**Example:** `public.project_default_locale` (`301-auth-functions.sql:384-393`) and its test `62-project-default-locale.test.sql`. `project_for_host` follows it line for line.

### Pattern 2: account authority inside a policy

**What:** `(SELECT user_can('account', private.project_account_id(project_id), 'account.manage_projects'))`.
**When:** a row carries `project_id` and the write needs account authority.
**Example:** the invitation policies, `305-invitations.sql:290-295`. Wrap the call in a scalar sub-select, as every policy in `302-rls.sql` does.

### Pattern 3: authority-checked definer wrapper over an owner-only private function

**What:** the private function does the writes and knows nothing of the caller; the public wrapper checks `user_can` and raises `42501`; an operator script calls the private function as the owner.
**When:** the same rows must be written by a signed-in caller and by a script with no signed-in user.
**Example in tree:** `private.audit_record` behind the admin RPCs (`110-admin-audit-log.sql:1-7`, defined in `507-...`). New private functions in files after `301` are not reached by the blanket grant at `301:912`; revoke EXECUTE from `PUBLIC, anon, authenticated, service_role` explicitly, as `106-app-settings.sql:57-63` does.

### Pattern 4: state as a conjunct read through one helper

**What:** a project's state is not in the permission matrix; policies call one definer helper for it.
**Example:** the header of `user_can` (`301:572`): "The nominations lock, open_for_voters and the confirmation flags are conjuncts of the policies that call it, not members of the matrix." Lifecycle status joins them inside the existing helpers, so no policy text changes.

### Anti-Patterns to Avoid

- **A new openness function or view beside `project_open_for_voters`:** 29 policy call sites and the adapter would need to move, and lint 9001's `MECHANISM_HELPERS` list (`lint-schema.mjs:61`) would need a new entry.
- **Putting `status` in the `projects` UPDATE column grant and guarding it by policy:** one permissive UPDATE policy cannot ask two different permissions for two columns; the tree already solved the same problem for `account_id` with a column grant (`303:234`).
- **A service-role lookup from the frontend:** the frontend has no secret key, and adding one is a new deployment secret.
- **Editing `seed.sql`, `ensureProject` or an E2E template** to use the RPC: TEN-04 says they stay as they are.
- **`RETURNS TABLE` on a new RPC** without updating `RPC-NULLABILITY.md`.
- **Touching `grant_role_permissions`, `user_can` or the 9001 lists:** ruled out by the roadmap (R2b).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| "Is this caller an account or global admin of this project's account" | a new helper or an inline `grants` read | `user_can('account', private.project_account_id(project_id), 'account.manage_projects')` | reads the grant table, not the token; already pinned by `12-user-can` and `25-matrix-conformance` |
| Idempotent global grant | a `WHERE NOT EXISTS` insert | `ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING` | only the NULLS NOT DISTINCT constraint treats two NULL-target rows as equal |
| Validating `servedEntityTypes` for the new deployment default | a new JSON check | `private.contestant_app_served_entity_types_valid` (`106-app-settings.sql:35`) in a CHECK on the new column | it is the same rule the screens and the registration rule use |
| Locale code shape | a new pattern | `^[a-z]{2,3}(-[A-Z]{2})?$` from `502-email-helpers.sql:83` | one rule for "well-formed locale code" |
| Secret-safe operator script | a shell wrapper with `-v` | the `\unset` / `\getenv` / `\bind` / `\gset` skeleton of `grant-project-admin.sql` | keeps values off the command line and out of statement text |
| Isolated database for a script check | a new harness | `apps/supabase/scripts/isolated-instance.sh` as `check-bootstrap.sh` uses it | already wired in CI |

**Key insight:** every authority and state question this phase asks already has one function that answers it; the work is new rows and four small body edits, not new mechanisms.

## Common Pitfalls

### Pitfall 1: schema and migration drift on re-issued functions
**What goes wrong:** `yarn check:schema-equivalence` fails, or passes while the applied function differs from what was meant.
**Why:** four existing functions are re-issued; body text must be byte-identical in `schema/` and in the migration, comments included, and new columns must be last in `schema/`.
**Avoid:** copy each function from `schema/` into the migration after the edit; run the equivalence check before the first pgTAP run; read the migration in the same commit.
**Warning sign:** a diff naming `project_open_for_voters` or a column order.

### Pitfall 2: the matrix-conformance census picks the new table
**What goes wrong:** `25-matrix-conformance.test.sql` section 3 turns red.
**Why:** it takes the first policy per permission by scope breadth, then schema, then table name, and `project_domains` sorts before `projects`.
**Avoid:** ask `account.manage_projects` at account scope and `project.edit_project_settings` at project scope, the scopes the test expects (`:885-886`).

### Pitfall 3: lint 9001 read/write collapse
**What goes wrong:** `yarn db:lint:sql` errors on `project_domains`.
**Why:** a table whose SELECT and write policies name the same permission needs an allow-list entry.
**Avoid:** read with `project.edit_project_settings`, write with `account.manage_projects`. Do not add an allow-list entry.

### Pitfall 4: the definer-function censuses
**What goes wrong:** `07-rpc-security.test.sql` fails on a new `public` definer function.
**Why:** it is designed to: "a new definer function in `public` fails here and has to be added on purpose" (`:396`).
**Avoid:** update both lists and their description strings in the plan that adds each function. Revoke `PUBLIC` and `anon` from the two admin RPCs: Supabase's default privileges make a new `public` function executable by anon.

### Pitfall 5: suspension leaks through a path that reads the setting inline
**What goes wrong:** a suspended project's contestant can still upload an image, or register.
**Why:** `storage_path_can` reads `access.contestantEditing` inline (`400-storage.sql:170-175`), and `private.registration_mode_allowed` reads the settings row directly (`301:1122`); neither goes through `project_contestant_editing`.
**Avoid:** edit `storage_path_can` itself; rely on `project_contestant_app_closed` for registration (both callers of `registration_mode_allowed` check it first, `301:1160` and `506:859`) and pin that in pgTAP, so a future third caller is caught.

### Pitfall 6: a status change that locks out the wrong people, or nobody
**What goes wrong:** admins cannot work in a suspended project, or a grant-holding user still sees the open voter app and the suspension is reported as broken.
**Why:** the lock binds only the entity's own editor by design; a grant holder reads the settings row directly and gets the preview.
**Avoid:** test both directions in `82-project-status.test.sql` (candidate refused, project admin not), and record the preview as known behaviour until XC-4.

### Pitfall 7: the bootstrap running against an older schema, or half-split
**What goes wrong:** `bootstrap.sql` fails on a database without the new columns; the environment reference test or `check-bootstrap.sh` goes red; a fresh deployment gets no project.
**Why:** the script already guards a schema step behind a `pg_proc` probe (`:241-252`), which shows it is expected to meet databases that are behind; several tests pin its `\getenv` names and its row effects.
**Avoid:** guard each new-column write with a probe; make `bootstrap-project.sql` refuse clearly when `private.project_create` or the account is missing; move every pinning test and doc in the same plan as the split; keep exit status 3 for every refusal.

### Pitfall 8: forgetting the stack restart discipline here
**What goes wrong:** `yarn db:types` generates from a stale database; a targeted E2E run fails at readiness.
**Why:** types come from the running database, and Docker is not started at boot in this environment.
**Avoid:** `openvaa-stack-up`, then `yarn db:reset`, then `yarn db:types`. After any E2E wrapper run the shared stack has been restarted; after a volume prune run `openvaa-stack-up` again.

### Pitfall 9: `deployment_settings` is closed to the service role
**What goes wrong:** a later phase's E2E harness cannot set `tenant_zone` with its service-role client.
**Why:** `109-deployment-settings.sql:33-38` revokes every API role.
**Avoid:** nothing to do in this phase, but pgTAP for the subdomain rules must set the zone as the owner inside the test transaction, and Phases 265 and 273 need a psql or seed path for it. Record it for them.

### Pitfall 10: comment hygiene in SQL
**What goes wrong:** `assert:comment-hygiene` or review rejects a migration header or a script header.
**Avoid:** describe what the object is now; no "previously", no plan or decision ids; `see phase 262` is the only allowed reference form.

## Code Examples

### The three helper edits (shape only; keep the surrounding text byte-identical in both directories)

```sql
-- Source: schema/301-auth-functions.sql:363, :709, :736 as they stand, with one added term each
-- project_open_for_voters
SELECT COALESCE(
  (SELECT p.open_for_voters AND p.status = 'active' FROM public.projects p WHERE p.id = p_project_id),
  false
);

-- project_contestant_editing: the inner probe gains the status term, so the outer COALESCE answers 'locked'
FROM public.projects p
WHERE p.id = p_project_id
  AND p.status = 'active'

-- project_contestant_app_closed: the same term, so the outer COALESCE answers true
```

### The global grant insert

```sql
-- Source: infra/scripts/grant-project-admin.sql (the insert near its end), with the project removed
INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
VALUES (:'user_id'::uuid, 'global', NULL, NULL, 'admin')
ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING;
```

### A refusal pinned in pgTAP

```sql
-- Source: pattern of 62-project-default-locale.test.sql and README.md:292-297
SELECT set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
SELECT throws_ok(
  $$SELECT public.set_project_status(test_id('project_a'), 'suspended')$$,
  '42501',
  NULL,
  'PROJECT-STATUS: a project admin cannot change the status'
);
SELECT reset_role();
```

(The exact argument list of `set_test_user` was read only from its call sites in `00-helpers.test.sql:665-676`; check the signature at `:277` before writing.)

## Recommended plan split

Four plans in three waves. The database plans are sequential because they share one migration file and `301-auth-functions.sql`.

| Wave | Plan | Requirement | Files |
|------|------|-------------|-------|
| 1 | **01 Domains and lookup** | TEN-01 | `schema/000-enums.sql`, `109-deployment-settings.sql`, new `306-project-domains.sql`; new migration and manifest line; new `80-project-domains.test.sql`; `07-rpc-security.test.sql`, `35-feedback-rate-limit-key.test.sql` if its column assertions need it; `packages/supabase-types/src/database.ts`; `.planning/research/multi-tenant/CONFIG-AUDIT.md` (three columns) |
| 2 | **02 Status and create-project** | TEN-02, TEN-03, the SQL half of TEN-04 | `schema/000-enums.sql` (status type, if not added in 01), `100-tenancy.sql`, `301-auth-functions.sql`, `400-storage.sql`, new `510-tenancy-rpcs.sql`; the same migration extended, manifest sha refreshed; new `81-create-project.test.sql`, `82-project-status.test.sql`; `07-rpc-security.test.sql`, `09-column-restrictions.test.sql`; `database.ts`; `apps/supabase/README.md` (file-range table, the stored-setting paragraph); `.claude/skills/database/SKILL.md`, `schema-reference.md`, `rls-policy-map.md`; the targeted E2E runs of § 6 after its last commit |
| 3 | **03 Bootstrap split** | TEN-04 | `infra/scripts/bootstrap.sql`, new `bootstrap-project.sql`, `check-bootstrap.sh`, `.prettierignore`, `infra/README.md`, `apps/frontend/src/lib/server/startup/environmentReference.test.ts`, `scripts/tests/deploymentChecksWiring.test.ts`, `.github/workflows/main.yaml` (step name), `apps/docs/.../deployment/+page.md`, `apps/docs/.../configuration/environmental-variables/+page.md`, `schema/100-tenancy.sql` and `109-deployment-settings.sql` comments that name the bootstrap, `CONFIG-AUDIT.md` (new `BOOTSTRAP_*` names) |
| 3 | **04 Global admin script** | TEN-06 | new `infra/scripts/grant-global-admin.sql`, `check-bootstrap.sh` (fifth assertion), `.prettierignore`, `infra/README.md`, `apps/docs/.../deployment/+page.md` |

Plans 03 and 04 both edit `check-bootstrap.sh`, `.prettierignore`, `infra/README.md` and the deployment guide. Either run them in sequence or merge them into one plan; merging is simpler.

Before plan 01's first code commit: the baseline confirmation (orchestrator). After plan 04: migration number re-check against v2.20 and v2.21, then the phase-closing full run (orchestrator).

**Files shared with the parallel phases.**

| File | 262 | 264 | 263 |
|------|-----|-----|-----|
| `infra/README.md` | scripts table | module and zone prose, likely | no |
| `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md` | bootstrap and first-admin paragraphs | tenant zone section, likely | no |
| `apps/docs/.../configuration/environmental-variables/+page.md` | new `BOOTSTRAP_*` names | only if it adds a task variable | only if it adds a variable (not expected) |
| `.github/workflows/main.yaml` | the bootstrap check step's name | Terraform check steps, possibly | no |
| `.planning/research/multi-tenant/CONFIG-AUDIT.md` | new columns and variables | new Terraform inputs, possibly | no |
| `apps/supabase/supabase/config.toml` | **not touched** | redirect entry | no |
| migrations and manifest | the only writer in wave A | no | no |
| `infra/scripts/*` | `bootstrap*.sql`, `grant-global-admin.sql`, `check-bootstrap.sh` | other files there (Terraform checks) | no |

Neither 263 nor 264 has a plan yet (their phase directories are empty), so the 264 and 263 columns are inferred from the roadmap's wave table, not read from plans.

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `open_for_voters` is the only project switch | a lifecycle status beside it, read by the same helpers | no policy text changes |
| a project is made by raw inserts and a hand-written settings row | one RPC and one private seeding function | a new project is usable without SQL |
| the first administrator is a project admin | a global admin script beside the project one | multi-project operator exists |

**Not present anywhere yet:** XC-4's `projectClosed` (decision only, `akita-ship-wip`).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The tenant zone and the deployment's reserved labels are stored in `private.deployment_settings`, written by the bootstrap's deployment step | Schema findings 1 | If the operator wants the zone only in Terraform and the frontend environment, the label rule can only check the first label of a full host and cannot check that a subdomain is inside the zone; the RPC then takes a full host |
| A2 | The deployment's default registration modes are a new `deployment_settings` column that the bootstrap writes from `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` | Schema findings 2 | If the default should instead be an RPC argument, the column goes and the wrapper gains a parameter |
| A3 | `projects.locales` is nullable (NULL = every supported locale), and the database checks only the shape of each code; membership in `supportedLocales` is checked by the adapter later | Schema findings 2 | If criterion 2 is read as database-enforced membership, a fourth `deployment_settings` column holding the supported list is needed, with a drift risk against `StaticSettings` |
| A4 | The bootstrap is split into two files, so a fresh deployment runs two commands | Schema findings 2 | If one command must remain, use one file with two transactions and decide what an unset `PUBLIC_PROJECT_ID` means |
| A5 | New `OV` codes take a separate block (`OV101` and up) | Schema findings 5 | If the project wants one running sequence, take `OV013` to `OV016` and re-check at merge |
| A6 | "One migration, written late" allows the file to be created by the first database plan and extended within the phase, with its manifest sha refreshed | Schema findings 5 | If the migration may be written only once, plans 01 and 02 merge into one plan |
| A7 | A project admin (not an editor) may read its project's `project_domains` rows | Schema findings 1 | If only account and global admins should read, the read policy needs a 9001 allow-list entry or the table becomes RPC-only |
| A8 | Authority refusals use `42501` and not-found uses `P0002`, as the existing admin RPCs do | Schema findings 5 | If every refusal must be an `OV` code (roadmap wording: "coded `OV` refusals"), two more codes are needed |
| A9 | Every status transition is allowed, `archived` to `active` included | Schema findings 3 | A one-way archive needs a refusal and a code |
| A10 | `supabase test db` accepts a single file path, and the partial unique index would or would not satisfy lint 0001 | Verification, finding 1 | Minor: run the whole suite; keep the plain index |
| A11 | The listed E2E projects pull their own setup dependencies under `--project` | Verification | A targeted run reports "did not run"; add the setup project's run first |

## Open Questions

1. **Should `get_public_app_settings` report a suspended project's Contestant App as closed?**
   - Known: for anon and no-grant callers of a suspended project the adapter already takes the closed branch and reads the four public values (`supabaseDataProvider.ts:129-158`). Answering `access.contestantApp: false` there would show the Contestant App's closed state on its entry screens today.
   - Unclear: whether the operator wants the entry screens closed or only the writes refused; signed-in contestants would still see open forms.
   - Recommendation: leave the function alone in this phase; decide with the XC-4 follow-up.

2. **Is the baseline still `242-full`?**
   - Known: the tree is 68 commits past it, with product changes. `243-full` and `244-full` were planned on the base branch.
   - Unclear: whether those runs exist and are green; `tests/e2e-runs/` is not in this checkout.
   - Recommendation: the orchestrator finds the latest green full run at or after `ee1234fa1`, or makes one, before plan 01's first code commit.

3. **Does Phase 270 need a project-to-primary-host function from this phase?**
   - Known: the roadmap's dependency line for 270 says "host and primary-domain lookup"; criterion 1 here asks for one host-to-project function.
   - Recommendation: grant the service role SELECT on `project_domains` now and let Phase 270 read the primary row directly or add its own function; do not add a second public function here.

4. **New user-facing strings.**
   - Known: the phase changes no frontend file. A suspended contestant's save shows the existing "locked" message for `OV002`.
   - Recommendation: none added here; suspended and archived wording comes with the adapter member after the rebase.

5. **Audit rows for project creation, status and domain changes.**
   - Known: ACC-05 is Phase 266, and `admin_audit_log.project_id` is NOT NULL with an entity-shaped row (`110-admin-audit-log.sql:9-15`).
   - Recommendation: nothing here; the two RPCs and the table triggers are single points where 266 can add the record.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker | local stack, isolated instances | yes, daemon not running until `openvaa-stack-up` | 29.9.3 | none |
| `openvaa-stack-up` | every `yarn db:*` and E2E command here | yes (`/usr/local/bin`) | n/a | none |
| Supabase CLI | reset, test, lint, types | yes (`node_modules/.bin/supabase`, also `/usr/local/bin`) | catalog pin | none |
| psql | operator scripts by hand | yes (`/usr/bin/psql`) | not read | `docker exec` psql in the db container, as `check-bootstrap.sh` does |
| Node | scripts, vitest | yes | 24.21.0 | none |
| yarn | workspace commands | yes | 4.18.1 | none |
| `shasum` | manifest sha256 | yes | n/a | `sha256sum` |
| Deno | Edge Function typecheck | not on PATH; pinned as a devDependency of `@openvaa/supabase` | 2.9.6 pin | not needed: this phase edits no Edge Function |
| `slopcheck`, `ctx7` | research tooling | no | n/a | not needed: no package, no library question |

**Missing with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP through `supabase test db`; vitest for the two TypeScript pin tests; bash check on an isolated instance; Playwright through `tests/scripts/e2e-run.sh` |
| Config file | `apps/supabase/supabase/config.toml`; `tests/playwright.config.ts` |
| Quick run command | `cd apps/supabase && npx supabase test db` (after `openvaa-stack-up` and `yarn db:reset`) |
| Full suite command | `yarn test:unit`, `yarn lint:check`, `yarn db:lint:sql`, `yarn check:schema-equivalence`, then the orchestrator's full E2E run |

How long the pgTAP suite takes was not measured.

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TEN-01 | table shape, privileges, each write refusal, label rules, one primary, lookup answers | pgTAP | `npx supabase test db` | no, Wave 0: `80-project-domains.test.sql` |
| TEN-01 | new definer functions are censused | pgTAP | same | yes, edit `07-rpc-security.test.sql` |
| TEN-02 | create by account and global admin; refusals; seeded rows; usable by voter and contestant | pgTAP | same | no, Wave 0: `81-create-project.test.sql` |
| TEN-03 | status refusal; suspended closed and locked; archived unresolved; admins unaffected | pgTAP | same | no, Wave 0: `82-project-status.test.sql` |
| TEN-03 | existing closed and locked behaviour unchanged for active projects | pgTAP + E2E | suite; `e2e-run.sh --project perm-closed-project` and the others of § 6 | yes |
| TEN-04 | bootstrapped and RPC-created projects equal in seeded rows | pgTAP | suite | no, in `81-...` |
| TEN-04 | two idempotent steps write and keep their rows | bash on isolated instance | `infra/scripts/check-bootstrap.sh` | yes, rework |
| TEN-04 | every `\getenv` name is documented | vitest | `yarn workspace @openvaa/frontend test:unit` (file `environmentReference.test.ts`) | yes, extend |
| TEN-06 | the grant is written once, refused for an unknown address | bash on isolated instance | `infra/scripts/check-bootstrap.sh` | no, new assertion |
| all | schema and migrations agree; lint advisors; types current | checks | `yarn check:schema-equivalence`, `yarn db:lint:sql`, `yarn lint:check` | yes |

Negative controls the standing rule asks for (each new guard seen failing once): the `status = 'active'` term removed from one helper turns `82-...` red; the INSERT policy's authority term replaced by `true` turns `80-...` red; the reserved list emptied turns the reserved-label assertion red; the conflict target removed from the grant script makes the second run fail.

### Sampling Rate
- **Per task commit:** the pgTAP suite and `yarn db:lint:sql` for a database task; the relevant vitest file or `check-bootstrap.sh` for an infra task.
- **Per plan close:** `yarn check:schema-equivalence`, `yarn lint:check`, `yarn test:unit`; plan 02 adds the targeted E2E runs.
- **Phase gate:** one complete full E2E run by the orchestrator on the integrated tip, delta 0 against the confirmed baseline.

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/80-project-domains.test.sql` (TEN-01)
- [ ] `apps/supabase/supabase/tests/database/81-create-project.test.sql` (TEN-02, TEN-04)
- [ ] `apps/supabase/supabase/tests/database/82-project-status.test.sql` (TEN-03)
- [ ] Local fixture identities for a project editor and a second account's admin, built inside the new files
- [ ] Baseline full E2E run confirmed on this branch's tip (orchestrator)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | unchanged; the global admin script grants authority to an existing, confirmed account |
| V3 Session Management | no | unchanged |
| V4 Access Control | yes | `user_can` over `public.grants` in policies and in the two definer RPCs; column grants keep `status`, `locales` and `verified_at` out of table writes |
| V5 Input Validation | yes | CHECK on host shape and locale list; trigger on label, zone and reserved names; enum types for status and kind |
| V6 Cryptography | no | none used |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| A tenant admin registers a host outside the tenant zone to receive another site's traffic or mailed links | Spoofing | the trigger requires `<label>.<tenant_zone>`; custom hosts are never verified by an API role |
| A tenant claims `admin`, `auth` or the central host's label | Spoofing | fixed reserved list plus the deployment's list |
| A project admin un-suspends or archives a project through the table | Elevation of privilege | `status` is outside the UPDATE column grant; only the RPC writes it, behind `account.manage_projects` |
| A definer function in `public` becomes a cross-tenant oracle | Information disclosure | `project_for_host` returns one uuid that the served page already publishes; the censuses in `07-rpc-security.test.sql` are updated on purpose; `search_path = ''` |
| A new `public` function is callable by anon through default privileges | Elevation of privilege | explicit `REVOKE ... FROM PUBLIC, anon` on the two admin RPCs; owner-only private function |
| Suspension bypassed through a path that reads the setting inline | Tampering | `storage_path_can` edited directly; registration pinned through `project_contestant_app_closed` |
| The operator's address or key appears in a process list or a log | Information disclosure | the script skeleton: environment only, bound parameters, `log_parameter_max_length_on_error = 0` |
| A grant-less first admin, or two global grants | Denial of service, repudiation | exactly-one-user check and the NULLS NOT DISTINCT conflict target |

## Sources

### Primary (HIGH confidence): read in this session
- `apps/supabase/supabase/schema/`: `000-enums.sql`, `100-tenancy.sql`, `106-app-settings.sql`, `109-deployment-settings.sql`, `110-admin-audit-log.sql`, `300-auth-tables.sql`, `301-auth-functions.sql`, `302-rls.sql`, `303-column-grants.sql`, `305-invitations.sql`, `400-storage.sql`, `503-entity-rpcs.sql`, `509-admin-nomination-review-rpcs.sql` (the cited ranges)
- `apps/supabase/README.md`, `apps/supabase/scripts/lint-schema.mjs`, `apps/supabase/scripts/check-schema-equivalence.sh`, `apps/supabase/supabase/migrations.manifest.json`, `seed.sql`
- `apps/supabase/supabase/tests/database/`: `00-helpers`, `07-rpc-security`, `25-matrix-conformance`, `30-closed-project`, `62-project-default-locale` (cited ranges)
- `infra/scripts/bootstrap.sql`, `grant-project-admin.sql`, `check-bootstrap.sh`
- `packages/dev-seed/src/supabaseAdminClient.ts:41-56, 699-742`
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts:100-165`, `apps/frontend/src/env.ts`
- `git show origin/akita-ship-wip:.planning/reviews/akita-ship-wip-OPENVAA-REVIEW.md` (XC-4, lines 201-222); `git grep projectClosed origin/akita-ship-wip -- apps packages tests` (no match)
- `git ls-tree` of the migrations directory on `origin/feat/admin-content-editing`, `origin/feat/voter-production-readiness`, `origin/akita-ship-wip`
- `.planning/workstreams/multi-tenant/ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`; `.planning/research/multi-tenant/AUDIT.md` §§ 5, 7, 13

### Not observed
- No stack was started and no command of the verification list was run.
- The body of `set_test_user` and the Playwright dependency graph were not read in full.
- v2.21's remaining phases' use of `OV013` and up, and the state of `243-full` and `244-full`.
- Plans of Phases 263 and 264 (none exist yet).
- `.claude/skills/database/*` was read only for its refusal-code list, not end to end.

## Metadata

**Confidence breakdown:**
- What exists today: HIGH, read at file:line
- Lifecycle design: HIGH that the four functions are the complete set of choke points found by grep; MEDIUM until pgTAP proves it
- `project_domains` design: MEDIUM, depends on A1 and A7
- Bootstrap split: MEDIUM, depends on A4
- Verification list: MEDIUM, nothing was run

**Research date:** 2026-12-13
**Valid until:** the rebase onto `akita-ship-wip` (migration numbers, XC-4 file shapes) or 30 days, whichever comes first
