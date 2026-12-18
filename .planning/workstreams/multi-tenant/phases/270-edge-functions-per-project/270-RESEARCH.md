# Phase 270: Edge Functions per Project — Research

**Researched:** 2026-12-17 on `b8943282d`
**Confidence:** HIGH for the tree (every finding read from it); MEDIUM for two runtime behaviours named as assumptions (A1, A2), each checked by a test in the plan that depends on it
**Mode:** inline (no subagent tool in the planning session); the researcher, pattern-mapper, planner and checker roles were performed in one session and recorded separately, as in Phase 269.

## Summary

The three mailing functions each pin one project: `account-access` (`servesProject`, `index.ts:167`), `send-email` (`index.ts:114`) and `contestant-admin` (`index.ts:60`) compare the request's `project_id` with `PUBLIC_PROJECT_ID` through `_shared/deploymentProject.ts#isDeploymentProject`. Every link is built from `SITE_URL` (`_shared/signInLink.ts#confirmPageUrl`, `buildSignInLink`, `mintAccountLink`), passed as `deps.siteUrl` into `account-access/linkIssue.ts`, `account-access/addressConfirmation.ts` and `contestant-admin/operations.ts`. Every mail goes out `from: SMTP_FROM` (`_shared/mailer.ts#sendMail`; `send-email` has its own transport, `index.ts:204–222`). `account_access_mail_settings` already answers `senderName` and `adminContact` (267-04), and `parseMailSettings` drops both. The functions log through `_shared/failureDetail.ts#makeLog` as `<prefix> <message> <json detail>` text; `send-email` uses bare `console.error`, one line naming a recipient's address. The frontend server logs through `@openvaa/app-shared`'s `log` with no sink (the default prints an inspected object) and nine `console.error` calls in server code.

**Primary recommendation:** ten plans, linear (shared `_shared/` files, one shared stack): pure served-project and origin core (01); mail identity and structured log core (02); the SQL reader, migration `00044`, pgTAP `96` (03); `account-access` wired (04); `send-email`, `contestant-admin`, `identity-callback`'s call line (05); frontend server logs (06); deployment wiring, Terraform module, templates, Edge file (07); the standalone `edge-host-mode` E2E project (08); docs (09); orchestrator close (10).

## Findings

### F1. The project pins (EDGE-01)
- `isDeploymentProject(projectId, configured)` (`_shared/deploymentProject.ts`) is the one rule; its test `deploymentProject.test.ts`. Readers: `account-access/index.ts:58,167–172` (throws → 500 `internal` with log "PUBLIC_PROJECT_ID is not configured"; false → 400 bad-request, before the caller slot), `send-email/index.ts:4,114–120` (after `callerMayOnProject`, 400 `{ error: 'Invalid project_id' }`), `contestant-admin/index.ts:24,60–61` (after `callerMayOnProject`, `refuse('bad-request')`).
- `send-email` uses `configuredProjectId` again as `p_project_id` of `resolve_email_variables` (`index.ts:135`); in host mode it must be the request's verified project.
- Docs that state the one-project rule: `apps/docs/.../backend/edge-functions/+page.md:30,42,54`, `functions/.env.example:105–113`, `config.toml:434–437` (`[edge_runtime.secrets] PUBLIC_PROJECT_ID`), each function's header comment.

### F2. The host lookup (EDGE-01, EDGE-02)
- `public.project_domains` (`schema/306-project-domains.sql`): `host` PK, `is_primary` (one per project by a partial unique index), `verified_at` (NULL = resolves to nothing), CHECK `project_domains_host_shape_check` (lower-case DNS host, ≤ 253). `service_role` holds `SELECT` on it (line ~278); `projects.status` `archived` resolves at no host (`project_for_host`).
- No function answers project → primary host today. `project_for_host(host)` is the reverse, anon-executable.
- Options: a new service-role SQL function (one place for "verified, primary, not archived", pgTAP-pinned) or a PostgREST read of the table from the function (no migration, the rule restated in TypeScript). Operator round Q2 ★ the function.
- pgTAP: highest file `95-project-locales.test.sql`; next `96`. Migrations: highest `00043_mail_names_in_project_locales.sql`; next `00044`. Rebase hand-over (268-13): v2.21 adds `00038`, `00039` and pgTAP `84`, so at the rebase `00038`–`00044` → `00040`–`00046`, `84`–`96` → `85`–`97`.

### F3. Links and the redirect check (EDGE-02)
- `confirmPageUrl({ siteUrl, locale })` → `<origin>/<locale>/auth/confirm`, after `siteOrigin` refuses a non-origin; `buildSignInLink` adds `token_hash`, `type`, `next` (from `APP_NEXT`); `mintAccountLink` mints and builds (`_shared/signInLink.ts`). Call sites: `account-access/linkIssue.ts:141,152`, `addressConfirmation.ts:119,153`, `contestant-admin/operations.ts:228,258` (also `copy-link`'s returned link through the same `mintAccountLink`).
- The redirect question (`_shared/deploymentChecks.ts#createRedirectCheck`) is keyed by the confirm page URL, so a per-project origin needs no change there; `isRedirectAdmitted` already refuses a requested URL that is more than its origin and path (the `<host>?<text>.<zone>` trap, REQUIREMENTS decision row 3).
- Local redirect entries (`config.toml:202`): `http://*.localhost:5173/auth/confirm` and `/*/auth/confirm`. The E2E wrapper's default `FRONTEND_PORT` is **5273** (`e2e-run.sh:74`) and its `SITE_URL` `http://127.0.0.1:$FRONTEND_PORT` passes only because the auth service admits any URL on `site_url`'s hostname (`127.0.0.1`). A tenant origin `http://<label>.localhost:5273` would be refused, so the host-mode E2E run uses `FRONTEND_PORT=5173` (D-19). Hosted: 264 adds `https://*.<tenant_zone>` + the two paths (`infra/modules/supabase/settings.tf:26`).

### F4. Mail identity (EDGE-03)
- `account_access_mail_settings` (`schema/502-email-helpers.sql:242–318`) answers `senderName` (validated in SQL: 1–64 chars, no `Cc` control, none of `<>"\`, not white space alone; the app-shared rule `isMailSenderName` applies the same) and `adminContact` (`{"email": <explicit>}` or null; null = "the static `admin.email`"). Service role only.
- `parseMailSettings` (`_shared/mailTemplates.ts:170`) returns `{ defaultLocale, locales, appNames, sentences }`; `EMPTY_MAIL_SETTINGS` beside it. `fetchMailSettings` (`_shared/mailSettings.ts`) is the one read. `send-email` does not read it today.
- Sends: `_shared/mailer.ts#sendMail` (account-access, contestant-admin; `from: requireSmtpTransport().from`), `send-email/index.ts:215` (`from: senderAddress`). `configuredSender(env)` answers `SMTP_FROM` as written; it may already be `Name <addr>` (Terraform sends `smtp.admin_email`; the local template `noreply@openvaa.org`), hence the 267 hand-over "parse the bare address out of `SMTP_FROM`".
- The static `admin.email` lives in `@openvaa/app-shared` and the instance overlay, compiled into the frontend; an Edge Function cannot import it (scoped `deno.json`, no import map; spike 037–040). The fallback reply-to therefore needs a value the function can read: Q4.
- No E2E spec reads From's display name or Reply-To today (`emailBucket.fixture.ts` exposes `From.Address` only).

### F5. Function logs (OBS-01)
- `makeLog(prefix)` → `console.error(\`${prefix} ${message}${suffix}\`)` with `suffix` the JSON of `LogDetail` (`name`, `code`, `variable`, each a safe token). `say(deps, message, detail)` wraps a throwing logger. Readers of the text: none in `tests/` (the edge log `idp-functions.log` is written by the wrapper and read by nobody); `infra/envs/staging/supabase/README.md` quotes one historical line (evidence, not a contract); `backend/edge-functions/+page.md:92–96` quotes lines (docs, updated in 09).
- `send-email/index.ts:231` logs `Failed to send email to ${rendered.email}` (an address in the log) and `:269` the raw error object.
- `identity-callback/index.ts` writes six `console.error` lines with documented privacy constraints (`verificationLogPrivacy.test.ts`); it has no per-call line.

### F6. Frontend server logs (OBS-01)
- `hooks.server.ts:36–56` configures the logger level only; no sink, so a record prints as `console.error(record)` / `console.info(record)` (an inspected object, multi-line for a large record), not a parseable line.
- Raw writes in server code: `routes/api/oidc/authorize/+server.ts:80`, the five `routes/api/admin/[[project=uuid]]/jobs/**/+server.ts` files (one each), `lib/api/utils/auth/fetchJwksLeakSafe.ts:64,78,97` (server-only: the OIDC token path). Sanctioned stream writers: `lib/server/clientErrors/runtime.ts:43` (client-error JSON lines, read by `client-error-reporting` through `E2E_DEVSERVER_LOG`, parsed from the first `{`), `lib/server/analytics/runtime.ts:27` and `lib/server/analytics/providers/log.ts` (the `log` provider's event lines, already stamped `openvaa.project` by ANL-01).
- `getRequestEvent` (`$app/server`, Kit 3.4.0 in the tree) answers the current event inside hooks, server loads, actions and endpoints, after an `await` on Node (`AsyncLocalStorage`), and throws outside a request. `event.locals.projectId` is set by `projectResolutionHandle` (265).
- The client-error record (`clientErrors/handler.ts#reportRecord`) is logger-shaped (`attributes`); `handleClientErrorRequest(request, origin, projectId)` already receives the project.

### F7. Deployment wiring
- `infra/modules/supabase/function-secrets.tf` is the only writer of the function secrets; `local.function_secret_names` must list the resource's names in order (`infra/scripts/hosted-settings-reference.test.ts:183–202`), and the hosted-settings docs page must name each as a backticked token. The module already has `tenant_zone` (`variables.tf:32`). `infra/modules/frontend-service/main.tf:27` sets `PROJECT_RESOLUTION = "host"` when `tenant_zone` is set.
- Guards in `yarn lint:check` that a new function variable meets: `scripts/assert-edge-function-env.mjs` (every `requireEnv` name in `functions/.env.example`; `MAIL_REPLY_TO` and `PROJECT_RESOLUTION` are optional reads, not `requireEnv`), `scripts/assert-edge-env-defaults.mjs` (no `||`/`??` default after an environment read; tested modules stay vitest-reachable), `scripts/assert-env-pair-registry.mjs` (a name read by `Deno.env.get` and by the frontend as a member of `#lib/server/privateEnv.ts`'s `env` is a same-name pair that must sit in the root `.env.example` pair block; `resolution.ts` reads `PROJECT_RESOLUTION` off a spread copy, so whether it is derived must be checked by running the guard).
- E2E Edge file: `e2e-run.sh:851–895` writes `edge.env` (`PUBLIC_PROJECT_ID`, `SITE_URL`, SMTP from the template, …) and serves every function with it (`supabase functions serve … --env-file`), logging to `$RUN_DIR/idp-functions.log`. The witness fixture (`apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql`) is installed with `psql` as the owner after every start (`e2e-run.sh:1373–1385`): the precedent for a test-only definer helper.
- Standalone project precedent: `ANALYTICS_STANDALONE_PROJECTS` and the guard at `playwright.config.ts:1097–1150`, collected only under `PLAYWRIGHT_ANALYTICS_STANDALONE` and refused without `--project`.

### F8. Callers on the frontend
- `supabaseDataWriter.ts:304` (`account-access`), `supabaseAdminWriter.ts:684` (`send-email`), `:1617` (`contestant-admin`) all send `project_id: this.projectId`, the request's project since 265. No frontend change is needed for EDGE-01.
- On the central host in `host` mode the Admin App has no request project for an anonymous recovery request (265 hand-over: undesigned). Q8.

### F9. E2E coverage of mail today
- Projects that send or read mail (single mode): `candidate-mail` (3), `invitation-contract` (16), `invitation-landing` (11), `contestant-password-recovery` (6), `contestant-email-registration` (17), `contestant-code-registration` (6), `admin-contestants` (47), `admin-account-flows` (25), `admin-nomination-review` (47), `contestant-identity-provider` (48, `confirm-address`), `perm-locale-subset` (6; pulls the whole suite). Counts from `restack/E2E-EXPECTED.json` = `269-full`.
- `client-error-reporting` (5) parses the client-error lines.

## Assumptions (checked by the plans)
- **A1** nodemailer 10 encodes a non-ASCII display name in an address object `{ name, address }` as an RFC 2047 encoded-word, and Mailpit's API answers the decoded `From.Name` and a `ReplyTo` list. Checked by 02's unit test (the composed object) and 08's spec (Mailpit's answer).
- **A2** `getRequestEvent()` answers inside a logger sink called after an `await` in a server load or endpoint on the Node adapter and in Vite dev. Checked by 06's unit test (with a stubbed event) and its targeted run (`client-error-reporting` and the admin jobs endpoints write through the sink).

## Pitfalls
- **P1** A host-mode origin must never come from the request: no `Host`, `Origin`, `x-forwarded-host` or body field reaches `projectOrigin`. 01 tests that the function signature takes only the stored host and `SITE_URL`.
- **P2** The refusal must stay indistinguishable from today's: same status and body, and in `send-email`/`contestant-admin` after the authority check. 04/05 pin each with the existing contract tests.
- **P3** `SMTP_FROM` written as `Name <addr>`: the display name replaces the configured name, the address is kept; an unparsable `SMTP_FROM` with a display name configured sends `SMTP_FROM` unchanged rather than failing the mail (02).
- **P4** A project id in a log line is written only when it is a uuid the function serves: a refused request's `project_id` is client text and is not logged (D-13).
- **P5** Changing the frontend sink's output to JSON lines changes every server log line's shape; `client-error-reporting` parses only the client-error lines (written directly, not through the sink), so it is unaffected, which 06's targeted run checks.
- **P6** The E2E stack must stay single for every run but the standalone one: the wrapper writes `PROJECT_RESOLUTION=host` only under `PLAYWRIGHT_EDGE_HOST_MODE`, and the Playwright config refuses that variable without `--project` (08).
- **P7** `deno check .` runs over every function file; a renamed `siteUrl` member missed in one caller fails it, so each wiring plan runs `yarn workspace @openvaa/supabase typecheck`.

## Validation Architecture
See `270-VALIDATION.md`.
