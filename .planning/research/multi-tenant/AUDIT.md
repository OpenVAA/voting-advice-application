# Multi-tenant deployment — gap audit

**Started 2026-12-13** on branch `audit/multi-tenant-deployment`, cut from `origin/feat/admin-content-editing` at `ee1234fa1` (v2.21 admin-content, phases 240–243 in flight). v2.20 was read on `origin/feat/voter-production-readiness` at `91aabba8c`. Status: **first pass**. Citations were read by four parallel read-only audits plus spot checks. Nothing here has been executed or measured on a running stack.

**Target.** A downstream repository (shaped like `OpenVAA/deploy-nuortenvaalikone`, with this repo as upstream) runs **one deployment that serves many projects at once**. Each project is on its own custom domain or on an `*.openvaa.org` subdomain. Admins range from a full (global) admin across every project down to project admins and editors, and per-action / per-project-list ACL scoping is wanted.

## 0. Verdict in one paragraph

**The database is already multi-tenant. Everything around it is single-tenant.** Every content table carries `project_id`, every RPC takes `p_project_id`, RLS and storage paths isolate projects, and no SQL function assumes a single project. The single-project pin is everywhere else:

- `PUBLIC_PROJECT_ID`: one value per process, read at run time, not build time. Used by the frontend adapters, `hooks.server.ts` and three Edge Functions.
- `ORIGIN` and `SITE_URL`: one origin per deployment.
- One CloudFront alias with one certificate, one SES identity and one PostHog key.
- Build-time `StaticSettings`: locales, colours, font, `admin.email`, favicon and `instance/` assets.

On the authority side the grant model has the right shape (global, account, project and entity scopes). It lacks three things:

- per-action scoping;
- a way for a project admin to appoint another project admin;
- any RPC to list or revoke grants.

There is also no cross-project admin surface: no project switcher, no project list and no combined task queue.

Three server-side module singletons would leak data between tenants as soon as one process serves two projects (§ 2.3). They must be fixed before anything else.

## 1. Requirement-by-requirement gap

| # | Requirement | Today | Gap | Size |
|---|---|---|---|---|
| R1 | Many projects running at once | DB: yes. Frontend, Edge Functions and infra: one project per process (`PUBLIC_PROJECT_ID`) | Resolve the project per request from `Host`; remove the env pin (§ 2) | **L** |
| R2 | Project admins and full admins, the latter with rights on every project | `grants` has `(global, admin)` = all 23 verbs everywhere, `(account, admin)` = all within the account, `(project, admin)` = 20 verbs (`301-auth-functions.sql:137-269`) | Model exists. A full admin is `(global, admin)`, or `(account, admin)` if tenants are grouped under accounts. Missing: UI and RPCs to manage these grants (R6, R7) | S |
| R2b | ACL scoping by action type and by one project, all projects or a list — **SKIPPED (§ 12)** | Fixed role × permission matrix (`grant_role_permissions`, IMMUTABLE CASE). One row targets one scope and one target. Rows only add (`user_can` unions, `301:606`) | A project list is already expressible as N project rows; a "list" is just a UI concept. Per-action scoping needs either a `permissions grant_permission[]` column that `user_can` intersects with the matrix, or named roles beyond admin/editor (the enum comment at `000-enums.sql:38` argues against a third role). Touches `user_can`, `invitations_role_confers_check` (`305:123-127`), the claim, the token hook, `25-matrix-conformance`, lint check 9001 and `roles.ts` (§ 3) | **M–L** |
| R3 | Combined pending-task queue for a multi-project admin | `admin_pending_tasks(p_project_id, …)` (`509:1347`) is per project and returns NULL without `project.edit_entities` there | New `admin_pending_tasks_multi(p_project_ids uuid[] or null for all reachable, …)`, or a wrapper that unions per-project pages with a `project_id` column; Admin App view with a project column and filter. Paging across projects needs one ordered query, not N pages merged client-side | M |
| R4 | All customisations per project (v2.20 included) | `app_settings.settings` (all DynamicSettings) and `.customization` (`publisherName`, logo, posters, `translationOverrides`, FAQ) are per project. Build-time: `supportedLocales`, `colors`, `font`, `logo` fallback, `admin.email`, favicon, `instance/messages`, `instance/static` | v2.20 already plans to store branding (colours, fonts, logos, favicon, OG, front-page and page content) in `customization` and derive the theme at SSR (BRAND-01..06, FRONT-*, PAGES-*: phases 219–224, pending). That plan is multi-tenant-compatible **if** the SSR theme derivation is per request with no build-time fallback. Still left: `supportedLocales` (Paraglide compiles `baseLocale` and the URL strategy, so this is the hardest item), `admin.email`, and the analytics test conditions (ANLT, phase 228), which must be settings rather than env (§ 4) | **L** (locales) / S–M (rest) |
| R5 | Full admin adds project admins | Only by invitation: a project-admin promise needs `account.manage_admins` on the project's account (`305:253`), so global or account admins can do it. No direct grant RPC. `infra/scripts/grant-project-admin.sql` is service-role SQL | Admin App UI for inviting a project admin (the policy already allows it); create-project flow (R8) | S–M |
| R6 | Project admin adds project editors **and admins** — **SKIPPED (§ 12)** | Editors: allowed (`project.manage_editors`). Admins: **refused by design**. The comment at `305:253` says "a project admin cannot promise a project admin's" | A deliberate policy change. Add an arm with `project.manage_admins` (a new verb) or reuse `project.manage_editors` for admin promises. It needs an operator ruling: it lets a project admin create peers who can then remove them, unless revocation is scoped (R7) | S (SQL) + ruling |
| R7 | (implied by R5/R6) list and revoke a project's people | Not found: no RPC lists a project's grants or revokes a project grant. `get_user_project_grants` returns the caller's own. Only `admin_detach_entity_editor` deletes, and only entity grants. Claimed invitations cannot be deleted | `admin_project_members(p_project_id)` and `admin_revoke_grant(…)` as DEFINER functions with the same authority map as invitations. Grant changes are not audited (§ 3.3) | M |
| R8 | (implied) Create a project | Raw `INSERT` gated by `account.manage_projects` (`302:87-119`). No trigger seeds `app_settings`; `default_locale` defaults to `'en'`. `bootstrap.sql:194-232` seeds one hard-coded account and one project | `admin_create_project(account_id, name, default_locale, domain/slug)` that seeds `app_settings` (with `servedEntityTypes`, otherwise nothing is honoured), the domain row and storage; Admin App "Projects" page for global and account admins | M |
| R9 | Custom domains or openvaa subdomains per project — **subdomains first (§ 12)** | One `var.domain`, `aliases = [var.domain]`, one viewer certificate (`frontend-service/edge.tf:4-63`). The origin policy strips `Host` (`edge.tf:97-105`). `ORIGIN` is fixed. Auth `site_url` and `uri_allow_list` are single (`modules/supabase/settings.tf:27-28`). The Edge Functions' `SITE_URL` builds every mailed link | A `project_domains` table (`host` unique → `project_id`, primary flag); forward the viewer host (CloudFront Function → `x-forwarded-host`, adapter-node `HOST_HEADER` instead of `ORIGIN`); wildcard certificate for `*.openvaa.org` plus per-customer certificates (ACM SAN quota, so consider CloudFront SaaS/multi-tenant distributions); a redirect allowlist entry per domain; Edge Functions build links from the project's primary domain (§ 5) | **L** |
| R10 | Per-project analytics — **stamp only first (§ 12)** | One PostHog key per deployment (`ANALYTICS_*` env, `lib/server/analytics/runtime.ts:34`). Events carry **no project id** (`providers/posthog.ts:42-58`). Only `analytics.trackEvents` is per project | Minimum: stamp `openvaa.project` (and host) on every relayed event and filter in PostHog. Stronger: an optional per-project PostHog project key in a server-only per-project config (never anon-readable). Consent and visit-id modes should be settings if tenants differ legally (§ 6) | S (stamp) / M (routing) |

## 2. Serving many projects from one process

### 2.1 Project resolution

- `PUBLIC_PROJECT_ID` is read at run time (`apps/frontend/src/env.ts:9-13`) through a single accessor (`src/lib/utils/constants.ts:14`).
- The seam already exists: `SupabaseAdapterConfig.projectId` (`supabaseAdapter.type.ts:70-71`, today "for tests"), with the env value as fallback in `resolveProjectId` (`supabaseAdapter.ts:29-38`).

Work:

1. `hooks.server.ts`: map `event.url.host` to a project through `project_domains`, memoised per host with a short TTL. Set `event.locals.projectId` and answer 404 for unknown hosts. `SERVED_PROJECT_ID` (`:56`, written into `data-project-id` at `:108`) becomes per request; the E2E preflight (`tests/tests/support/servedProject.ts`) keeps working.
2. `dataProvider.ts:26-69` `resolveAdapterConfig`: every `AdapterSource` arm carries `projectId`. The root `+layout.server.ts` returns it and `+layout.ts` forwards it, so the universal and browser adapters stop falling back to env. Then remove the fallback.
3. Server call sites that read the configured project:
   - `requireAdminIdentity.ts:55`
   - `projectDefaultLocale.ts:147-151`
   - `supabaseDataWriter.ts:602-604`, whose "a different project than this deployment" message is reworded
   - the OIDC callback (`api/oidc/callback/+server.ts:233`)
   - `requiredEnv.ts:66-67`, which keeps `PUBLIC_PROJECT_ID` as optional single-tenant mode or drops it
4. `ORIGIN` → `HOST_HEADER`/`PROTOCOL_HEADER` (behind CloudFront only). `url.origin` feeds the OIDC `redirect_uri`, the analytics same-origin check and the identity-provider route, so it must be the tenant's origin.
5. Keep a single-tenant mode (env pin) for the existing per-election deployments and E2E. Multi-tenant mode is opt-in, for example `PROJECT_RESOLUTION=host`.

### 2.2 Edge Functions

- `account-access`, `send-email` and `contestant-admin` refuse every project other than `PUBLIC_PROJECT_ID` (`_shared/deploymentProject.ts`, a single-uuid equality).
- Every mailed link is `${SITE_URL}/${locale}/…` (`_shared/signInLink.ts:58-62`) and must pass the redirect allowlist (`account-access/linkIssue.ts:162-165`).
- The sender is always `SMTP_FROM`.

Work:

- Replace `isDeploymentProject` with "the project exists and is served" (`projects` row plus a primary domain).
- Read the site URL from the project's primary domain.
- Sender: one verified shared sender (`noreply@openvaa.org`) with a per-project display name, or per-project SES identities for custom domains.
- `identity-callback` already takes the project from the request.

### 2.3 Cross-tenant leaks in module state (fix first)

| Where | What leaks |
|---|---|
| `src/lib/i18n/overrides.ts:13` | `overrideMap` is keyed by locale only and written on the server by `routes/+layout.ts:33-36`. It is never cleared, and it is skipped when a project has no overrides. Project A's translation overrides render in project B's SSR. **This is already a latent bug single-tenant: an override removed in the Admin App survives until the process restarts.** |
| `src/lib/i18n/init.ts:66-70` | The module `defaultLocale` is mutated per request by `setDefaultLocale` (`projectDefaultLocale.ts:126-130`). With concurrent requests the last writer wins |
| `src/lib/server/i18n/projectDefaultLocale.ts:4,48-151` | One memo per process ("A deployment serves one project"). Needs a `Map<projectId, memo>` |
| `src/lib/server/admin/jobs/jobStore.ts:10-11` | `activeJobs` and `pastJobs` have no project key; the cleanup is per feature only |
| `src/lib/server/analytics/runtime.ts:34` | One queue and one provider (fine if events are stamped, § 6) |

Overrides and the default locale should become request-scoped: pass them through `event.locals` or the layout data, never module state on the server. **Fixed by XC-56 on `akita-ship-wip` (§ 10).**

## 3. Authority and ACL

### 3.1 What exists

- `public.grants (user_id, scope, target_type, target_id, role)`, defined at `300-auth-tables.sql:12-30`. `scope ∈ {global, account, project, entity}` and `role ∈ {admin, editor}`.
- 23 verbs (`000-enums.sql:42-66`).
- Reach is downward: global → account → project → entity.
- Row-level security reads the table (not the JWT), so a grant change takes effect immediately.
- The JWT `grants` claim feeds only the app-entry gates (`lib/auth/roles.ts`). `hasAnyGrant` ignores `target_id`, so "admin somewhere" lets a user into `/admin`, and the per-project check is then the DB's `get_user_project_grants` (`routes/admin/(protected)/+layout.server.ts:43-52`). That is correct for multi-project use once the project is per request.

### 3.2 Per-action scoping: options

| Option | Shape | Pros | Cons |
|---|---|---|---|
| A. `permissions grant_permission[] NULL` on `grants` and `invitations` | NULL means the role's full matrix; otherwise `user_can` requires the verb in both the matrix and the array (it can only narrow) | Least change to semantics; reuses the 23 verbs; "questions only on X, Y" is 2 rows with `{project.read_structure, project.edit_questions}` | The 23 verbs are too fine for a UI, so presets are needed (§ 3.4). The unique key must include it, or the array must be forbidden from varying per target. The token hook and claim grow |
| B. Named roles (a `roles` table of verb sets; `grants.role_id`) | Matrix rows become data | Flexible; per-tenant custom roles | Biggest change; the matrix is no longer one IMMUTABLE function, which costs per-row RLS performance (the `SECURITY DEFINER` nesting lesson, `database` skill § 6b) |
| C. More `grant_role_type` values (`content_editor`, `reviewer`, …) | New CASE arms | Smallest code change | Enum churn; the enum comment argues against it; not composable |

**Recommendation: A, with UI presets** ("Full project admin", "Content editor: questions and categories", "Nominations reviewer", "Read-only"). It narrows only, so no existing guarantee weakens. Keep project lists as N rows and present them in the UI as one person with a list of projects.

### 3.3 Grant management gaps

- No RPC lists a project's members, revokes a project or account grant, or changes a role.
- Claimed invitations stay as rows forever and cannot be deleted. That is fine as history, but the UI must show grants, not invitations.
- `admin_audit_log` (`110-admin-audit-log.sql`) has no grant, invitation, project or account actions. **Grant and role changes, project creation and domain changes should be audited.** This is a standard multi-tenant requirement (who gave whom access to what).
- A project admin promising a project admin (R6) is refused by the inline policy at `305:253` onward. Changing it means a new arm in all three invitation policies (lint 9001 and the census read the literals), an operator ruling, and a decision on whether a project admin may revoke another project admin.

### 3.4 Admin App

- There is no project switcher; the project is always the env project.
- Needed:
  - a `get_my_projects()` RPC (the projects reachable by the caller's grants, with the caller's effective verbs);
  - project selection: on the tenant's own host the project is implied, and a full admin on a central admin host (`admin.openvaa.org`) gets `/admin/[projectId]/…` routes or a session-held current project;
  - a combined dashboard (R3);
  - pages for Projects, People and access, and Domains.

**Decision needed:** does the Admin App live on each tenant domain, on one central host, or both? A central host avoids per-domain sign-in (cookies are host-only, `src/lib/supabase/universal.ts:32`) for people who manage many projects.

## 4. Customisation: global vs per project

| Item | Today | v2.20 plan | Multi-tenant need |
|---|---|---|---|
| All DynamicSettings (`survey`, `entityDetails`, `header`, `entities`, `matching`, `questions`, `results`, `elections`, `access`, `notifications`, `contestantApp`, `analytics.trackEvents`) | per project (`app_settings.settings`) | new keys (weights, live results, metric, auto-advance, n/N, …) as DynamicSettings | none, provided v2.20 keeps every new key in `StoredSettingsSchema` |
| `publisherName`, `publisherLogo`, posters, `translationOverrides`, `contestantAppFAQ` | per project (`app_settings.customization`) | extended (dark logo, favicon, admin poster, OG, front page, pages) | none beyond § 2.3's leak |
| Brand colours | build-time CSS (`vite.instanceTheme.ts`) | BRAND-01: inputs in `customization`, derived at SSR (phase 219) | **Check in phase 219 that the build-time theme is only a default, with no per-instance CSS baked in** |
| Font | build-time `StaticSettings.font` | BRAND-02: upload or URL in `customization` | same check |
| Favicon, `theme-color` meta | `static/favicon.png`, `+layout.svelte:243` | BRAND-03 | the favicon must be served per request, not from `/static` |
| `supportedLocales` | build-time; Paraglide compiles `baseLocale` and the URL strategy (`paraglide.options.ts:19-32`); `projects.default_locale` is per project | not in v2.20 | **Hardest item.** Compile the union of every locale tenants may use; add `projects.locales text[]` (or a setting) limiting the offered ones; the unprefixed base locale must become the project's default. Paraglide's `url` strategy with a compile-time `baseLocale` cannot do that unchanged, so the options are a custom strategy, or always-prefixed URLs plus a redirect from `/` |
| `admin.email` (Feedback, ContactSupport) | build-time | — | move to `customization` (`supportEmail`) |
| `instance/messages`, `instance/static` | build-time overlay | — | stays as a **deployment-wide** brand layer (the operator's own); tenant text goes through `translationOverrides`, tenant assets through storage |
| Analytics provider, key, consent and visit-id modes | env | ANLT-01..03 (phase 228): test conditions, trackingId | conditions as per-project settings; see § 6 |
| Identity provider (Signicat/Idura) | env, per deployment; `identity-callback` env | — | per-project IdP **client** if tenants need their own registrations; at least each tenant's redirect URI must be registered with the provider |
| Old downstream code customisations (intro videos, results video, statistics page, maintenance page, custom front page; seen in the 2024 `deploy-nuortenvaalikone` fork) | code edits | v2.20 FRONT, PAGES and VIDEO make most of these data-driven | anything still code-level cannot differ between tenants of one deployment. Rule for the downstream: no route or component forks, only settings, content and assets |

## 5. Domains and infra

- **Data model.** `project_domains (host text PK, project_id, kind subdomain|custom, primary bool, verified_at, created_at)`. It is service- or admin-written, readable by the frontend server only (a definer lookup, or the secret key server-side), and audited.
- **Edge.**
  - CloudFront aliases become a list: `*.openvaa.org` plus custom hosts.
  - Viewer certificates: a wildcard plus per-customer certificates. The ACM SAN quota (default about 10) suggests CloudFront SaaS Manager / multi-tenant distributions, or one distribution per custom-domain group.
  - Forward the host to the origin: today `Managed-AllViewerExceptHostHeader` deliberately drops it, so a CloudFront Function copies it into `x-forwarded-host`, which adapter-node reads with `HOST_HEADER`.
  - The WAF stays per distribution.
- **Custom-domain onboarding.** The customer adds a CNAME and an ACM DNS validation record. A pipeline (Terraform var list, or an API-driven job) issues the certificate and adds the alias, then `verified_at` is set. Unverified hosts must not serve.
- **Auth.**
  - Every tenant origin's `/auth/confirm` goes in `uri_allow_list` (wildcard `https://*.openvaa.org/**` plus each custom domain, written by the supabase module from the domain list).
  - `site_url` stays one value and is unused for links, which the Edge Functions build.
  - One shared auth user pool across tenants, which is acceptable given per-project grants. A user signed in on two tenant domains has two separate sessions.
- **Mail.**
  - One SES identity per sending domain, or a shared `openvaa.org` sender with a per-project display name and `Reply-To`.
  - Per-tenant DMARC and SPF exist only for custom sender domains.
- **Bootstrap.** Split `bootstrap.sql` into per-deployment rows (`deployment_settings`, `storage_config`, operator account) and a per-project bootstrap (the `admin_create_project` RPC of R8). Its hard-coded account `…0001` becomes the operator's account.

## 6. Analytics

- Stamp `openvaa.project` (the project id) and `openvaa.host` on every relayed event in the relay (`api/usage`, `relay.ts`, `providers/posthog.ts`), never trusting the client. This is the minimum and works with one PostHog project and per-project dashboards or filters.
- Optional per-tenant destination: a server-only `project_secrets` / `project_integrations` row (PostHog key and host) read by the relay. It is never in `app_settings` (anon-readable). The relay queue then batches per destination.
- Consent mode and visit-id mode are legal choices and may differ by tenant, so they should move from env to per-project settings with the env as the default.
- Tenant access to analytics: per-project PostHog projects give tenants their own dashboards. Otherwise only the operator sees data, unless a reporting view is built into the Admin App.

## 7. Other standard multi-tenant requirements to decide

1. **Tenant lifecycle.** Create, suspend (serve a "closed" page; contestants locked), archive and delete (cascade is already there through `ON DELETE CASCADE`; storage cleanup per project; a grace period). Today `open_for_voters` is the only switch.
2. **Data export / portability.** Per-project export (bulk export mirrors `bulk_import`; the v2.21 interchange format covers questions only).
3. **Quotas and abuse limits.** Not found anywhere. Candidates: storage per project, entity and question counts, mail sends per project per day. Mail is the important one, because one tenant can burn the shared SES reputation. Several existing throttles are per address across all projects (`link-address:`, `confirm:`), and the feedback limit and the 10-pending-parents cap are global. Review whether those should be per project.
4. **Noisy neighbour and performance.** One Supabase database serves all tenants. RLS paths already key on `project_id`. Load-check (`infra/scripts/load-check`) needs a multi-project scenario; consider the Supabase compute size per number of concurrent elections.
5. **Audit.** Extend `admin_audit_log` to grants, invitations, settings, customization, domains and project lifecycle (today only contestant and nomination actions). Add a project-independent audit for account and global actions (`project_id` is NOT NULL today).
6. **Support / impersonation.** Act-as exists for contestants (`00020_admin_act_as.sql`). A full admin entering any project is covered by `(global, admin)`. Decide whether global-admin reads inside a tenant should be audited.
7. **Legal per tenant.** Privacy policy, terms of use (`terms_of_use_acceptances` is already per project), the data controller's identity and a DPA. Privacy texts are messages, so they are per project through overrides, but a structured "controller" block is cleaner.
8. **Backups and restore per tenant.** PITR is per database; restoring one tenant needs a per-project export/import path (item 2).
9. **Secrets per tenant.** IdP client secrets and analytics keys need a server-only per-project secret store (Supabase Vault or AWS Secrets Manager keyed by project), never `app_settings`.
10. **Release cadence.** One deployment means every tenant gets every release at once. Election-day freezes then conflict across tenants, so plan a release-freeze calendar or per-tenant canary hosts.
11. **Observability.** Logs and probes should carry the project or host (`/api/health` and `/api/diagnostics` are process-wide). The deployed smoke probe needs a list of hosts.
12. **SEO and sharing.** There is no sitemap, robots or OG route. v2.20 BAR-05 adds OG per project; a per-host `robots.txt` and sitemap are needed for custom domains.
13. **E2E.** The preflight's served-project check becomes "the host resolves to the seeded project". Add a two-project spec: isolation of data, overrides and locale under concurrent requests (the § 2.3 leaks are the negative control).

## 8. Proposed phasing (sketch, for discussion)

Ordered so that the upstream gains value even in single-tenant mode.

1. **Request-scoped state** (§ 2.3). Fixes the translation-override staleness bug today. No behaviour change. *Prerequisite for everything.*
2. **Grant management in the DB.** List and revoke RPCs, audit of grant and invitation actions, the ruling on project admin → project admin, and `get_my_projects`.
3. **Per-action scoping** (option A) with presets; matrix conformance and lint updated.
4. **Project lifecycle.** `admin_create_project` (seeding `app_settings`), suspend and archive; `project_domains` table.
5. **Host → project resolution** in the frontend and Edge Functions behind `PROJECT_RESOLUTION=host`; `HOST_HEADER`; links and sender per project.
6. **Admin App multi-project.** Project switcher or central admin host, Projects / People / Domains pages, combined pending-task queue (R3).
7. **Per-project analytics stamping**, then optional per-tenant destinations and per-project consent mode.
8. **Locales per project** (Paraglide strategy), `admin.email` → customization.
9. **Infra.** Multi-alias distribution, wildcard and custom certificates, redirect allowlist from the domain list, mail sender strategy, per-project bootstrap, multi-host probe and load-check.
10. **Downstream repo template.** What a multi-tenant downstream holds (`instance/` brand layer, infra envs, project list) vs what moves to data.

**Coordinate with v2.20** (phases 219–224, pending). Ask that branding, OG, favicon, front-page and page content land as per-project data derived per request, with no build-time per-instance output. Otherwise items 1 and 8 grow.

## 9. Open decisions for the operator

1. Central admin host vs Admin App on each tenant domain (or both). **Closed:** one central host (§ 13).
2. Per-action scoping: option A (narrowing `permissions[]`) vs named roles. **Closed:** neither, the current model stays (§ 12.1).
3. May a project admin appoint and remove other project admins (R6)? Who may remove whom? **Closed:** no; a global admin does (§ 12.1).
4. Is "full admin" `(global, admin)`, or `(account, admin)` with one account per operator or customer? (Accounts could model customers that own several projects.) **Closed:** `(global, admin)` (§ 13).
5. Analytics: one shared PostHog with a project property, or a destination per tenant? Do tenants get dashboard access? **Closed:** shared, stamp only (§ 12.1).
6. Mail sender: shared `openvaa.org` sender vs per-custom-domain SES identities. **Closed:** shared (§ 13).
7. Custom-domain issuance: Terraform var list (operator-attended) vs API-driven automation. **Deferred** with custom domains.
8. Locales: compile the union with per-project limits, or keep the locale set per deployment? **Closed:** the union, with a subset per project (§ 11).
9. Keep single-tenant mode (env pin) as a supported upstream configuration? Recommended: yes. **Kept:** `single` mode is the default.

## 10. Related decisions taken elsewhere

These decisions are recorded in `.planning/reviews/akita-ship-wip-OPENVAA-REVIEW.md` on `akita-ship-wip` (head `22a7b55c5`) and were confirmed with that session on 2026-12-13.

- **XC-4: recommended option ticked.** `access.voterApp` and `access.adminApp` are retired. The adapter derives a `projectClosed` flag from `projects.open_for_voters`, which RLS enforces. `perm-access-disable` and `perm-closed-project` are rewritten in the same change. This is the closure signal that project suspend and close (§ 7 item 1) build on.
- **SRV-1: recommended option ticked.** The static-file data mode is deleted: `dataAdapter 'local'`, `LOCAL_DATA_DIR`, the `apiRoute` adapter, the server-side local adapter, `/api/data` and the file-writing `/api/feedback`. The code is archived on `archive/static-file-data-mode`. Every deployment, single- or multi-project, is Supabase-backed.
- **XC-56 (filed 2026-12-13, `bd439c851`, "fixed by default") takes over § 2.3's i18n leaks.** `overrideMap` and `setDefaultLocale` become request-scoped. Server readers take both values from the request, the project comes from the adapter's `projectId` (never `PUBLIC_PROJECT_ID` directly), any cache and the `projectDefaultLocale` memo are keyed by project id, and negative controls cover an override that is then removed and interleaved SSR default locales. It lands with that review's fix run. The job store and analytics rows of § 2.3 stay with this workstream.

## 11. Requirement: prune StaticSettings to their minimum (operator, 2026-12-13)

**Goal:** `StaticSettings` hold only what is deployment-wide by nature. Every value a tenant could reasonably want to differ is a per-project value, with the static one as its default.

**Starting point.** The settings as they stand after the `akita-ship-wip` review fixes (SRV-1 removes the adapter choice).

| Key | After the review | Requirement |
|---|---|---|
| `admin.email` | unchanged | **STATIC-01.** It stays as the deployment's default and super-admin contact. Each project resolves its own admin contact in this order: <br>1. an explicit project setting (`customization.adminEmail`, or a `projects` column); <br>2. the address of a project admin user, where one exists (chosen deterministically, e.g. the oldest `(project, admin)` grant holder); <br>3. the static `admin.email`. <br>Every consumer reads the resolved value: `Feedback.svelte:153`, `ContactSupport.svelte:86`, mail templates, and the Edge Functions' reply-to. **Exposure:** a project admin's address must not reach anon clients unless it is explicitly the published contact. Resolve it on the server, and show a user's address only after the admin has opted in. |
| `appVersion` (`version`, `requireUserDataVersion`, `source`) | unchanged | **STATIC-02.** Stays static. It is deployment-wide by nature. |
| `dataAdapter` → `pageSize` only | renamed candidate `supabase.pageSize` | **STATIC-03.** The frontend does need it: every `fetchAllRows` call in `supabaseDataProvider.ts:262-561` requests `range(0, pageSize-1)`. So it cannot move *only* to `config.toml`. Today it is stated three times, all `50000`: `staticSettings.ts:17`, `config.toml:29` (`max_rows`) and `infra/modules/supabase/hosted-settings.json:5` (`max_rows`). Remove it from `StaticSettings`. The frontend reads one constant (e.g. `SUPABASE_PAGE_SIZE` in `@openvaa/supabase-types`), and a unit test asserts it equals `max_rows` in both `config.toml` and `hosted-settings.json`, so the three cannot drift. It is not tenant-configurable. |
| `colors` (light, dark) | unchanged | **STATIC-04.** These become the **defaults** that each project's v2.20 branding (BRAND-01, phase 219: theme inputs in `customization`, derived at SSR) overrides. Requirement on v2.20: the derivation runs **per request from the project's stored inputs**, and the build-time CSS from `vite.instanceTheme.ts` is only the default theme, never per-instance output that a project cannot override. |
| `font` (`name`, `url`, `style`) | unchanged | **STATIC-05.** Same as STATIC-04: a default, overridden by the project's BRAND-02 font (upload or URL in `customization`), resolved per request. |
| `supportedLocales` | unchanged | **STATIC-06.** Redefined as **the locales available to any project**: the compiled Paraglide catalogue set. Each project stores its own non-empty subset with a default (`projects.locales text[]` plus the existing `projects.default_locale`, CHECK default ∈ locales, and a trigger or app check that every entry is in the static set). Every locale-dependent surface uses the project's subset: <br>- the language switcher; <br>- the `url` strategy's unprefixed base locale (the project's default, not a compile-time `baseLocale`; see § 4); <br>- the contestant and admin locale lists (`dataWriter.ts:118`, admin entity `+page.server.ts:54,90`, contestant `+layout.server.ts:86`); <br>- `requiredLocale` inputs; <br>- the zod checks on localized values; <br>- mail locale selection; <br>- `email_*` preferred-locale validation. <br>A locale removed from a project hides that locale's stored translations; it does not delete them. |

**Done when:**
- `StaticSettings` holds exactly `admin.email`, `appVersion`, `colors`, `font` and `supportedLocales`, with the meanings above.
- `dataAdapter` is gone.
- A project with its own admin contact, theme, font and locale subset renders and mails with them, and a project without them falls back to the static values. Both cases are covered in a two-project E2E spec.
- The `instance/staticSettings.json` overlay documentation states which keys are defaults and which are deployment-wide.

## 12. Operator rulings of 2026-12-13 and the requirements they add

These rulings override the rows of § 1, the options of § 3.2, and the items of §§ 8–9 they name.

### 12.1 Rulings

- **R2b skipped.** The current ACL model stays: the fixed role × permission matrix and one grant row per scope and target. A project list is N project rows. Option A of § 3.2 is not built, and decision 2 of § 9 is closed.
- **R6 skipped.** A project admin does not appoint project admins; a global admin does. The invitation policy at `305-invitations.sql:253` stays as it is, and decision 3 of § 9 is closed. R5 (a full admin adds project admins) and R7 (list and revoke a project's people) stand.
- **R9: subdomains first** (`<slug>.openvaa.org`). Custom domains are a later step on the same `project_domains` model. One wildcard viewer certificate (`*.openvaa.org`) and one wildcard CloudFront alias cover every tenant, so the ACM SAN quota, per-customer certificates and SaaS distributions are deferred with the custom domains. The `project_domains` table keeps its `kind` column from day one. Wildcard callbacks: see § 12.2.
- **R10: stamp only.** The relay stamps `openvaa.project` and `openvaa.host` server-side on every event. There is no per-tenant destination for now, and decision 5 of § 9 is closed for the first release.

### 12.2 Wildcard callbacks (answer to the R9 question)

**Supabase Auth: yes, by its documentation; not yet observed on this project's hosted instance** (Phase 264 observes it). GoTrue's redirect allowlist accepts glob patterns: `*` matches within a host label or path segment, and `**` matches across separators. One entry, `https://*.openvaa.org/**/auth/confirm` (or `https://*.openvaa.org/**`), admits every tenant subdomain's confirm page.

- `account-access` does not re-implement the matching: `redirectAdmitted` (`account-access/index.ts:304-318`) asks GoTrue's own `/auth/v1/verify` whether a `redirect_to` is admitted. So a wildcard entry is honoured by the Edge Function too, with no code change there.
- Changes needed:
  - `infra/modules/supabase/settings.tf:28` builds `uri_allow_list` as `public_origin × redirect_callback_paths`. It must emit the wildcard origin, and its `settings.tftest.hcl:114` assertion must change.
  - `config.toml:196` (local) gets the equivalent for local subdomain testing, e.g. `http://*.localhost:5173/**`.
- **Caveat:** the wildcard admits *any* subdomain of `openvaa.org`, so every subdomain must be one we control. Keep tenant hosts on a dedicated zone or subzone (e.g. `*.vaa.openvaa.org`) so that a stray or delegated record elsewhere in `openvaa.org` cannot receive auth tokens. The frontend answers 404 for an unknown host (§ 2.1), and DNS for the wildcard points only at our distribution.

**Identity providers (OIDC): do not rely on wildcards.** OAuth 2.0 / OIDC best practice, and most providers' client registrations, require an exactly matching `redirect_uri`. Whether Signicat or Idura accept a wildcard is **unverified here**; it is checked against the provider's client settings before any design depends on it.

- The design that needs no wildcard is **one central callback host**, e.g. `auth.openvaa.org/api/oidc/callback`, registered once.
- `/api/oidc/authorize` on the tenant host puts the tenant host or project, with a nonce, into the signed `state`, and uses the central `redirect_uri`.
- The central callback verifies the token and runs `identity-callback` for the project named in `state`, which already takes `project_id` from the request.
- It then redirects back to the tenant host with the short-lived sign-in token, which the tenant host verifies on its own origin. Supabase sessions are host-only cookies, so the session must be established on the tenant host, not on the central one.
- `state` must be signed and bound to the browser (the existing nonce or PKCE), and the return host must be checked against `project_domains`, so that the callback cannot be used as an open redirect.

**Requirement R9-AUTH-01:**
- Supabase uses one wildcard redirect entry for the tenant zone.
- The identity provider uses one central callback.
- Neither list grows when a project is added.
- Done when a third subdomain project signs in by email link and by bank ID with no change to Supabase or provider settings.

### 12.3 New: every applicable setting per project (CONFIG-01, audit then prioritise)

**Requirement CONFIG-01.** Every configuration and setting option that a tenant could reasonably want to differ becomes per project (stored in the project's `app_settings` or a server-only per-project config). The only exceptions are the static settings kept by § 11 and the deployment-wide infrastructure values.

- First step: **an audit**. It lists every env var (`apps/frontend/src/env.ts`, the Edge Functions' env, `infra/envs/*/aws/task-environment.json`), every `StaticSettings` key, every `private.deployment_settings` column and every build-time `instance/` input.
- It classifies each one:
  - (a) per project;
  - (b) deployment-wide by nature (Supabase URL and keys, `ORIGIN`/host handling, SMTP transport, provider credentials, `behind_cloudflare`, `access_caller_max`, `appVersion`);
  - (c) per project but secret, which goes to a server-only per-project store and never to `app_settings`, which is anon-readable.
- Then **prioritisation**: each (a) and (c) item gets a size and a release order.
- Known members of (a), to confirm in the audit:
  - analytics **consent mode** and **visit-id mode** (`ANALYTICS_CONSENT_MODE`, `ANALYTICS_VISIT_ID_MODE`), with the env as the deployment default;
  - `ANALYTICS_FLUSH_INTERVAL_MS` (probably (b));
  - whether bank-ID identification is **enabled for the project** (§ 12.4);
  - the survey link and other `instance/` texts not yet in `customization`;
  - the mail sender display name and reply-to;
  - the per-project admin contact (STATIC-01);
  - the per-project locale subset (STATIC-06);
  - the v2.20 branding items (BRAND, FRONT, PAGES, OG), which must land per project;
  - the v2.20 ANLT test conditions.
- Known members of (b): the identity provider's client, issuer and JWKS (one provider for every project, § 12.4), the PostHog key and host (one destination, R10), the Supabase and AWS settings.
- Output: a classified table in this directory and a prioritised list. Done when every env var and static key in the tree is in the table.

### 12.4 Identity provider: one shared provider, and a follow-up on global contestant users

**Ruling.** One identity provider (one client registration, issuer and JWKS) serves every project. Each project only enables or disables bank-ID identification. That switch is part of the project's registration settings: `contestantApp.servedEntityTypes` already carries the `identity_provider` registration mode per entity type, so "enabled for the project" may already be expressible there, which the CONFIG-01 audit confirms. With the central callback of § 12.2 the provider sees one redirect URI.

**Requirement IDP-01 (follow-up audit, then prioritisation): global contestant users.** The question: can one bank-ID sign-up yield **one global contestant account** that holds candidates and nominations in several projects, and can that person ultimately **answer the questions of several projects at once**?

What the audit must establish, from the current model:

1. **Account.**
   - Auth users are already one pool per Supabase project, shared by every tenant.
   - `identity-callback` finds the account by `app_metadata.identity_match_value` (`identity_account_find`), so the same person signing in on two tenant hosts already reaches the same auth user.
   - Confirm this, and confirm that `identity_entity_find_or_create` (keyed by `(user_id, project_id, entity_type)` in `private.identity_registrations`) gives that user one candidate **per project**, each with its own editor grant.
   - Expected answer: the multi-project candidate largely exists in the data model already.
2. **Sign-up once.**
   - Today each project's registration runs its own bank-ID round trip.
   - Is a later project's candidate created on first visit by a signed-in user, with no new bank-ID round trip, and is that acceptable for the provider's terms and for each project's registration mode?
   - The `identity_match_value` binding (`42501` for another identity) must hold across projects.
3. **A cross-project contestant home.**
   - A view listing the person's candidates across projects: `get_user_entities(p_project_id)` is per project today, so a cross-project variant is needed.
   - Session handling across tenant hosts (host-only cookies; § 3.4's central-host question applies to the Contestant App too).
4. **Answering several projects at once.**
   - Questions are per project rows with project-local ids, and answers are per entity (`candidates.answers` keyed by question id), so there is no shared question identity today.
   - Options:
     - (a) a UI that walks each project's questions in turn, with no model change;
     - (b) question linking: a `question_links` / shared external id such as v2.21's interchange keys. One answer is written to every linked project's candidate in one call, re-validated per project by `validate_answers_jsonb`, with diverging answer types refused.
     - (c) a shared question bank owned at account level.
   - Each option must be weighed against each project's independence (locks, confirmation, `contestantEditing`, deadlines, different scales) and against the audit log (act-as and audit rows are per project).
5. **Profile data.**
   - Name and image per project vs one shared profile.
   - Confirmed names are frozen per entity (`enforce_entity_immutability`), and name-change requests are per entity.
6. **Privacy and consent.**
   - Each project may have a different data controller (§ 7 item 7), so sharing one person's data across projects needs that person's consent per project.
   - Terms-of-use acceptance is already per project.

Output: a findings document in this directory with a recommended option for item 4, sized and prioritised. It is not part of the first multi-tenant release unless the prioritisation says so.

### 12.5 Effect on § 8 phasing

| Phase | Change |
|---|---|
| 3 (per-action scoping) | Dropped. |
| 2 | Still needed for R5 and R7, without the R6 policy change. |
| 7 | Stamping only. |
| 9 | Infra: wildcard subdomain, wildcard redirect and central OIDC callback; custom domains later. |
| New | **CONFIG-01**: audit and prioritisation, best run before phase 5, because its table decides what resolution per request must carry. |
| New | **IDP-01**: follow-up audit, after phase 5. |

## 13. Verification review (2026-12-13)

A second pass over this audit, the requirements and the roadmap, each point checked against the tree.

**Corrected**

- **The viewer's host does not reach the app today.** `infra/modules/frontend-service/edge.tf:97` uses `Managed-AllViewerExceptHostHeader`, because the origin certificate names the origin host. So host resolution needs a CloudFront Function that copies the host into `x-forwarded-host`; forwarding `Host` itself is not an option. The origin is already closed to anything but the distribution (the load balancer answers 403 without the `x-origin-verify` secret, `origin.tf:80-111`), so that header can be trusted once the function overwrites it.
- **Bootstrap and seeds.** `infra/scripts/bootstrap.sql` creates the first project idempotently, with an operator-chosen id and no signed-in user; dev-seed's `ensureProject` upserts fixed ids with the service role. A create-project RPC gated on the caller's grants cannot replace either, so the bootstrap is split into two steps that share the RPC's private SQL, and the seeds stay as they are.
- **No `project_domains` row for a single-project upgrade.** `single` mode does no host lookup, and a migration cannot read `ORIGIN`.
- **Central bank-ID callback.** `api/oidc/authorize` sets host-only cookies (`oidc_state`, `oidc_nonce`, `oidc_code_verifier`) and `api/oidc/callback` reads them and sets the session on the same host. A central callback host cannot read them unless they are scoped to the tenant zone, so the central host must sit inside that zone, as a reserved name, or the code exchange must stay on the tenant host.
- **Deployment hosts.** "Unknown host answers 404" needs an exception for hosts that belong to no project (the central callback host).
- **The prerequisites are on a diverged line.** `akita-ship-wip` and this branch share only the v2.19 tip `146c14b1d` (102 and 78 commits ahead). XC-4, SRV-1 and XC-56 arrive by rebase after that branch merges to `main`.
- **`logo`** is still a `StaticSettings` key on this branch and was missing from § 11's list.

**Added**

- The first global admin: an invitation cannot promise a global or account grant, and only `grant-project-admin.sql` exists. (TEN-06)
- The frontend adapter can invite only an entity's editor (`admin_create_invitation`); inviting a project editor or admin and deleting an open invitation have no adapter method. (ACC-07)
- Subdomain label validation and reserved names. (TEN-01)
- Lifecycle status vs `open_for_voters`: separate, the operator's status wins. (TEN-03)

**Confirmed**

XC-4, SRV-1 and XC-56 as recorded on the review branch; the E2E baseline `242-full` 1028/1028 at `32d4a3a23`; the invitation authority at `305-invitations.sql:250-256`; `redirectAdmitted` asking GoTrue; the workstream resolving in `gsd-sdk`; phases 260+ and v2.22 unused elsewhere.

**Not checked**

`deploy-nuortenvaalikone`'s `instance/` and `infra/envs/` (the operator: not a model for this work); the identity provider's redirect rules; wildcard redirects on the hosted Supabase project.

**Ruled the same day:** one central host serves the Admin App (and may later serve multi-project contestant apps); the admin contact is an explicit setting first, a project admin's address only after opt-in, with opted-in admins copied; a project admin sees fellow admins; one shared mail sender; full admin is `(global, admin)`; per-project mail limits stay deferred, but per-project figures must be recoverable from logs (a Supabase log drain or PostHog); a multi-tenant deployment runs on Supabase, so no other data adapter is supported in `host` mode.

## Sources

- **Read-only audits of 2026-12-13:**
  - database authority (schema `000`, `100`, `106`, `109`, `110`, `300`–`305`, `400`, `506`–`509`)
  - frontend wiring (`env.ts`, `hooks.server.ts`, adapters, i18n, admin gates, analytics)
  - infra, Edge Functions and the downstream fork
  - v2.20/v2.21 customisation storage
- `origin/deploy-nuortenvaalikone` in this repo is the **2024 Strapi-era fork** (merge-base `9c92858fa`), not the current downstream. The current downstream is the separate repo `OpenVAA/deploy-nuortenvaalikone` (referenced from `infra/bootstrap/deployments.auto.tfvars.json`), which this session could not read. **Before planning, read that repo's `instance/` and `infra/envs/` to confirm the customisation surface in § 4.**
- **Spot-checked by hand:** `src/lib/i18n/overrides.ts:13-20`, `src/routes/+layout.ts:29-36`, `src/lib/i18n/init.ts:66-70`, `305-invitations.sql:250-256`.
