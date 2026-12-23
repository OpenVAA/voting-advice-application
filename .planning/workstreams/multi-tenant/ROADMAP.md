# Roadmap: OpenVAA

This file is the roadmap of the `multi-tenant` workstream (branch `feat/multi-tenant-foundations`). It holds one milestone, v2.23. The roadmap at the top of `.planning/` and the other workstreams' roadmaps are not repeated here. Phase numbers are shared across the workstreams: 201 to 216 belong to earlier workstreams, 217 to 229 to v2.20 (workstream `voter-production`) and 240 to 248 to v2.21 (workstream `admin-content`, this branch's base). **Phases 260 and up are reserved for `multi-tenant`**, so this milestone starts at 260 and does not continue from the highest phase number of the shared roadmap.

## v2.23 Multi-Tenant Foundations

**Phases 260 to 275. 260 to 274 ran in four parallel waves (A to D); 275 closes the gaps of the milestone audit.**

**Milestone goal:** this repository (the public upstream) can run one deployment that serves many projects at once on `*.<tenant zone>` subdomains: the project is resolved per request, settings and locales are per project, the authority and lifecycle RPCs a multi-project operator needs exist, the infrastructure covers wildcard subdomains and auth callbacks, and documented seams let the private `OpenVAA/vaa-saas` repository build every multi-project UI downstream. The milestone has 57 requirements (RES 6, EDGE 3, TEN 6, ACC 7, CFG 5, STATIC 6, ANL 1, INFRA 5, SEAM 3, IDP 1, OBS 1, SUP 10, CLOSE 3) in 16 phases.

**Sources.** `REQUIREMENTS.md` in this directory is the source of truth; `.planning/research/multi-tenant/AUDIT.md` (§§ 0–12) is the research, and no separate domain research was run (operator, 2026-12-13). AUDIT § 8's ten-step sketch, as amended by § 12.5, was the starting point; it is re-cut here by the rulings below. Its step 1 (request-scoped i18n state) is XC-56 and is not a phase here; its step 3 (per-action scoping) is dropped; its step 6 (Admin App multi-project) is downstream except for the seams and RPCs.

**Operator rulings that shape this roadmap (2026-12-13, AUDIT § 12).**

- **R2b skipped:** the current ACL model stays (fixed role × permission matrix; a project list is N grant rows). No phase touches `grant_role_permissions`, `user_can`'s matrix or lint check 9001's literals.
- **R6 skipped:** a project admin does not appoint project admins; a global admin does. The invitation policy at `305-invitations.sql:253` is unchanged; ACC-03's revoke map mirrors it (Phase 266).
- **R9 subdomains first:** one wildcard certificate and one wildcard alias on a dedicated tenant zone (`*.vaa.openvaa.org`, AUDIT § 12.2 caveat). `project_domains.kind` exists from day one, but custom domains are a future milestone.
- **R10 stamp only:** one analytics destination; events carry the project and host (Phase 263).
- **One identity provider** serves every project, enabled per project (CFG-02, Phase 267); the provider sees one central callback (Phase 272).
- **StaticSettings pruned** to `admin.email`, `appVersion`, `colors`, `font` and `supportedLocales` (Phase 269).
- **CONFIG-01:** every applicable setting is per project, consent modes included; the audit (Phase 260) decides the list before the move (Phase 267).
- **IDP-01** is an audit with no implementation (Phase 261).
- **Boundary:** the upstream ships database, RPCs, adapter methods, request handling, Edge Functions, Terraform, seams, tests and docs; **no multi-project UI ships upstream** (no project switcher, no Projects, People or Domains page, no combined queue view). A phase that finds itself building one stops and moves it to the downstream list.

**Standing rules, inherited by every phase below.**

- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, a void run is not evidence, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run per affected project after the plan's last code commit) and record their per-project test-count deltas and title pins. **Every phase that changes product code ends with one complete full-suite run** in its final plan or its verification, judged against the last full run with the summed deltas (CLAUDE.md, operator ruling of 2026-11-09). Phases 260 and 261 change no product code (a findings document each) and make no E2E run. The baseline at the branch's cut is the base branch's last full run, `tests/e2e-runs/242-full`, 1028/1028 at `32d4a3a23`; Phase 262 re-confirms it on this branch's tip before its first code commit if the base has moved.
- **Single-project deployments keep working unchanged.** `single` is the default resolution mode; a deployment that sets nothing new behaves exactly as v2.21 did, and the full suite runs in `single` mode at every phase close. `OpenVAA/deploy-nuortenvaalikone` may pin its upstream at v2.21 or pull this milestone, so no phase may require it to change a setting (CLOSE-03 proves this at the end).
- **Prerequisites are not redone.** XC-4 (`projectClosed` from `projects.open_for_voters`), SRV-1 (static-file data mode deleted) and XC-56 (request-scoped translation overrides and `setDefaultLocale`, project-keyed `projectDefaultLocale` memo) land on `akita-ship-wip`. That branch and this one have diverged since the v2.19 tip (`146c14b1d`), so the three fixes are **not** in this branch's history and arrive only when `akita-ship-wip` has merged to `main` and v2.21 and this branch are rebased onto it; expect conflicts in the settings, adapter and i18n files. A phase that builds on one (262 on XC-4; 265, 268 and 273 on XC-56; 265 on SRV-1's single adapter family) first confirms it is in this branch's history, and otherwise waits rather than reimplementing it. Phases 260, 261, 263, 264 and 266 need none of the three.
- Every user-facing string this milestone adds ships in all seven locales (`da, en, et, fi, fr, lb, sv`). Few are expected, since the upstream ships no multi-project UI: refusal messages for the new `OV` codes, the suspended/archived states and any language-switcher change.
- Every new or changed surface passes the WCAG 2.1 AA axe gate.
- A guard, test or check this milestone adds counts once it has been seen failing (a negative control). This includes the `PUBLIC_PROJECT_ID` read guard (RES-02), the project-keyed module-state checks (RES-04), the open-redirect check on the central callback (INFRA-04), the seam-shape guard (SEAM-01), the page-size parity test (STATIC-03) and the two-project leak spec (RES-05).
- A schema change is an appended, numbered migration with its `migrations.manifest.json` entry, `yarn db:types`, `yarn db:lint:sql` and a pgTAP test for each new refusal. **At most one migration per phase**, written late; phases of one wave that both append a migration take their numbers at merge, in wave order (lowest phase number first). Migration numbers are re-checked against v2.20 (`feat/voter-production-readiness`) and v2.21 (`feat/admin-content-editing`) before each such phase closes.
- New RPCs are `SECURITY DEFINER` only where the authority map needs it, take `p_project_id` (or a project list) explicitly, and raise coded `OV` refusals that the admin writer maps to typed results (ACC-06). Writes go through the caller's own session, never the service role, except where a requirement names the frontend server's host lookup.
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.

**Contact with other milestones.**

- **v2.20 (`voter-production`)** owns per-project branding (BRAND, FRONT, PAGES, OG). STATIC-04/05 (Phase 269) require only that its theme and font are derived per request from stored inputs, with the static values as defaults; they are an **external dependency** on v2.20 BRAND-01 and BRAND-02 having landed on this branch's base. Phase 269 plans STATIC-02, STATIC-03 and STATIC-06 first and holds STATIC-04/05 until then.
- **v2.21 (`admin-content`)** is this branch's base; rebases use `git rebase --onto <new-base> <old-base>`, the old base tip recorded in STATE.md.
- No new key is added to `app_settings` or `StoredSettingsSchema` without checking v2.20's and v2.21's planned keys first (Phases 262, 267).

**Operator touchpoints.**

- **Phase 260:** the operator confirms CFG-01's priority list (which (a) items move this milestone beyond the five CFG-02 names) before Phase 267 is planned.
- **Phase 261:** the operator reviews the IDP-01 findings document and its recommended option; the phase is done only after that review.
- **Phase 264:** Terraform plan and apply against AWS (tenant zone, wildcard certificate, alias, CloudFront Function) and the hosted Supabase redirect entry; the operator runs or approves the applies.
- **Phase 272:** registering the one central callback URL with the identity provider (Signicat/Idura client settings), and the Terraform for the central callback host.
- **Phase 274:** CLOSE-03's upgrade proof on a scratch deployment or the hosted staging project.

**UI hint.** Phases 268, 269 and 271 carry it (the language switcher and locale lists; the per-request theme and font; the Admin navigation seam). None of them adds a multi-project UI.

## Phases

- [x] **Phase 260: Configuration Audit** - Every environment variable, static key, deployment-settings column and `instance/` input is classified per project, deployment-wide or per-project secret, with a size and priority for each per-project item (CFG-01)
- [x] **Phase 261: Global Contestant Users Audit** - A findings document answers AUDIT § 12.4's six questions and recommends an option for answering several projects at once, reviewed by the operator (IDP-01)
- [x] **Phase 262: Tenancy Data Model and Lifecycle** - `project_domains`, one create-project RPC, a project lifecycle status and a bootstrap split into a deployment step and a first-project step, and the first global admin grant (TEN-01, TEN-02, TEN-03, TEN-04, TEN-06)
- [x] **Phase 263: Analytics Project Stamping** - The analytics relay stamps every event with the project and host on the server, overwriting any client value (ANL-01)
- [ ] **Phase 264: Wildcard Tenant Zone Infrastructure** - Terraform serves a wildcard tenant zone, forwards the viewer host, and admits every tenant subdomain's confirm page with one wildcard redirect entry (INFRA-01, INFRA-02, INFRA-03)
- [x] **Phase 265: Request-Scoped Project Resolution** - A deployment resolves its project per request in `host` mode or keeps the pinned project in `single` mode, with the tenant's own origin and no project-unkeyed server state (RES-01, RES-02, RES-03, RES-04)
- [x] **Phase 266: Authority, Queue and Audit RPCs** - Projects I reach, a project's people, revoke, a cross-project pending-task page, a wider audit log, and typed admin-writer methods for every TEN and ACC RPC (ACC-01, ACC-02, ACC-03, ACC-04, ACC-05, ACC-06, ACC-07) (completed 2026-12-14)
- [x] **Phase 267: Per-Project Settings and Admin Contact** - The prioritised per-project items move into stored settings with the environment as default, and each project resolves its own admin contact (CFG-02, CFG-03, CFG-04, CFG-05, STATIC-01) (completed 2026-12-14)
- [x] **Phase 268: Per-Project Locale Subsets** - Each project offers only its own locale subset, with its default served unprefixed, on every locale surface (TEN-05)
- [ ] **Phase 269: StaticSettings Pruned** - `StaticSettings` holds exactly five keys; page size is one checked constant; colours, font and locales are only defaults or the pool a project draws from (STATIC-02, STATIC-03, STATIC-04, STATIC-05, STATIC-06)
- [x] **Phase 270: Edge Functions per Project** - `account-access`, `send-email` and `contestant-admin` serve every served project, build links from its primary origin and send as it (EDGE-01, EDGE-02, EDGE-03)
- [x] **Phase 270.1: Support Tickets** (INSERTED 2026-12-14) - Contact support becomes an in-app form that files a ticket admins work like pending tasks; opted-in admins are notified without their address reaching a user; a typed message is never lost when the app is failing (SUP-01 to SUP-10)
- [x] **Phase 271: Downstream Contract and Seams** - A documented, guarded contract and seams through which a downstream adds Admin routes, navigation, messages and project selection, proven by an in-repo fixture (SEAM-01, SEAM-02, SEAM-03)
- [x] **Phase 272: Central Bank-ID Callback and Multi-Host Probes** - Bank-ID sign-in on any tenant host goes through one registered callback with no open redirect; probes, smoke and load check take a host list (INFRA-04, INFRA-05)
- [x] **Phase 273: Two-Project Isolation Proof** - A `host`-mode E2E spec with two projects under concurrent requests proves nothing crosses between them, seen failing against a planted leak (RES-05)
- [x] **Phase 274: Multi-Tenant Sign-off, Upgrade Proof and Docs** - The deployment guide and skills describe the milestone, the full suite is green in `single` mode with the two-project spec green, and a v2.21 single-project deployment upgrades with no change (CLOSE-01, CLOSE-02, CLOSE-03)
- [x] **Phase 275: Admin Flows Across Hosts** - In host mode an administrator can act as a contestant and return, and an invited administrator can claim a first grant (gaps B1 and B2 of `v2.23-MILESTONE-AUDIT.md`)

## Parallel waves

A wave's phases have no dependency on each other and can run at the same time. A phase can start as soon as the phases on its **Depends on** line are complete; the waves are the earliest schedule when every phase takes the same time.

| Wave | Phases | Why they can run together | Overlap watched |
|------|--------|---------------------------|-----------------|
| A | 260, 261, 262, 263, 264 | 260 and 261 are findings documents; 262 is schema, RPCs and `bootstrap.sql`; 263 the analytics relay (`api/usage`, `relay.ts`, `providers/posthog.ts`), reading the project through the existing single accessor that 265 later reroutes; 264 is `infra/` and `config.toml` only. | Only 262 appends a migration. 264's `config.toml` redirect entry and 262's bootstrap split touch different files. |
| B | 265, 266, 267, 268 | 265 is `hooks.server.ts`, the root layout data, `dataProvider.ts`, the adapters and the server call sites; 266 is SQL plus `SupabaseAdminWriter`; 267 is `StoredSettingsSchema`, the settings type and the admin-contact readers; 268 the locale surfaces (Paraglide strategy, switcher, locale lists, zod checks, mail locale). | 266, 267 and 268 may each append a migration; numbers are taken at merge in that order. 265 and 268 both touch `hooks.server.ts` and the root layout's locale handling, and 265 and 267 both touch server settings readers; plans name the files each owns. |
| C | 269, 270, 271, 272, 273 | 269 is `StaticSettings` and its readers; 270 the Edge Functions' `_shared/`; 271 the Admin route and navigation registries and a test fixture; 272 the OIDC authorize/callback routes and `infra/scripts`; 273 an E2E spec and the preflight. | 269's STATIC-04/05 wait on v2.20 BRAND-01/02; its other three requirements do not. 270 and 268's mail locale choice meet in `_shared/`; 270 owns the origin and sender only. 272 and 273 both touch E2E harness configuration for `host` mode; 273 owns the preflight. |
| C′ | 270.1 | After 270 (its database, queue and form waves can start once 265 to 267 are done). | 270.1's notification sender is written on 270's per-project `_shared/` mailer; 273's spec gains its two-project ticket assertion. |
| D | 274 | Needs every phase. | — |
| E | 275 | Added after the milestone audit of 2026-12-23. | — |

## Phase Details

### Phase 260: Configuration Audit
**Goal**: Before any setting moves, every configuration input in the tree is known and classified, so that request resolution and the settings move carry exactly what a tenant may change.
**Depends on**: Nothing (findings document; parallel with every wave A phase)
**Requirements**: CFG-01
**Success Criteria** (what must be TRUE):
  1. A classified table in `.planning/research/multi-tenant/` lists every variable in `apps/frontend/src/env.ts`, every Edge Function environment variable, every `infra/envs/*/aws/task-environment.json` entry, every `StaticSettings` key, every `private.deployment_settings` column and every build-time `instance/` input, each marked (a) per project, (b) deployment-wide or (c) per project and secret, with a one-line reason.
  2. A check (a script or a recorded grep) over the tree finds no variable or key missing from the table; it is seen failing on a planted unlisted variable.
  3. Every (a) and (c) item carries a size and a priority, the list confirms or rejects each of AUDIT § 12.3's "known members of (a)", and it states whether bank-ID enablement is already expressible through `contestantApp.servedEntityTypes` (AUDIT § 12.4).
  4. The operator has confirmed which (a) items Phase 267 moves, beyond the five CFG-02 names.
**Plans**: TBD

### Phase 261: Global Contestant Users Audit
**Goal**: The operator can decide whether and how one person holds candidacies in several projects, on evidence from the current model and with no implementation.
**Depends on**: Nothing (findings document)
**Requirements**: IDP-01
**Success Criteria** (what must be TRUE):
  1. A findings document in `.planning/research/multi-tenant/` answers AUDIT § 12.4's six questions (one account across projects, sign-up once, a cross-project contestant home, answering several projects at once, shared or per-project profile, privacy and consent), each with the code or SQL it was read from.
  2. It confirms or refutes, by citation, that `identity_account_find` reaches one auth user across tenant hosts and that `identity_entity_find_or_create` gives that user one candidate per project with its own editor grant.
  3. It weighs options (a), (b) and (c) for item 4 against project independence (locks, confirmation, `contestantEditing`, deadlines, scales) and the per-project audit log, and recommends one with a size and priority.
  4. The operator has reviewed it; no product code, schema or test changed in the phase.
**Plans**: TBD

### Phase 262: Tenancy Data Model and Lifecycle
**Goal**: A project, with its host and lifecycle, is created and managed entirely through the database's own authority, and a deployment's bootstrap holds only what is per deployment.
**Depends on**: Nothing (database work; builds on XC-4's `projectClosed`, which must be on the base)
**Requirements**: TEN-01, TEN-02, TEN-03, TEN-04, TEN-06
**Success Criteria** (what must be TRUE):
  1. `project_domains` maps a unique host to one project with `kind`, exactly one primary per project and `verified_at`; one lookup function answers host → project for the frontend server and the Edge Functions; anon cannot read the table and only account and global admins write it, pinned by pgTAP for each refusal. A subdomain label that is not one lowercase DNS label, or is on the reserved list, is refused.
  2. An account or global admin calls one create-project RPC with a name, default locale, locale subset (stored in `projects.locales`, default inside it, entries within `supportedLocales`) and a subdomain, and a voter and a contestant can then use the new project with no further SQL, because its `app_settings` row is seeded with the deployment's default registration modes and `servedEntityTypes`; a project editor or another account's admin is refused.
  3. A project set to `suspended` serves its closed state to voters (through `projectClosed`) and refuses contestant writes; an `archived` project resolves at no host; a status change without `account.manage_projects` is refused; each is pinned by pgTAP. The status is separate from `open_for_voters`, and a suspended project stays closed whatever that switch says.
  4. The bootstrap is two idempotent steps, the per-deployment rows and the first project; the first-project step and the create-project RPC run the same private SQL, and pgTAP holds a bootstrapped project and an RPC-created one equal in their seeded rows. The local seed, dev-seed and the E2E datasets are unchanged.
  5. An idempotent operator script grants `(global, admin)` to a named existing user, and the deployment guide names it as the way the first global admin is made. The phase closes on a green full E2E run in `single` mode against the baseline.
**Plans**: TBD

### Phase 263: Analytics Project Stamping
**Goal**: One shared analytics destination can tell every event's project and host apart, and no client can lie about either.
**Depends on**: Nothing (the relay reads the project from the existing single accessor; Phase 265 reroutes that accessor per request)
**Requirements**: ANL-01
**Success Criteria** (what must be TRUE):
  1. Every event the relay forwards carries `openvaa.project` and `openvaa.host`, set on the server.
  2. An event sent by a client with its own `openvaa.project` or `openvaa.host` reaches the provider with the server's values instead.
  3. A test sends an event from each of two projects and finds each stamped with its own project; it is seen failing with the stamp removed. The phase closes on a green full E2E run.
**Plans**: TBD

### Phase 264: Wildcard Tenant Zone Infrastructure
**Goal**: The infrastructure can put any subdomain of a dedicated tenant zone in front of the one frontend service, with its host intact and its sign-in links admitted, while today's single-domain deployment plans unchanged.
**Depends on**: Nothing (Terraform and `config.toml`)
**Requirements**: INFRA-01, INFRA-02, INFRA-03
**Success Criteria** (what must be TRUE):
  1. With a tenant zone set, the frontend service module plans one wildcard viewer certificate, one wildcard alias and wildcard DNS that points only at the distribution; with it unset, the existing single-domain deployment plans with no change (`terraform plan` shows no diff).
  2. A CloudFront Function writes the viewer host into `x-forwarded-host`, overwriting any value the viewer sent (the `Host` header itself is not forwarded, because the origin certificate names the origin host). The load balancer's existing origin-secret rule is what keeps the header trustworthy; a test or plan assertion shows a viewer-supplied `x-forwarded-host` does not survive.
  3. The Supabase module emits one wildcard redirect entry for the tenant zone, `settings.tftest.hcl` asserts it (seen failing on the old single-origin entry), and the local `config.toml` carries an equivalent for `*.localhost` testing.
  4. A sign-in link to a subdomain that did not exist when the settings were applied is admitted with no settings change (operator touchpoint: the hosted apply). The phase closes on a green full E2E run.
**Plans**: TBD

### Phase 265: Request-Scoped Project Resolution
**Goal**: Each request is served for exactly one project, chosen by the deployment's mode, and nothing on the server can carry one project's data into another's request.
**Depends on**: Phase 262 (the host lookup function); builds on XC-56 and SRV-1 on the base
**Requirements**: RES-01, RES-02, RES-03, RES-04, RES-06
**Success Criteria** (what must be TRUE):
  1. A deployment that sets nothing new runs in `single` mode on `PUBLIC_PROJECT_ID` exactly as before; with the one mode setting at `host`, a request to a verified host is served for that host's project and a request to an unknown, unverified or archived host answers 404. The central host serves the Admin App and no voter or contestant route, and a tenant host does not serve the Admin App. On the central host the Admin App's project is named by the request and used only after the caller's grants are checked against it; a project the caller cannot reach is refused, seen failing with the check disabled.
  2. `hooks.server.ts`, the root layout data, every adapter (data provider, data writer, admin writer, feedback writer, image upload), `requireAdminIdentity`, the OIDC callback and `data-project-id` use the request's project; a guard fails on any read of `PUBLIC_PROJECT_ID` outside the resolution module, seen failing on a planted read.
  3. In `host` mode the OIDC `redirect_uri`, the analytics same-origin check and the identity-provider route use the request's own origin from `HOST_HEADER`/`PROTOCOL_HEADER`, which are trusted only behind the deployment's proxy; `single` mode keeps `ORIGIN`.
  4. The admin job store, the `projectDefaultLocale` memo and every server cache this milestone adds are keyed by project, each with a unit test that interleaves two projects and is seen failing on an unkeyed variant.
  5. The E2E preflight passes in `single` mode, and the full E2E run in `single` mode is green against the last full run.
**Plans**: 11 plans (written at the ★ of `265-OPERATOR-ROUND.md`)
- [x] 265-01-PLAN.md — the resolution module (the one reader of `PUBLIC_PROJECT_ID`, `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS`), host normalisation, mode-aware start-up rules, env templates and reference (wave 1)
- [x] 265-02-PLAN.md — `project_for_host` reader with a live test (superuser fixture), the bounded host memo (interleave + single-slot control), the host route table with a totality test (wave 2)
- [x] 265-03-PLAN.md — frontend-service module derives host mode from `tenant_zone` (`ORIGIN` omitted, `PROTOCOL_HEADER` unset), tftest, deployment guide (wave 2)
- [x] 265-04-PLAN.md — the project-resolution handle (404 before any session work, central/tenant split, hostless health), `App.Locals`, `data-project-id` per request (wave 3)
- [x] 265-05-PLAN.md — adapter source contract (`locals`/`client`/`browser` carry the project), root data with `projectId` and the projectless root load, nested universal loads (wave 4)
- [x] 265-06-PLAN.md — browser writers read `page.data.projectId` (session-only writer on projectless pages), server call sites, OIDC and identity-provider origin cases, default-locale handle `createReader(event)` with interleave control, `init` per mode, arms required (wave 5)
- [x] 265-07-PLAN.md — the adapter's environment fallback and `constants.PUBLIC_PROJECT_ID` removed, projectless adapter form, `TEST_PROJECT_ID`; analytics and client-error stamps and origin checks per request; job and analytics interleave controls (wave 6)
- [x] 265-08-PLAN.md — `assert:project-id-reads` guard in `lint:check`, seen failing on planted reads, build-time residuals named (wave 7)
- [x] 265-09-PLAN.md — Admin App under `/admin/[[project=uuid]]/…` and `/api/admin/[[project=uuid]]/jobs`, `AdminAppHome` the protected root, server redirects carry `project`, root load tracks `params.project` (wave 7)
- [x] 265-10-PLAN.md — named-project handle with the grant check (disabled-check control), literal landing redirect, projectless protected layout, confirm, claim and login (wave 8)
- [x] 265-11-PLAN.md — orchestrator: targeted-run record, the phase-closing full run in `single` mode against `restack-mt-full` (wave 9)

### Phase 266: Authority, Queue and Audit RPCs
**Goal**: A downstream multi-project admin UI has every database call it needs (who reaches what, who is in a project, revoking, one combined task page) and every such action is audited, under today's authority maps.
**Depends on**: Phase 262 (project creation, status and domain writes to audit; TEN RPCs to type)
**Requirements**: ACC-01, ACC-02, ACC-03, ACC-04, ACC-05, ACC-06, ACC-07
**Success Criteria** (what must be TRUE):
  1. A signed-in user lists the projects their grants reach with their effective role and permission set in each; a caller who may manage a project's people lists its grants and open invitations, under the invitation read map, and anyone else is refused.
  2. A project admin revokes a project editor's or entity editor's grant but not a project admin's; an account or global admin also revokes project admins; no caller can revoke the grant that authorises the call; each refusal is pinned by pgTAP.
  3. A caller reads one page of pending tasks across all the projects they reach or a given list, each row naming its project, ordered and paged by one query, and a project the caller lacks `project.edit_entities` in contributes no rows.
  4. The audit log records grant claims and revocations, invitation creation and deletion, project creation and status changes, domain changes, and app-settings and customization writes, including account- and global-scope actions with no project; pgTAP checks a row per action.
  5. `SupabaseAdminWriter` has a typed method for every TEN and ACC RPC, each with unit tests, and returns a typed refusal for each `OV` code they raise; it also has typed methods to invite a project editor or admin and to delete an open invitation, under today's authority. The phase closes on a green full E2E run.
**Plans**: 7 plans (written at the ★ of `266-OPERATOR-ROUND.md`)
- [x] 266-01-PLAN.md — the wider audit log: nullable project and entity, account and subject columns, a second action constraint, a four-arm read policy, `private.audit_append`, audit triggers on projects, hosts, invitations and settings, the claim's row; migration 00031 created (wave 1)
- [x] 266-02-PLAN.md — `get_user_projects`, `admin_project_people` and `admin_revoke_grant` (OV106), with pgTAP 84 to 86 (wave 2)
- [x] 266-03-PLAN.md — `admin_pending_tasks_across`, pinned equal to `admin_pending_tasks` per project, and its measured cost (wave 3)
- [x] 266-04-PLAN.md — the operator grant scripts record `grant.assign`; `check-bootstrap.sh` asserts it (wave 2; separable, operator round Q1)
- [x] 266-05-PLAN.md — typed admin-writer methods for every TEN and ACC RPC, project invitations and invitation deletion, app-shared reply schemas (wave 4)
- [x] 266-06-PLAN.md — the admin writer's live-stack integration test in CI, and the docs (wave 5)
- [x] 266-07-PLAN.md — orchestrator: migration-number re-check, targeted E2E runs, the phase-closing full run (wave 6)

### Phase 267: Per-Project Settings and Admin Contact
**Goal**: The settings a tenant would want different are per project, with the deployment's values as defaults, and each project has its own admin contact without leaking an admin's address.
**Depends on**: Phase 260 (the classified, prioritised list)
**Requirements**: CFG-02, CFG-03, CFG-04, CFG-05, STATIC-01
**Success Criteria** (what must be TRUE):
  1. Analytics consent mode, analytics visit-id mode and the mail sender display name are read from the project's stored settings, falling back to the environment or build value. Bank-ID enablement (the stored registration modes) and per-project message overrides already exist (Phase 260); they gain documentation and a two-project test, not a key.
  1a. With a project's analytics switch off, the relay sends nothing for that project, the page-view count included; a test sees an event sent with the switch on and none with it off.
  1b. A project's enabled-features list is written only by an account or global admin (a project admin is refused, pinned by pgTAP), and the LLM jobs refuse on the server when `llm` is absent, seen failing with the check removed. The default list keeps today's behaviour in `single` mode.
  2. `StoredSettingsSchema` and the settings type agree for every added key (a type-level test fails on drift), and a project that stores none of the new keys behaves exactly like the deployment default: the full E2E run in `single` mode is green with no fixture change.
  3. Feedback, contact support and mail reply-to read one resolved admin contact: the project's explicit setting, else the static `admin.email`. A project admin's opt-in is recorded and makes the admin a recipient of support-ticket notifications (Phase 270.1); their address is never published (operator, 2026-12-14).
  4. No project admin's address, opted in or not, reaches an anonymous client or a project editor through any public answer; a test reading the anon-visible settings and responses is seen failing on a planted leak. The phase closes on a green full E2E run.
**Plans**: 9 plans (written at the ★ of `267-OPERATOR-ROUND.md`)
- [x] 267-01-PLAN.md — app-shared contract: the analytics switch and modes, `mail.senderName`, `admin.email` in the stored schema and the type; feature, display-name and mode vocabularies; the type-level parity test (wave 1)
- [x] 267-02-PLAN.md — `projects.features`, `default_features` `{llm}`, `set_project_features` and `project_features`, audited; migration 00032 created; pgTAP 88 (wave 2)
- [x] 267-03-PLAN.md — private admin opt-ins (support-ticket notification recipients, readable by definer code only), `set_admin_contact_opt_in`, the explicit-only `project_admin_contact`, with the anonymous leak test; pgTAP 89 (wave 3)
- [x] 267-04-PLAN.md — `get_public_app_settings` and `account_access_mail_settings` re-issued with the analytics members, the display name and the public contact; two-project test of bank-ID modes and overrides; pgTAP 90; docs (wave 4)
- [x] 267-05-PLAN.md — `effectiveProjection` in the browser's send policy, the data provider's analytics read, the project-keyed server memo (wave 5)
- [x] 267-06-PLAN.md — admin-writer methods for the feature list and the opt-in; the server-side `llm` gate on both LLM actions and pages (wave 5)
- [x] 267-07-PLAN.md — the relay drops everything for a project with analytics off and applies its modes; client errors follow; analytics docs (wave 6)
- [x] 267-08-PLAN.md — the project's public contact (explicit, else static) on the settings, no opted-in admin's address in them; docs (wave 6)
- [x] 267-09-PLAN.md — orchestrator: migration-number re-check, targeted-run record, the phase-closing full run (wave 7)

### Phase 268: Per-Project Locale Subsets
**Goal**: A visitor, a candidate and an admin of a project meet only that project's languages, with the project's default served at the unprefixed URL.
**Depends on**: Phase 262 (`projects.locales` and the default within it)
**Requirements**: TEN-05
**Success Criteria** (what must be TRUE):
  1. The language switcher offers exactly the project's locales, and the unprefixed URL serves the project's own default locale, not a compile-time base locale.
  2. The contestant and admin locale lists, `requiredLocale` inputs and the validation of localized values use the project's subset: a value required in a locale outside the subset is not demanded, and a value in an unknown locale is refused.
  3. Mail to a user is sent in a locale inside the project's subset; a stored preferred locale outside it falls back to the project's default.
  4. Removing a locale from a project hides its stored translations without deleting them: adding the locale back shows them again. The phase closes on a green full E2E run.
**Plans**: 13 plans
Plans:
- [x] 268-01-PLAN.md — Operator round, post-265 re-read, scope locales accessors, effective subset and routing functions (pure i18n core)
- [x] 268-02-PLAN.md — SQL reader `project_locale_settings`, writer `set_project_locales`, audit, migration 00042, pgTAP 95, mail readers inside the subset
- [x] 268-03-PLAN.md — Project-keyed memo of `{defaultLocale, locales}`, `projectLocalesHandle`, `init`, locals and root data
- [x] 268-04-PLAN.md — `custom-project` Paraglide strategy, generalised locale-prefix redirect, hooks and HTML root attributes
- [x] 268-05-PLAN.md — `buildRoute`, password login target, language switcher and i18n context offer the project's locales; import guard
- [x] 268-06-PLAN.md — Admin questions and readiness use the project's subset, default first
- [x] 268-07-PLAN.md — Admin entity form, identity-provider refusal and OIDC landing locale inside the subset
- [x] 268-08-PLAN.md — Hidden-translation filter: `pickLocalized`/`getLocalized` `locales` option through `translateObject` and the adapters
- [x] 268-09-PLAN.md — Edge mail: `MailSettings.locales` and subset-aware `resolveMailLocale` at five call sites
- [x] 268-10-PLAN.md — `SupabaseAdminWriter.setProjectLocales` and the memo-refreshing server helper
- [x] 268-11-PLAN.md — `perm-locale-subset` E2E project (self-seeding, red under a planted control, then green) and the wrapper's `--no-deps`
- [x] 268-12-PLAN.md — Developer docs, READMEs, CLAUDE.md routing and the two skills
- [x] 268-13-PLAN.md — Orchestrator-owned gates, targeted-run record and the phase-closing `268-full` run
**UI hint**: yes

### Phase 269: StaticSettings Pruned
**Goal**: The static settings hold only what is deployment-wide by nature; everything a tenant might change is either per project or a default a project overrides.
**Depends on**: Phase 267 (admin contact resolution), Phase 268 (locale subset); external: v2.20 BRAND-01 and BRAND-02 for STATIC-04/05
**Requirements**: STATIC-02, STATIC-03, STATIC-04, STATIC-05, STATIC-06
**Success Criteria** (what must be TRUE):
  1. `StaticSettings` holds exactly `admin.email`, `appVersion`, `colors`, `font` and `supportedLocales`; `appVersion` stays static and deployment-wide; `dataAdapter` is gone.
  2. The page size is one frontend constant, and a unit test holds it equal to `max_rows` in `config.toml` and in the hosted settings, seen failing on a planted mismatch.
  3. A project with stored theme inputs and a stored font renders with them, and a project without renders with the static colours and font; no per-instance theme is compiled that a project cannot override.
  4. `supportedLocales` is the pool every project's subset is drawn from (a subset entry outside it is refused), and the `instance/staticSettings.json` overlay documentation says which keys are defaults and which are deployment-wide. The phase closes on a green full E2E run.
**Plans**: 5 plans in round 1 (STATIC-02, STATIC-03, STATIC-06); STATIC-04/05 held on v2.20 BRAND-01/02, which are not in this branch's history (checked 2026-12-17), so their plans (269-06 onward) are written after a rebase brings them. Operator round: `269-OPERATOR-ROUND.md` (Q1–Q7, plans at ★). Round 1 closed 2026-12-17 on `tests/e2e-runs/269-full` (1127/1127, delta 0) and `269-full-consent-free` (7/7) at `2074bfa86`.
Plans:
- [x] 269-01-PLAN.md — `SUPABASE_PAGE_SIZE` frontend constant, its parity test against `config.toml` and `hosted-settings.json` (seen red), the parity guard and hosted probe repointed, every `dataAdapter` reader switched (STATIC-03; wave 1)
- [x] 269-02-PLAN.md — `publisherLogo` and `dataAdapter` removed (AppLogo: project logo or the OpenVAA logo), the five-key pin, `appVersion` pinned deployment-wide (STATIC-06, STATIC-02, STATIC-03; wave 2)
- [x] 269-03-PLAN.md — `createProject` refuses locales outside `supportedLocales` before the request; one pool for writers and readers (STATIC-06; wave 3)
- [x] 269-04-PLAN.md — Overlay and developer docs: defaults vs deployment-wide, the page-size constant, the logo, the pool; `CLAUDE.md` (STATIC-02/03/06; wave 4)
- [x] 269-05-PLAN.md — Orchestrator: gates, targeted-run record, `269-full` judged against `268-full` (1127, delta 0), records; the phase stays open for STATIC-04/05 (wave 5)
**UI hint**: yes

### Phase 270: Edge Functions per Project
**Goal**: Account and bulk mail work for every project a deployment serves, with links to that project's own site and the project's name and contact on the message.
**Depends on**: Phase 262 (host and primary-domain lookup), Phase 265 (the resolution mode), Phase 267 (sender display name, admin contact)
**Requirements**: EDGE-01, EDGE-02, EDGE-03, OBS-01
**Success Criteria** (what must be TRUE):
  1. In `host` mode `account-access`, `send-email` and `contestant-admin` serve a project with a verified primary domain and refuse any other; in `single` mode they keep today's pin to `PUBLIC_PROJECT_ID`; Deno tests cover both modes and the refusal.
  2. Every mailed link starts with the project's primary origin, not `SITE_URL`, and is still admitted by the auth service's redirect check. The origin is read from the project's verified primary `project_domains` row and never from the request: the auth service's wildcard entries also admit `<host>?<text>.<zone>/auth/confirm` (Phase 264 verification), so the allow list is not the boundary of a tenant host.
  3. Account and bulk mail are sent from the one verified deployment sender with the project's display name and the project's resolved admin contact as reply-to, checked in Mailpit for two projects.
  4. Every mail send, Edge Function call and frontend server log line that serves a project carries the project id in a structured field; a test shows a send for each of two projects logged with its own project, and the guide names one way to read per-project figures (a Supabase log drain or the relay's stamped events). The phase closes on a green full E2E run.
**Plans**: 10 plans (written at the ★ of `270-OPERATOR-ROUND.md`)
- [x] 270-01-PLAN.md — operator round; pure served-project gate and origin core (`_shared/servedProject.ts`); every link builder takes the origin as a value
- [x] 270-02-PLAN.md — the project's sender identity (`senderName`, `adminContact`, `MAIL_REPLY_TO`) in `sendMail`; the functions' log line as one JSON object
- [x] 270-03-PLAN.md — `project_primary_host(uuid)`, migration `00046`, pgTAP `97` (numbered after the 2026-12-17 rebase onto v2.21)
- [x] 270-04-PLAN.md — `account-access` serves the request's project through the gate, mails from its origin, as it, with call and mail lines
- [x] 270-05-PLAN.md — `send-email` and `contestant-admin` the same; `identity-callback` gains its call line
- [x] 270-06-PLAN.md — frontend server log sink carries the project; client-error line's project; raw `console.error` writes converted and guarded
- [x] 270-07-PLAN.md — Supabase module sends `PROJECT_RESOLUTION=host` under `tenant_zone` and `MAIL_REPLY_TO` (no apply); local templates
- [x] 270-08-PLAN.md — wrapper opt-in `PLAYWRIGHT_EDGE_HOST_MODE`; standalone `edge-host-mode` project: two projects mailed and logged in host mode, checked in Mailpit
- [x] 270-09-PLAN.md — docs, the operations guide's "Per-project figures", stale comments, CLAUDE.md, database skill
- [x] 270-10-PLAN.md — orchestrator close: gates, migration-number check, targeted-run record, `270-full`, `270-full-consent-free`, `270-full-edge-host`, records

### Phase 270.1: Support Tickets (INSERTED)
**Goal**: A voter, a contestant (signed in or not) and an admin can ask for help from inside the app without leaving it. The request becomes a support ticket that carries who, where and what went wrong, and project admins work through tickets as they do pending tasks. The admins who opted in are told by mail without their address ever reaching a user. When the app itself is failing, the user's typed message is never lost: it survives a reload and is carried into the fallback email.
**Depends on**: Phase 265 (the support writer takes the request's project), Phase 266 (the pending-task envelope, the audit writer, typed refusals), Phase 267 (the opt-ins, `private.project_contact_recipients`, the explicit contact, `mail.senderName`), Phase 270 (per-project mail sending; SUP-04's notification is the last wave and waits for it and the `akita-ship-wip` rebase); Phase 268 softly (notification locale)
**Requirements**: SUP-01, SUP-02, SUP-03, SUP-04, SUP-05, SUP-06, SUP-07, SUP-08, SUP-09, SUP-10
**Research**: `.planning/research/multi-tenant/SUPPORT-TICKETS-AUDIT.md` (the feedback and contact-support audit, the draft requirements, open questions with ★ answers, and a plan sketch)
**Success Criteria** (what must be TRUE):
  1. **Filing and recording.**
     - An anonymous voter and a signed-in contestant each file a ticket from the support form. It appears in the Admin App's Support page with its project, app, route id, locale, build and category, and for the contestant with the user and the entity.
     - pgTAP shows that a user id in the body is ignored and that an entity the caller holds no grant on is not recorded. Each check is seen failing with its guard removed.
  2. **Write limits.**
     - Past the per-caller limit, past the per-project ceiling, with an over-long message or into an archived project, the RPC answers a coded refusal and writes nothing.
     - `anon` and `authenticated` can neither insert into nor select from the table directly.
     - pgTAP covers each case, and the limit is seen failing when removed.
  3. **Notification.**
     - Filing a ticket in a project with two opted-in admins, one admin who has not opted in and one revoked admin delivers exactly two messages in Mailpit, each with a single recipient and the ticket's details.
     - A second delivery attempt for the same ticket sends nothing.
     - A ticket in a project with no recipient sends nothing and stays open.
  4. **No address leak.**
     - Read as `anon` and as the reporter, these hold no opted-in admin's address: the settings, every RPC answer, the form's response, the HTML of the Voter App, the contestant login and Help pages and the error page, every `mailto:` href, and the headers of the notification mail.
     - The test is seen failing against a planted resolver that publishes the opt-in.
  5. **The message survives failure.** With the ticket write blocked (aborted, 500, and slower than the timeout):
     - the typed text stays in the form and can be selected;
     - retry files it once;
     - Copy copies exactly the text;
     - the `mailto:` goes to the explicit contact or the static `admin.email`, and its body begins with the typed text;
     - a reload keeps the draft;
     - a message longer than the link's budget is announced as shortened, with the copy offered;
     - a `getEmailUrl` call with a 3,000-character URL returns, and the unit test is seen hanging or red before the fix.
  6. **The queue.**
     - The Support page lists, searches, pages, and bulk-resolves tickets.
     - A user without `feedback.read` is refused, and one without `feedback.manage` sees no action.
     - `admin_support_tickets_across` is pinned equal to the per-project call for one project.
     - Every resolve leaves an address-free audit row.
  7. **Entry points and quality.**
     - The support form is reachable from the error page, the contestant and admin sign-in and email-sent screens, the Help page and the Voter App's navigation.
     - Every new string exists in all seven locales.
     - The axe gate passes on the form's default, sent and error states.
     - The feedback fixes of SUP-10 each have a test seen failing before the fix.
  8. **Two projects.** A ticket filed in one project is invisible in the other's queue and notifies only its own admins. That assertion is added to Phase 273's spec, or, if 273 has closed, to this phase's own two-project pgTAP.

  The phase closes on a green full E2E run.
**Plans**: 14 plans (written at the ★ of `270.1-OPERATOR-ROUND.md`; revision 1 after the independent check split the entry-point plan)
- [x] 270.1-01-PLAN.md — operator round; `support_tickets` (no policy), `file_support_ticket` with throttles, caps, honeypot and fill time, closed context; feedback shape trigger; migration `00047`, pgTAP `98`
- [x] 270.1-02-PLAN.md — `admin_support_tickets` and `_across` with the pending-task envelope, bulk resolve with versions, delete, 180-day purge, audit actions; two-project pgTAP `99`
- [x] 270.1-03-PLAN.md — AFTER INSERT trigger queues one `pg_net` call to `support-notify`; single-use claim, failed marker, notification ceiling; recipients stay private
- [x] 270.1-04-PLAN.md — app-shared `supportTicket` schema, `SupabaseSupportWriter`, admin writer methods, refusal code `OV107`, SQL parity test
- [x] 270.1-05-PLAN.md — `getEmailUrl` that always returns, `SendFallback`, the feedback form's audit defects, the writer's route id
- [x] 270.1-06-PLAN.md — context collector, `sessionStorage` draft, `SupportForm` and `SupportModal`, `openSupport`, the dialog in the root layout
- [x] 270.1-07-PLAN.md — `ContactSupport` opens the form with the route's entity; the error page and the Help page carry it inline; the failing screens pass their failure code
- [x] 270.1-08-PLAN.md — the form from sign-in, forgot-password and the voter menu; privacy text; contestant a11y and fixtures follow the new controls
- [x] 270.1-09-PLAN.md — the Admin App Support page (queue, filters, paging, resolve, delete, notification opt-in switch), nav
- [x] 270.1-10-PLAN.md — `support-notify`: service-role key check, one message per recipient, Reply-To only for a verified reporter, the notice template; live smoke
- [x] 270.1-11-PLAN.md — E2E `support-fallback` (red under a scratch edit) and `support-tickets` (red under a planted contact resolver), chained in `PERM_CHAIN_ANCHOR`, throttle cleared before each run; `admin-a11y-scan` +2
- [x] 270.1-12-PLAN.md — E2E `support-notify` in Mailpit (red under a merged-recipient plant)
- [x] 270.1-13-PLAN.md — docs (developers' and publishers' guides, Supabase README) and the database and components skills; CLAUDE.md line handed back as text
- [x] 270.1-14-PLAN.md — orchestrator close: numbers re-checked, gates, throttle clear, `270.1-full`, `270.1-full-consent-free`, `270.1-full-edge-host`, records

### Phase 271: Downstream Contract and Seams
**Goal**: A downstream repository can add its multi-project Admin UI on top of this repository without patching any upstream file, and the upstream notices when it breaks that promise.
**Depends on**: Phase 265 (project resolution the selection seam plugs into), Phase 266 (the admin-writer methods the fixture calls)
**Requirements**: SEAM-01, SEAM-02, SEAM-03
**Success Criteria** (what must be TRUE):
  1. A documented contract states what a downstream adds (routes under a reserved prefix, Admin navigation entries, message namespaces, settings keys, static assets) and that it never patches upstream files; a guard fails when a contract surface changes shape without its documentation, seen failing on a planted change.
  2. A downstream registers Admin App routes, navigation entries and the Admin App's project selection without editing an upstream file.
  3. A minimal downstream fixture in this repository's tests adds an Admin page, a navigation entry and a message namespace, and calls ACC-01 and ACC-04 through the admin writer; it builds and passes its own E2E project. The phase closes on a green full E2E run.
**Plans**: 12 plans (revised after the independent plan check, `271-PLAN-CHECK-INDEPENDENT.md` § Revision 1)
- [x] 271-01-PLAN.md — the overlay directory (`OPENVAA_INSTANCE_DIR`, inside the repository) and its readers, the Turborepo inputs, the operator round
- [x] 271-02-PLAN.md — the contract constants, the `$extension`/`$extension-server` aliases and modules, the scanner (pages, `admin/lib/` shared modules, nav, selection; null-prototype registries)
- [x] 271-03-PLAN.md — the admin-extension Vite plugin: three virtual modules, the client refusal of server-only overlay modules, the Tailwind source
- [x] 271-04-PLAN.md — the `/admin/[[project]]/ext/<page>` dispatcher (admission and gated actions), downstream nav entries and the project selection slot, WR-03
- [x] 271-05-PLAN.md — `ext.` message namespaces in the overlay (by flattened key) and the widened `t`
- [x] 271-06-PLAN.md — the `ext` settings member and `/ext/` static assets
- [x] 271-07-PLAN.md — the landing keeps the deep link and prefers a live project (WR-08, IN-04); IN-02, IN-03, IN-05
- [x] 271-08-PLAN.md — the downstream contract page and the guard that holds it to the code (seen failing on a plant; reservations upstream-only)
- [x] 271-09-PLAN.md — a minimal downstream fixture that uses every seam, shared modules included, and builds
- [x] 271-10-PLAN.md — the fixture's opt-in E2E project, red then green
- [x] 271-11-PLAN.md — guides and the components skill; the CLAUDE.md proposal handed back
- [x] 271-12-PLAN.md — close: gates, fixture build, scoped runs `271-close-downstream-2`, `271-close-admin-a11y-2`, `271-close-admin-account-flows-2`, `271-close-consent-free-2` (no full run, operator E2E policy 2026-12-18), records
**UI hint**: yes

### Phase 272: Central Bank-ID Callback and Multi-Host Probes
**Goal**: Bank-ID sign-in works on any tenant subdomain through one callback registered once with the provider, and the operational checks can look at many hosts.
**Depends on**: Phase 262 (`project_domains` for the return-host check), Phase 264 (tenant zone, central host DNS and certificate), Phase 265 (the request's origin)
**Requirements**: INFRA-04, INFRA-05
**Success Criteria** (what must be TRUE):
  1. On a tenant host, bank-ID sign-in authorizes with the one central `redirect_uri`, carrying the tenant in a signed, browser-bound `state`; the central callback verifies the signed `state` and the return host and returns the browser to the tenant host, which verifies the token, registers the identity in its project and establishes the session on its own origin (reworded by the operator on 2026-12-20: the code exchange stays on the tenant host). The callback lives on the central host, the same one that serves the Admin App, a reserved name inside the tenant zone.
  2. A `state` naming a host that is not a verified `project_domains` host, a tampered `state` and a `state` from another browser are each refused, so the callback is no open redirect; each check is seen failing when disabled.
  3. A third subdomain project signs in by bank ID with no change to provider or Supabase settings (operator touchpoint: the one-time provider registration of the central callback).
  4. The deployed probe, the smoke run and the load check accept a list of hosts, and the load check has a multi-project scenario. The phase closes on a green full E2E run, `bank-auth` and `contestant-identity-provider` projects included. (2026-12-21) The full E2E run moved to Phase 274 under the operator's E2E policy of 2026-12-18; Phase 272 closed on scoped runs, `bank-auth` and `contestant-identity-provider` (inside `contestant-identity-provider-matrix`'s run) included — see 272-16-SUMMARY.
**Plans**: 16 plans (operator answers of 2026-12-20: S1 (b) tenant exchange, S2 both, S3 the 270 Q8 recovery gap fixed here, O-1 272 builds the host-mode harness; `272-OPERATOR-ROUND.md`)
- [x] 272-01-PLAN.md — operator round; the signed, expiring OIDC state (HS256, HKDF subkey); the central host and the `redirect_uri` per mode
- [x] 272-02-PLAN.md — the central relay route `/api/oidc/central-callback` (class `central`), its five checks each seen failing when disabled
- [x] 272-03-PLAN.md — the tenant's authorize signs the state and names the registered URI; the callback checks the signed claims after the browser binding and redeems with the registered URI
- [x] 272-04-PLAN.md — the mock issuer registers redirect URIs (opt-in)
- [x] 272-05-PLAN.md — the host-mode E2E wrapper (`PLAYWRIGHT_FRONTEND_HOST_MODE`, run-local `tenant_zone`, tenant mapping and restore)
- [x] 272-06-PLAN.md — the host-mode Playwright side (guard, scratch projects, tenant and central origins, Node-side `*.localhost`), its first scratch proof red then green
- [x] 272-07-PLAN.md — scratch `scratch-central-bank-id`: round trips, a third project with no provider change, the three refusals; red then green
- [x] 272-08-PLAN.md — migration `00046` and pgTAP `99a-`: the deployment-scope Admin recovery's eligibility, slots and caller limit
- [x] 272-09-PLAN.md — `account-access` serves a project-less Admin recovery in host mode
- [x] 272-10-PLAN.md — the projectless writer's Admin recovery; scratch `scratch-central-recovery` red then green
- [x] 272-11-PLAN.md — the deployed smoke gate over `SMOKE_HOSTS`
- [x] 272-12-PLAN.md — `smoke_hosts` in the deployment map, the resolver's line, `deploy.yml`'s smoke and re-read per host
- [x] 272-13-PLAN.md — `probe-hosted.mjs --host`
- [x] 272-14-PLAN.md — the multi-project load check (repeated journeys and bases, per-host figures, local dry run)
- [x] 272-15-PLAN.md — guides, test and infra READMEs, the database skill; the CLAUDE.md proposal handed back
- [x] 272-16-PLAN.md — close: gates, `yarn db:reset`, nine scoped runs incl. `bank-auth` (no full run, operator E2E policy 2026-12-18), records

### Phase 273: Two-Project Isolation Proof
**Goal**: It is proven, not assumed, that one process serving two projects at once never shows one project's anything to the other.
**Depends on**: Phase 265 (`host` mode), Phase 267 (per-project settings), Phase 268 (locale subsets)
**Requirements**: RES-05
**Success Criteria** (what must be TRUE):
  1. The E2E preflight holds in both modes: in `host` mode it proves the host resolves to the seeded project, and it aborts naming both ids when it does not.
  2. A two-project spec in `host` mode, under concurrent requests, shows that data, settings, translation overrides, the default locale, the locale subset and the admin gates never cross between the projects, and a support ticket filed in one project is invisible in the other's queue and notifies only its own admins (Phase 270.1).
  3. The spec is seen failing against a planted leak (for example an unkeyed module cache), and is green without it. The phase closes on a green full E2E run in `single` mode with the two-project spec green. (2026-12-21) The full E2E run moved to Phase 274 under the operator's E2E policy of 2026-12-18 (operator answer of 2026-12-21); Phase 273 closed on scoped runs, the two-project spec (`scratch-two-project-isolation`, both host-mode flags) green — see 273-06-SUMMARY.
**Plans**: 6 plans (operator answers of 2026-12-21: S1 the closing full run moves to Phase 274, S2 all five planted leaks as patch files, S3 (b) a `projectChoices` unit test plus browser checks; `273-OPERATOR-ROUND.md`)
- [x] 273-01-PLAN.md — operator round; the host-mode preflight (database mapping, served project, resolution by host; single mode unchanged), unit-tested, its aborts seen on a real server (W1–W3)
- [x] 273-02-PLAN.md — scratch `scratch-two-project-isolation` (both host-mode flags): two projects of its own on `e2e-273-a`/`e2e-273-b.localhost`, test (0) red then green
- [x] 273-03-PLAN.md — data, settings, overrides, default locale and subset under concurrent bursts and in parallel contexts; plants P1–P3 red, then green
- [x] 273-04-PLAN.md — `projectChoices` of three admins in host mode (unit); the Admin App gates on the central host; plant P4 red, then green
- [x] 273-05-PLAN.md — support tickets between two projects (project, queue, notices on the central origin); plant P5 red, then green
- [x] 273-06-PLAN.md — close: gates, `yarn db:reset`, four scoped runs (no full run, S1), records

### Phase 274: Multi-Tenant Sign-off, Upgrade Proof and Docs
**Goal**: The milestone is documented, proven green, and proven harmless to an existing single-project deployment.
**Depends on**: Phase 260, Phase 261, Phase 262, Phase 263, Phase 264, Phase 265, Phase 266, Phase 267, Phase 268, Phase 269, Phase 270, Phase 270.1, Phase 271, Phase 272, Phase 273
**Requirements**: CLOSE-01, CLOSE-02, CLOSE-03
**Success Criteria** (what must be TRUE):
  1. The deployment guide documents both resolution modes, adding a subdomain project, the per-deployment bootstrap, the central callback and the downstream contract; the `database`, `components` and Edge Function skill text changed by this milestone is updated (each earlier phase updates its own in the same commits; this phase checks none is missing).
  2. One complete full E2E run (`tests/scripts/e2e-run.sh`, not void) in `single` mode is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas, and the two-project `host`-mode spec is green.
  3. A single-project deployment at v2.21 upgrades to this milestone with no setting change and no behaviour change, and with no `project_domains` row (a `single`-mode deployment does no host lookup), proven on a scratch deployment or the hosted staging project (operator touchpoint). (2026-12-22) Proven on a local scratch deployment (operator answer S2 of 2026-12-21): `274-UPGRADE-PROOF.md`; the full run of SC2 was made on that upgraded database. A hosted upgrade is `274-HUMAN-UAT.md` item 1.
  4. After the last rebase, migration numbers are re-checked against v2.20 and v2.21, and the prerequisites XC-4, SRV-1 and XC-56 are confirmed present on the base. (2026-12-22) The last rebase is the 2026-12-20 rebuild onto `akita-ship-wip` `1fe3f8ec2`; no later rebase (operator answer S1 of 2026-12-21); checked in 274-01 and re-checked in 274-07.
**Canonical suite (operator E2E policy, 2026-12-18)**: the throwaway specs of the milestone's phases join the canonical suite here, before the full run: Phase 271's `tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts` (project `scratch-downstream-fixture`), Phase 272's `central-bank-id.scratch.spec.ts` and `central-recovery.scratch.spec.ts` (projects `scratch-central-bank-id`, `scratch-central-recovery`), Phase 273's `two-project-isolation.scratch.spec.ts` (project `scratch-two-project-isolation`, opt-in, both host-mode flags) and any other phase's `_scratch/` specs are moved out of `_scratch/`, given their `tests/README.md` inventory rows and their `E2E-EXPECTED.json` decision (default or opt-in). SC2's "two-project `host`-mode spec is green" is a run of that project with both host-mode flags, beside the single-mode full run; Phase 273's eight plant patches (`phases/273-two-project-isolation-proof/plants/`) can be re-run there.
**Plans**: 7 plans (operator answers of 2026-12-21: S1 no rebase, SC4 met at the 2026-12-20 rebuild; S2 the upgrade proof on a local scratch deployment, a hosted upgrade an operator item; S5 one full single-mode run on the database upgraded from v2.21; S6 274 closes on its four criteria, the milestone later with Known Gaps; `274-OPERATOR-ROUND.md`; revised after `274-PLAN-CHECK.md`, seven sequential waves)
- [x] 274-01-PLAN.md — operator round; SC4 recorded at the 2026-12-20 rebuild (base `1fe3f8ec2`, migrations vs v2.20/v2.21, XC-4/SRV-1/XC-56)
- [x] 274-02-PLAN.md — the four scratch specs join the canonical suite as opt-in projects (`downstream-fixture`, `central-bank-id`, `central-recovery`, `two-project-isolation`), same titles, tests inventory rows, one green run each
- [x] 274-03-PLAN.md — deployment guide (both modes, subdomain project, downstream contract, upgrade passage, five functions), the docs-site run commands of the renamed projects, and the `components` skill (after 274-02)
- [x] 274-04-PLAN.md — the `database` skill's counts on a reset database; Terraform single-mode cases and the downstream overlay build; gates on the final tip; listings and title references fixed
- [x] 274-05-PLAN.md — upgrade proof: a v2.21 single-project deployment (its own functions and frontend env files) upgraded locally, allowlist first, no setting change, no `project_domains` row
- [x] 274-06-PLAN.md — the full single-mode run on the upgraded database, judged against `E2E-EXPECTED.json` (1199) and the tip's titles (orchestrator)
- [x] 274-07-PLAN.md — six opt-in runs, plants P1–P4 on the renamed spec, SC4 re-check, records (orchestrator)

### Phase 275: Admin Flows Across Hosts
**Goal**: In host mode, the Admin App's flows that cross hosts work as they do in single mode.
**Depends on**: Phase 265, Phase 270, Phase 272, Phase 274
**Requirements**: RES-07, ACC-08
**Success Criteria** (what must be TRUE):
  1. In host mode, an administrator opens a contestant from the Admin App, edits as that contestant on the project's host, and exits to the same contestant's page in the Admin App. No link or redirect between the two apps answers 404.
  2. In host mode, a person whose only way in is an open project admin or project editor invitation signs in on the central host and holds the grant.
  3. Single mode behaves as before.
  4. Both flows have a host-mode E2E test that was seen failing first, and one full E2E run is green on the final code.
**Plans**: 5 plans (`275-DISCUSSION-POINTS.md` D1 to D9 answered as recommended, 2026-12-23)
- [x] 275-01-PLAN.md — the host-mode E2E project, seen failing
- [x] 275-02-PLAN.md — migration `00047`: the claim, the recovery request and the project's host
- [x] 275-03-PLAN.md — an invited administrator gets in on the central host
- [x] 275-04-PLAN.md — links and redirects across hosts
- [x] 275-05-PLAN.md — docs, CI and the final proof

## Coverage

| Category | Requirements | Phase |
|----------|--------------|-------|
| CFG | CFG-01 | 260 |
| IDP | IDP-01 | 261 |
| TEN | TEN-01, TEN-02, TEN-03, TEN-04, TEN-06 | 262 |
| ANL | ANL-01 | 263 |
| INFRA | INFRA-01, INFRA-02, INFRA-03 | 264 |
| RES | RES-01, RES-02, RES-03, RES-04, RES-06 | 265 |
| ACC | ACC-01 to ACC-07 | 266 |
| CFG, STATIC | CFG-02, CFG-03, CFG-04, CFG-05, STATIC-01 | 267 |
| TEN | TEN-05 | 268 |
| STATIC | STATIC-02 to STATIC-06 | 269 |
| EDGE, OBS | EDGE-01, EDGE-02, EDGE-03, OBS-01 | 270 |
| SEAM | SEAM-01, SEAM-02, SEAM-03 | 271 |
| INFRA | INFRA-04, INFRA-05 | 272 |
| SUP | SUP-01 to SUP-10 | 270.1 |
| RES | RES-05 | 273 |
| CLOSE | CLOSE-01, CLOSE-02, CLOSE-03 | 274 |
| RES, ACC | RES-07, ACC-08 | 275 |

59 of 59 v1 requirements mapped, each to exactly one phase (RES-07 and ACC-08 added 2026-12-23).

## Research flags for planning

- **262:** whether `projects.locales` belongs in this phase's migration (needed by the create-project RPC) with Phase 268 only wiring the surfaces; how the lookup function is exposed to the frontend server (definer function vs secret key, AUDIT § 5); how the first-project step and the RPC share one private function when one runs with no `auth.uid()`; the operator account id `…0001` (AUDIT § 5 Bootstrap).
- **265:** the memo TTL for host → project (AUDIT § 2.1 item 1); whether `requiredEnv.ts` keeps `PUBLIC_PROJECT_ID` optional in `host` mode; adapter-node's `HOST_HEADER` trust when the origin is reachable without CloudFront in dev and E2E.
- **266:** the audit log's nullable `project_id` for account- and global-scope rows and its RLS (AUDIT § 7 item 5); the cross-project task query's cost against `admin_pending_tasks` (`509:1347`); whether "the grant that lets them make the call" includes a wider grant that also covers it.
- **267:** where a project admin's opt-in to publish their address is stored and written with no upstream UI (adapter method only; the UI is downstream).
- **268:** the hardest item of the milestone (AUDIT § 4): a custom Paraglide strategy vs always-prefixed URLs with a redirect from `/`; spike before planning. Builds on XC-56's request-scoped default locale.
- **269:** the state of v2.20 BRAND-01/02 at planning time; the per-request theme check AUDIT § 4 asks of phase 219.
- **270:** the `host`/`single` mode signal in the Edge Functions' environment; the Edge Functions' local env resolution (CLAUDE.md: process environment, not `.env`).
- **272:** whether Signicat/Idura accept anything but an exact `redirect_uri` (AUDIT § 12.2: unverified); the short-lived token hand-off from the central host to the tenant host; today's `oidc_state`, `oidc_nonce` and `oidc_code_verifier` cookies are host-only, so either they are scoped to the tenant zone or the code exchange stays on the tenant host.
- **265 and 273:** local `host`-mode runs need `*.localhost` subdomains: Vite's allowed hosts, the local Supabase redirect entry and the E2E preflight's host.
- **274:** nothing open; a `single`-mode deployment needs no `project_domains` row.

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 260. Configuration Audit | v2.23 | 2/2 | Complete | 2026-12-13 |
| 261. Global Contestant Users Audit | v2.23 | 1/1 | Complete | 2026-12-13 |
| 262. Tenancy Data Model and Lifecycle | v2.23 | 6/6 | Complete | 2026-12-13 |
| 263. Analytics Project Stamping | v2.23 | 2/2 | Complete | 2026-12-13 |
| 264. Wildcard Tenant Zone Infrastructure | v2.23 | 4/5 | Built and tested; the operator's hosted apply (criterion 4) is pending | - |
| 265. Request-Scoped Project Resolution | v2.23 | 11/11 | Complete | 2026-12-16 |
| 266. Authority, Queue and Audit RPCs | v2.23 | 7/7 | Complete    | 2026-12-14 |
| 267. Per-Project Settings and Admin Contact | v2.23 | 9/9 | Complete    | 2026-12-14 |
| 268. Per-Project Locale Subsets | v2.23 | 13/13 | Complete    | 2026-12-17 |
| 269. StaticSettings Pruned | v2.23 | 5/TBD | Round 1 complete (STATIC-02/03/06); STATIC-04/05 held on v2.20 BRAND-01/02 | - |
| 270. Edge Functions per Project | v2.23 | 10/10 | Complete | 2026-12-18 |
| 270.1. Support Tickets | v2.23 | 14/14 | Complete | 2026-12-18 |
| 271. Downstream Contract and Seams | v2.23 | 12/12 | Complete | 2026-12-20 |
| 272. Central Bank-ID Callback and Multi-Host Probes | v2.23 | 16/16 | Complete | 2026-12-21 |
| 273. Two-Project Isolation Proof | v2.23 | 6/6 | Complete | 2026-12-21 |
| 274. Multi-Tenant Sign-off, Upgrade Proof and Docs | v2.23 | 7/7 | Complete | 2026-12-22 |
| 275. Admin Flows Across Hosts | v2.23 | 5/5 | Complete | 2026-12-23 |
