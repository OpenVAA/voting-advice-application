# Phase 204: Client Error Reporting - Pattern Map

Every file the phase creates or changes, with its closest analog in the tree at `94df882d2` and what to copy. Plan numbers follow the revision of 2026-11-30 (01 endpoint, 02 PostHog leg, 03 browser half, 04 close). Read the analog before writing the file.

## File Classification

| File | New/Change | Role | Plan | Analog |
|------|-----------|------|------|--------|
| `apps/frontend/src/lib/clientErrors/clientErrorReport.ts` | new | types + constants (universal) | 01 | `lib/analytics/constants.ts`, `lib/analytics/analyticsEvent.type.ts` |
| `apps/frontend/src/lib/clientErrors/scrub.ts` (+ `scrub.test.ts`) | new | pure transform (universal) | 01 | `lib/analytics/pageviewRoutes.ts` (`allowedPageviewParams`: keep only what passes a validator, never throw) |
| `apps/frontend/src/lib/server/http/readCappedBody.ts` (+ test) | new | server utility | 01 | private `readBody` in `lib/server/analytics/relay.ts` (move verbatim, export) |
| `apps/frontend/src/lib/server/clientErrors/rateLimit.ts` (+ test) | new | server utility, injected clock | 01 | `lib/server/analytics/queue.ts` (injected clock/deps style) |
| `apps/frontend/src/lib/server/clientErrors/handler.ts` (+ test) | new | request judge | 01 | `lib/server/analytics/relay.ts` (ordered early returns, deps object, never throws for client input) + `relay.test.ts` |
| `apps/frontend/src/lib/server/clientErrors/runtime.ts` | new | process singleton | 01 | `lib/server/analytics/runtime.ts` |
| `apps/frontend/src/lib/server/clientErrors/runtime.test.ts` | new | runtime burst test (61 requests through the process runtime) | 01 | `routes/api/usage/server.test.ts` (module mocking); `vi.spyOn(process.stderr, 'write')`, fake timers, `vi.resetModules()` |
| `apps/frontend/src/lib/server/clientErrors/toExceptionEvent.ts` (+ test) | new | pure mapper record → `$exception` event | 02 | `lib/analytics/mappers/toLogRecord.ts` |
| `apps/frontend/src/lib/server/clientErrors/handler.ts`, `runtime.ts` (+ tests) | change | optional `forward` dep, `Sec-GPC` gate | 02 | `relay.ts` (`sec-gpc` check) |
| `apps/frontend/src/lib/server/analytics/runtime.ts` (+ new `runtime.test.ts`) | change | `enqueueClientErrorEvents`, posthog-only | 02 | itself (`createEnqueue`) |
| `apps/frontend/src/lib/server/analytics/providers/posthog.test.ts` | change | one added case | 02 | its existing `toPostHogBatchItem` cases |
| `apps/frontend/src/routes/api/client-error/+server.ts` (+ `server.test.ts`) | new | endpoint | 01 | `routes/api/usage/+server.ts` + `routes/api/usage/server.test.ts` (read-set proof) |
| `apps/frontend/src/lib/server/analytics/noAddressOrAgent.test.ts` | change | standing guard | 01 | itself: add three `SCANNED_ROOTS` |
| `apps/frontend/src/lib/clientErrors/reporter.ts` (+ `reporter.test.ts`) | new | browser listeners + transport | 03 | `lib/contexts/app/tracking/relayTransport.ts` (+ its test: stub `fetch`, assert keepalive/omit, no unhandled rejection) |
| `apps/frontend/src/hooks.client.ts` | change | hooks | 03 | `hooks.server.ts` `handleError` (shape and return value) |
| `apps/frontend/src/hooks.client.test.ts` | new | hook test | 03 | `hooks.server.test.ts` |
| `apps/frontend/src/lib/server/analytics/relay.ts` | change | use extracted reader | 03 | — |
| `tests/scripts/e2e-run.sh` | change | wrapper | 03 | the Playwright invocation block (~l.1505-1520) |
| `tests/playwright.config.ts` | change | project + anchor | 03 | `voter-pageview-only` project object and its `PERM_CHAIN_ANCHOR` paragraph |
| `tests/tests/specs/ops/client-error-reporting.spec.ts` | new | E2E spec | 03 | `tests/tests/specs/voter/cold-entry-dataroot.spec.ts` (voter `page.goto('/en/elections')`, contestant via `buildEntityLessRoute`) |
| `tests/README.md` | change | project table row | 04 | row of `voter-pageview-only` (~l.475) |
| `apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md` | change | operator doc | 04 | its `## Rollback` section style |
| `apps/docs/src/routes/(content)/developers-guide/frontend/intro/+page.md` | change | one sentence | 04 | line 62 |
| `CLAUDE.md` | change | one sentence in § Testing | 04 | the sentence naming `bank-auth` and `contestant-identity-provider` |

## Pattern Assignments

### Request judge (`handler.ts`) — copy from `relay.ts`
- Signature style: `export async function handleClientError({ request, origin }: Input, deps: Deps): Promise<Status>` with `Deps = { limiter, write, build, now? }`; `Status = 204 | 400 | 403 | 413 | 415 | 429`.
- Order of early returns (relay's, minus provider/GPC): `isSameOriginRequest` → 403; `isJsonRequest` → 415; declared `content-length` over cap → 413; `readCappedBody` → 413/400; `JSON.parse` in try → 400; vocabulary parse → 400; limiter → 429; build + write → 204.
- Module docblock with `## What it reads` / `## What it keeps` / `## When it answers` sections, as relay's.

### Endpoint (`+server.ts`) — copy from `routes/api/usage/+server.ts`
```ts
export async function POST({ request, url }: RequestEvent): Promise<Response> {
  const status = await handleClientErrorRequest(request, url.origin);
  return new Response(null, { status });
}
```
`server.test.ts`: copy `eventWith()` from `routes/api/usage/server.test.ts` (every member except `request`/`url` throws) and mock the runtime with `vi.hoisted`.

### Process singleton (`runtime.ts`) — copy from `lib/server/analytics/runtime.ts`
Build the limiter once; `write: (line) => { process.stderr.write(line); }`; `build: version` from `$app/environment`. The only module of the feature that touches `process`.

### JSON line — copy from `lib/server/analytics/providers/log.ts` + `lib/analytics/mappers/toLogRecord.ts`
`write(\`${JSON.stringify(record)}\n\`)` inside try/catch; the record typed `LogRecord` from `@openvaa/app-shared`; message a constant (`CLIENT_ERROR_LOG_MESSAGE = 'Client error'`), every varying value in `attributes` / `err` (the codebase rule for sink-keyed messages, see `lib/api/adapters/supabase/utils/parseFailureMessages.ts`).

### Browser transport — copy from `relayTransport.ts`
```ts
fetch(CLIENT_ERROR_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'omit' }).catch(() => undefined);
```
wrapped in try/catch. Tests: `vi.stubGlobal('fetch', …)`; the "no unhandled rejection" case with `process.on('unhandledRejection', …)` and `settle()`.

### Path constant — copy from `lib/analytics/constants.ts`
`export const CLIENT_ERROR_PATH = \`${API_ROOT}/client-error\`;` with `API_ROOT` from `$lib/api/base/universalApiRoutes`.

### Hook — copy shape from `hooks.server.ts`
```ts
export const handleError: HandleClientError = ({ error, event, status }) => {
  if (status >= 500) reportNavigationError(error, event.route.id, status);
  return { message: String(status) };
};
export const init: ClientInit = () => { installClientErrorReporter(); };
```
Keep `/* eslint-disable func-style */` header form of `hooks.server.ts` if the linter requires it for const exports. Leave every existing line of `hooks.client.ts` untouched.

### Tests mocking SvelteKit modules
`$app/environment` (`version: 'test'`) and `$app/state` (mutable `page.route.id`) are aliased to `src/lib/testing/__mocks__/`; override per test with `vi.mock(…, () => ({ … }))` as `DrawerHost.svelte.test.ts` does.

### Playwright project — copy from `voter-pageview-only`
```ts
{
  name: 'client-error-reporting',
  testDir: './tests/specs/ops',
  testMatch: /client-error-reporting\.spec\.ts/,
  use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
  dependencies: ['data-setup-base', 'auth-setup']
}
```
plus `'client-error-reporting'` in `PERM_CHAIN_ANCHOR` and a paragraph in the anchor's docblock in the style of the `voter-pageview-only` one.
