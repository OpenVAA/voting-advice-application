# Configuration audit (CFG-01)

Date: 2026-12-13. Branch `feat/multi-tenant-foundations`. Workstream multi-tenant, Phase 260, plan 01.

Every claim about the code cites `path:line` in this tree. Anything not read from a file in this tree is marked **unobserved**. No value of any variable is written here, names only.

## 1. Conclusions

1. The table has 89 rows: 21 per project (a), 67 deployment-wide (b), 1 per project and secret (c). 79 names come from the tree and 10 are hand-added `derived` rows.
2. The P1 items are the ones a requirement already names. Phase 267 owns the two analytics modes, `admin.email` with the per-project admin contact, the bank-ID switch and the mail display name (with 270). Phase 268 owns the locale subset. Phase 269 with v2.20 owns colours, font and the `logo` key. Phase 270 owns the mail reply-to. v2.20 owns the branding group.
3. There are two P2 items for the operator to decide (plan 260-02): a switch that turns analytics off entirely for one project, and a switch that says whether a project's admins may use the LLM features. Both are small.
4. One (c) item exists: `LLM_OPENAI_API_KEY`. No per-project secret store exists this milestone, so every project keeps using the deployment's key.
5. Bank-ID enablement is already expressible through `contestantApp.servedEntityTypes`: the setting is stored, the screens follow it and the server refuses a registration it does not allow. Phase 267 adds no key for it.
6. Of AUDIT § 12.3's nine known members of (a), five are confirmed (the two analytics modes, the bank-ID switch, the admin contact, the locale subset, the v2.20 ANLT test conditions), two are confirmed in part (the mail display name and reply-to; the v2.20 branding) and two are rejected: `ANALYTICS_FLUSH_INTERVAL_MS` is (b), and the survey link and the remaining `instance/` texts are already per project. The v2.20 code behind two of them is unobserved.
7. No tenant-facing text was found that a project cannot already change through its stored `translationOverrides`. What a project cannot change today is not text but build-time assets and theme: favicon, colours, font.
8. Completeness is proved by one command, `node .planning/research/multi-tenant/config-audit-check.mjs`. It exits 0 on this tree and was seen failing on a planted name on each of the seven surfaces (§ 7).

## Operator decision (2026-12-13)

Phase 267 moves both extra candidates, beyond the items CFG-02 names:

- **Analytics fully off for one project:** yes, implement (CFG-04).
- **LLM features per project:** yes, implement, "but perhaps as a generic enabled features list with keywords" (CFG-05; first keyword `llm`).

The per-project LLM key and per-project limits stay out of this milestone.

## 2. The classified table

The three classes are CFG-01's. **a**: per project, and the value may reach an anonymous client, so it can live in the project's stored settings. **b**: deployment-wide by nature. **c**: per project but secret, so it may never go to `app_settings`, which anonymous clients read.

How to read the other columns:

- **Surfaces** says where the name was found: `frontend-env` (`apps/frontend/src/env.ts`), `edge-env` (Edge Function reads), `task-env` (`task-environment.json`), `static` (`StaticSettings` keys), `deployment-settings` (columns of `private.deployment_settings`), `instance` (build-time `instance/` inputs), `other-env` (`.env.example` and build files). `derived` marks a hand-added row for a setting that is not a name on any surface. The check does not enumerate `derived` rows; it requires every other row to match the tree.
- **Read at** is one `path:line` of the main consumer, or `unread` when no code in this tree reads the value.
- **Size**, for (a) and (c) only. S: one stored key and one or two readers. M: several readers, or a value resolved on the server per request. L: needs a schema change, a new store, or a build-time input turned into a run-time one.
- **Priority**, for (a) and (c) only. P1: named by a requirement of this milestone. P2: not named by a requirement, proposed for Phase 267, the operator decides. P3: later than this milestone.
- **Owner** is the phase or milestone whose requirement already owns the move, `open` for a P2 item, `future` for a P3 item with no owner.

A name whose parts differ is classed by what the variable itself holds. `SMTP_FROM` holds the shared sender address, so it is (b); the per-project display name has its own `derived` row.

<!-- config-table:start -->
| Name | Surfaces | Class | Reason | Read at | Size | Priority | Owner |
|---|---|---|---|---|---|---|---|
| `admin.email` | static | a | Each project has its own contact (STATIC-01); the static value stays as the default and the super-admin contact; it must be resolved on the server so an admin's address is not published by accident | `apps/frontend/src/lib/dynamic-components/feedback/Feedback.svelte:153` | M | P1 | 267 |
| `analytics off for the project` | derived | a | A project can stop its usage events (`analytics.trackEvents`) but not the identifier-free page-view count, which follows the deployment's provider alone; a controller may want nothing sent | `apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts:49` | S | P2 | open |
| `ANALYTICS_CONSENT_MODE` | frontend-env, other-env, task-env | a | Whether events wait for consent is each data controller's call (CFG-02); the mode is not secret, the browser already receives it; the environment value becomes the deployment default | `apps/frontend/src/lib/server/analytics/relay.ts:158` | M | P1 | 267 |
| `ANALYTICS_VISIT_ID_MODE` | frontend-env, other-env, task-env | a | Whether a visit is identified across events is each data controller's call (CFG-02); the browser already receives it; the environment value becomes the deployment default | `apps/frontend/src/lib/server/analytics/relay.ts:157` | M | P1 | 267 |
| `bank-ID identification enabled` | derived | a | Each project enables or disables bank-ID (ruling 4, CFG-02); already stored and enforced as `contestantApp.servedEntityTypes.<type>.registrationModes` | `apps/supabase/supabase/schema/301-auth-functions.sql:1161` | S | P1 | 267 |
| `colors.dark` | static | a | As `colors.light`, for the dark theme | `apps/frontend/vite.instanceTheme.ts:67` | L | P1 | 269 + v2.20 |
| `colors.light` | static | a | A tenant's brand colours; the static theme becomes the default only (STATIC-04) and the project's stored theme (v2.20 BRAND-01) overrides it per request; compiled into CSS at build time today | `apps/frontend/vite.instanceTheme.ts:67` | L | P1 | 269 + v2.20 |
| `font.name` | static | a | A tenant's brand font; the static font becomes the default only (STATIC-05) and the project's stored font (v2.20 BRAND-02) overrides it per request; compiled into CSS at build time today | `apps/frontend/vite.instanceTheme.ts:211` | L | P1 | 269 + v2.20 |
| `font.style` | static | a | As `font.name`: the fallback family of the brand font | `apps/frontend/vite.instanceTheme.ts:205` | L | P1 | 269 + v2.20 |
| `font.url` | static | a | As `font.name`: the stylesheet the root layout links | `apps/frontend/src/routes/+layout.svelte:239` | L | P1 | 269 + v2.20 |
| `LLM features enabled for the project` | derived | a | A non-secret switch saying whether a project's admins may use the features that spend the deployment's model key; none exists today | `apps/frontend/src/lib/server/admin/features/generateQuestionInfo.ts:134` | S | P2 | open |
| `logo.url` | static | a | A logo is per-project branding; the per-project tier already exists (`customization.publisherLogo`), so the static key is removed with the bundled logo as fallback (STATIC-06) | `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte:48` | S | P1 | 269 + v2.20 |
| `logo.urlDark` | static | a | As `logo.url`, for dark backgrounds | `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte:50` | S | P1 | 269 + v2.20 |
| `mail reply-to` | derived | a | Replies should reach the project, not the deployment (EDGE-03); it is the project's resolved admin contact, so it needs no key of its own; no mail sets a reply-to today | unread | M | P1 | 270 |
| `mail sender display name` | derived | a | One sender address, but the name shown beside it is the project's (ruling 3, CFG-02, EDGE-03); today every mail carries `SMTP_FROM` as it is | `apps/supabase/supabase/functions/account-access/index.ts:504` | S | P1 | 267 + 270 |
| `per-project admin contact` | derived | a | The explicit project setting that comes first in STATIC-01's order, ahead of an opted-in admin's address and the static `admin.email` | `apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.svelte:86` | M | P1 | 267 |
| `per-project limits (mail, access attempts, feedback)` | derived | a | A tenant might want its own limits, but per-project limits, quotas and throttles stay deferred by ruling; recorded only, not a candidate for Phase 267 | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:754` | L | P3 | future |
| `per-project locale subset` | derived | a | Each project offers its own locales and default, drawn from the static list (TEN-05) | `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:118` | L | P1 | 268 |
| `supportedLocales` | static | a | The static list becomes "the locales any project may use" (STATIC-06) and each project stores its own subset and default (TEN-05); compiled into the URL strategy at build time today | `apps/frontend/src/lib/i18n/init.ts:25` | L | P1 | 268 + 269 |
| `v2.20 ANLT test conditions` | derived | a | Analytics test conditions belong to a project's own study; owned by v2.20, outside this milestone; no code for them is on this branch | unread | M | P3 | v2.20 |
| `v2.20 branding (BRAND, FRONT, PAGES, OG)` | derived | a | Theme, font, favicon, front page, pages and social images are a tenant's own; v2.20 owns them and this milestone only requires that they resolve per request (STATIC-04/05); the favicon is one fixed static file today | `apps/frontend/src/app.html:5` | L | P1 | v2.20 |
| `access_caller_max` | deployment-settings | b | A deployment-wide limit; per-project limits stay deferred (ruling on limits, OBS-01) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:754` | - | - | - |
| `ADDRESS_HEADER` | other-env, task-env | b | adapter-node setting of the one server process and its one proxy chain; read by adapter-node, not by code in this tree | unread | - | - | - |
| `ANALYTICS_FLUSH_INTERVAL_MS` | frontend-env, other-env, task-env | b | One queue and one timer per server process, shared by every project; an operating value, not a tenant choice | `apps/frontend/src/lib/server/analytics/queue.ts:97` | - | - | - |
| `ANALYTICS_POSTHOG_HOST` | frontend-env, other-env, task-env | b | One analytics destination for the deployment (ruling 5); events are stamped with the project instead | `apps/frontend/src/lib/server/analytics/config.ts:82` | - | - | - |
| `ANALYTICS_POSTHOG_KEY` | frontend-env, other-env, task-env | b | One analytics destination for the deployment (ruling 5); a secret of the deployment | `apps/frontend/src/lib/server/analytics/config.ts:79` | - | - | - |
| `ANALYTICS_PROVIDER` | frontend-env, other-env, task-env | b | One analytics destination for the deployment (ruling 5); a project switches its own events with the stored `analytics.trackEvents` | `apps/frontend/src/lib/server/analytics/providers/index.ts:20` | - | - | - |
| `appVersion.requireUserDataVersion` | static | b | Follows the build's data format (STATIC-02) | `apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts:210` | - | - | - |
| `appVersion.source` | static | b | The source link of the one build (STATIC-02) | `apps/frontend/src/routes/(voters)/about/+page.svelte:68` | - | - | - |
| `appVersion.version` | static | b | The version of the one build (STATIC-02) | `apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts:226` | - | - | - |
| `behind_cloudflare` | deployment-settings | b | A fact about the one API gateway | `apps/supabase/supabase/schema/107-feedback.sql:113` | - | - | - |
| `BUILD_SHA` | other-env | b | Names the commit a build was made from; a property of the image | `apps/frontend/kit.config.js:42` | - | - | - |
| `dataAdapter.pageSize` | static | b | Must equal the one database's `max_rows`; leaves the settings for one frontend constant (STATIC-03) | `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts:262` | - | - | - |
| `dataAdapter.supportsAdminApp` | static | b | The key leaves the settings with the adapter choice (ruling 1, SRV-1) | `apps/frontend/src/routes/admin/+layout.svelte:54` | - | - | - |
| `dataAdapter.supportsContestantApp` | static | b | The key leaves the settings with the adapter choice (ruling 1, SRV-1) | `apps/frontend/src/routes/contestant/+layout.svelte:95` | - | - | - |
| `dataAdapter.type` | static | b | The key leaves the settings; only Supabase is supported in `host` mode (ruling 1, SRV-1) | `apps/frontend/src/lib/server/api/dataProvider.ts:6` | - | - | - |
| `default_features` | deployment-settings | b | The deployment's default feature list; a project overrides it in `projects.features` | `apps/supabase/supabase/schema/512-project-settings-rpcs.sql:101` | - | - | - |
| `default_served_entity_types` | deployment-settings | b | What a new project's settings start with; the value is per project once seeded, in its own `contestantApp.servedEntityTypes` | `apps/supabase/supabase/schema/510-tenancy-rpcs.sql:91` | - | - | - |
| `DEPLOYMENT_DIAGNOSTICS` | frontend-env, other-env, task-env | b | Operator switch for checking the proxy setup; reports the server's own forwarding headers | `apps/frontend/src/routes/api/diagnostics/+server.ts:41` | - | - | - |
| `E2E_PROJECT_ID` | other-env | b | Test harness only: the project the E2E suite seeds | `packages/dev-seed/src/supabaseAdminClient.ts:70` | - | - | - |
| `FRONTEND_PORT` | other-env | b | Port of the local dev server | `apps/frontend/vite.config.ts:37` | - | - | - |
| `FUNCTIONS_PUBLISHABLE_KEY_NAME` | edge-env | b | Names which of the one Supabase project's keys the functions use | `apps/supabase/supabase/functions/_shared/apiKeys.ts:26` | - | - | - |
| `FUNCTIONS_SECRET_KEY_NAME` | edge-env | b | Names which of the one Supabase project's keys the functions use | `apps/supabase/supabase/functions/_shared/apiKeys.ts:40` | - | - | - |
| `HEADERS_TIMEOUT` | other-env, task-env | b | adapter-node setting of the one server process and its one proxy chain; read by adapter-node, not by code in this tree | unread | - | - | - |
| `IDENTITY_CALLBACK_SERVER_SECRET` | edge-env, frontend-env, other-env, task-env | b | The secret the frontend server and the `identity-callback` function share; one server, one function | `apps/frontend/src/routes/api/oidc/callback/+server.ts:210` | - | - | - |
| `IDENTITY_MATCH_MASK` | edge-env | b | How the shared provider's identity value is masked when shown to admins; it follows the provider's identifier format, not the project | `apps/supabase/supabase/functions/contestant-admin/deps.ts:44` | - | - | - |
| `IDENTITY_PROVIDER_CLIENT_ID` | edge-env, other-env | b | One shared identity provider serves every project (ruling 4); the function's copy of the client id, checked as the token audience | `apps/supabase/supabase/functions/identity-callback/index.ts:311` | - | - | - |
| `IDENTITY_PROVIDER_CLIENT_SECRET` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); the one client's secret | `apps/frontend/src/lib/api/utils/auth/providers/signicat.ts:99` | - | - | - |
| `IDENTITY_PROVIDER_DECRYPTION_JWKS` | edge-env, frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); the one client's decryption keys | `apps/frontend/src/lib/api/utils/auth/decryptAndVerifyIdToken.ts:34` | - | - | - |
| `IDENTITY_PROVIDER_ISSUER` | edge-env, frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); its issuer | `apps/frontend/src/lib/api/utils/auth/decryptAndVerifyIdToken.ts:87` | - | - | - |
| `IDENTITY_PROVIDER_JWKS_URI` | edge-env, frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); its signing key set | `apps/frontend/src/lib/api/utils/auth/decryptAndVerifyIdToken.ts:52` | - | - | - |
| `IDENTITY_PROVIDER_TOKEN_ENDPOINT` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); its token endpoint | `apps/frontend/src/lib/api/utils/auth/providers/signicat.ts:90` | - | - | - |
| `IDENTITY_PROVIDER_TYPE` | edge-env, other-env | b | One shared identity provider serves every project (ruling 4); the function's copy of which provider it is | `apps/supabase/supabase/functions/identity-callback/index.ts:98` | - | - | - |
| `IDURA_DOMAIN` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); the broker's domain | `apps/frontend/src/lib/api/utils/auth/providers/idura.ts:93` | - | - | - |
| `IDURA_SIGNING_JWKS` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); the one client's signing keys | `apps/frontend/src/lib/api/utils/auth/providers/idura.ts:53` | - | - | - |
| `IDURA_SIGNING_KEY_KID` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); which of those keys signs | `apps/frontend/src/lib/api/utils/auth/providers/idura.ts:54` | - | - | - |
| `instance/messages` | instance | b | The deployment's own build-time text layer; a tenant's texts go through the stored `translationOverrides`, which win over it | `apps/frontend/src/lib/i18n/utils/instanceMessages.ts:22` | - | - | - |
| `instance/project.inlang` | instance | b | Not an input: the generated `.instance/project.inlang` the build writes; the enumerator picks the path up from the source | `apps/frontend/src/lib/i18n/utils/instanceMessages.ts:19` | - | - | - |
| `instance/static` | instance | b | The deployment's own build-time asset layer; a tenant's assets go through storage and `customization` | `apps/frontend/instanceAssets.js:46` | - | - | - |
| `instance/staticSettings.json` | instance | b | The deployment's build-time overlay file; the keys it may set are classified on their own rows | `packages/app-shared/tsup.config.ts:76` | - | - | - |
| `KEEP_ALIVE_TIMEOUT` | other-env, task-env | b | adapter-node setting of the one server process and its one proxy chain; read by adapter-node, not by code in this tree | unread | - | - | - |
| `LOCAL_DATA_DIR` | frontend-env, other-env | b | Directory of the local data adapter, which is unsupported in `host` mode (ruling 1, SRV-1) | `apps/frontend/src/lib/server/api/adapters/local/localPaths.ts:18` | - | - | - |
| `ORIGIN` | frontend-env, other-env, task-env | b | The fixed public origin of a `single`-mode deployment; `host` mode replaces it with the request's own origin (RES-03, Phase 265), not with a stored setting | `apps/frontend/src/lib/server/startup/requiredEnv.ts:14` | - | - | - |
| `PUBLIC_DEBUG` | frontend-env, other-env | b | Debug switch of the one process's logger | `apps/frontend/src/hooks.server.ts:36` | - | - | - |
| `PUBLIC_IDENTITY_PROVIDER_AUTHORIZATION_ENDPOINT` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); its authorization endpoint | `apps/frontend/src/lib/api/utils/auth/providers/signicat.ts:69` | - | - | - |
| `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); the one client id | `apps/frontend/src/lib/api/utils/auth/providers/idura.ts:69` | - | - | - |
| `PUBLIC_IDENTITY_PROVIDER_TYPE` | frontend-env, other-env, task-env | b | One shared identity provider serves every project (ruling 4); which provider it is | `apps/frontend/src/lib/api/utils/auth/providers/index.ts:35` | - | - | - |
| `PUBLIC_LOG_LEVEL` | frontend-env, other-env, task-env | b | Log level of the one process's logger | `apps/frontend/src/hooks.server.ts:34` | - | - | - |
| `PUBLIC_PROJECT_ID` | edge-env, frontend-env, other-env, task-env | b | The project pin of a `single`-mode deployment; `host` mode replaces it with per-request resolution (Phase 265), not with a stored setting | `apps/frontend/src/hooks.server.ts:56` | - | - | - |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | frontend-env, other-env, task-env | b | One Supabase project backs every tenant | `apps/frontend/src/lib/supabase/publishableKey.ts:17` | - | - | - |
| `PUBLIC_SUPABASE_URL` | frontend-env, other-env, task-env | b | One Supabase project backs every tenant | `apps/frontend/src/lib/supabase/universal.ts:60` | - | - | - |
| `reserved_subdomains` | deployment-settings | b | The labels of the deployment's own hosts inside the tenant zone, which no project may take | `apps/supabase/supabase/schema/306-project-domains.sql:84` | - | - | - |
| `SHUTDOWN_TIMEOUT` | other-env, task-env | b | adapter-node setting of the one server process and its one proxy chain; read by adapter-node, not by code in this tree | unread | - | - | - |
| `singleton` | deployment-settings | b | Not a setting: the key that keeps the table to one row; nothing reads it | unread | - | - | - |
| `SITE_URL` | edge-env, other-env | b | The site origin of a `single`-mode deployment, used in mailed links; `host` mode replaces it with the project's primary origin (EDGE-02, Phase 270), not with a stored setting | `apps/supabase/supabase/functions/account-access/index.ts:496` | - | - | - |
| `SMTP_FROM` | edge-env, other-env | b | The one verified sender address (ruling 3); the per-project display name is its own row | `apps/supabase/supabase/functions/_shared/mailTransport.ts:62` | - | - | - |
| `SMTP_HOST` | edge-env, other-env | b | One shared mail transport (ruling 3) | `apps/supabase/supabase/functions/_shared/mailTransport.ts:39` | - | - | - |
| `SMTP_PASS` | edge-env | b | One shared mail transport (ruling 3); its credential | `apps/supabase/supabase/functions/_shared/mailTransport.ts:47` | - | - | - |
| `SMTP_PORT` | edge-env, other-env | b | One shared mail transport (ruling 3) | `apps/supabase/supabase/functions/_shared/mailTransport.ts:40` | - | - | - |
| `SMTP_USER` | edge-env | b | One shared mail transport (ruling 3); its credential | `apps/supabase/supabase/functions/_shared/mailTransport.ts:47` | - | - | - |
| `SUPABASE_ANON_KEY` | edge-env | b | Platform-set key of the one Supabase project (legacy name) | `apps/supabase/supabase/functions/_shared/apiKeys.ts:25` | - | - | - |
| `SUPABASE_PUBLISHABLE_KEYS` | edge-env | b | Platform-set keys of the one Supabase project | `apps/supabase/supabase/functions/_shared/apiKeys.ts:24` | - | - | - |
| `SUPABASE_SECRET_KEY` | other-env | b | Service-role key for the seeding tools; one Supabase project, and no application code reads it | `packages/dev-seed/src/cli/load-accounts.ts:146` | - | - | - |
| `SUPABASE_SECRET_KEYS` | edge-env | b | Platform-set keys of the one Supabase project | `apps/supabase/supabase/functions/_shared/apiKeys.ts:38` | - | - | - |
| `SUPABASE_SERVICE_ROLE_KEY` | edge-env | b | Platform-set key of the one Supabase project (legacy name) | `apps/supabase/supabase/functions/_shared/apiKeys.ts:39` | - | - | - |
| `SUPABASE_URL` | edge-env, other-env | b | One Supabase project backs every tenant; set by the platform for the functions | `apps/supabase/supabase/functions/account-access/index.ts:489` | - | - | - |
| `tenant_zone` | deployment-settings | b | One tenant zone per deployment: every project's subdomain is one label under it | `apps/supabase/supabase/schema/306-project-domains.sql:84` | - | - | - |
| `VITEST` | other-env | b | Set by the unit-test runner; not a deployment input | `apps/frontend/vitest.config.ts:10` | - | - | - |
| `XFF_DEPTH` | other-env, task-env | b | adapter-node setting of the one server process and its one proxy chain; read by adapter-node, not by code in this tree | unread | - | - | - |
| `LLM_OPENAI_API_KEY` | frontend-env, other-env | c | A secret that pays for model use; the two admin features that read it are open to a verified project admin, so a tenant can spend the deployment's key and could reasonably want its own | `apps/frontend/src/lib/server/admin/features/condenseArguments.ts:148` | L | P3 | future |
<!-- config-table:end -->

## 3. Per-project items: sizes and priorities

Every (a) and (c) row again, ranked. Sizes, priorities and owners here agree with the table.

### P1: named by a requirement of this milestone

1. `ANALYTICS_CONSENT_MODE`, M, Phase 267 (CFG-02). Store the mode per project; the server resolves it per request and hands it to the relay and to the browser; the environment value is the default.
2. `ANALYTICS_VISIT_ID_MODE`, M, Phase 267 (CFG-02). The same move as the consent mode, made together with it.
3. `bank-ID identification enabled`, S, Phase 267 (CFG-02). Nothing to store: the key exists and is enforced (§ 4). The work is to record that and cover it in the two-project test.
4. `mail sender display name`, S, Phases 267 and 270 (CFG-02, EDGE-03). One stored name per project; the three functions that send mail put it beside the shared address.
5. `admin.email`, M, Phase 267 (STATIC-01). The static value becomes the last fallback; feedback and contact support read a value resolved on the server.
6. `per-project admin contact`, M, Phase 267 (STATIC-01). The explicit setting that comes first in that order, with the opt-in for an admin's own address.
7. `mail reply-to`, M, Phase 270 (EDGE-03). No new key: it is the resolved admin contact, set on every mail the functions send.
8. `per-project locale subset`, L, Phase 268 (TEN-05). A stored subset and default per project, honoured by every locale surface.
9. `supportedLocales`, L, Phases 268 and 269 (STATIC-06). The static list is redefined as the locales any project may use; the unprefixed base locale stops being a build-time value.
10. `colors.light`, `colors.dark`, L, Phase 269 with v2.20 (STATIC-04, BRAND-01). The compiled theme becomes the default only; the project's theme is derived per request.
11. `font.name`, `font.url`, `font.style`, L, Phase 269 with v2.20 (STATIC-05, BRAND-02). The same move for the font.
12. `logo.url`, `logo.urlDark`, S, Phase 269 with v2.20 (STATIC-06). The static key is removed. The per-project logo already exists as `customization.publisherLogo`, and the bundled logo is the fallback.
13. `v2.20 branding (BRAND, FRONT, PAGES, OG)`, L, v2.20. Owned by v2.20; this milestone only requires that it resolves per request. It includes the favicon, which is one fixed file today.

### P2: proposed for Phase 267, the operator decides (plan 260-02)

Ranked by how likely a tenant is to ask for it.

1. `analytics off for the project`, S. A project can already stop its usage events with `analytics.trackEvents`. It cannot stop the identifier-free page-view count, which is sent whenever the deployment has a provider, whatever `trackEvents` says (`apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts:49`). A tenant that is its own data controller may want nothing sent at all. The move is one stored boolean read by the relay.
2. `LLM features enabled for the project`, S. Argument condensation and question-info generation spend the deployment's model key, and any verified project admin can start them. The move is one stored boolean, set by the operator, checked before a job starts. It is the non-secret half of the (c) item below and makes sense only if the operator wants to control which tenants may spend the key.

Nothing else was found that a tenant could reasonably want to differ and that no requirement already names.

### P3: later than this milestone

1. `LLM_OPENAI_API_KEY`, class (c), L, future. A tenant paying for its own model use needs its own key, which is a secret. **No per-project secret store exists this milestone** (REQUIREMENTS, Future Requirements). Meanwhile the deployment's one key serves every project, and a deployment that does not want that leaves the variable unset, which makes both features fail with a named error.
2. `v2.20 ANLT test conditions`, M, v2.20. Per project by nature, owned by v2.20, not part of this milestone.
3. `per-project limits (mail, access attempts, feedback)`, L, future. Deferred by ruling: per-project limits, quotas and throttles are not built, and per-project figures come from the logs (OBS-01, Phase 270). Recorded so it is not lost; not a candidate for Phase 267.

### Considered and left as (b)

- `appVersion.requireUserDataVersion`: raising it resets the saved answers of every tenant's voters at once. STATIC-02 keeps it static, so it is (b) here.
- `IDENTITY_MATCH_MASK`: it masks the shared provider's identity value for admins, so it follows the provider.
- `PUBLIC_DEBUG`, `PUBLIC_LOG_LEVEL`, `DEPLOYMENT_DIAGNOSTICS`: they configure the one server process.

## 4. Known members of (a), confirmed or rejected

The nine entries of AUDIT § 12.3, in its order.

### 1. Analytics consent mode and visit-id mode

**Confirmed** as class (a), both.

`ANALYTICS_CONSENT_MODE` and `ANALYTICS_VISIT_ID_MODE` are read once per process from the private environment (`apps/frontend/src/lib/server/analytics/config.ts:74`, `:75`; `apps/frontend/src/lib/server/analytics/env.ts:10`). The relay acts on them (`apps/frontend/src/lib/server/analytics/relay.ts:157`, `:158`). Neither is secret: `toProjection` hands both to the browser (`apps/frontend/src/lib/server/analytics/config.ts:107`). The settings type says in so many words that they are deployment configuration today (`packages/app-shared/src/settings/dynamicSettings.type.ts:347`). Rows: `ANALYTICS_CONSENT_MODE`, `ANALYTICS_VISIT_ID_MODE`.

### 2. `ANALYTICS_FLUSH_INTERVAL_MS`

**Rejected** as (a). It is class (b).

It sets the interval of the one queue timer of the server process (`apps/frontend/src/lib/server/analytics/config.ts:154`, `apps/frontend/src/lib/server/analytics/queue.ts:97`). The queue is shared by every project, the value never reaches the browser, and its own description says a long interval is for observing the shutdown flush only (`infra/modules/frontend-service/task-environment.json:91`). Row: `ANALYTICS_FLUSH_INTERVAL_MS`.

### 3. Bank-ID identification enabled for the project

**Confirmed** as class (a), and already built. See "Bank-ID enablement" below. Row: `bank-ID identification enabled`.

### 4. The survey link and other `instance/` texts not yet in `customization`

**Rejected** as a move: nothing remains to move.

- The survey link is already a per-project stored setting, `survey.linkTemplate` (`packages/app-shared/src/settings/dynamicSettings.type.ts:17`, accepted by the stored schema at `packages/app-shared/src/data/schemas/storedSettings.schema.ts:79`, read at `apps/frontend/src/lib/contexts/app/survey.svelte.ts:26`). It is not an `instance/` text.
- Every message goes through one function, `t()`, which looks in the project's stored `translationOverrides` first and in the compiled catalogue second (`apps/frontend/src/lib/i18n/wrapper.ts:23`). The compiled messages module is imported by that file alone. The overrides are loaded per request from the project's customization (`apps/frontend/src/routes/+layout.ts:34`). `instance/messages` only changes the compiled catalogue, so a stored override wins over it (`instance/README.md:80`).
- The mails of `account-access` take their app name and any rewording from the stored overrides of the project too (`instance/README.md:85`, `apps/supabase/supabase/schema/502-email-helpers.sql:235`).

So the rule is: **every text that is a message key can already be changed per project; `instance/messages` is the deployment's default layer.** The rows `instance/messages`, `instance/static` and `instance/staticSettings.json` are (b) for that reason.

What was searched for texts that bypass the override path, and what was found:

- `apps/frontend/src/app.html`: no text. It links one fixed favicon (`apps/frontend/src/app.html:5`), which is an asset, covered by the v2.20 branding row.
- `apps/frontend/src/error.html`: the fallback page shown when the app itself fails. It prints a status and the error's message in English and carries no brand text (`apps/frontend/src/error.html:41`). It is shown before any project is known, so it is not a tenant's text. No row.
- A web manifest: none exists under `apps/frontend/static`.
- `instance/static` files: assets only. The default hero images are already overridden per project by the stored posters (`apps/frontend/src/routes/(voters)/+page.svelte:38`, `apps/frontend/src/routes/contestant/login/+page.svelte:139`). The Admin App's hero is fixed (`apps/frontend/src/routes/admin/login/+page.svelte:120`), and the Admin App is served from one central host.
- Static-settings strings: `font.name` and the display names inside `supportedLocales` are not message keys. They are covered by their own rows.
- Bulk mail (`send-email`): the admin writes the text.

One caution, not a text: no page under `apps/frontend/src/routes/admin` writes `translationOverrides` on this branch. A project's overrides are stored per project, but a tenant has no screen to edit them here.

### 5. The mail sender display name and reply-to

**Confirmed in part.** Both are class (a), but neither exists yet as a setting, and the reply-to needs no key of its own.

Every mail is sent with `from` set to `SMTP_FROM` as it is (`apps/supabase/supabase/functions/_shared/mailTransport.ts:62`, `apps/supabase/supabase/functions/account-access/index.ts:504`, `apps/supabase/supabase/functions/send-email/index.ts:217`, `apps/supabase/supabase/functions/contestant-admin/deps.ts:121`). No function sets a reply-to: a search for `replyTo` and `reply` under `apps/supabase/supabase/functions` finds nothing outside tests. The display name is one new stored key. The reply-to is the project's resolved admin contact (EDGE-03), so it rides on STATIC-01. Rows: `mail sender display name`, `mail reply-to`, `SMTP_FROM`.

### 6. The per-project admin contact

**Confirmed** as class (a).

The contact is the static `admin.email` everywhere today: feedback (`apps/frontend/src/lib/dynamic-components/feedback/Feedback.svelte:153`) and contact support (`apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.svelte:86`). Both read it in the browser from the merged settings. An explicit project contact is public by intent, so it is (a). An admin user's own address is not public until that admin opts in, which is why the value has to be resolved on the server (STATIC-01). Rows: `admin.email`, `per-project admin contact`.

### 7. The per-project locale subset

**Confirmed** as class (a).

The locale list is one static array compiled into the build (`apps/frontend/src/lib/i18n/init.ts:25`), and it is also what the writer accepts as a locale (`apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:118`). A project stores only its default locale today, and the server logs an error when that differs from the build's base locale (`apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts:91`). Rows: `supportedLocales`, `per-project locale subset`.

### 8. The v2.20 branding items (BRAND, FRONT, PAGES, OG)

**Confirmed in part.** Class (a) is confirmed from what this branch holds; the v2.20 code itself is **unobserved**.

On this branch the theme and the font are compiled at build time (`apps/frontend/vite.instanceTheme.ts:67`, `:211`), the font stylesheet and the `theme-color` are read from the static settings (`apps/frontend/src/routes/+layout.svelte:239`, `:244`), and the favicon is one fixed file (`apps/frontend/src/app.html:5`). The per-project logo and posters already exist in `customization` (`packages/app-shared/src/data/schemas/storedCustomization.schema.ts:33`, `:35`). No theme inputs, front-page, pages or social-image settings are in this tree. Rows: `colors.light`, `colors.dark`, `font.name`, `font.url`, `font.style`, `logo.url`, `logo.urlDark`, `v2.20 branding (BRAND, FRONT, PAGES, OG)`.

### 9. The v2.20 ANLT test conditions

**Confirmed** as class (a), by its nature only. The code is **unobserved**: this branch holds no test-condition or tracking-id setting. The only per-project analytics setting here is `analytics.trackEvents` (`packages/app-shared/src/settings/dynamicSettings.type.ts:349`). Row: `v2.20 ANLT test conditions`.

### Bank-ID enablement

**Yes**: bank-ID enablement for a project is already expressible through `contestantApp.servedEntityTypes`, and it is enforced, not only displayed.

**What a project can store.** Each served entity type carries a `registrationModes` list that may hold `identity_provider` (`packages/app-shared/src/settings/dynamicSettings.type.ts:340`, `packages/app-shared/src/settings/contestantAppSettings.ts:21`). The stored-settings schema accepts it (`packages/app-shared/src/data/schemas/storedSettings.schema.ts:43`), and the database checks the same shape (`apps/supabase/supabase/schema/106-app-settings.sql:50`). The shipped default allows no mode (`packages/app-shared/src/settings/dynamicSettings.ts:93`), so a project has bank-ID only when it stores it.

**What the frontend does with it.** The setting drives the screens; the environment variables only say which provider is used. The registration screen lists the provider's mode only when a served type allows it (`apps/frontend/src/lib/contestant/utils/registrationOffer.ts:39`, `apps/frontend/src/routes/contestant/register/+page.svelte:114`). The login screen shows "Sign in with Bank ID" only when a served type names the mode (`apps/frontend/src/lib/contestant/utils/registrationOffer.ts:98`, `apps/frontend/src/routes/contestant/login/+page.svelte:179`). The server endpoint that starts the provider's flow reads the settings again and answers 403 `mode_not_allowed` before anyone is sent to the provider (`apps/frontend/src/routes/api/oidc/authorize/+server.ts:53`, `:54`).

**What the server does with it.** The server refuses. `identity-callback` asks the database which entity types the project allows for the provider before it touches any account, and answers `mode_not_allowed` for a type outside the answer (`apps/supabase/supabase/functions/identity-callback/index.ts:176`, `:186`). The rule is in SQL: `private.registration_mode_allowed_in` reads the project's stored `registrationModes` (`apps/supabase/supabase/schema/301-auth-functions.sql:1089`, `:1102`) and `identity_provider_entity_types` applies it per project (`apps/supabase/supabase/schema/301-auth-functions.sql:1155`, `:1161`). The function takes the project from the request, not from its environment (`apps/supabase/supabase/functions/identity-callback/index.ts:115`).

**What Phase 267 still has to add.** No key. Size S: state in the settings documentation that this key is the per-project switch, and cover it in the two-project test. Two things to know when doing so:

- A sign-in is not gated by the setting on the server. It creates nothing and signs in only an account the identity already has (`apps/frontend/src/routes/api/oidc/authorize/+server.ts:40`, `apps/supabase/supabase/functions/identity-callback/index.ts:164`). That is by design, but it means "disabled for the project" stops registration, not sign-in.
- Nothing ties the setting to whether the deployment has a provider configured. The provider type falls back to a default when its variable is unset (`apps/frontend/src/lib/utils/constants.ts:7`), so a project that enables the mode on a deployment without a provider offers a flow that fails. This is a deployment matter, class (b), and no row.

## 5. Adjacent inputs, not row-classified

Each group is deployment infrastructure. None is enumerated by the check and none has rows.

- **Terraform variables** under `infra/envs/` and `infra/modules/` (`variables.tf` in three roots per environment and ten modules): the AWS account, zone, mail and Supabase project of one deployment. Not row-classified.
- **The `BOOTSTRAP_*` inputs** of `infra/scripts/bootstrap-deployment.sql` and `infra/scripts/bootstrap-project.sql`, the two steps `infra/scripts/bootstrap.sql` runs (twelve names, for example the account and project names, the default locale, the candidate registration modes, the tenant zone and the reserved subdomains): inputs that write `private.deployment_settings` and create the first project. Not row-classified. Two of them seed values that are per project afterwards (the default locale and the registration modes).
- **`env(...)` references in `apps/supabase/supabase/config.toml`** (ten): the local stack's wiring of the same variables the Edge Functions read. Not row-classified.
- **`infra/modules/supabase/hosted-settings.json`**: the hosted API and auth settings of the one Supabase project, written by Terraform alone. Not row-classified.

Two notes on the surfaces themselves:

- The roadmap names `infra/envs/*/aws/task-environment.json`. No file matches that path. The one file is `infra/modules/frontend-service/task-environment.json`, with 29 entries, and that is what the check reads.
- `apps/supabase/supabase/functions/.env.example` is the functions' own environment template. It declares 14 names. All 14 are read by a function and so are on the `edge-env` surface already. The check does not read this file.

## 6. Unobserved

- The current downstream repository (`OpenVAA/deploy-nuortenvaalikone`): its `instance/` files and its `infra/envs/`. Not read (AUDIT § 13, "Not checked").
- Every value held only in the hosted parameter store, in a `terraform.tfvars` file or in the root `.env`. The audit read names and tracked defaults only. In particular, whether a deployment's `SMTP_FROM` already carries a display name is unobserved.
- The identity provider's own settings: its registered redirect addresses and its terms.
- The v2.20 code (BRAND, FRONT, PAGES, OG, ANLT). It is not on this branch.
- The review-branch changes this milestone depends on (XC-4, SRV-1, XC-56). They arrive by rebase and are not in this tree, so `dataAdapter.*` and `logo.*` are classified as they stand here.
- adapter-node's reading of `ADDRESS_HEADER`, `XFF_DEPTH` and the three timeouts. It happens in a dependency, not in this tree, so those five rows say `unread`.
- Whether the hosted Edge Functions environment holds names the functions do not read. The check enumerates reads, not what is set.
- Run-time behaviour. Nothing was started: no Docker, no Supabase, no dev server, no E2E run. Every statement here is from reading source.

## 7. How the completeness check works

```
node .planning/research/multi-tenant/config-audit-check.mjs            # the check
node .planning/research/multi-tenant/config-audit-check.mjs --list     # one surface<TAB>name line per item
node .planning/research/multi-tenant/config-audit-check.mjs --root <dir>   # read the surfaces from another checkout
```

The script has no dependencies and no hard-coded name list. It reads each surface from the tree at run time and compares the result with the table between the `config-table:start` and `config-table:end` markers of this file. `--root` changes only where the surfaces are read from; the table is always this file's. The output names the root used.

| Surface | Source | Names on this tree |
|---|---|---|
| `frontend-env` | keys of the `defineEnvVars({...})` object in `apps/frontend/src/env.ts` | 27 |
| `edge-env` | the literal argument of every `Deno.env.get('NAME')` in non-test `.ts` files under `apps/supabase/supabase/functions/`, comments stripped | 21 |
| `task-env` | `variables[].name` of every `task-environment.json` under `infra/` | 29 |
| `static` | keys of `StaticSettingsSchema`, two levels deep; a key that names another schema is a leaf; the members of the `dataAdapter` union contribute the union of their keys | 16 |
| `deployment-settings` | columns of `CREATE TABLE private.deployment_settings` and of any `ALTER TABLE ... ADD COLUMN`, in `schema/` and `migrations/` || 7 |
| `instance` | every `instance/<segment>` in the build files and non-test source of `apps/frontend` (top level and `src/lib`) and `packages/app-shared`, the root `turbo.json`, and the layout block of `instance/README.md` | 4 |
| `other-env` | names assigned in `.env.example`, commented-out ones included, and `process.env.NAME` reads in non-test files directly under `apps/frontend/` | 44 |

Findings (exit 1), one line each on stderr: `MISSING` (an enumerated name has no row listing that surface), `STALE` (a row lists a surface its name is not on), `BAD-CLASS`, `NO-REASON`, `BAD-READ-AT` (the cell is neither `unread` nor an existing file with at least that many lines), `NO-SIZE`, `NO-PRIORITY`, `NO-OWNER` (for (a) and (c) rows), `DUPLICATE`, `NO-TABLE`, and `DYNAMIC-READ` (a `Deno.env` use that is not `get('<literal>')`, so a computed name cannot hide).

Exit codes: 0, the table matches the tree. 1, at least one finding. 2, the enumeration cannot be trusted: a source file is missing, a surface has no names, or the script's two comment strippers disagree about a file's reads.

Two limits of the check. It proves every enumerated name has a row; it does not prove a class is right, which is a reading judgment. And a "Read at" cell is checked to exist, not to be the best consumer.

### Negative controls

No plant was made in the main working tree. A throwaway git worktree of `HEAD` was added under the session scratchpad, every plant was made there, and the check was run with `--root` pointing at it. Each plant was removed with `git checkout -- <file>` in the worktree before the next. The worktree was removed at the end.

| # | Plant | File (in the worktree) | Exit seen | Finding line seen | Exit after removal |
|---|---|---|---|---|---|
| 1 | key `PLANTED_AUDIT_VAR: { schema: raw }` | `apps/frontend/src/env.ts` | 1 | `MISSING frontend-env PLANTED_AUDIT_VAR` | 0 |
| 2 | line `Deno.env.get('PLANTED_AUDIT_VAR');` | `apps/supabase/supabase/functions/_shared/mailTransport.ts` | 1 | `MISSING edge-env PLANTED_AUDIT_VAR` | 0 |
| 3 | entry named `PLANTED_AUDIT_VAR` | `infra/modules/frontend-service/task-environment.json` | 1 | `MISSING task-env PLANTED_AUDIT_VAR` | 0 |
| 4 | key `plantedAuditKey` in `StaticSettingsSchema` | `packages/app-shared/src/settings/staticSettings.schema.ts` | 1 | `MISSING static plantedAuditKey` | 0 |
| 5 | column `planted_audit_column boolean` | `apps/supabase/supabase/schema/109-deployment-settings.sql` | 1 | `MISSING deployment-settings planted_audit_column` | 0 |
| 6 | string `instance/planted-input` | `apps/frontend/instanceAssets.js` | 1 | `MISSING instance instance/planted-input` | 0 |
| 7 | line `PLANTED_AUDIT_VAR=` | `.env.example` | 1 | `MISSING other-env PLANTED_AUDIT_VAR` | 0 |
| 8 | stale row `NO_SUCH_AUDIT_VAR` on `frontend-env` | this file's table (main tree, this file only) | 1 | `STALE frontend-env NO_SUCH_AUDIT_VAR` | 0 |

Before the first plant, `--list --root <worktree>` printed the same lines as `--list`, and the check with `--root <worktree>` exited 0.

Three further controls were run in the same worktree, beyond the eight the plan asks for:

| # | Control | Exit seen | Line seen | Exit after removal |
|---|---|---|---|---|
| 9 | a `Deno.env.get('COMMENT_ONLY_VAR')` inside a line comment and inside a block comment | 0 | none: a comment produces no name | 0 |
| 10 | a computed read, `Deno.env.get(n)` | 1 | `DYNAMIC-READ edge-env apps/supabase/supabase/functions/_shared/mailTransport.ts: ...` | 0 |
| 11 | `apps/frontend/src/env.ts` deleted | 2 | `ENUMERATION-ERROR source file missing: apps/frontend/src/env.ts` | 0 |

After the last control the worktree was clean, it was removed (`git worktree remove --force`, `git worktree prune`), and `git status --porcelain -- apps packages tests infra instance .env.example` in the main tree printed nothing.
