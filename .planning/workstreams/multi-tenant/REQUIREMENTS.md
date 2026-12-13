# Requirements: v2.22 Multi-Tenant Foundations

**Workstream:** `multi-tenant` · **Branch:** `feat/multi-tenant-foundations` (cut from `feat/admin-content-editing` at `ee1234fa1`, plus the audit commits) · **Defined:** 2026-12-13 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** this repository (the public upstream) can run one deployment that serves many projects at once on `*.<tenant zone>` subdomains. That needs:

- the project resolved per request;
- per-project settings and locales;
- the authority and lifecycle RPCs a multi-project operator needs;
- infrastructure for wildcard subdomains and auth callbacks;
- documented extension seams.

Every user interface for these affordances is built downstream, in the private `OpenVAA/vaa-saas` repository, on top of the seams this milestone provides.

**Settled inputs:**

- **Source:** `.planning/research/multi-tenant/AUDIT.md`, §§ 1–12. Its § numbers are cited below. No separate domain research was run (operator, 2026-12-13): the audit is the research.
- **Operator rulings (2026-12-13, AUDIT § 12):**
  - **R2b skipped:** the current ACL model stays (fixed role × permission matrix; a project list is N grant rows).
  - **R6 skipped:** a project admin does not appoint project admins; a global admin does.
  - **R9 subdomains first:** custom domains come later.
  - **R10 stamp only:** one analytics destination; events carry the project.
  - **One identity provider** serves every project, enabled per project.
  - **StaticSettings pruned** to `admin.email`, `appVersion`, `colors`, `font` and `supportedLocales` (STATIC-01..06).
  - **CONFIG-01:** every applicable setting is per project, consent modes included.
  - **IDP-01** (global contestant users) is an audit phase in this milestone, with no implementation.
- **Boundary (operator, 2026-12-13):**
  - **Upstream (this repo):** database, RPCs, adapter methods, request handling, Edge Functions, Terraform, seams, tests, docs.
  - **Downstream (`vaa-saas`):** the project switcher; the Projects, People and Domains pages; the combined task-queue view; any multi-project admin UI.
  - The upstream ships no new multi-project UI.
- **Taken elsewhere:**
  - **XC-56** (`akita-ship-wip` review) makes the translation overrides and `setDefaultLocale` request-scoped.
  - **XC-4** retires `access.voterApp` and `access.adminApp` in favour of an adapter-derived `projectClosed` from `projects.open_for_voters`.
  - **SRV-1** deletes the static-file data mode.
  - This milestone builds on all three and does not redo them.
- **Coordination with other milestones:**
  - **v2.20** (`voter-production`, phases 217–229) owns per-project branding: BRAND, FRONT, PAGES and OG. STATIC-04/05 require only that its theme and font are derived per request, with the static values as defaults.
  - **v2.21** (`admin-content`, phases 240–248) is this branch's base.
  - **Phases 260 and up** are reserved for this workstream.
- **Downstream deployments** (operator, 2026-12-13):
  - `OpenVAA/deploy-nuortenvaalikone` is not a model for this milestone; it is only something to keep an eye on.
  - It will pull its upstream after v2.20 and v2.21 complete, and possibly after this milestone.
  - It may instead pin its upstream at v2.21 if this milestone is not done in time.
  - It runs for a limited time and may go stale.

## v1 Requirements

### Request-scoped project resolution (RES)

- [ ] **RES-01**: A deployment runs in one of two project-resolution modes:
  - `single` (the default): the project is `PUBLIC_PROJECT_ID`, and behaviour is unchanged.
  - `host`: the project is resolved per request from the request's host through `project_domains`. An unknown or unverified host answers 404.
    - A deployment may also name a short list of **deployment hosts** that belong to no project (the central host, which serves the Admin App and the bank-ID callback of INFRA-04). They serve only their own routes and answer 404 for every voter and contestant route. In `host` mode a tenant host does not serve the Admin App.

  The mode is one setting, and a deployment that does not set it behaves exactly as before.
- [ ] **RES-02**: Every server and browser read and write uses the request's project:
  - `hooks.server.ts`, the root layout data, every adapter (data provider, data writer, admin writer, feedback writer, image upload), `requireAdminIdentity`, the OIDC callback and `data-project-id`.
  - Outside the resolution module, no code reads `PUBLIC_PROJECT_ID`, and a guard fails if any does.
- [ ] **RES-03**: In `host` mode, the public origin is the request's own: adapter-node's `HOST_HEADER`/`PROTOCOL_HEADER`, trusted only behind the deployment's proxy, replace the fixed `ORIGIN`.
  - The OIDC `redirect_uri`, the analytics same-origin check and the identity-provider route all use the tenant's origin.
- [ ] **RES-04**: No server module state carries one project's data into another's request:
  - the admin job store is keyed by project;
  - the `projectDefaultLocale` memo is keyed by project;
  - any server cache added in this milestone is keyed by project.
- [ ] **RES-06**: On the central host, the Admin App's project is named by the request (a route or query value, not the host), and is used only after the signed-in user's grants are checked against it.
  - Upstream ships the resolution and one default way to name the project; a project switcher is downstream (SEAM-02).
  - The resolution is written so that a contestant route could later use it too (IDP-01's follow-up).
  - In `single` mode the Admin App stays on the deployment's one host, as today.
- [ ] **RES-05**: The E2E preflight holds in both modes.
  - A two-project spec in `host` mode, under concurrent requests, proves that data, settings, translation overrides, the default locale, the locale subset and the admin gates never cross between the projects.
  - The spec is seen failing against a planted leak.

### Edge Functions per project (EDGE)

- [ ] **EDGE-01**: `account-access`, `send-email` and `contestant-admin` serve every project the deployment serves (in `host` mode, a project with a verified primary domain), and refuse any other project.
  - `single` mode keeps today's pin to `PUBLIC_PROJECT_ID`.
- [ ] **EDGE-02**: Every mailed link is built from the project's primary origin, not from a deployment-wide `SITE_URL`, and still passes the auth service's redirect check.
- [ ] **OBS-01**: Per-project figures can be drawn from the logs alone.
  - Every mail send, every Edge Function call and every frontend server log line that serves a project carries the project id in a structured field.
  - The guide documents one way to read them per project: a Supabase log drain, or the events the analytics relay already stamps (ANL-01).
  - A test shows a mail send for each of two projects is logged with its own project.
- [ ] **EDGE-03**: Account and bulk mail are sent from the one verified deployment sender, with the project's display name and the project's admin contact (STATIC-01) as reply-to.

### Tenancy data model and lifecycle (TEN)

- [x] **TEN-01**: `project_domains` maps a host to one project, with:
  - `host` unique;
  - `kind` (`subdomain` | `custom`);
  - a primary flag, exactly one primary per project;
  - `verified_at`.

  The frontend server and the Edge Functions look up a host through one function. Writes are limited to account and global admins, and the table is not readable by anon.

  A subdomain label is validated in the database: one lowercase DNS label, and not one of a reserved list (`www`, `admin`, `auth`, `api`, `origin`, `mail` and the deployment hosts of RES-01).
- [x] **TEN-02**: An account or global admin creates a project with one RPC. The project gets:
  - its name, default locale and locale subset;
  - a seeded `app_settings` row that serves the deployment's default registration modes;
  - its primary subdomain.

  The new project is usable by a voter and a contestant with no further SQL.
- [x] **TEN-03**: A project has a lifecycle status: `active`, `suspended` or `archived`.
  - A suspended project serves its closed state to voters (built on XC-4's `projectClosed`) and refuses contestant writes.
  - An archived project is not served at any host.
  - Status changes need `account.manage_projects`.
  - The status is separate from `projects.open_for_voters`, which stays the project admin's own switch: `suspended` is the operator's, and it overrides an open project.
- [x] **TEN-04**: The deployment bootstrap is split:
  - the per-deployment rows (`deployment_settings`, `storage_config`, the operator's account) are one step, and the first project is another;
  - the first project's step and the TEN-02 RPC run the same private SQL, so a bootstrapped project and an RPC-created project are seeded alike. The step stays idempotent, takes an operator-chosen project id and runs with no signed-in user, as today;
  - the local seed, dev-seed and the E2E datasets keep creating their fixed-id projects as they do now.
- [x] **TEN-06**: A documented, idempotent operator script grants `(global, admin)` to a named existing user. It is the only way the first global admin is made, because an invitation cannot promise a global or account grant.
- [ ] **TEN-05**: Each project stores its own locale subset, with a default inside it, drawn from `StaticSettings.supportedLocales`. Every locale surface honours the subset:
  - the language switcher;
  - the unprefixed URL locale, which is the project's default;
  - the contestant and admin locale lists;
  - `requiredLocale` inputs;
  - validation of localized values;
  - mail locale selection.

  Removing a locale hides its stored translations without deleting them.

### Authority, queue and audit (ACC)

These are database and adapter work only; the UI is downstream.

- [x] **ACC-01**: A signed-in user lists the projects their grants reach, with their effective role and permission set in each, through one RPC.
- [x] **ACC-02**: A caller who may manage a project's people lists that project's grants and its open invitations through one RPC. A project admin sees every grant and open invitation of the project, other project admins included; a project editor sees none.
- [x] **ACC-03**: A caller revokes a grant through one RPC, under the invitation insert map:
  - a project admin revokes project editors and entity editors;
  - an account or global admin also revokes project admins.

  A caller cannot revoke the grant that lets them make the call.
- [x] **ACC-04**: A caller reads one combined page of pending tasks across a set of projects (all the projects they reach, or a given list).
  - Every row names its project.
  - Ordering and paging are one query.
  - The per-project authority is unchanged.
- [x] **ACC-05**: The audit log records:
  - grant claims and revocations;
  - invitation creation and deletion;
  - project creation and status changes;
  - domain changes;
  - app settings and customization writes.

  Account- and global-scope actions that have no project are recorded too.
- [x] **ACC-06**: Every RPC added in TEN and ACC has a typed method on the admin writer, with unit tests. The adapter returns a typed refusal for each `OV` code the RPCs raise.
- [x] **ACC-07**: The admin writer has typed methods to invite a project editor or project admin (through the existing `create_invitations`) and to delete an open invitation, each under today's authority and with unit tests. Today the adapter can only invite an entity's editor.

### Per-project configuration (CFG)

- [x] **CFG-01**: A classified table lists every frontend and Edge Function environment variable, every `StaticSettings` key, every `private.deployment_settings` column and every build-time `instance/` input. Each is classified as (a) per project, (b) deployment-wide, or (c) per project and secret. The table carries a size and priority for every (a) and (c) item.
  - Done when every variable and key in the tree is in the table.
- [ ] **CFG-02**: The (a) items CFG-01 prioritises for this milestone move into the project's stored settings, with the environment value as the deployment default. At least these move:
  - analytics consent mode;
  - analytics visit-id mode;
  - bank-ID identification enabled for the project;
  - the mail sender display name;
  - every remaining `instance/` text that a tenant would change.

  Phase 260 found two of these already met: bank-ID enablement is the project's stored registration modes, enforced on the server, and every message is already overridable per project. Phase 267 documents and tests them and adds no key for them.
- [ ] **CFG-04**: A project can turn analytics off entirely with one stored switch. With it off, the relay sends nothing for that project, the identifier-free page-view count included. The default is on, as today.
- [ ] **CFG-05**: A project carries a list of enabled feature keywords.
  - Only an account or global admin writes the list; a project admin reads it.
  - A gated feature refuses on the server when its keyword is absent, not only in the UI.
  - The first keyword is `llm`, covering argument condensation and question-info generation, which spend the deployment's model key.
  - The deployment sets the default list, and the default in `single` mode keeps today's behaviour.
  - Adding a keyword later needs no schema change.
- [ ] **CFG-03**: `StoredSettingsSchema` and the settings type agree for every key CFG-02 adds. A project that stores none of the new keys behaves exactly like the deployment default.

### Static settings (STATIC)

AUDIT § 11.

- [ ] **STATIC-01**: Each project resolves its admin contact in this order:
  1. an explicit project setting;
  2. a project admin user's address, after that admin opts in;
  3. the static `admin.email`.

  Mail sent to the contact (feedback, contact support) is copied to every project admin who has opted in.

  Every consumer reads the resolved value: feedback, contact support, mail reply-to. A project admin's address reaches no anonymous client unless it is the published contact.
- [ ] **STATIC-02**: `appVersion` stays a static, deployment-wide setting.
- [ ] **STATIC-03**: `dataAdapter.pageSize` leaves `StaticSettings` for one frontend constant. A test holds that constant equal to `max_rows` in both `config.toml` and the hosted settings.
- [ ] **STATIC-04**: The static `colors` are only the default theme.
  - The project's stored theme inputs (v2.20 BRAND-01) override them per request.
  - No per-instance theme is compiled that a project cannot override.
- [ ] **STATIC-05**: The static `font` is only the default font; the project's stored font (v2.20 BRAND-02) overrides it per request.
- [ ] **STATIC-06**: `supportedLocales` means "the locales any project may use", and TEN-05's subset is drawn from it.
  - The `logo` key, still in `StaticSettings` on this branch, is not kept: the logo is per-project branding (v2.20), with the bundled default as fallback.
  - **Done when** `StaticSettings` holds exactly `admin.email`, `appVersion`, `colors`, `font` and `supportedLocales`.

### Analytics (ANL)

- [x] **ANL-01**: The analytics relay stamps every event with `openvaa.project` and `openvaa.host` on the server.
  - A client-sent value is overwritten.
  - A test proves an event from each of two projects is stamped with its own project.

### Infrastructure and auth callbacks (INFRA)

- [ ] **INFRA-01**: The Terraform frontend service can serve a wildcard tenant zone (e.g. `*.vaa.openvaa.org`) with:
  - one wildcard viewer certificate;
  - one wildcard alias;
  - wildcard DNS pointing only at the distribution.

  The existing single-domain deployment plans with no change.
- [ ] **INFRA-02**: The viewer's host reaches the app in `x-forwarded-host`, written by a CloudFront Function.
  - The `Host` header itself cannot be forwarded, because the origin certificate names the origin host.
  - A value the viewer sends in that header is overwritten, and the load balancer already refuses every request that lacks the origin secret, so only the distribution can set it.
- [ ] **INFRA-03**: The Supabase module emits one wildcard redirect entry for the tenant zone (and the local `config.toml` an equivalent).
  - The `settings.tftest.hcl` assertion is updated.
  - A sign-in link to a new subdomain needs no settings change.
- [ ] **INFRA-04**: Bank-ID sign-in uses one central callback host registered once with the identity provider:
  - the tenant host's authorize step carries the tenant in a signed, browser-bound `state`;
  - the central callback verifies the token and registers the identity in the named project;
  - it returns the browser to the tenant host, which establishes the session on its own origin;
  - the return host is checked against `project_domains`, so the callback is no open redirect;
  - the central host is a reserved name inside the tenant zone. Today's state, nonce and PKCE cookies are bound to the host that set them, so the design either scopes them to the zone or keeps the code exchange on the tenant host; the phase decides which and proves the browser binding.
- [ ] **INFRA-05**: The deployed probe, the smoke run and the load check accept a list of hosts, and the load check has a multi-project scenario.

### Extension seams for the downstream (SEAM)

- [ ] **SEAM-01**: A documented upstream/downstream contract states what a downstream repository adds and what it must never patch:
  - adds: routes under a reserved prefix, admin navigation entries, message namespaces, settings keys, static assets;
  - never patches: upstream files.

  A guard fails when a contract surface changes shape without its documentation.
- [ ] **SEAM-02**: A downstream registers Admin App routes and navigation entries, and the Admin App's project selection, without editing upstream files.
- [ ] **SEAM-03**: A minimal downstream fixture in this repository's tests uses every seam: an admin page, a navigation entry, a message namespace, and a call to ACC-01 and ACC-04 through the admin writer. It builds and passes its own E2E.

### Global contestant users, audit only (IDP)

- [x] **IDP-01**: A findings document answers AUDIT § 12.4's six questions:
  1. one account across projects;
  2. signing up once;
  3. a cross-project contestant home;
  4. answering several projects at once, with options (a)/(b)/(c);
  5. a shared or per-project profile;
  6. privacy and consent.

  It recommends an option for item 4 with a size and priority, and is reviewed by the operator. It includes no implementation.

### Close (CLOSE)

- [ ] **CLOSE-01**: The deployment guide documents:
  - both resolution modes;
  - adding a subdomain project;
  - the per-deployment bootstrap;
  - the central callback;
  - the downstream contract.

  The `database`, `components` and Edge Function skill text that this milestone changes is updated in the same commits.
- [ ] **CLOSE-02**: A full E2E run is green in `single` mode against the last full run with the summed deltas. The two-project `host`-mode spec is green.
- [ ] **CLOSE-03**: A single-project deployment upgrades from v2.21 to this milestone with:
  - no setting changes;
  - no behaviour change.

  A `single`-mode deployment does no host lookup, so it needs no `project_domains` row.

  This is proven on a scratch deployment or on the hosted staging project.

## Operator rulings on the review's assumptions (2026-12-13)

| # | Ruling | Requirement |
|---|---|---|
| 1 | The Admin App is served on one central host. That host may later serve multi-project contestant apps too | RES-01, RES-06, SEAM-02 |
| 2 | The admin contact is an explicit project setting first; a project admin's address is used only after opt-in; opted-in admins are copied on mail sent to the contact | STATIC-01 |
| 3 | A project admin sees the project's other admins | ACC-02 |
| 4 | One shared mail sender for every project | EDGE-03 |
| 5 | "Full admin" is the `(global, admin)` grant | TEN-06, ACC-03 |
| 6 | Per-project mail limits stay deferred, but per-project figures must be recoverable from the logs | OBS-01 |
| 7 | A multi-tenant deployment runs on Supabase; `host` mode supports no other data adapter | Out of Scope |

## Future Requirements

- **Custom domains per project** (R9 second step): per-customer certificates, CloudFront SaaS or multi-tenant distributions, domain verification, a per-domain redirect entry.
- **Per-tenant analytics destinations** (R10 second step) and tenant dashboards.
- **A server-only per-project secret store** (CFG-01 class (c)), once an item needs one.
- **Global contestant users** (ruled 2026-12-13 on Phase 261's findings, for the milestone after this one):
  - a cross-project contestant home on the central host that lists the person's candidacies and walks each project's questions in turn, with no change to the question or answer model;
  - session cookies stay per host;
  - joining an invitation-made account with a bank-ID account;
  - possibly, and with care, signing up to several projects with one identification: projects are grouped for a proposed shared registration, and a sign-up transfers between projects only when it was made by the same or a stronger method.
- **Shared election definitions** (same follow-up): elections, constituencies and constituency groups that several projects link to, defined once at a global level.
- **Possibly shared nominations and candidates** (same follow-up, to be audited first): entities held globally, with their answers filtered per project.
- **Per-project quotas** (storage, entity counts, mail sends per day) and per-project throttles (AUDIT § 7 item 3).
- **Per-tenant export and restore** (AUDIT § 7 items 2 and 8).
- **Per-host robots.txt and sitemap** (AUDIT § 7 item 12).

## Out of Scope

| Item | Reason |
|---|---|
| Any multi-project UI (project switcher; Projects, People and Domains pages; combined queue view; domain onboarding UI) | Downstream in `vaa-saas`, by the boundary ruling |
| Per-action or per-project-list ACL scoping (R2b) | Ruling 2026-12-13: the current ACL model stays |
| A project admin appointing project admins (R6) | Ruling 2026-12-13: a global admin does |
| Per-project identity-provider clients | Ruling 2026-12-13: one shared provider |
| Any data adapter other than Supabase in `host` mode | Ruling 2026-12-13: a multi-tenant deployment runs on Supabase |
| Translation-override and default-locale request scoping | XC-56 on `akita-ship-wip` |
| Retiring `access.voterApp`/`adminApp`; deleting the static-file data mode | XC-4 and SRV-1 on `akita-ship-wip` |
| Per-project branding, front page, pages and OG | v2.20 BRAND, FRONT, PAGES, OG; STATIC-04/05 only require them per request |

## Traceability

Filled in by the roadmap (2026-12-13), and extended by the verification review of the same day (TEN-06, ACC-07) and by the rulings on it (RES-06, OBS-01) and on Phase 260 (CFG-04, CFG-05): 47 of 47 v1 requirements mapped, each to exactly one phase.

| Requirement | Phase | Status |
|---|---|---|
| RES-01 | Phase 265 | Pending |
| RES-02 | Phase 265 | Pending |
| RES-03 | Phase 265 | Pending |
| RES-04 | Phase 265 | Pending |
| RES-06 | Phase 265 | Pending |
| RES-05 | Phase 273 | Pending |
| EDGE-01 | Phase 270 | Pending |
| EDGE-02 | Phase 270 | Pending |
| EDGE-03 | Phase 270 | Pending |
| OBS-01 | Phase 270 | Pending |
| TEN-01 | Phase 262 | Complete |
| TEN-02 | Phase 262 | Complete |
| TEN-03 | Phase 262 | Complete |
| TEN-04 | Phase 262 | Complete |
| TEN-06 | Phase 262 | Complete |
| TEN-05 | Phase 268 | Pending |
| ACC-01 | Phase 266 | Complete |
| ACC-02 | Phase 266 | Complete |
| ACC-03 | Phase 266 | Complete |
| ACC-04 | Phase 266 | Complete |
| ACC-05 | Phase 266 | Complete |
| ACC-06 | Phase 266 | Complete |
| ACC-07 | Phase 266 | Complete |
| CFG-01 | Phase 260 | Complete |
| CFG-02 | Phase 267 | Pending |
| CFG-03 | Phase 267 | Pending |
| CFG-04 | Phase 267 | Pending |
| CFG-05 | Phase 267 | Pending |
| STATIC-01 | Phase 267 | Pending |
| STATIC-02 | Phase 269 | Pending |
| STATIC-03 | Phase 269 | Pending |
| STATIC-04 | Phase 269 | Pending |
| STATIC-05 | Phase 269 | Pending |
| STATIC-06 | Phase 269 | Pending |
| ANL-01 | Phase 263 | Complete |
| INFRA-01 | Phase 264 | Built and tested; hosted apply pending |
| INFRA-02 | Phase 264 | Built and tested; hosted apply pending |
| INFRA-03 | Phase 264 | Built and tested; hosted apply pending |
| INFRA-04 | Phase 272 | Pending |
| INFRA-05 | Phase 272 | Pending |
| SEAM-01 | Phase 271 | Pending |
| SEAM-02 | Phase 271 | Pending |
| SEAM-03 | Phase 271 | Pending |
| IDP-01 | Phase 261 | Complete |
| CLOSE-01 | Phase 274 | Pending |
| CLOSE-02 | Phase 274 | Pending |
| CLOSE-03 | Phase 274 | Pending |

## Operator rulings on the verification of phases 262 to 264 (2026-12-13)

| # | Ruling | Effect |
| --- | --- | --- |
| 1 | Dismissing a contestant notice and accepting the terms of use stay allowed in a suspended or archived project | TEN-03 is read as: the writes that change an entity, an answer or a nomination are refused. Recorded exception, no change |
| 2 | An archived project takes no feedback | `enforce_feedback_project` refuses with `OV105` (migration `00030`). A suspended project still takes feedback |
| 3 | The wildcard redirect entries stay, and are not trusted alone | The allow list is documented as not the boundary of a tenant host; `isRedirectAdmitted` refuses a requested URL that is more than its origin and path; phases 265, 270 and 272 check a tenant host against `project_domains` |
| 4 | No re-run of the full suite on the base commit | The red baseline run `262-baseline-2` stays undiagnosed; the last full run is `264-full`, green |
