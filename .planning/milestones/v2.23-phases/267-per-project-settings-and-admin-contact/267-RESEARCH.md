# Phase 267: Per-Project Settings and Admin Contact - Research

**Researched:** 2026-12-14
**Domain:** the stored-settings contract in `@openvaa/app-shared`; the analytics relay and the browser send policy in `apps/frontend`; definer SQL in `apps/supabase` (project columns, a private opt-in table, two resolvers, two re-issued readers); the admin writer; the two LLM form actions
**Confidence:** HIGH for what the tree holds (read at file:line on `feat/multi-tenant-foundations`, tip `a56eb6521`, and on `origin/akita-ship-wip` at `42560169a`); MEDIUM for the recommended design. The local stack was running (migration `00031` applied, read-only probes only). No SQL was written, no test or E2E run was made, nothing was reset.

There is no CONTEXT.md for this phase, so nothing below is a locked user decision. The roadmap, the requirements and the operator rulings of 2026-12-13 are the decisions. Every design choice here is a recommendation; the ones the operator should confirm are in the Assumptions Log and Open Questions, each with a ★ answer, so the planner can write an operator round and write every plan at the ★.

<user_constraints>
## User Constraints (from the roadmap, the requirements and the rulings; no CONTEXT.md)

### Locked decisions
- **CFG-02.** The (a) items CFG-01 prioritises move into the project's stored settings with the environment value as the deployment default. At least: analytics consent mode; analytics visit-id mode; bank-ID enablement; the mail sender display name; every remaining `instance/` text a tenant would change. Phase 260 found bank-ID enablement (stored `registrationModes`, enforced on the server) and per-project message overrides already met: Phase 267 **documents and tests them and adds no key for them**. Phase 260 also found no `instance/` text left to move (CONFIG-AUDIT § 4 item 4).
- **CFG-03.** `StoredSettingsSchema` and the settings type agree for every key CFG-02 adds (a type-level test fails on drift). A project that stores none of the new keys behaves exactly like the deployment default: the full E2E run in `single` mode is green **with no fixture change**.
- **CFG-04.** One stored switch turns analytics off entirely for a project: the relay sends nothing for it, the identifier-free page-view count included. Default on. A test sees an event sent with the switch on and none with it off.
- **CFG-05.** A list of enabled feature keywords per project. Only an account or global admin writes it (a project admin is refused, pinned by pgTAP); a project admin reads it. A gated feature refuses **on the server** when its keyword is absent, seen failing with the check removed. First keyword `llm` (argument condensation and question-info generation). The deployment sets the default list; the default in `single` mode keeps today's behaviour. Adding a keyword later needs no schema change.
- **STATIC-01.** Admin contact order: (1) an explicit project setting; (2) a project admin's address after that admin opts in; (3) the static `admin.email`. Mail sent to the contact (feedback, contact support) is copied to every opted-in project admin. Every consumer reads the resolved value: feedback, contact support, mail reply-to. A project admin's address reaches no anonymous client unless it is the published contact; a test reading the anon-visible settings and responses is seen failing on a planted leak.
- **Operator rulings (2026-12-13):** ruling 2 (contact: explicit first, admin address only after opt-in, opted-in admins copied); ruling 4 (one shared mail sender); one shared identity provider enabled per project; the per-project LLM key and per-project limits stay out of this milestone (CONFIG-AUDIT § Operator decision).
- **Roadmap research flag for 267:** where a project admin's opt-in is stored and written **with no upstream UI** (adapter method only; the UI is downstream).
- **Standing rules:** no multi-project UI upstream; at most one migration per phase, written late, numbered at merge in wave order (266 → 267 → 268); new RPCs `SECURITY DEFINER` only where the authority map needs it, take `p_project_id` explicitly, coded refusals mapped by the admin writer; writes through the caller's own session, never the service role; every new guard seen failing; seven-locale strings for any user-facing text; WCAG 2.1 AA; comment hygiene; no key added to `app_settings`/`StoredSettingsSchema` without checking v2.20's and v2.21's planned keys first; every phase that changes product code closes on one green full E2E run in `single` mode against the last full run (`tests/e2e-runs/266-full`, 1034/1034).
- **Wave B ownership (ROADMAP § Parallel waves):** 265 owns `hooks.server.ts`, the root layout data, `dataProvider.ts`, the adapters' project resolution and `supabaseAdapter.ts`; 266 owned SQL plus `SupabaseAdminWriter`; **267 owns `StoredSettingsSchema`, the settings type and the admin-contact readers**; 268 owns the locale surfaces.

### Claude's discretion
Everything else: key names, storage locations, the resolver's shape, the relay's read, test placement, plan split. All recommended below at ★.

### Deferred (out of scope)
Per-project LLM key and secret store; per-project limits; any project switcher or settings UI; the Edge Functions' origin and sender wiring (Phase 270, EDGE-02/03); per-request theme and font (269 + v2.20); locale subsets (268).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CFG-02 | Consent mode, visit-id mode and mail sender display name per project, environment as default; bank-ID enablement and message overrides documented and two-project tested, no key | Findings 1, 2, 4, 6; Patterns 1, 2; Pitfalls 1–4, 9 |
| CFG-03 | Schema and type agree for every added key (type-level test that fails on drift); a project that stores none behaves as the default, full E2E green with no fixture change | Finding 3; Pitfall 5; Validation map |
| CFG-04 | One stored switch; with it off the relay sends nothing, page-view count included; a test sees on/off | Finding 2; Pattern 2; Pitfalls 2, 3, 6 |
| CFG-05 | Keyword list written by account/global admins only (pgTAP), read by project admins, enforced on the server (seen failing), `llm` first, deployment default, no schema change per keyword | Finding 5; Pattern 3; Pitfalls 7, 10 |
| STATIC-01 | Contact resolved explicit → opted-in admin → static; opted-in admins copied; feedback, contact support and reply-to read it; no admin address to anon unless published (seen failing on a planted leak) | Finding 6; Pattern 4; Pitfalls 8, 11, 12 |
</phase_requirements>

## Summary

The phase is mostly a contract change in three places: the stored settings (`StoredSettingsSchema` and `DynamicSettings` gain an `analytics` widening and a `mail` member), the database (a `projects.features` column and a deployment default, a private opt-in table, two resolver functions, two re-issued readers) and the analytics relay (which must start reading per-project settings it has never read). No new package is installed and no new environment variable is needed.

Five findings shape the plan more than anything else:

1. **The relay reads no stored setting today, and the browser's analytics modes come from one process-wide projection.** `relay()` decides from `config` alone (`apps/frontend/src/lib/server/analytics/relay.ts:76`, `:176-177`), built once from the environment (`env.ts:11-19`); the browser's whole send policy hangs off one handle, `#policyValue` in `trackingService.svelte.ts:104-109`, whose `projection` is the root layout's env projection (`appContext.svelte.ts:235-238`, `routes/+layout.server.ts:46`). CFG-02/04 therefore need (a) one pure "effective projection" function over the env projection and the project's `analytics` settings, applied at that one `trackingService` line, and (b) a project-keyed memo the relay awaits before it reads the body. Neither touches `+layout.server.ts` or `hooks.server.ts` (Phase 265's). The privacy page, the consent prompt and the contestant opt-out all read `analyticsPolicy.current.projection` (`routes/(voters)/privacy/+page.svelte:41-82`, `routes/+layout.svelte:145`), so they follow automatically.
2. **A closed project answers its settings only through `get_public_app_settings`, which pins exactly four values.** The anon read of `app_settings` needs `project_open_for_voters` (`302-rls.sql:1417-1424`); a closed project's sign-in pages get `access.contestantApp`, `access.contestantEditing`, `contestantApp.servedEntityTypes` and `analytics.trackEvents` from the definer function (`106-app-settings.sql:101-128`) via `storedPublicSettings` (`supabaseDataProvider.ts:61-76`), and pgTAP 38 locks the `analytics` member to exactly `trackEvents` (`38-get-public-app-settings.test.sql:288-301`). The new analytics members must be answered there too (and read by the relay through it), or a closed project's contestant pages and the relay would disagree. `origin/akita-ship-wip` does not change `106-app-settings.sql` (0 lines), so re-issuing the function is rebase-safe.
3. **`expectTypeOf` in `@openvaa/app-shared` tests is never type-checked.** The package's `tsconfig.json` excludes `**/*.test.ts` and its `typecheck` script runs only `tsc` over `src` and `tsconfig.config.json`; no vitest `--typecheck` is configured (`packages/app-shared/tsconfig.json:12`, `package.json:10`, root `vitest.config.ts`). So the existing `expectTypeOf<...>().toMatchTypeOf<StaticSettings>()` (`staticSettings.schema.test.ts:43`) is a runtime no-op. CFG-03's "a type-level test fails on drift" must live where a type checker runs: the frontend's `tsconfig.json` includes `src` and `svelte-check` checks its `.test.ts` files, which is why `supabaseTypes.parity.test.ts` works.
4. **The base rewrites every Edge Function file this phase might wire the display name into.** `git diff HEAD...origin/akita-ship-wip`: `account-access/index.ts` +50/-156 (its `sendMail` moves to a new `_shared/mailer.ts`), `contestant-admin/deps.ts` +19/-77, `send-email/index.ts` +4/-17, a new `_shared/mailSettings.ts` that becomes the one reader of `account_access_mail_settings`, and `_shared/mailTemplates.ts` +1062 lines changed. By contrast `502-email-helpers.sql`'s `account_access_mail_settings` is untouched (the base's 3-line change is in `resolve_email_variables`) and `_shared/mailTransport.ts` is untouched. EDGE-03 (Phase 270) already owns setting the display name and reply-to on every mail. ★ This phase delivers both values through the one SQL read every mail function makes and leaves the header wiring to 270.
5. **The feature list cannot live in `app_settings`.** A project editor writes `app_settings` (`302-rls.sql:1456-1481`, `project.edit_app_settings`), and `bulk_import` can write it by `external_id` (`106-app-settings.sql:14-15`). The tree already has the exact pattern CFG-05 needs: `projects.status` and `projects.locales` sit **outside** the `projects` UPDATE column grant (`303-column-grants.sql:245` grants only `name, default_locale, open_for_voters`) and `status` is written only by `set_project_status`, which asks `account.manage_projects` on the project's account (`510-tenancy-rpcs.sql:8-55`): account and global admins hold it, a project admin does not. A `projects.features text[]` (NULL = the deployment default) written by a twin `set_project_features` is the same shape, and `private.deployment_settings` is the documented home of "what a deployment configures that migrations cannot know" (`109-deployment-settings.sql:28-37`).

**XC-56 is not needed.** Nothing here is request-scoped i18n state: the settings and the contact are read per request through the data provider, the relay's memo is new and keyed by project from its first line, and the project comes from the existing stamp (`stamp.ts:76-78`), which Phase 265 reroutes. No blocker.

**Primary recommendation:** widen `analytics` (`enabled`, `consentMode`, `visitIdMode`) and add `mail.senderName` in `StoredSettingsSchema` and `DynamicSettings`, with a frontend-side type-parity test; answer the three analytics members from `get_public_app_settings` and gate the relay on a project-keyed memo of that answer; apply one `effectiveProjection` in `trackingService`; add `projects.features` + `deployment_settings.default_features` + `set_project_features`/`project_features` and gate the two LLM actions; store opt-ins in `private.admin_contact_opt_ins`, resolve the contact in one private SQL function exposed to anon as `project_admin_contact` and to the mail functions inside `account_access_mail_settings`; one migration `00032`.

## Project Constraints (from CLAUDE.md)

- **E2E cardinal rule.** No failing E2E test; "did not run" is a failure; no flaky exemption; a void run (exit 8, `VOID-host-suspend.txt`) is not evidence. Inside the phase, targeted one-project runs only (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/267-<project> --no-db-reset --no-watch --project <p>`, each new or rewritten test red first then green, one targeted green run per affected project after the plan's last code commit, with test-count deltas and title pins against `266-full`); the phase's final plan makes one complete full run judged against `266-full` (1034/1034) with the summed deltas.
- **Cloud environment.** `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E command, and again after `supabase stop --no-backup` or a volume prune; the wrapper restarts the shared stack at its end. `E2E_SLOW_HOST=1` is set.
- **Schema change = one commit, three parts** (`apps/supabase/README.md`): the `schema/` file(s), a new appended migration opening with `WHAT IT ADDS.` / `WHAT IT LEAVES.`, its `migrations.manifest.json` line with sha256 (refreshed on every extension within the phase). Then `yarn check:schema-equivalence`, `yarn db:reset`, the pgTAP suite, `yarn db:types` (after the suite, as Phase 262 noted), `yarn db:lint:sql`, `yarn lint:check`.
- **Commit tags** `[db]` and `[package]`.
- **Comment hygiene** in `apps/`, `packages/`, `tests/`, `infra/`: no history, no planning references beyond `see phase 267`, nothing addressed to the reviewer, concise; `yarn assert:comment-hygiene` is in `lint:check`. Note that the comments this phase edits in `storedSettings.schema.ts` already carry planning references (`157.1-03`, `C5(b)`): a touched comment must be brought into line.
- **Svelte 5 context rule.** Never destructure a reactive accessor (`appSettings` is one); read `ctx.appSettings.admin.email` in the tracking scope, as `ContactSupport.svelte:86` already does.
- **TypeScript strictly**, no `any`, TSDoc on exported symbols; never commit secrets or `.env`.
- **Localization / WCAG:** any new user-facing string in seven locales; touched surfaces pass the axe gate. ★ This phase adds no string (Assumption A11).
- **Code review checklist** (`.agents/code-review-checklist.md`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Stored shape of the new settings keys and their type | `@openvaa/app-shared` (`StoredSettingsSchema`, `DynamicSettings`, `dynamicSettings`) | Frontend parity test | 267 owns the schema and type (wave-B table) |
| Effective analytics modes and on/off in the browser | Browser (`trackingService` send policy) | Data provider (closed-project answer) | One send-policy input already feeds every reader |
| Analytics enforcement (nothing sent when off; modes applied) | Frontend server (relay + project-keyed memo) | Database (`get_public_app_settings` answers the members) | CFG-04 says "the relay sends nothing"; the browser is not trusted |
| Enabled-features list: storage, write authority, effective value | Database (`projects.features`, `deployment_settings.default_features`, two definer functions) | Admin writer (typed methods) | Write authority must hold for every PostgREST writer, not only the adapter |
| `llm` enforcement | Frontend server (the two form actions) | none | The LLM spend happens in the server action (`argument-condensation/+page.server.ts:40`) |
| Admin-contact resolution and opt-in | Database (private opt-in table, one private resolver, two definer readers) | Data provider places the resolved contact on `appSettings.admin` | An admin's address is in `auth.users`; only a definer function reached behind the opt-in may read it |
| Feedback / contact support mail | Browser (`mailto:` with `cc`) | none | Both are `mailto:` links today (`Feedback.svelte:150-156`, `ContactSupport.svelte:80-90`, `lib/utils/email.ts`) |
| Mail sender display name and reply-to on sent mail | Database answer in `account_access_mail_settings` (this phase) | Edge Functions' header wiring (Phase 270) | Finding 4 |
| Any settings, features or opt-in screen | Downstream (`vaa-saas`) | none | Boundary ruling |

## Standard Stack

No external package is installed by this phase.

| Tool | Version | Purpose | Source |
|------|---------|---------|--------|
| zod | workspace catalog, already a dependency of `@openvaa/app-shared` | the new strict members of `StoredSettingsSchema`; reply schemas | [VERIFIED: repo] |
| vitest (`expectTypeOf`) | workspace catalog | the parity test, checked by `svelte-check` in the frontend | [VERIFIED: repo, `supabaseTypes.parity.test.ts`] |
| Supabase CLI, pgTAP | `/usr/local/bin/supabase`, shipped with the local stack | migration, `db reset`, `test db`, `db lint`, types | [VERIFIED: probed] |
| Playwright via `tests/scripts/e2e-run.sh` | workspace catalog | targeted and full runs | [VERIFIED: repo] |

## Package Legitimacy Audit

Not applicable: the phase installs no package. `slopcheck` and `ctx7` were not needed.

## Findings (what the tree holds, and what to build on it)

### 1. The settings contract today

- `StoredSettingsSchema` is strict at every level (`storedSettings.schema.ts:72-76`); `analytics` holds only `trackEvents` (`:180-187`). The provider parses with `parseWithPartialPreserve`, so a refused member drops only its own top-level root (`:65-67`): a bad `analytics.consentMode` must drop `analytics` alone, never the whole row.
- `DynamicSettings.analytics` says in so many words that the modes are deployment configuration (`dynamicSettings.type.ts:345-350`); that TSDoc must change. Shipped default `analytics: { trackEvents: false }` (`dynamicSettings.ts:96`).
- The browser's settings are `merge(staticSettings, dynamicSettings, stored)` member by member (`appContext.svelte.ts:72-78`, `mergeInitialAppSettings`), so a stored member overrides a shipped default and a shipped default overrides nothing static except where the names coincide. `AppSettings = StaticSettings & DynamicSettings` (`lib/types/global.d.ts:60`).
- The consent and visit-id vocabularies live in the frontend only (`lib/analytics/modes.ts:1-11`); the stored schema in app-shared needs them, so they move to app-shared and `modes.ts` re-exports them (`modes.ts` is untouched by the base).
- **v2.20/v2.21 key check (roadmap rule):** `origin/feat/voter-production-readiness` (`d2b3cc8ee`) and `origin/feat/admin-content-editing` (`ac5b1f83e`) both still hold `analytics: { trackEvents }` only, and neither plans `consentMode`, `visitIdMode`, `enabled`, `mail`, a contact or a feature list in its schema or requirements; v2.20's planned analytics keys are `testConditions`/`trackingId` (its REQUIREMENTS ANLT-03), which do not collide. [VERIFIED: git show/grep]
- The base's own changes to `storedSettings.schema.ts` (+11/-12) touch `survey`, `matching`, `results`, `access` and the imports, not `analytics`; appending to `analytics` and adding `mail` after it are separate hunks. `dynamicSettings.type.ts` +37/-19 likewise does not touch the `analytics` member. [VERIFIED: git diff]

### 2. Analytics: where the per-project values must reach

- **Relay.** `relay()` returns 204 before reading anything when the provider is `none` (`relay.ts:76`), then decides on `sec-gpc`, same origin, media type and size, the batch (`:78-102`), and uses `config.visitIdMode`/`config.consentMode` only in `keptVisitId` (`:169-182`). `handleUsageRequest` passes the one process `analyticsConfig` and stamps `project`/`host` from `requestStamp(origin)` (`runtime.ts:51-53`, `stamp.ts:76-78`). The base reshapes the preamble into `readSameOriginJson` (+5/-19) but keeps the order and the `config` dependency.
- **Recommended relay change:** `RelayDeps` gains `settingsFor(project): Promise<ProjectAnalytics | undefined>`; after the provider check and before `sec-gpc`/body, the relay awaits it; `undefined` (unreadable, nothing known yet) or `enabled === false` → 204 with nothing read and nothing queued; otherwise the effective config (`consentMode`/`visitIdMode` from the project when stored, else env) goes to `buildEvent`. The answer stays 204 either way, so a dropped batch cannot be told from an accepted one (the relay's own rule, `relay.ts:16`).
- **The memo** (new `lib/server/analytics/projectAnalytics.ts`): keyed by project id (`Map<string, entry>`), TTL like `projectDefaultLocale`'s 60 s, one in-flight read per project, last good value kept on a failed refresh, **no value → drop** (fail closed). Its read is a new data-provider method (Pitfall 10: an `.rpc()` outside the adapter directory fails the scoped-query guard's check 9) that calls `get_public_app_settings` and parses the `analytics` member with the stored schema. It must carry RES-04's unit test that interleaves two projects and is seen failing on an unkeyed variant.
- **Browser.** One pure `effectiveProjection(envProjection, settings.analytics)` → `{ active: env.active && enabled !== false, consentMode: stored ?? env, visitIdMode: stored ?? env }`, applied at `trackingService.svelte.ts:105` (`projection: this.#projection.current`). The base changes that file +21/-1 elsewhere. The same function builds the relay's effective config so the two cannot disagree.
- **Closed project.** `get_public_app_settings` answers `analytics.enabled`, `.consentMode`, `.visitIdMode` beside `trackEvents`, each passed through only when its JSON type/word is acceptable, else `"invalid"` (its existing rule, `106-app-settings.sql:97`); `storedPublicSettings` copies the three; the closed branch's `analytics: { ...dynamicSettings.analytics, ...declared.analytics }` (`supabaseDataProvider.ts:152`) is unchanged in shape.
- **Client error events.** `enqueueClientErrorEvents` forwards `$exception` events to PostHog for the project (`runtime.ts:42`, `clientErrors/runtime.ts:37`). Whether "analytics off entirely" also stops these is Open Question 3 (★ yes).

### 3. CFG-03's type-level test

- Put it in the frontend, beside `apps/frontend/src/lib/api/adapters/supabase/supabaseTypes.parity.test.ts`, e.g. `storedSettings.parity.test.ts`: for each added key, `expectTypeOf<NonNullable<StoredSettings['analytics']>>().toEqualTypeOf<Partial<DynamicSettings['analytics']>>()` (and the same for `mail`, and for `admin` if A3 holds). `svelte-check` (`yarn workspace @openvaa/frontend typecheck`, chained by `yarn lint:check` → `yarn typecheck`) is what fails; the negative control is a planted key on one side only, seen red in `typecheck`, not in `vitest run`.
- `toEqualTypeOf` needs both sides to agree on optionality: the stored members are all optional and `DynamicSettings.analytics.consentMode`/`visitIdMode` are optional by design (absent = environment), while `enabled` is required in the type (shipped default `true`). `Partial<...>` on the type side handles that. `trackEvents` stays as is.
- "Behaves exactly like the deployment default" is proven by the full run with no fixture change plus unit tests of `effectiveProjection` and the relay on `{}`.

### 4. Mail sender display name (CFG-02) and the reply-to half of STATIC-01

- No function sets a display name or a reply-to today: every mail is `from: configuredSender(smtp)` = `SMTP_FROM` (`mailTransport.ts:61-63`, `account-access/index.ts:504`, `send-email/index.ts:209-217`, `contestant-admin/deps.ts:121`).
- `account_access_mail_settings(p_project_id)` is the one per-project mail read, service-role only, answering `{defaultLocale, overrides}` (`502-email-helpers.sql:207-262`); `account-access` and `contestant-admin` call it (`account-access/index.ts:297-299`, `:411-413`, `contestant-admin/deps.ts:95-96`), and in the base `_shared/mailSettings.ts` becomes its single reader for every function. `send-email` does not call it today.
- ★ Store `settings.mail.senderName` (plain string, 1–64 characters, no control characters, no `<`, `>`, `"`, CR or LF, refused by the schema and passed by SQL only when it matches the same pattern). Re-issue `account_access_mail_settings` to answer two more members: `senderName` (or null) and `adminContact` (the resolved `{email, copyTo}` of Finding 6, or null). pgTAP pins both, the null fallback, a header-injection value answered as null, and two projects answering their own. Phase 270 puts them on the wire in the base's `_shared/mailer.ts` and makes `send-email` read them; that is EDGE-03's own text. This narrows ROADMAP criterion 1's "read from the project's stored settings" for the display name to "available to every mail function through the read they make"; the operator confirms (Open Question 1).
- The fallback "environment or build value" is `SMTP_FROM` unchanged. Whether a deployment's `SMTP_FROM` already carries a display name is unobserved (CONFIG-AUDIT § 6); 270 must parse the address out of it before composing `"<name>" <address>`.

### 5. Enabled features (CFG-05)

- **Storage.** `projects.features text[]`, NULL = follow the deployment default, CHECK: NULL or a list with no NULL, no repeat, each entry `^[a-z][a-z0-9_-]{0,31}$` (format only, so a new keyword needs no schema change). Outside the UPDATE column grant, like `status` and `locales` (`100-tenancy.sql:64-70`, `303-column-grants.sql:245`). The migration adds it last (equivalence rule).
- **Default.** `private.deployment_settings.default_features text[] NOT NULL DEFAULT '{llm}'` with the same CHECK, so a deployment that sets nothing keeps both LLM features as today. Added last. It is a new column on a surface `config-audit-check.mjs` enumerates (Pitfall 9).
- **Write.** `public.set_project_features(p_project_id uuid, p_features text[])`, a copy of `set_project_status`'s authority (22023 for a NULL project id; `account.manage_projects` on the project's account else 42501; P0002 only to a global holder; authority before existence). A NULL list resets to the default. `REVOKE` from `PUBLIC, anon`, `GRANT` to `authenticated`.
- **Read.** `public.project_features(p_project_id uuid) RETURNS text[]`, definer (it reads `private.deployment_settings`), `COALESCE(p.features, ds.default_features)`, answering only a caller with `project.read_structure` on the project (project admins, editors, account and global admins) and refusing others with 42501 before existence. Whether anon may read it is A8 (★ no).
- **Audit.** `record_project_audit` (`511-access-rpcs.sql:70-98`, 266's, absent from the base) gains a `project.features` row on `OLD.features IS DISTINCT FROM NEW.features` with `fields {features}` and `details {from, to}`; `admin_audit_log_scope_action_check` (`110-admin-audit-log.sql:58-73`) gains `'project.features'` (and `'contact.opt_in'`, Finding 6) by `DROP CONSTRAINT`/`ADD CONSTRAINT`. The base's 110 change (+4/-3) is in the first constraint (`name.approve`), a separate hunk.
- **Enforcement.** One helper, e.g. `requireFeature({ fetch, locals }, 'llm')`, built on a new admin-writer method `getEnabledFeatures()` (`project_features` with `this.projectId`, so no `PUBLIC_PROJECT_ID` read), called in both actions directly after `requireAdminAction` (`argument-condensation/+page.server.ts:16-17`, `question-info/+page.server.ts`), answering `fail(403, { type: 'error', error: 'Feature not enabled' })` before the form is read or a job started. The test is a sibling of `requireAdminIdentity.test.ts:408` ("refuses ... and never reaches the job-start endpoint"); the negative control deletes the helper call. The base rewrites both actions (+21/-24 lines each; `requireAdminAction` gains `adminFormAction`), so the inserted line is a small, mechanical conflict.
- **App-shared vocabulary.** `FEATURE_KEYWORDS = ['llm'] as const` and a `FeatureKeyword` type in `@openvaa/app-shared`, documented as the known keywords; the database accepts any well-formed keyword.

### 6. The admin contact (STATIC-01)

- **Consumers today.** `Feedback.svelte:150-156` (`mailto:` fallback for a failed feedback post, and the address shown at `:206-224`) and `ContactSupport.svelte:80-90` read `appSettings.admin.email`; v2.20's quick task `261123-qht` adds a third reader through `ContactSupport`'s sentence mode. All are `mailto:` links built by `getEmailUrl` (`lib/utils/email.ts`), which has no `cc`. No server sends feedback mail: `/api/feedback` writes a row (`routes/api/feedback/+server.ts`). So "copied to every opted-in admin" can only be a `cc=` on the `mailto:` (Open Question 2).
- **Opt-in storage** (the roadmap's research flag). ★ `private.admin_contact_opt_ins (project_id uuid REFERENCES public.projects ON DELETE CASCADE, user_id uuid REFERENCES auth.users ON DELETE CASCADE, opted_in_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (project_id, user_id))`, RLS on, every API role's privileges revoked, the precedent being `private.deployment_settings` (`109-deployment-settings.sql:69-76`). In `private`, PostgREST cannot reach it, so no RLS policy, no lint 9001 arm, no scoped-query table disposition and no matrix-census row are needed.
- **Opt-in write.** `public.set_admin_contact_opt_in(p_project_id uuid, p_opt_in boolean)`, definer: the caller must hold a `(project, admin)` grant on that project **itself** (`grants.scope = 'project' AND role = 'admin' AND target_id = p_project_id AND user_id = auth.uid()`); anyone else 42501; NULL arguments 22023. Inserts or deletes the caller's own row; an `contact.opt_in` audit row with `subject_user_id` = the caller and `details {opted_in}`, no address.
- **Resolver.** One `private.project_admin_contact(p_project_id) RETURNS jsonb`: explicit stored contact (★ `app_settings.settings #>> '{admin,email}'`, Open Question 4) when it is a well-formed address; the opted-in admins are `auth.users.email` of rows of the opt-in table **joined to a live `(project, admin)` grant**, with a confirmed address that is not a placeholder (`private.is_placeholder_email`, `507-admin-contestant-rpcs.sql`), ordered by `opted_in_at, user_id`. Answer `{email, copyTo}`: explicit → `{explicit, all opted-in}`; else first opted-in → `{first, rest}`; else `null` (the caller falls back to the static `admin.email`, which the database cannot know).
- **Readers.** `public.project_admin_contact(p_project_id)` (definer, `anon` and `authenticated`, the private function's answer and nothing else; no existence oracle: an unknown project answers null like a project with no contact) and `account_access_mail_settings`'s new `adminContact` member.
- **Frontend.** `SupabaseDataProvider._getAppSettings` calls `project_admin_contact` in parallel with its row read on both branches and, when the answer is not null, returns `admin: { email, copyTo }`; the merge then overrides the static `admin.email`, so every current and future consumer of `appSettings.admin.email` reads the resolved value with no change. A failed contact call is reported and leaves `admin` unset (Pitfall 11). `Feedback.svelte` and `ContactSupport.svelte` add `cc: ctx.appSettings.admin.copyTo` to `getEmailUrl`, which gains an optional `cc`.
- **Type placement.** `StaticSettings.admin` stays `{ email }` (Phase 269 prunes it to exactly that). The resolved `copyTo` belongs on the dynamic side; where exactly (an `admin` member of `DynamicSettings` whose `copyTo` is documented "resolved, never stored", excluded from the parity test by name, or a frontend-only intersection on `AppSettings`) is the planner's choice under one rule: the stored schema must not accept `copyTo`.
- **Leak test (criterion 4).** pgTAP as `anon` and as a project editor: `app_settings` rows, `get_public_app_settings`, `project_admin_contact` and `admin_project_people` (refused) answer no string equal to a non-opted-in admin's address; after the admin opts in, `project_admin_contact` answers it. The planted leak is a resolver variant without the opt-in join, seen red. An E2E HTML scan is Open Question 5.

### 7. Bank-ID enablement and message overrides (no key; docs and a two-project test)

- Already stored and enforced: `contestantApp.servedEntityTypes.<type>.registrationModes` (`storedSettings.schema.ts:42-56`), `private.registration_mode_allowed_in` (`301-auth-functions.sql:1094`), `public.identity_provider_entity_types(p_project_id)` (`:1160-1177`, service role), the authorize endpoint's 403 (`routes/api/oidc/authorize/+server.ts:53-54`). Message overrides: `customization.translationOverrides` per project, mail overrides through `account_access_mail_settings`.
- ★ One pgTAP file stores different `registrationModes` and different `accountAccess.*` overrides on `project_a` and `project_b` (both exist in the fixtures, `00-helpers.test.sql:89-90, 486-487`) and asserts each project's `identity_provider_entity_types`, `registration_mode_allowed_in` and `account_access_mail_settings` answers its own. CONFIG-AUDIT § 4's two caveats go into the docs: disabling the mode stops registration, not sign-in of an existing identity; enabling it on a deployment with no provider configured offers a flow that fails.
- Docs: `apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md`, `.../analytics/+page.md`, `.../environmental-variables/+page.md` (the env values become defaults), `.../contestant-app/registration/+page.md`, `publishers-guide/app-settings/+page.md`, `packages/app-shared/src/settings/README.md`, the database skill (`.claude/skills/database/schema-reference.md`).

### 8. Migration mechanics

- One migration, provisional `00032_per_project_settings.sql` (this branch's latest is `00031`, Phase 266). Wave-B order: 266 → 267 → 268. At the `akita-ship-wip` rebase it is renumbered with `00029`–`00031` (the base has `00030`–`00032`), and `origin/feat/admin-content-editing` now reaches `00035`, `origin/feat/voter-production-readiness` `00026`. Re-check before the phase closes.
- Schema files: `100-tenancy.sql` (column last), `109-deployment-settings.sql` (column last), `106-app-settings.sql` (`get_public_app_settings` re-issued, byte-identical body in schema and migration), `502-email-helpers.sql` (`account_access_mail_settings` re-issued), `110-admin-audit-log.sql` (second constraint), `511-access-rpcs.sql` (`record_project_audit` re-issued), and ★ a new `512-project-settings-rpcs.sql` for the opt-in table, the resolver, `set_project_features`, `project_features`, `set_admin_contact_opt_in`, `project_admin_contact`. None of 100, 106, 109, 303, 510, 511 is changed by the base (0 lines each); 502 only in another function; 110 only in the other constraint.
- Censuses: `07-rpc-security.test.sql:418` (anon definer list: `project_admin_contact`) and `:442` (authenticated definer list: `project_admin_contact`, `project_features`, `set_admin_contact_opt_in`, `set_project_features`); `38-get-public-app-settings.test.sql:288-301` (the `analytics` key lock becomes four keys); `83-audit-scope.test.sql` (the two new actions). Next free pgTAP prefix: `88`.
- Scoped-query guard (`scripts/assert-project-scoped-queries.mjs:324-350`): dispositions for every new RPC the adapter calls (`project_features`, `set_admin_contact_opt_in`, `project_admin_contact`: `requires p_project_id`; `set_project_features`: `scoped-by-identity`, as `set_project_status`).

## Architecture Patterns

### System Architecture Diagram

```
                 Browser (voter / contestant / admin page)
                   |  root load: getAppSettings ------------------------------+
                   |                                                         |
                   v                                                         v
   SupabaseDataProvider._getAppSettings            project_admin_contact(p)  (anon, definer)
     open:  app_settings row (anon RLS)                  |
     closed: get_public_app_settings(p) --+               v
                   |                      |      private.project_admin_contact(p)
                   v                      |        explicit settings.admin.email
   appSettings = static ⊕ shipped ⊕ stored ⊕ {admin: resolved}   + opt-ins ⋈ live (project,admin) grants ⋈ auth.users
                   |                                              (confirmed, not placeholder)
       +-----------+------------------+
       v                              v
 trackingService #policyValue    Feedback / ContactSupport
 projection = effectiveProjection   mailto: to=admin.email, cc=admin.copyTo
 (env projection, settings.analytics)
       |  sends batches (only if active)
       v
 POST /api/usage --> relay(request, origin, stamp.project)
                       provider none? -> 204
                       settingsFor(project)  <-- project-keyed memo --> data provider
                         undefined | enabled=false -> 204 (nothing read)        get_public_app_settings(p)
                       sec-gpc / same-origin / body / batch
                       effective config (stored modes ?? env) -> queue -> provider

 Admin form action (argument-condensation | question-info)
   requireAdminAction -> requireFeature('llm') --> admin writer --> project_features(p)
        403 if absent                                       COALESCE(projects.features, deployment default)
   set_project_features(p, list)  (account.manage_projects) --> projects.features  --> audit 'project.features'
   set_admin_contact_opt_in(p, b) (own (project,admin) grant) --> private opt-ins   --> audit 'contact.opt_in'

 Edge Functions (Phase 270 wires headers)
   account_access_mail_settings(p) --> {defaultLocale, overrides, senderName, adminContact}
```

### File ownership in wave B, and the base's rewrites

| File | Owner | 267's part | `HEAD...origin/akita-ship-wip` |
|------|-------|------------|--------------------------------|
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (+test) | **267** | `analytics` widened, `mail` added, `admin` if A3 | +11/-12, other members |
| `packages/app-shared/src/settings/dynamicSettings.type.ts`, `dynamicSettings.ts` | **267** | same keys, `enabled: true` default | +37/-19 and 0/-2, other members |
| `packages/app-shared/src/settings/` new `analyticsSettings.ts`, `features.ts` (+index export) | **267** | vocabularies | new files |
| `apps/frontend/src/lib/analytics/modes.ts` | **267** | re-export the moved vocabularies; `effectiveProjection` (or a sibling file) | 0 |
| `apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts` | **267** | one line (`:105`) | +21/-1 elsewhere |
| `apps/frontend/src/lib/server/analytics/relay.ts`, `runtime.ts`, new `projectAnalytics.ts` (+tests) | **267** | `settingsFor` dep, memo | +5/-19, +5/-4 |
| `apps/frontend/src/lib/server/analytics/stamp.ts` | **265** | not touched; 267 uses its `project` | 0 |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` | **shared: 265 constructor and project; 267 `storedPublicSettings`, the closed branch's `analytics`, the contact call, a `getPublicAnalyticsSettings` method** | named hunks | +91/-14, the closed branch's `access` line and imports |
| `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (+unit, integration tests) | **267** (266 done) | `setProjectFeatures`, `getEnabledFeatures`, `setAdminContactOptIn` | +338/-175 |
| `apps/frontend/src/lib/server/admin/` new `requireFeature.ts`; the two `+page.server.ts` actions | **267** | the gate | both actions rewritten (+21/-24) |
| `apps/frontend/src/lib/utils/email.ts`, `Feedback.svelte`, `ContactSupport.svelte` | **267** | `cc` | 0, +2/-2, 0 |
| `scripts/assert-project-scoped-queries.mjs` | shared guard (266 edited, 265 will) | four dispositions | — |
| `apps/supabase/supabase/schema/100, 106, 109, 110, 502, 511`, new `512-…` , migration `00032`, manifest, pgTAP `07`, `38`, `83`, `88+` | **267** | Finding 8 | 0 / 0 / 0 / +4-3 other constraint / -3 other function / 0 |
| `apps/supabase/supabase/functions/**` | **270** (and the base) | **not touched** (Finding 4) | heavily rewritten |
| `hooks.server.ts`, `routes/+layout.server.ts`, `routes/+layout.ts`, `lib/api/dataProvider.ts`, `supabaseAdapter.ts`, `lib/server/i18n/*` | **265 / 268** | **not touched** | — |

### Recommended file layout (new files)

```
packages/app-shared/src/settings/analyticsSettings.ts      # CONSENT_MODES, VISIT_ID_MODES (moved), types
packages/app-shared/src/settings/features.ts               # FEATURE_KEYWORDS, FeatureKeyword
apps/frontend/src/lib/analytics/effectiveProjection.ts     # pure, shared by browser and relay
apps/frontend/src/lib/server/analytics/projectAnalytics.ts # project-keyed memo
apps/frontend/src/lib/server/admin/requireFeature.ts       # the server gate
apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts
apps/supabase/supabase/schema/512-project-settings-rpcs.sql
apps/supabase/supabase/migrations/00032_per_project_settings.sql
apps/supabase/supabase/tests/database/88-project-features.test.sql
apps/supabase/supabase/tests/database/89-admin-contact.test.sql
apps/supabase/supabase/tests/database/90-per-project-settings.test.sql   # two-project: modes, overrides, analytics answer, mail settings
```

### Pattern 1: environment default, stored override, one pure resolver
Every CFG-02 value is `stored ?? environment`, computed by one pure function that both the browser and the server import, so the two cannot diverge. Absent stored value ⇒ byte-for-byte today's behaviour.

### Pattern 2: a project-keyed memo the relay awaits, failing closed
Copy `createProjectDefaultLocaleSource`'s shape (one in-flight read, TTL, last good value; `lib/server/i18n/projectDefaultLocale.ts:47-120`), but key every field by project id and return `undefined` rather than a default when nothing is known. Unit-test with two projects interleaved, seen failing on a single-slot variant (RES-04).

### Pattern 3: an operator-only project column
A column outside the UPDATE column grant, one definer writer asking `account.manage_projects` on the project's account, authority before existence, 42501/P0002/22023 (`set_project_status`, `510-tenancy-rpcs.sql:8-55`); the admin writer maps codes with `rpcRefusalOf` like `setProjectStatus` (`supabaseAdminWriter.ts:1023-1029`).

### Pattern 4: a private table reached only through definer functions
`private.*` with RLS on and all privileges revoked; one private resolver; thin public definers that answer only the resolver's output (`private.deployment_settings` + `access_caller_take`).

### Anti-Patterns to Avoid
- **Putting `features` in `app_settings.settings`:** project editors and `bulk_import` write that column; a trigger guard would be a second authority model.
- **A trigger that copies an opted-in address into `app_settings`:** a stale, anon-readable copy of personal data.
- **Reading `PUBLIC_PROJECT_ID` or `constants` in the relay, the memo or the gate:** Phase 265's guard (RES-02) fails on it; take the project from the stamp or the adapter.
- **Calling `.rpc()` from `lib/server/analytics/`:** the scoped-query guard's check 9; route the read through the data provider.
- **Editing the Edge Functions or `_shared/mailTemplates.ts`:** Finding 4.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Partial validation of stored settings | a custom walker | `parseWithPartialPreserve` + `StoredSettingsSchema` | drops only the refused root (`storedSettings.schema.ts:65-67`) |
| Settings merge | ad-hoc spreads | `mergeInitialAppSettings` / `mergeSettings` | arrays and `servedEntityTypes` replace whole |
| Authority checks | role checks in TS or SQL | `user_can(...)` | one matrix (`301-auth-functions.sql`) |
| Placeholder-address detection | a domain string in new SQL | `private.is_placeholder_email` | three copies are already held equal by `placeholderEmail.test.ts` |
| A memo with TTL and in-flight dedupe | a new cache design | `projectDefaultLocale.ts`'s shape, keyed by project | proven, tested |
| `mailto:` construction | string concatenation | `getEmailUrl` with an added `cc` | length-capped and encoded |
| SQLSTATE → typed outcome | per-method switches | `rpcRefusalOf`, `ADMIN_RPC_CODES` | ACC-06 conventions |
| Audit rows | inserts | `private.audit_append` | address-free by construction (266) |

## Common Pitfalls

### Pitfall 1: the closed project and the relay disagree
**What goes wrong:** a closed project's contestant pages use env modes while the relay applies stored ones, or the reverse.
**How to avoid:** answer the three new members from `get_public_app_settings`, copy them in `storedPublicSettings`, and have the relay read exactly that function. Update pgTAP 38's key lock (`:288-301`) on purpose; `perm-closed-project` is a targeted run.

### Pitfall 2: failing closed drops the first page view
**What goes wrong:** `voter-pageview-only` (which reads the dev server log) goes red because the first batch arrives while the memo's first read is in flight.
**How to avoid:** the relay **awaits** the first read (the browser's batch does not wait on the answer's body; the relay answers after queueing anyway); only a failed read with no last good value drops.

### Pitfall 3: a bad stored mode resets every other setting
**What goes wrong:** a non-strict or required inner member makes `parseWithPartialPreserve` drop the whole `analytics` root, turning `trackEvents` off.
**How to avoid:** every new member `.optional()`. The parse drops a refused `analytics` as a whole root by design, so `trackEvents` falls back with it; a test stores a bad `consentMode` and asserts that the sibling roots survive and that the browser and the relay then use the environment modes and the shipped `enabled` (on). State this in the TSDoc.

### Pitfall 4: an injected display name
**What goes wrong:** a stored `senderName` with CR/LF or quotes breaks or forges the From header once 270 wires it.
**How to avoid:** the same pattern in the zod schema and in the SQL answer (null when it does not match); pgTAP stores `"a\r\nBcc: x@y"` and expects null.

### Pitfall 5: a type test nobody type-checks
**What goes wrong:** the parity test lives in `packages/app-shared/**/*.test.ts` and drift passes (Finding 3).
**How to avoid:** put it in the frontend; prove it by a planted key seen red in `yarn workspace @openvaa/frontend typecheck`.

### Pitfall 6: the base's relay preamble
**What goes wrong:** at the rebase, the base's `readSameOriginJson` and this phase's `settingsFor` await conflict and the order is lost (body read before the off check).
**How to avoid:** a unit test pins "with `enabled: false` the request body is never read" (a `Request` whose body getter throws); record it in the SUMMARY for the rebase.

### Pitfall 7: `requireFeature` placed after work starts
**What goes wrong:** the job record is written or the form read before the refusal.
**How to avoid:** directly after `requireAdminAction`, before `request.formData()`; the test asserts `startJob`/`startJobRecord` is never reached.

### Pitfall 8: the contact resolver as an oracle
**What goes wrong:** `project_admin_contact` tells anon which project ids exist, or answers a revoked admin's address.
**How to avoid:** an unknown project answers null; the opt-in is honoured only through a live `(project, admin)` grant join; a delete trigger on `public.grants` (or the join alone) covers revocation; pgTAP for revoke-then-read.

### Pitfall 9: `config-audit-check.mjs` and the new deployment column
**What goes wrong:** `node .planning/research/multi-tenant/config-audit-check.mjs` reports `MISSING deployment-settings default_features`, because it enumerates the columns of `private.deployment_settings` in `schema/` and `migrations/` (CONFIG-AUDIT § 7).
**How to avoid:** add a class (b) row for `default_features` (and derived rows if the operator wants the new stored keys listed) in `CONFIG-AUDIT.md`'s table in the same plan; run the check.

### Pitfall 10: the scoped-query guard
**What goes wrong:** `yarn lint:check` fails on an undeclared RPC literal, or on an `.rpc()` outside the adapter directory.
**How to avoid:** dispositions in the plan that adds each call; the relay's read goes through a data-provider method.

### Pitfall 11: one failing call takes down every setting
**What goes wrong:** `_getAppSettings` throws on a failed contact call, the root load turns `appSettingsData` into an `Error`, and the whole app runs on shipped defaults.
**How to avoid:** the contact call's failure is logged and leaves `admin` unset; a unit test with a failing contact RPC asserts the rest of the settings survive.

### Pitfall 12: an address in the audit log or the SSR payload
**What goes wrong:** `contact.opt_in` details or `fields` carry the address; or the serialized root data carries a non-opted-in address.
**How to avoid:** `details {opted_in}` only; the leak test of Finding 6; the resolver is the only place an address is read.

### Pitfall 13: known red and whole-table audit counts
`labelWrap.test.ts` fails on the unchanged branch (STATE.md); pgTAP 66 #56 and 67 #78 count whole-table audit rows and go red on a database E2E runs wrote to. Run pgTAP on a fresh reset; compare unit failures by name.

## Code Examples

### The effective projection (shape)
```typescript
// apps/frontend/src/lib/analytics/effectiveProjection.ts — pattern, not final code
export function effectiveProjection(
  deployment: AnalyticsProjection,
  project: Partial<DynamicSettings['analytics']> | undefined
): AnalyticsProjection {
  return {
    active: deployment.active && project?.enabled !== false,
    consentMode: project?.consentMode ?? deployment.consentMode,
    visitIdMode: project?.visitIdMode ?? deployment.visitIdMode
  };
}
```

### The relay's gate (shape)
```typescript
// relay.ts — after `if (config.provider === 'none') return 204;`
const projectSettings = await settingsFor(project);
if (!projectSettings || projectSettings.enabled === false) return 204; // nothing of the request is read
const effective = { ...config, ...effectiveModes(config, projectSettings) };
```

### The features writer (shape, after `set_project_status`)
```sql
CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_account_id uuid;
BEGIN
  IF p_project_id IS NULL THEN RAISE EXCEPTION '...' USING ERRCODE = '22023'; END IF;
  v_account_id := private.project_account_id(p_project_id);
  IF v_account_id IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'account.manage_projects'), false) THEN
      RAISE EXCEPTION '...' USING ERRCODE = 'P0002';
    END IF;
    RAISE EXCEPTION '...' USING ERRCODE = '42501';
  END IF;
  IF NOT COALESCE(public.user_can('account', v_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION '...' USING ERRCODE = '42501';
  END IF;
  UPDATE public.projects SET features = p_features WHERE id = p_project_id; -- the CHECK refuses a malformed list with 23514
END; $$;
```

### A pgTAP refusal (shape)
```sql
SELECT set_test_user('authenticated', test_user_id('admin_a'));
SELECT throws_ok(
  $$ SELECT set_project_features(test_id('project_a'), ARRAY['llm']) $$,
  '42501', NULL, 'FEATURES: a project admin may not write the feature list');
```

## Recommended plan split

| Plan | Wave | Content | E2E |
|------|------|---------|-----|
| 267-01 | 1 | App-shared contract: vocabularies moved, `analytics` widened, `mail.senderName`, (`admin.email` per A3), `FEATURE_KEYWORDS`; schema tests; the frontend parity test with its planted-drift control; docs of the keys | none (unit, typecheck) |
| 267-02 | 2 | SQL, migration `00032` created: `projects.features`, `default_features`, `set_project_features`, `project_features`, audit action and trigger; pgTAP 88; censuses; `db:types`; CONFIG-AUDIT row | none |
| 267-03 | 3 | SQL, migration extended: opt-in table, resolver, `set_admin_contact_opt_in`, `project_admin_contact`, `get_public_app_settings` and `account_access_mail_settings` re-issued; pgTAP 89 (incl. the leak control), 90 (two-project), 38, 83 | none |
| 267-04 | 4 | Analytics: `effectiveProjection`, `trackingService` line, data-provider `getPublicAnalyticsSettings` and closed-branch copy, memo, relay gate; unit tests (on/off, interleave control, body-not-read); optional `$exception` gate | `voter-pageview-only`, `perm-closed-project`, `client-error-reporting`, `analytics-default-standalone`, `analytics-consent-free` |
| 267-05 | 4 | Admin writer methods + integration test; `requireFeature` + both actions + tests with the removed-check control; guard dispositions | `admin-access` |
| 267-06 | 4 | Contact: data provider's contact call, `getEmailUrl` `cc`, Feedback and ContactSupport; unit tests; (E2E leak spec per Q5) | `voter-journey`, `perm-show-feedback-survey`, `contestant-a11y-scan`, `a11y-smoke`, `candidate-mail` |
| 267-07 | 5 | Orchestrator: migration-number re-check against v2.20/v2.21, docs and skills pass, targeted runs green, the full run against `266-full` | full run |

Plans 02 and 03 are sequential (one migration, manifest sha refreshed on each extension). 04, 05 and 06 can run in parallel after 03.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Analytics modes from the environment only | Environment as default, stored per project | this phase | relay reads a project-keyed memo |
| `admin.email` static everywhere | resolved per project, static as fallback | this phase | consumers unchanged when placed on `appSettings.admin` |
| LLM features open to every verified admin | gated by `projects.features` / deployment default | this phase | default `{llm}` keeps today |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | ★ Keys: `analytics.enabled` (default `true`), `analytics.consentMode`, `analytics.visitIdMode` (absent = environment), `mail.senderName` | Findings 1, 2, 4 | Renames are mechanical but touch schema, SQL answer, docs |
| A2 | ★ A project may set any mode, including `free`; there is no deployment ceiling | Finding 2 | A deployment wanting to forbid `free` needs a new deployment setting |
| A3 | ★ The explicit contact is stored at `settings.admin.email` (same path as the static key it overrides) | Finding 6 | Alternative `customization.contactEmail` changes the resolver's one path and the parity test |
| A4 | ★ Only holders of a direct `(project, admin)` grant may opt in (not account or global admins) | Finding 6 | Account admins could not publish themselves for a project |
| A5 | ★ Opt-in order is `opted_in_at`, then user id; the first is `to` when no explicit contact exists | Finding 6 | Deterministic either way |
| A6 | ★ Only confirmed, non-placeholder addresses are published | Finding 6 | An admin with an unconfirmed address would silently not appear |
| A7 | ★ Opt-in and features changes are audited (`contact.opt_in`, `project.features`) | Finding 5 | Without it ACC-05's "settings writes" coverage has a gap for these two |
| A8 | ★ `project_features` is readable by any caller with `project.read_structure`, not by anon | Finding 5 | A downstream public page could not read it (none needs to) |
| A9 | ★ The default list is a `deployment_settings` column with default `{llm}`, no bootstrap input and no env variable | Finding 5 | A deployment wanting `{}` sets it with SQL |
| A10 | ★ The relay fails closed only when no value has ever been read for the project; last good value otherwise | Finding 2 | A DB outage at a cold start drops analytics briefly |
| A11 | ★ No new user-facing string: the feature refusal reuses the actions' existing `{ type: 'error', error }` body, which the pages render as they already do for 403 | Finding 5 | If the operator wants a localized message, seven-locale keys are added |
| A12 | ★ No general settings writer is added to the admin writer; only `setProjectFeatures`, `getEnabledFeatures`, `setAdminContactOptIn` | Findings 5, 6 | Downstream writes stored keys with a plain `app_settings` update under RLS, as today |

## Open Questions

1. **Does Phase 267 wire the display name and reply-to into the Edge Functions?**
   - What we know: the base rewrites every call site (Finding 4); EDGE-03 (Phase 270) owns setting them; ROADMAP criterion 1 says the display name is "read from the project's stored settings".
   - ★ **No.** 267 stores and validates `mail.senderName`, resolves the contact, and answers both from `account_access_mail_settings` with pgTAP; 270 sets the headers after the rebase. This narrows criterion 1's "read" for the display name and criterion 3's "mail reply-to" to "available to every mail function in the read it makes"; the verification names the narrowing.
   - Alternative: wire them now in `mailTransport.ts` (untouched by the base) and the three call sites (rewritten by the base). Change: one more plan touching `apps/supabase/supabase/functions/**`, Deno tests, `candidate-mail` and `invitation-contract` targeted runs, and a known conflict at the rebase.
2. **What does "copied to every opted-in admin" mean for a `mailto:` link?**
   - ★ The opt-in is the admin's consent to be **published** as a project contact; copies are `cc=` on the `mailto:` links, so opted-in addresses are visible to anon by design and nothing else is.
   - Alternative: copies must stay private. Change: a server-side contact form that sends mail (new route, rate limit, Edge Function or SMTP from the frontend server): new scope, **stop**.
3. **Does "analytics off entirely" also stop the client-error `$exception` events sent to PostHog?**
   - ★ **Yes**: with `enabled: false` the client-error handler logs its line but enqueues nothing for the project (one check in `clientErrors/runtime.ts`, using the same memo); `client-error-reporting` stays green because it reads the log, not the provider.
   - Alternative: no; error reporting is operations, not analytics. Change: drop that check and its test.
4. **Where is the explicit contact stored?** (A3)
   - ★ `app_settings.settings.admin.email`, so the merge reads naturally and CFG-03's parity test covers it.
   - Alternative: `app_settings.customization.contactEmail`. Change: the resolver's one JSON path, the customization schema instead of the settings schema.
5. **Is the anon leak test also an E2E HTML scan?**
   - ★ **No E2E**: pgTAP (anon and editor roles, every anon-reachable answer, planted resolver variant seen red) plus a data-provider unit test that the serialized settings carry only the resolver's answer. Delta 0 for the suite.
   - Alternative: one new leaf project fetching `/`, `/contestant/login` and `/contestant/help` as anon and asserting the base dataset admin's address is absent (+1–3 tests; a new project name in `playwright.config.ts`).
6. **Does a disabled `llm` also hide the two feature pages?**
   - ★ **Server refusal only** (the requirement), plus the two `+layout.server.ts` loads answering 404 when `llm` is absent so the page is not offered. The base rewrites those loads (+12 lines each).
   - Alternative: the action gate only. Change: drop the load check.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase | pgTAP, types, E2E | ✓ (running; `00031` applied) | — | `openvaa-stack-up` |
| Supabase CLI | migration, `db lint`, types | ✓ | `/usr/local/bin/supabase` | — |
| Node | build, unit, E2E | ✓ | v24.21.0 | — |
| `psql` against `127.0.0.1:54322` | read-only probes, pgTAP debugging | ✓ | — | `supabase db` |
| Deno | only if Open Question 1 takes the alternative | not probed on PATH | workspace devDependency of `@openvaa/supabase` | ★ not needed |

No missing dependency blocks the phase.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (workspace catalog), pgTAP via `supabase test db`, `svelte-check`, Playwright |
| Config file | per-package `vitest.config.ts`; `apps/supabase/supabase/tests/database/`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/app-shared vitest run storedSettings` · `yarn workspace @openvaa/frontend vitest run relay projectAnalytics effectiveProjection supabaseAdminWriter requireFeature` · `supabase test db` (from `apps/supabase`) |
| Full suite command | `yarn test:unit` (compare failures by name; `labelWrap` is known red), `yarn lint:check` (includes `typecheck`), `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/267-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CFG-02 | stored modes override env in browser and relay; absent = env | unit | `vitest run effectiveProjection relay` | ❌ Wave 0 |
| CFG-02 | `senderName` validated, answered, null fallback, injection → null, two projects | pgTAP | `supabase test db` (`90-per-project-settings`) | ❌ |
| CFG-02 | bank-ID modes and overrides per project (two-project) | pgTAP | `90-per-project-settings` | ❌ |
| CFG-03 | schema/type parity, planted drift red | type-level | `yarn workspace @openvaa/frontend typecheck` | ❌ |
| CFG-03 | `{}` behaves as default | unit + full E2E | `vitest run storedSettings`; full run, delta 0, no fixture change | partial |
| CFG-04 | event sent on, none off (page view included), body not read | unit | `vitest run relay` | ❌ |
| CFG-04 | memo keyed by project, interleave control red | unit | `vitest run projectAnalytics` | ❌ |
| CFG-04 | closed project answers the members | pgTAP + unit | `38-…`, `supabaseDataProvider.test.ts` | ✅ (edit) |
| CFG-05 | project admin and editor refused, account/global admin allowed, P0002/22023, default, reset, audit | pgTAP | `88-project-features` | ❌ |
| CFG-05 | LLM actions refuse without `llm`, control with the gate removed red | unit | `vitest run requireAdminIdentity requireFeature` | ❌ |
| CFG-05 | typed writer methods and refusals | unit + live integration | `vitest run supabaseAdminWriter` | ✅ (extend) |
| STATIC-01 | order, copies, revoke, placeholder, opt-in authority, audit | pgTAP | `89-admin-contact` | ❌ |
| STATIC-01 | no admin address to anon; planted resolver leak red | pgTAP | `89-admin-contact` | ❌ |
| STATIC-01 | provider places resolved contact; failure leaves other settings; `cc` in mailto | unit | `vitest run supabaseDataProvider email` | partial |

### Sampling Rate
- **Per task commit:** the quick commands of the touched area; `yarn check:schema-equivalence` and `supabase test db` for SQL tasks.
- **Per plan:** `yarn lint:check`; targeted E2E runs listed in the plan split, each red-then-green for new tests.
- **Phase gate:** the full E2E run in `single` mode green against `266-full` (1034) with the summed deltas (★ 0), plus `266-full-consent-free`'s equivalent (`analytics-consent-free`, 7 tests) because the consent mode now has a stored override path.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts`
- [ ] `apps/frontend/src/lib/analytics/effectiveProjection.test.ts`, `lib/server/analytics/projectAnalytics.test.ts`
- [ ] `apps/supabase/supabase/tests/database/88-…`, `89-…`, `90-…`
- No framework install needed.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | `user_can` in definer bodies; column outside the grant; authority before existence |
| V5 Input Validation | yes | zod strict members; SQL CHECK on keywords; display-name pattern in schema and SQL |
| V6 Cryptography | no | — |
| V8 Data Protection | yes | addresses only through the opt-in resolver; none in audit rows |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Project admin enables `llm` for itself | Elevation | `projects.features` outside the column grant; `account.manage_projects` in the writer; pgTAP |
| Bypassing the `llm` gate by calling the action directly | Elevation | server gate before any work; removed-check control |
| Admin address disclosed to anon | Information disclosure | private table; resolver joins live grants; leak test with a planted variant |
| Project-id enumeration through new definers | Information disclosure | null for unknown projects; 42501 before existence |
| Header injection through `senderName` | Tampering | pattern in schema and SQL; pgTAP |
| Browser lies about analytics state | Tampering / repudiation | the relay decides from the server-side memo, not the browser |
| Cross-project leak through the memo | Information disclosure | project-keyed memo with interleave test (RES-04) |

## Sources

### Primary (HIGH confidence): read in this session
- `.planning/workstreams/multi-tenant/{REQUIREMENTS,ROADMAP,STATE}.md`; `.planning/research/multi-tenant/{CONFIG-AUDIT,AUDIT}.md`; Phase 260 summaries; Phase 266 research, operator round and summaries.
- `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (+test), `settings/dynamicSettings{,.type}.ts`, `settings/staticSettings.schema.test.ts`, `tsconfig.json`, `package.json`; root `vitest.config.ts`.
- `apps/frontend/src/lib/server/analytics/{config,env,relay,runtime,stamp}.ts`, `lib/analytics/modes.ts`, `lib/contexts/app/tracking/{sendPolicy,trackingService.svelte}.ts`, `lib/contexts/app/appContext.svelte.ts`, `routes/+layout.ts`, `hooks.server.ts`, `lib/server/i18n/projectDefaultLocale.ts`, `lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts`, `adminWriter/supabaseAdminWriter.ts`, `supabaseTypes.parity.test.ts`, `lib/server/admin/requireAdminAction.ts`, `routes/admin/(protected)/argument-condensation/+page.server.ts`, `routes/api/{usage,feedback}/+server.ts`, `lib/utils/email.ts`, `Feedback.svelte`, `ContactSupport.svelte`, `apps/frontend/tsconfig.json`.
- `apps/supabase/supabase/schema/{100,106,109,110,300,302,303,502,510,511}-*.sql`, `functions/_shared/{mailTransport,deploymentProject,placeholderEmail}.ts`, `tests/database/{07,38,00}-*.sql`; `scripts/assert-project-scoped-queries.mjs`, `apps/supabase/scripts/lint-schema.mjs`; `tests/playwright.config.ts`.
- `git diff HEAD...origin/akita-ship-wip` (`42560169a`) for every file in the ownership table; `git show origin/akita-ship-wip:` of `_shared/{mailer,mailSettings,mailTemplates}.ts`, the two LLM actions and `requireAdminAction.ts`; `git show`/`git grep` on `origin/feat/voter-production-readiness` (`d2b3cc8ee`) and `origin/feat/admin-content-editing` (`ac5b1f83e`).
- Local stack probe: `supabase_migrations` at `00031`; `private.deployment_settings` columns.

### Secondary (MEDIUM confidence)
- The base's hunks were read by `--numstat` and targeted diffs, not line by line for every file; conflict sizes are estimates.

### Not observed
- The hosted deployments' `SMTP_FROM` values; the downstream repository; runtime behaviour of the proposed code (nothing was executed).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — nothing new.
- Architecture: MEDIUM — the tree's patterns are read at file:line; the design choices are recommendations awaiting the operator round.
- Pitfalls: HIGH for the measured ones (Findings 2–5, Pitfalls 1, 5, 9, 10, 13); MEDIUM for rebase-conflict sizes.

**Research date:** 2026-12-14
**Valid until:** the next rebase onto `akita-ship-wip`, or 2027-01-13, whichever comes first.
