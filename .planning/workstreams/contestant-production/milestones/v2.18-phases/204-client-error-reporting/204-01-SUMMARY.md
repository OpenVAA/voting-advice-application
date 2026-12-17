---
phase: 204-client-error-reporting
plan: 01
subsystem: frontend (server endpoint + shared vocabulary)
tags: [ops, error-reporting, privacy, rate-limit]
requires: []
provides:
  - "lib/clientErrors/clientErrorReport.ts (vocabulary, limits, patterns)"
  - "lib/clientErrors/scrub.ts (redactMessage, keptMessage, safe*, parseWireReport → ScrubbedReport)"
  - "lib/server/http/readCappedBody.ts"
  - "lib/server/clientErrors/{rateLimit,handler,runtime}.ts"
  - "POST /api/client-error"
affects: [204-02, 204-03]
tech-stack:
  added: []
  patterns: [relay-style request judge, injected write, timer-free token bucket]
key-files:
  created:
    - apps/frontend/src/lib/clientErrors/clientErrorReport.ts
    - apps/frontend/src/lib/clientErrors/scrub.ts
    - apps/frontend/src/lib/clientErrors/scrub.test.ts
    - apps/frontend/src/lib/server/http/readCappedBody.ts
    - apps/frontend/src/lib/server/http/readCappedBody.test.ts
    - apps/frontend/src/lib/server/clientErrors/rateLimit.ts
    - apps/frontend/src/lib/server/clientErrors/rateLimit.test.ts
    - apps/frontend/src/lib/server/clientErrors/handler.ts
    - apps/frontend/src/lib/server/clientErrors/handler.test.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.test.ts
    - apps/frontend/src/routes/api/client-error/+server.ts
    - apps/frontend/src/routes/api/client-error/server.test.ts
  modified:
    - apps/frontend/src/lib/server/analytics/noAddressOrAgent.test.ts
decisions:
  - "D1 dedicated endpoint, D2 one JSON LogRecord line on stderr via injected write, D3 hooks.server.ts untouched, D4 closed vocabulary, D5 bucket 60 / 1 per s process-wide with drop-count line, D11 no switch, D13 readCappedBody extracted (relay.ts untouched here)"
  - "UUID redaction runs before the generic ≥20-run token rule (D4 listed it after; the run rule would otherwise swallow UUIDs)"
  - "parseWireReport returns a ScrubbedReport (build: string | null) rather than WireReport, since safeBuild may yield null"
metrics:
  completed: 2026-12-01
  tasks: 3
  files: 14
---

# Phase 204 Plan 01: Client error endpoint and vocabulary Summary

Same-origin `POST /api/client-error` that rebuilds a scrubbed report from a closed vocabulary (zod strict object, engine-class-only redacted messages, path-only frames, allowlisted route id), rate-limits it through a process-wide timer-free token bucket (60, 1/s, 429 + drop-count line), and writes one `LogRecord` JSON line per report to stderr with the server's build id.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 304b6745a | feat(204-01): add the client error vocabulary and scrubber |
| 2 | 6716c9d24 | feat(204-01): add the capped body reader and the token bucket |
| 3 | 191e75614 | feat(204-01): add the client error endpoint, handler and process runtime |

## Red-first evidence

- Task 1 (stubs returning input): 48 of 61 `scrub.test.ts` cases failed — all redaction cases, `keptMessage` (application-class drop, redaction, non-string), `safeErrorType`/`safeFrames`/`safeRouteId`/`safeBuild` rejections, every `parseWireReport` refusal and never-throws case. Green: 61/61.
- Task 2 (stubs): `readCappedBody` 4 of 5 failed (within cap, streamed 413 + cancel, non-UTF-8 400, mid-read error 400; the null-body case passes with a stub returning `{ text: '' }`); `rateLimit` 6 of 6 failed. Green 55/55 including `relay.test.ts` unchanged.
- Task 3 (stub handler returning 204, stub `+server.ts`): 21 failed (all handler cases, endpoint status/read-set cases). Runtime with a stub limiter `{ take: () => true }`: the burst case failed with `expected 204 to be 429`. Green: 33/33.
- Mutant 1 (committed tree, handler copies the raw wire `error.message` into the record): failed `withholds the message of an application error class` and `redacts an engine message`; restored, `git diff --exit-code` clean.
- Mutant 2 (`+server.ts` destructures `getClientAddress`): 8 `server.test.ts` cases failed (every status case, passes-request case, read-set case); restored, `git diff --exit-code` clean.

## Verification

- `yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/routes/api/usage src/lib/server/analytics`: 15 files, 329 tests passed.
- `yarn check` (frontend): 3264 files, 0 errors, 0 warnings.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `grep -c four noAddressOrAgent.test.ts` → 0; invariant names seven roots.
- `git diff --stat 5df4e2151 -- apps/frontend/src/hooks.server.ts apps/frontend/src/lib/server/analytics/relay.ts` → empty.
- `runtime.ts` has one `process.stderr.write`; `handler.ts` has no `process.`; `scrub.ts` has no `$app/`, `window.`, `document.`, `process.`.
- Planning-id hygiene grep over the added lines: no output.
- Derivation grep (`git grep -n "client-error\|clientErrors\|readCappedBody" -- tests/tests apps/frontend/src ':!…lib/clientErrors' ':!…lib/server/clientErrors' ':!…routes/api/client-error'`) prints only `readCappedBody.ts` and its test plus the three new `SCANNED_ROOTS` entries of `noAddressOrAgent.test.ts` (a vitest guard). No spec or route the E2E suite drives references the new code.

## Deferred E2E

None required: E2E test-count delta 0 for every Playwright project (the derivation above). The endpoint's behaviour in a real server is proven by 204-03's `client-error-reporting` project.

## Deviations from Plan

1. **[Rule 1 - Bug] Redaction order.** D4 orders the ≥20-character token run before UUIDs, but a UUID (36 characters of `[0-9a-f-]`) matches the run rule, which would make the plan's own `[id]` case unreachable. UUIDs are redacted right after JWTs and before the generic run; the module docblock states the order and why.
2. **[Rule 1 - Type] Parsed report type.** `parseWireReport` returns `ScrubbedReport` (`build: string | null`, message omitted unless kept) instead of `WireReport`, because `safeBuild` can yield `null`; the handler's `clientBuild` attribute is therefore `string | null`.
3. **Mutant restore mechanics.** The first mutant's `trap` ran with a relative path after a `cd` in the subshell and failed to restore; the file was restored at once with `git checkout --` on its path and `git diff --exit-code` confirmed it clean. The second mutant used an absolute path.

## Known Stubs

None.

## Self-Check: PASSED
