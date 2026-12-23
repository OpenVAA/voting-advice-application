---
phase: 270-edge-functions-per-project
plan: 06
subsystem: frontend server logging
tags: [obs, logging, multi-tenant, frontend, guard]
requires: [270-05]
provides:
  - createServerLogSink / requestProject (apps/frontend/src/lib/server/logging/serverLogSink.ts): one JSON line per logger record, attributes.project from getRequestEvent().locals.projectId
  - hooks.server.ts configures the level and the sink in one call
  - the client-error and drop-count lines carry attributes.project
  - rawWrites.test.ts: server-only code writes through the logger only (AST guard)
affects: [270-09, 270-10]
tech-stack:
  added: []
  patterns:
    - "a source guard that parses with the TypeScript compiler API (ts.createSourceFile) so comments and strings never count as code"
key-files:
  created:
    - apps/frontend/src/lib/server/logging/serverLogSink.ts
    - apps/frontend/src/lib/server/logging/serverLogSink.test.ts
    - apps/frontend/src/lib/server/logging/rawWrites.test.ts
    - apps/frontend/src/lib/testing/__mocks__/app-server.ts
  modified:
    - apps/frontend/vitest.config.ts
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/hooks.server.test.ts
    - apps/frontend/src/lib/server/clientErrors/handler.ts
    - apps/frontend/src/lib/server/clientErrors/handler.test.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.test.ts
    - apps/frontend/src/lib/api/utils/auth/fetchJwksLeakSafe.ts
    - apps/frontend/src/lib/api/utils/auth/fetchJwksLeakSafe.test.ts
    - apps/frontend/src/lib/contexts/admin/jobStates.svelte.ts
    - apps/frontend/src/lib/contexts/filter/filterContext.svelte.ts
    - apps/frontend/src/routes/api/oidc/authorize/+server.ts
    - apps/frontend/src/routes/api/admin/[[project=uuid]]/jobs/{abort-all,past,active,single/[jobId]/progress,single/[jobId]/abort}/+server.ts
decisions:
  - "Operator round at its stars; Q7 ★ (the sink adds the project). No stop item."
  - "The client-error handler takes the project in its input (ClientErrorInput.projectId), not in deps."
  - "The raw-write guard parses each file with the TypeScript compiler API rather than scripts/lib/comment-spans.mjs: the .mjs module lies outside the frontend's TypeScript project, and an AST walk ignores comments and strings by construction."
  - "The JWKS redirect branch keeps two fixed messages (a redirect / any other non-200), so 'redirect=manual' still appears only for a redirect; status, redirected, transport, contentType, bytes and looksLikeMarkup are fields."
metrics:
  duration: ~45 min
  completed: 2026-12-17
---

# Phase 270 Plan 06: frontend server logs name the request's project Summary

Every record the frontend server's logger writes is now one JSON line. A record written while a request with a project is served carries `attributes.project`; one written outside a request carries none. The client-error line and its drop-count line name the reporting request's project. The nine raw `console.error` writes in server code and the three browser-shared writes that can run during server rendering go through the logger, and a unit guard fails on any new raw write in server-only code.

## Operator round

No box changed; Q8 (a) is confirmed. This plan applies Q7 ★. No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The server sink and the client-error line's project | `c1aeeb683` | `serverLogSink.ts` (+test), `hooks.server.ts` (+test), `clientErrors/{handler,runtime}.ts` (+tests), `vitest.config.ts`, `__mocks__/app-server.ts` |
| 2 | The raw writes converted, and the guard | `27f151048` | `rawWrites.test.ts`, `fetchJwksLeakSafe.ts` (+test), the five job endpoints, the OIDC authorize endpoint, `filterContext.svelte.ts`, `jobStates.svelte.ts` |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## What changed

- **`serverLogSink.ts`**
  - `createServerLogSink({ write, projectOf })` writes `JSON.stringify(record) + '\n'` and hands `write` the record's level.
    - It adds `attributes.project` when `projectOf()` answers a string and the record does not already name a project.
    - A throwing `projectOf` is read as undefined.
  - `requestProject()` reads `getRequestEvent().locals.projectId` inside `try`. It answers undefined outside a request or when the request has no project.
- **`hooks.server.ts`**
  - One `configureLogger({ level, sink })` call. The sink writes level ≥ 40 to `process.stderr` and quieter records to `process.stdout`.
  - The resolve-configure-emit order and its comment are kept.
- **Client errors**
  - `ClientErrorInput.projectId?`: `reportRecord` and `droppedRecord` add `project` when it is a string.
  - `runtime.ts` passes the request's `projectId` through.
  - `toExceptionEvent` picks named attributes only, so the forwarded event does not change.
- **Conversions**
  - The five admin job endpoints: `log.error('Admin job request failed', { route, err })`, with `route` one of `abort-all`, `active`, `past`, `single/abort`, `single/progress`.
  - OIDC authorize: `log.error('Failed to construct authorization request', { err: e })`.
  - JWKS: three fixed messages, which still say the URL and the body are not logged, with the facts as fields.
  - `filterContext`'s two stub warnings: `log.warn`, same text.
  - `jobStates`: `log.error('Admin job polling failed', { err: error })`.
- **Guard (`rawWrites.test.ts`)**
  - It parses `hooks.server.ts`, `lib/server/**`, every `+server.ts` and `*.server.ts` under `routes/`, and `fetchJwksLeakSafe.ts` (test files excepted). It reports `file:line call` for any `console.<method>(` or `process.stdout|stderr.write(`.
  - It sanctions four files: `serverLogSink.ts`, `clientErrors/runtime.ts`, `analytics/runtime.ts` and `analytics/providers/log.ts`. It also allows a process-stream write in `hooks.server.ts` only inside the `createServerLogSink(...)` call.
  - Detector self-cases cover comments, strings and the hooks allowance. The scan has a file-count floor of 100.

## Red first and controls

- **Task 1 red.** Before the code, 3 cases failed: the hooks configure case, the handler two-line project case and the runtime project case. `serverLogSink.test.ts` failed at load ("Cannot find module").
  - My first hooks test used `vi.fn(actual.configureLogger)` and stayed at 0 calls after the code existed. A recording wrapper replaced it.
  - Its red was then shown by a scratch revert of the sink in `hooks.server.ts`: 1 failed, 12 passed. Reverted.
- **Scratch control (sink without the enrichment).** The `project` branch was planted to `true`, so the record is always written unchanged. 3 cases went red: "writes the record as one line with the request project", "adds attributes holding only the project", and "names each of two interleaved requests with its own project". Reverted, 11/11 green.
- **Task 2 red.** The guard was red on the tree at task start, listing exactly the nine writes:
  - `fetchJwksLeakSafe.ts`: 64, 78, 97.
  - The five job endpoints: 37, 25, 41, 29, 31.
  - `oidc/authorize/+server.ts`: 80.
  - The JWKS test moved its spy to `log.error` and gained field assertions, which made 21 JWKS cases red before the conversion.
- **Planted control.** A scratch `lib/server/logging/plantedScratch.ts` with `console.error('planted')` made the guard red, naming `lib/server/logging/plantedScratch.ts:2 console.error`. The file was removed and the guard went green, 6/6.

## Browser-shared `console.*` (recorded, not scanned)

`git grep -n "console\." -- apps/frontend/src/lib/components apps/frontend/src/lib/contexts apps/frontend/src/lib/dynamic-components ':!*.test.ts'` after the change finds doc-example lines only, inside each file's `<!-- @component -->` block:

- `Alert.svelte` (34, 38)
- `ConstituencySelector.svelte` (24), `MultiConstituencySelector.svelte` (33), `SingleGroupConstituencySelector.svelte` (23)
- `ElectionSelector.svelte` (24)
- `Image.svelte` (13)
- `Input.svelte` (83, 90), `QuestionInput.svelte` (25)
- `ConfirmationModal.svelte` (25), `TimedModal.svelte` (44–46)
- `SurveyButton.svelte` (27). This one is under `dynamic-components`; the plan's list does not name it.
- `ErrorMessage.svelte:2` is prose in the `@component` description ("Also logs the error to the console"), not a call.

Outside those directories, `routes/admin/[[project=uuid]]/(protected)/jobs/+page.svelte:40` keeps a browser `console.error(error)`. It is page code, not server-only, so the guard does not scope it and the plan does not list it.

## Verification

- Gates, all green on the Task 2 tree:
  - `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: exit 0, 27/27 tasks; the frontend has 565 files and 15353 tests.
    - A first run went red in `@openvaa/dev-seed` (`localityGuard.test.ts` "refuses a non-local host with no opt-out", a 5 s timeout) while `yarn lint:check` ran at the same time.
    - That file passed 26/26 on its own, and the full re-run was green. dev-seed is untouched by this plan.
  - `yarn typecheck`: 25/25.
  - `yarn workspace @openvaa/frontend typecheck`: 0 errors, 0 warnings.
  - `yarn lint:check` and `yarn format:check`: exit 0.
- Acceptance:
  - `grep -n sink hooks.server.ts` shows the sink in the `configureLogger` call.
  - `getRequestEvent` appears in `serverLogSink.ts`.
  - `git grep -n "console\.[a-z]*(" -- apps/frontend/src/routes/api apps/frontend/src/lib/api/utils/auth/fetchJwksLeakSafe.ts` prints nothing.
  - `git grep -n "console\." --` on `filterContext.svelte.ts` and `jobStates.svelte.ts` prints nothing.

## E2E

**Targeted runs skipped per operator ruling 2026-12-17.** The plan named five: `client-error-reporting` (5), `voter-journey` (3), `admin-access` (17), `admin-a11y-scan` (18) and `bank-auth` (14). 270-10's full run covers them.

- **Not done: the devserver.log check.** The plan asks to grep `client-error-reporting`'s `devserver.log` for a `Client error` line that carries `attributes.project`. It goes to 270-10's full run.
- **Expected delta: 0.** No spec or fixture changed. `client-error-reporting` parses a line from its first `{` and asserts `toMatchObject` on attributes, so an extra `project` member passes.
- **Assumption A2 is checked only by unit stubs, not live.** A2 says `getRequestEvent` answers inside the sink after an `await` on adapter-node and in Vite dev; a live run is the only real check. 270-10 should grep its `devserver.log` for `"project":` on a server `log.*` line, for example a 404 or an admin job error, as well as on the client-error line.

## Deviations from Plan

### Pending operator review

1. **[Rule 3] New test stub `src/lib/testing/__mocks__/app-server.ts` and two `vitest.config.ts` changes.** Neither file is in the plan's list.
   - The stub: `hooks.server.ts` now imports `$app/server`, which vitest could not resolve, so a `$app/server` alias points to the stub. Its `getRequestEvent` throws, as the real one does outside a request.
   - The config: `src/lib/server/logging/**` was added to the node test project.
2. **The guard uses the TypeScript compiler API, not `scripts/lib/comment-spans.mjs`.** The plan pointed at `comment-spans.mjs` as the way other guards skip comments. That module lives outside the frontend's TypeScript project. Parsing the file skips comments and strings with no tokenizer of its own, so `console.error` inside a doc comment, as in the OIDC authorize comment, is not a hit.
3. **The hooks test asserts through a recording wrapper of `configureLogger`.** The file had no configure assertion to follow. A `vi.fn` wrapper in the module mock recorded 0 calls, cause not pinned. The recording array works and was seen red.
4. **The JWKS non-200 branch has two fixed messages.** One is for a redirect and keeps the `redirect=manual` text the existing test pins; the other covers every other status. Both are constant strings with no values.
5. **The orchestrator's instructions overrode the plan's execution constraints.** Each commit was pushed, STATE and ROADMAP were updated by hand, and E2E runs were skipped per the 2026-12-17 ruling.

## Known Stubs

None. The `filterContext` add/remove stubs predate this plan; only their write path changed.

## Threat Flags

None beyond the register. The plan's threats are mitigated as follows:

- **T-270-18:** the messages are fixed, the facts are fields, and the JWKS leak tests now read the logged record (message and fields) and still find no URL, host, body or location.
- **T-270-19:** `getRequestEvent` is request-scoped, and the interleaved `AsyncLocalStorage` case covers it.
- **T-270-20:** the guard was seen failing on the tree and on a planted write.

## Self-Check: PASSED

- The files exist: `serverLogSink.ts`, `serverLogSink.test.ts`, `rawWrites.test.ts`, `app-server.ts`.
- The commits `c1aeeb683` and `27f151048` are on `origin/feat/multi-tenant-foundations`.
