# Phase 204: Client Error Reporting - Research

**Researched:** 2026-11-30
**Domain:** SvelteKit 2.70 client hooks (`handleError`, `init`), browser global error events, a first-party same-origin logging endpoint on adapter-node behind CloudFront/ECS (CloudWatch `awslogs`), privacy-safe error records, in-process rate limiting
**Confidence:** HIGH for the codebase findings (read in the tree at `94df882d2`). HIGH for the SvelteKit hook types (read in `node_modules/@sveltejs/kit/types/index.d.ts`, kit 2.70.3). MEDIUM for browser error-event details (training knowledge; Chrome is the only E2E browser). No stack, Docker, build, typecheck or vitest was run: the shared stack and a full E2E run were in use, and the coordinator forbade CPU-heavy commands.

<user_constraints>
## User Constraints

No CONTEXT.md exists: as in wave A, the operator plans without discuss-phase and without a UI-SPEC. The binding constraints are the ROADMAP's Phase 204 success criteria and its standing rules.

### Locked (ROADMAP § Phase 204)
1. An error thrown in the browser in the Contestant App and in the Voter App, and an unhandled promise rejection, each appear in the server log with the build id and the route id.
2. The logged record holds no answer, address, name, token or query string, shown by a test that throws an error carrying such data and inspects the record.
3. A burst of client errors is rate-limited at the endpoint, and the consent position (needed or not for this record) is written down.
- **Depends on:** Phase 198 (both were expected to edit `hooks.server.ts`; 198 is complete).
- **Operator:** none. Seeing the records in the hosted log is part of the Phase 210 runbook rehearsal.

### Standing rules (ROADMAP, inherited)
- Cardinal E2E rule: targeted per-project runs inside the phase (new tests red first, then green), one complete full-suite run at the phase's end judged against the last full run on record with the summed test-count deltas.
- Every new user-facing string in all seven locales (this phase adds none).
- A guard, test or check counts only once it has been seen failing.
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.
- Cross-phase conventions (STATE.md Decisions): the E2E lock `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`; the tree-state rule; test-count deltas including siblings already in HEAD; the anchored planning-id diff grep.

### Claude's Discretion
Everything else: endpoint vs. analytics relay, record shape, where the record is written, the privacy rules, the rate-limit algorithm and numbers, the E2E observation method, plan split. Each choice is recorded below (§ Decisions) and repeated in the plan that implements it.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPS-03 | Client-side runtime errors in the Contestant and Voter Apps reach the server's log with the build id and route, with no personal data (todo `2026-11-28-client-runtime-error-reporting.md`, GitHub #533) | § Current state, § Architecture, § Privacy rules, § Rate limit, § Consent position, § Validation Architecture |
</phase_requirements>

## Summary

**Today nothing reports a browser error.** `apps/frontend/src/hooks.client.ts` only configures the shared logger; it exports no `handleError` and no `init`, and nothing listens for `error` or `unhandledrejection`. Only server errors (status ≥ 500) reach the log, through `hooks.server.ts` `handleError` → `log.error('Server error', …)`. A client-side unexpected error currently renders SvelteKit's default `{ message: 'Internal Error' }`, which the error page shows untranslated, because `routes/+error.svelte` translates only a bare status string (the shape the server hook returns).

**What exists to build on.**
- **Build id:** `kit.version.name` is `process.env.BUILD_SHA || undefined` (`apps/frontend/svelte.config.js`), exposed as `version` of `$app/environment` on both the server and the client. In dev and in an unset build it is kit's time-based name.
- **Route allowlist:** `isPageviewRoute(routeId)` in `lib/analytics/pageviewRoutes.ts` is true exactly for the page route ids of the three apps; a unit test walks the route tree and fails until every page route is listed. `appOfRoute(routeId)` (`lib/analytics/appOfRoute.ts`) names the app. Both are universal modules.
- **Same-origin JSON guard:** `isSameOriginRequest` / `isJsonRequest` in `lib/server/http/sameOriginJson.ts`, "the one cross-site guard of the server's JSON endpoints that browsers call with `fetch`".
- **Capped body reader:** `readBody` in `lib/server/analytics/relay.ts` (private) reads a body up to a cap without trusting `Content-Length`.
- **JSON-line writer precedent:** `lib/server/analytics/providers/log.ts` writes one JSON line per event to an injected `write`, bypassing the logger "because the logger drops `info` records at the production default level, and its default sink prints an inspected object rather than one JSON line". Its record is the shared `LogRecord` type of `@openvaa/app-shared`.
- **Browser transport precedent:** `lib/contexts/app/tracking/relayTransport.ts`: `fetch(path, { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' } })`, every failure swallowed.
- **"Reads nothing personal" guard:** `lib/server/analytics/noAddressOrAgent.test.ts` scans named source roots for client-address accessors, user-agent / forwarded headers and hashing, with a seen-failing control.
- **Endpoint read-set test:** `routes/api/usage/server.test.ts` builds an event whose every member other than `request` and `url` throws, so the endpoint provably reads nothing else.

**Infrastructure the record lands on (from the merged deployment workstream).** `infra/modules/frontend-service/service.tf` runs the container with the `awslogs` driver into `aws_cloudwatch_log_group.app` (retention `log_retention_days`, default 90). Every stdout/stderr line is one CloudWatch event; a JSON line is parsed by Logs Insights. `infra/modules/frontend-service/waf.tf` has an optional (`relay_rate_limit`, default `null`) CloudFront WAF rate rule scoped to `^/([^/]+/)?api/usage(/|$)` only. CloudFront's behaviour for `/api/*` forwards everything uncached (`edge.tf`). **No CSP exists anywhere in the tree at `94df882d2`**: no `kit.csp`, no `Content-Security-Policy` header in `hooks.server.ts`, no CloudFront response-headers policy (`git grep -il content-security-policy` over `apps/frontend infra` finds nothing; the voter-embed todo says the same). The endpoint is same-origin, so it needs no CSP change now, and a future `connect-src 'self'` covers it. *The coordinator's brief mentions a CSP on the merged tree; none is present at this base, which the final report names.*

**Primary recommendation.** A dedicated same-origin endpoint `POST /api/client-error`, independent of analytics configuration and consent, that judges the request like the relay does (same origin, JSON, capped body, closed vocabulary), rebuilds a minimal record from the fields it admits, passes a process-wide token bucket, and writes one JSON `LogRecord` line (`msg: 'Client error'`, level 50) to stderr. In the browser, a `reporter` module installed from the client `init` hook listens for `error` and `unhandledrejection`, and the client `handleError` reports unexpected navigation/render errors; each report is already reduced in the browser to the same closed vocabulary, deduplicated and capped per page. E2E proof reads the run's `devserver.log`, which the wrapper names to Playwright in a new environment variable.

## Architecture

### Responsibility map

| Capability | Tier | Module (new unless noted) |
|------------|------|---------------------------|
| Closed vocabulary, limits, redaction, record building | Universal (browser and server share it) | `apps/frontend/src/lib/clientErrors/` (`clientErrorReport.ts` types + constants, `scrub.ts`) |
| Catching errors in the browser | Browser | `lib/clientErrors/reporter.ts`; wired in `hooks.client.ts` (`init`, `handleError`) |
| Sending | Browser | `lib/clientErrors/reporter.ts` → `fetch` keepalive, `credentials: 'omit'` |
| Judging the request | Server | `lib/server/clientErrors/handler.ts` (modelled on `relay.ts`) |
| Body cap | Server | `lib/server/http/readCappedBody.ts` (extracted from `relay.ts`) |
| Rate limit | Server | `lib/server/clientErrors/rateLimit.ts` (token bucket) |
| Writing the log line | Server | `lib/server/clientErrors/runtime.ts` (process singleton: limiter + `process.stderr.write`) |
| Route | Server | `routes/api/client-error/+server.ts` (reads `request` and `url` only) |
| Reading the record in hosted logs | Operator | CloudWatch Logs Insights; documented in the docs operations page; rehearsed in Phase 210 |

### Data flow

```
browser: error | unhandledrejection | handleError(status >= 500)
  → filter (opaque cross-origin "Script error.", foreign script file, AbortError)
  → buildWireReport(): { kind, routeId, build, status?, error: { type, message?, frames[] } }  (already scrubbed; `build` is the client's)
  → dedupe by fingerprint, cap 10 per page
  → fetch POST /api/client-error (keepalive, credentials omit, JSON, ≤ 2 KiB)
server: +server.ts → handleClientErrorRequest(request, url.origin)
  → 403 not same-origin | 415 not JSON | 413 over 4 KiB | 400 not the vocabulary
  → rate limit: 429 when the bucket is empty (count dropped)
  → buildRecord(): re-validate and re-scrub every field, add server build and receive time
  → write one JSON line to stderr; if reports were dropped since the last line, write the drop-count line first
  → 204 (empty body)
```

### Why not the analytics relay (todo's alternative)
The relay returns 204 and reads nothing when `ANALYTICS_PROVIDER` is `none` (the default) and drops any request carrying `Sec-GPC`; its batch envelope requires a pageview route and a locale; its events go to a provider (PostHog or the log provider), not the operator's error log. Error reporting must work on every deployment and is not a usage event. A dedicated endpoint keeps the two contracts apart and shares only the HTTP guards and the body reader.

### SvelteKit specifics (kit 2.70.3)
- `HandleClientError = ({ error, event, status, message }) => MaybePromise<void | App.Error>` runs for unexpected errors thrown during loading or the following render on the client (including hydration). It must never throw. Returning nothing yields kit's default error object; returning `{ message: String(status) }` matches the server hook, so `+error.svelte` shows the translated status message. Report only `status >= 500` (a 404 is the visitor's request, as on the server).
- `ClientInit = () => MaybePromise<void>` runs once when the app starts in the browser: the place to attach the window listeners (not module top level, so a test can import the hooks module without side effects).
- Errors thrown in event handlers, effects after mount, timers and promise callbacks never reach `handleError`; they surface as `window` `error` / `unhandledrejection`. That is what makes the global listeners necessary, and it is how the E2E probe throws (`page.evaluate(() => setTimeout(() => { throw … }))`).
- `page.route.id` of `$app/state` is readable from a plain `.ts` module in the browser; it is `null` before the router has started and on a 404. The vitest alias `src/lib/testing/__mocks__/app-state.ts` gives tests a mutable `page`.

## Privacy rules (SC2)

The record is built from a closed vocabulary, twice: in the browser (so the data never leaves the device) and again on the server (the client is never trusted). Nothing is copied through.

| Field | Source | Rule |
|-------|--------|------|
| `kind` | reporter | one of `error`, `rejection`, `navigation` |
| `routeId` | `page.route.id` / `event.route.id` | kept only when `isPageviewRoute(routeId)`; otherwise `null`. A route id carries placeholders, never values, so no parameter, path value, query or fragment can travel |
| `app` | server | `appOfRoute(routeId)` or `null` |
| `status` | `handleError` | integer 500–599, `navigation` only |
| `build` | server | the server's own `version` |
| `clientBuild` | `version` in the browser | kept when it matches `^[A-Za-z0-9._-]{1,64}$`, else `null` (a stale tab after a deployment shows as a mismatch) |
| `err.type` | `error.name` / `typeof reason` | kept when it matches `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$`, else `Error`; a non-Error rejection reason gives `NonError` |
| `err.message` | `error.message` | **kept only for the engine error classes** `TypeError`, `ReferenceError`, `RangeError`, `SyntaxError`, `URIError`, `EvalError`, whose messages the JavaScript engine composes from code; then redacted (below) and cut to 300 characters. Any other class (`Error`, `DOMException`, an application class) has its message dropped, because application code composes those and may interpolate user data |
| `err.stack` | `error.stack` | at most 5 frames, each `functionName path:line:column`, kept only when the frame's script URL is same-origin; the URL is reduced to its path (query and fragment removed); a frame string must match a strict pattern on the server or it is dropped; frames joined by `\n` |

Redaction of a kept message, in order: URLs (`scheme://…`) → `[url]`; quoted spans (`'…'`, `"…"`, `` `…` ``, `“…”`) → `[value]` (V8 quotes data in messages such as `JSON.parse`'s `Unexpected token … "…" is not valid JSON`); email addresses → `[email]`; JWT-shaped tokens (`eyJ…`.`…`.`…`) and runs of 20 or more of `[A-Za-z0-9+/=_-]` → `[token]`; UUIDs → `[id]`; runs of 4 or more digits → `[number]`.

Never read or recorded: the page URL, query, fragment, route params, locale, cookies (`credentials: 'omit'`), the client address, the user agent, `Referer`, any other header than `sec-fetch-site`, `origin`, `content-type`, `content-length`. `noAddressOrAgent.test.ts` gains the new roots, so a later edit that reads an address or user agent fails.

**Residual risk (written into the docs).** An engine-class message after redaction could still contain an unquoted word that is a name, if code passed user text into an engine API that echoes it unquoted. The engine messages V8 produces quote such data; the risk is accepted and stated.

## Rate limit (SC3)

- **Server, process-wide token bucket:** capacity 60, refill 1 token per second (`CLIENT_ERROR_BUCKET_CAPACITY`, `CLIENT_ERROR_REFILL_PER_SECOND` constants, no environment variable). An empty bucket answers **429** and writes nothing; the number of dropped reports is counted, and the next accepted report is preceded by one line `{"msg":"Client error reports dropped","attributes":{"dropped":N}}` (level 40). No timer runs. The bucket is keyed by nothing: a per-visitor key would need the client address, which the endpoint never reads. Per task, so N tasks admit N × the rate. Worst case written: 60 + 60/min lines per task.
- **Browser:** at most 10 reports per page load and one per distinct fingerprint (`kind|type|message|first frame`), so a render loop or a repeating effect sends one report, not thousands.
- **Edge (not changed here):** the optional WAF rule matches `/api/usage` only. Extending it to `/api/client-error` (per-address limit at the edge, where the address is legitimately visible) is a Terraform change to `infra/modules/frontend-service/waf.tf` with an apply; it is recorded as a consideration for the Phase 210 operator session, not done here (operator touchpoints are batched; this phase has none).

## Consent position (SC3)

**No consent is needed for this record**, and it is not gated by the analytics consent or by `Sec-GPC`:
1. The record holds no personal data: no identifier, no address, no user agent, no cookie, no free text from the application; the route id carries no values (§ Privacy rules).
2. The endpoint reads no client address or user agent and the browser sends no cookies; nothing is joinable to a visitor.
3. It is the service's own fault reporting, needed to keep the service the visitor asked for working (the "strictly necessary" basis of ePrivacy art. 5(3) for reading the app's own runtime state, and outside the GDPR's scope as non-personal data).
4. The transport (TCP/TLS through CloudFront and the load balancer) necessarily carries the visitor's address, as every page request does; the application does not log it.

Written into the docs operations page (§ Client errors) with the record fields and the residual risk; Phase 210's runbook links to it.

## Writing the log line

Each accepted report becomes one JSON line on **stderr**, in the shared `LogRecord` shape: `{ level: 50, severityText: 'ERROR', time, msg: 'Client error', err: { type, message, stack? }, attributes: { kind, app, routeId, status?, build, clientBuild } }`, with `err.message` the redacted engine message or `''` when it is withheld (the shared type requires the member). Attribute keys are plain camelCase (no dots), so Logs Insights queries them as `attributes.routeId` without ambiguity. The line is written through an injected `write`, like the analytics log provider, and not through `log.error`, because the logger's default sink prints an inspected (multi-line) object: one parseable line per report is what CloudWatch Logs Insights and the E2E probe both need. Changing the shared logger's sink is out of scope (`@openvaa/app-shared`, six workspaces). `JSON.stringify` escapes newlines, so a report cannot forge a second log line. stderr (not stdout) because these are error-severity records, where `log.error`'s records also go.

Logs Insights query for the operator (docs): `fields @timestamp, attributes.app, attributes.routeId, err.type, err.message, attributes.build | filter msg = "Client error" | sort @timestamp desc`.

## E2E observation

Playwright gets no path to the dev server's log today: `tests/scripts/e2e-run.sh` writes `$RUN_DIR/devserver.log` but passes only `PLAYWRIGHT_JSON_OUTPUT_FILE`, `PLAYWRIGHT_HTML_OUTPUT_DIR`, `PLAYWRIGHT_HTML_OPEN` and `FRONTEND_PORT` (lines ~1505-1520). The phase adds `E2E_DEVSERVER_LOG="$RUN_DIR/devserver.log"` to that list. The spec polls the file for a line holding a per-test nonce and parses the JSON from the line's first `{` (in watch mode `concurrently` prefixes lines). Without the variable (a bare `yarn test:e2e`) the spec fails by name, as `bank-auth` already fails without the wrapper's environment. The new project `client-error-reporting` reads the base dataset read-only and joins `PERM_CHAIN_ANCHOR`, because every perm setup replaces the settings row (e.g. `perm-access-disable` turns apps off) and its voter and contestant pages must render while it runs.

The probe nonce is 12 lowercase letters (no digit run, shorter than the token rule), so a kept `TypeError` message `probe <nonce>` arrives verbatim and a dropped `Error` message is located by the class name `Probe<nonce>Error`.

## Decisions (discretionary, each repeated in its plan)

| # | Decision | Plan |
|---|----------|------|
| D1 | Dedicated endpoint `/api/client-error`, not the analytics relay | 01 |
| D2 | One JSON `LogRecord` line per report on stderr through an injected `write`, not `log.error` | 01 |
| D3 | `hooks.server.ts` is **not** edited (the endpoint is an API route the gate already skips); this removes the expected overlap with Phase 202 | 01, 02 |
| D4 | Closed vocabulary built twice (browser and server); message only for engine classes, redacted; route id by the pageview allowlist | 01, 02 |
| D5 | Process-wide token bucket 60 / 1 per s, 429, drop-count line; no per-address key; WAF extension carried to Phase 210 | 01 |
| D6 | Browser cap 10 per page, dedupe by fingerprint; filters: no `error` object (opaque cross-origin), a script file of another origin (extensions), `AbortError` | 02 |
| D7 | Client `handleError` returns `{ message: String(status) }` like the server hook and reports only `status >= 500` | 02 |
| D8 | No consent needed; written in the docs operations page | 03 |
| D9 | E2E reads the run's `devserver.log` through a new `E2E_DEVSERVER_LOG`; the spec fails by name without it | 02 |
| D10 | New project `client-error-reporting` (5 tests), in `PERM_CHAIN_ANCHOR` | 02 |
| D11 | No environment switch or app setting for the feature (nothing to configure; the rate limit bounds cost) | 01 |
| D12 | All three apps report (the Admin App too): one rule, no app list | 02 |
| D13 | `readBody` is extracted to `lib/server/http/readCappedBody.ts` by plan 01 (new handler uses it); plan 02 switches `relay.ts` to it, so the change to `/api/usage` lands in a plan whose E2E coverage is the full suite | 01, 02 |
| D14 | `hooks.client.ts` runs on every page, so the covering targeted run of plan 02 is the whole gate suite; plan 03's phase-close full run is that run (no code commit lands between them; plan 03 edits docs, tests/README and planning only) | 02, 03 |

## Files shared with sibling phases (wave B)

| File | Sibling | Handling |
|------|---------|----------|
| `apps/frontend/src/hooks.server.ts` | 202 | **Not touched by 204** (D3). No conflict. |
| `apps/frontend/src/hooks.client.ts` | 202 (possible: default-locale wiring) | 204 adds two exports (`init`, `handleError`) and imports below the existing logger block, touching no existing line. A merge keeps both sides' additions. |
| `tests/playwright.config.ts` | 201, 203, 205 (new projects/specs likely) | 204 adds one project object (after `voter-pageview-only`) and one `PERM_CHAIN_ANCHOR` entry plus its docblock paragraph. Conflicts are adjacent-line insertions; resolve by keeping every entry, then `npx playwright test --list` must list all projects. |
| `tests/README.md` (project table) | 201, 203, 205 | One added table row; keep all rows. |
| `tests/scripts/e2e-run.sh` | none known | One added variable in the Playwright invocation. |
| `apps/frontend/src/lib/server/analytics/relay.ts`, `noAddressOrAgent.test.ts` | none | — |
| `apps/docs/.../deployment/operations/+page.md` | 210 (later wave) | 204 adds a `## Client errors` section; 210 links it. |
| Translations, `lib/i18n`, `account-access`, nomination editor | 201/202/203/205 | **Not touched by 204.** |

No migration: the reserved number 00011 is not used.

## Open Questions (RESOLVED)

1. **Analytics relay or a dedicated endpoint?** RESOLVED: dedicated `/api/client-error` (D1); the relay is consent-, GPC- and provider-gated.
2. **Is consent needed?** RESOLVED: no (D8, § Consent position), written into the docs operations page by plan 03.
3. **Does the merged tree's CSP need a `connect-src` entry?** RESOLVED: no CSP exists at `94df882d2`; the endpoint is same-origin, so a future `connect-src 'self'` covers it. Named in the final report because the brief expected one.
4. **How does an E2E spec see the server log?** RESOLVED: the wrapper passes `E2E_DEVSERVER_LOG` (D9).
5. **Does the dev server answer `/_app/version.json`?** RESOLVED for planning: plan 02 Task 3 checks once and the spec compares against it, or, if it is not served in dev, asserts `build` and `clientBuild` equal (recorded in the SUMMARY).
6. **Per-address rate limiting?** RESOLVED: not in the application (it would need the client address); the optional WAF rule's scope is an operator decision carried to Phase 210 (D5).

## Common Pitfalls

1. **Reporting the reporter.** A throw inside the reporter or a rejected `fetch` must not raise a new `error`/`unhandledrejection` that is reported again. Swallow both (as `relayTransport.ts` does) and guard re-entry.
2. **Opaque cross-origin errors.** A script of another origin raises `error` with message `Script error.` and `event.error === null`; it carries nothing useful and must be dropped, not reported as `Error`.
3. **Extensions.** Errors from browser extensions arrive with `filename` like `chrome-extension://…`; drop any event whose `filename` is non-empty and not same-origin.
4. **`AbortError` noise.** An aborted fetch during navigation rejects with a `DOMException` named `AbortError`; it is not a fault.
5. **Dev URLs carry queries.** Vite serves `/src/...?t=…` and `/node_modules/.vite/deps/x.js?v=…`; frame paths must drop the query, or a frame could carry one.
6. **The bucket is shared by the whole suite.** A full E2E run shares one dev-server process; genuine client errors raised by other specs consume tokens. The probe spec asserts each of its posts answered 204 (a 429 fails by name), and the phase-close evidence lists every non-probe `Client error` line of the run's log as a finding (real errors the suite hits).
7. **Destructuring `page` / context accessors.** Read `page.route.id` at report time, never capture it at `init`.
8. **Fresh worktree:** `npx svelte-kit sync` in `apps/frontend` before vitest (STATE lesson).

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | vitest ^5.0.2 (frontend, jsdom), Playwright via `tests/scripts/e2e-run.sh` |
| Config | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run | `cd apps/frontend && yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/lib/server/analytics/noAddressOrAgent.test.ts src/hooks.client.test.ts` |
| Full unit | `yarn test:unit` |
| E2E (one project) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-<name> --no-db-reset --no-watch --project client-error-reporting'` |
| E2E (phase close) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-full --no-db-reset --no-watch'` |

### Requirement → test map

| Criterion | Test | Type | Seen failing by |
|-----------|------|------|-----------------|
| SC1 error + rejection in Voter and Contestant App reach the server log with build and route | `tests/tests/specs/ops/client-error-reporting.spec.ts` (4 tests) | E2E | red run before `hooks.client.ts` is wired (plan 02) |
| SC1 handleError path | `src/hooks.client.test.ts` | vitest | red before the export exists |
| SC2 record holds no answer, address, name, token, query | `src/lib/clientErrors/scrub.test.ts`, `src/lib/server/clientErrors/handler.test.ts` (PII cases), E2E test 5 | vitest + E2E | scrub tests red before `scrub.ts`; handler PII case red with a mutant that copies `message` through (recorded) |
| SC2 endpoint reads only request and url; no address/agent in source | `src/routes/api/client-error/server.test.ts`, `noAddressOrAgent.test.ts` (new roots) | vitest | the guard's own control; the read-set test red with a mutant reading `getClientAddress` |
| SC3 burst rate-limited at the endpoint | `src/lib/server/clientErrors/rateLimit.test.ts`, handler burst case through the real limiter | vitest | red before the limiter is wired (61st request 204) |
| SC3 consent position written | docs operations page § Client errors (grep check) | doc | n/a (document) |

### Wave 0
- `src/lib/clientErrors/scrub.test.ts`, `src/lib/server/clientErrors/handler.test.ts`, `rateLimit.test.ts`, `src/lib/server/http/readCappedBody.test.ts`, `src/routes/api/client-error/server.test.ts` (plan 01, red first)
- `src/lib/clientErrors/reporter.test.ts`, `src/hooks.client.test.ts`, `tests/tests/specs/ops/client-error-reporting.spec.ts` (plan 02, red first)

## Security Domain

| Threat | Mitigation |
|--------|-----------|
| Personal data in logs (Information Disclosure) | closed vocabulary twice; message only for engine classes, redacted; frames path-only same-origin; route id allowlist; tests with PII-laden errors |
| Log injection / forging (Tampering) | one `JSON.stringify` line; every string capped; no raw client string concatenated |
| Flood / log-cost DoS | 4 KiB body cap read without trusting `Content-Length`; token bucket; browser cap and dedupe |
| Cross-site posts (CSRF-style log spam from other sites) | `isSameOriginRequest` → 403; `isJsonRequest` → 415 (forces a CORS preflight for cross-site `fetch`) |
| Session leakage | `credentials: 'omit'`; endpoint reads no cookie |
| Error channel drained by one hostile client | accepted; drop-count line makes it visible; WAF extension carried to Phase 210 |

## Sources
- Tree at `94df882d2`: `hooks.client.ts`, `hooks.server.ts`, `svelte.config.js`, `routes/+error.svelte`, `routes/api/usage/*`, `lib/server/analytics/{relay,runtime,providers/log,noAddressOrAgent.test}.ts`, `lib/server/http/sameOriginJson.ts`, `lib/analytics/{pageviewRoutes,appOfRoute,constants}.ts`, `lib/contexts/app/tracking/relayTransport.ts`, `packages/app-shared/src/logging/logger.ts`, `infra/modules/frontend-service/{service,waf,edge,variables}.tf`, `tests/scripts/e2e-run.sh`, `tests/playwright.config.ts`, `tests/README.md`, `apps/frontend/vitest.config.ts`, `src/lib/testing/__mocks__/{app-environment,app-state}.ts`.
- `node_modules/@sveltejs/kit/types/index.d.ts` (2.70.3): `HandleClientError`, `ClientInit`.
- Todo `.planning/todos/pending/2026-11-28-client-runtime-error-reporting.md` (GitHub #533).

## Metadata
- Valid until the next change to `hooks.client.ts`, `relay.ts`, `playwright.config.ts` or the wrapper's Playwright invocation.
