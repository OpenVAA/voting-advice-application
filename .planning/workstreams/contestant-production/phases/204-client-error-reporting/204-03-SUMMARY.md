---
phase: 204-client-error-reporting
plan: 03
subsystem: frontend (browser hooks) + E2E harness
tags: [ops, error-reporting, privacy, e2e]
requires: ["204-01"]
provides:
  - "lib/clientErrors/reporter.ts (createClientErrorReporter, installClientErrorReporter, reportNavigationError)"
  - "hooks.client.ts init + handleError"
  - "E2E_DEVSERVER_LOG from tests/scripts/e2e-run.sh"
  - "Playwright project client-error-reporting (5 tests)"
affects: [204-04]
tech-stack:
  added: []
  patterns: [factory + page singleton reporter, keepalive omit-credentials send, log-file E2E observation]
key-files:
  created:
    - apps/frontend/src/lib/clientErrors/reporter.ts
    - apps/frontend/src/lib/clientErrors/reporter.test.ts
    - apps/frontend/src/hooks.client.test.ts
    - tests/tests/specs/ops/client-error-reporting.spec.ts
  modified:
    - apps/frontend/src/hooks.client.ts
    - apps/frontend/src/lib/clientErrors/scrub.ts
    - apps/frontend/src/lib/clientErrors/scrub.test.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - tests/scripts/e2e-run.sh
    - tests/playwright.config.ts
decisions:
  - "D4 browser side: report built with the shared scrubber; frames parsed only after the message, same-origin only, reduced to paths"
  - "D6 filters (no error object, foreign-origin filename, AbortError), 10 per page, fingerprint dedupe, re-entry guard"
  - "D7 client handleError returns { message: String(status) } and reports only status >= 500"
  - "D9 E2E reads the run's devserver.log via E2E_DEVSERVER_LOG; fails by name without it"
  - "D10 project client-error-reporting (5 tests) in PERM_CHAIN_ANCHOR; D12 every app reports; D13 relay uses readCappedBody"
  - "D14 covering run = 204-04's phase-close full run (here: the orchestrator's merged-wave run)"
  - "Engine messages keep only their first line (shared scrubber), so a multi-line message cannot carry a frame-shaped line with a name"
metrics:
  completed: 2026-12-01
  tasks: 4
  files: 10
---

# Phase 204 Plan 03: Browser reporter and E2E proof Summary

The client `init` hook installs window `error`/`unhandledrejection` listeners and the client `handleError` reports 5xx navigation errors; each report is reduced in the browser with the shared scrubber and posted keepalive without credentials to `/api/client-error`; the relay reads through the shared capped reader; the wrapper hands Playwright the dev server log, and the new `client-error-reporting` project (5 tests) proves the log line end to end — complete (red 5/5 `waveB-204-03-red`, green `waveB-204-03-green`; covering full run `waveB-final-full` 872/872).

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 68daef2fd | feat(204-03): add the browser client error reporter |
| 2 | c4c29e41a | refactor(204-03): read the relay's body through the shared capped reader |
| 3 | c0793d7d8 | test(204-03): add the client-error-reporting E2E project and its spec |
| 4 | e9ae2c8ed | feat(204-03): report client errors from the client hooks |

**Last code commit of this plan (for 204-04's premise check): `e9ae2c8ed`.**

Red window (E2E): opened by `c0793d7d8` at 2026-12-01T20:19:31Z (spec committed, hooks unwired), closed by `e9ae2c8ed` at 2026-12-01T20:33:40Z (hooks wired). No E2E run was made inside it (wave B rules).

## Red-first evidence (unit)

- Task 1 (no-op reporter stub): 16 of 20 `reporter.test.ts` cases failed (send shape, route id at report time, null route id, withheld/redacted messages, frame parsing in both shapes, after-message frame parsing, byte cap, rejection kinds, dedupe, per-page cap, swallowed fetch failures, navigation report, single install). The four drop cases pass vacuously with a stub that sends nothing. Green: 81/81 across `src/lib/clientErrors`.
- Task 1 found that a kept `TypeError` message `bad\n    at Matti Meikalainen (…)` still carried the name after redaction; fixed in the scrubber (first line only), with a new `scrub.test.ts` case.
- Task 4 (`hooks.client.ts` without exports): 4 of 4 `hooks.client.test.ts` cases failed (`handleError is not a function`, `init` absent). Green 4/4.

## Verification

- `yarn vitest run src/hooks.client.test.ts src/lib/clientErrors`: 86 passed. `yarn test:unit` (frontend): 361 files passed, 1 skipped; 9962 tests passed, 33 skipped.
- `yarn vitest run src/lib/server/analytics src/lib/server/http src/routes/api/usage` after the relay switch: 239 passed; `relay.test.ts` unchanged (`git diff --stat 5df4e2151 -- …/relay.test.ts` empty); `async function readBody` count 0; `readCappedBody(request, MAX_BODY_BYTES)` count 1.
- `yarn check`: 3270 files, 0 errors, 0 warnings. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0. `yarn format:check`: only `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md` warns, a file this phase does not touch (pre-existing at `5df4e2151`; out of scope).
- `bash -n tests/scripts/e2e-run.sh`: OK. `shellcheck`: not installed.
- `cd tests && npx playwright test --list --project client-error-reporting --reporter=list | grep -c client-error-reporting.spec` → 5; the full list counts the spec only in `client-error-reporting`; total listed 781 tests in 143 files.
- Reporter grep (`location.(href|search|hash)|document.cookie|navigator.userAgent|page.url|page.params`) → 0; `credentials: 'omit'` → 1.
- `git diff 5df4e2151 -- apps/frontend/src/hooks.client.ts | grep -c '^-[^-]'` → 0 (additions only: the `func-style` disable header, which lint requires, two imports, two exports). `hooks.server.ts` unchanged.
- Planning-id hygiene grep over `apps/frontend/src tests` added lines: no output.

## Deferred E2E

**Made on the merged wave B tree (2026-12-02, HEAD `5eeccd496`), see `evidence/204-03-e2e.md`:** red `tests/e2e-runs/waveB-204-03-red` (hooks wiring of `e9ae2c8ed` reverted in the working tree) 5/5 failed on the missing POST; green `tests/e2e-runs/waveB-204-03-green` 5/5 passed, 7 `Client error` lines in its dev server log. Covering run: `tests/e2e-runs/waveB-201fix-perm-closed-2` (872/872).

Per the wave B rules no E2E was run in the phase worktree. What the orchestrator was to run on the merged tree:

1. Red half (on a tree with the spec but without the hooks wiring, e.g. `c0793d7d8` or the merged tree with `hooks.client.ts` reverted to its pre-`e9ae2c8ed` content): `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-03-red --no-db-reset --no-watch --project client-error-reporting`. Expected: setup projects green; all 5 tests fail after their hydration waits on the missing POST (`waitForResponse` timeout inside the `toPass`). If not made, record the red half as not shown.
2. Green: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-03-green --no-db-reset --no-watch --project client-error-reporting` → 5 passed, 0 failed, 0 did not run. Record one probe line from its `devserver.log` and `grep -c '"msg":"Client error"'` of it.
3. Covering run: the phase-close full run (204-04, D14), since `hooks.client.ts` runs on every page and the relay switch is driven by the analytics projects.

New spec (needs red then green): `tests/tests/specs/ops/client-error-reporting.spec.ts`. Title pins:
1. `voter app: a thrown error reaches the server log with the build id and route id`
2. `voter app: an unhandled rejection reaches the server log with the build id and route id`
3. `contestant app: a thrown error reaches the server log with the build id and route id`
4. `contestant app: an unhandled rejection reaches the server log with the build id and route id`
5. `the record holds no answer, address, name, token or query string`

Test-count deltas: `client-error-reporting` +5 (new project); every other project +0.

Points for the orchestrator to watch in that run:
- The contestant route id is asserted as `/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]` (`ROUTE.ContestantAppEntityHome`, a key of `PAGEVIEW_ROUTES`); this assumes the stored-session candidate lands on the entity home by the single-entity redirect.
- Test 5's string-reason report (c) is deduplicated by the page's reporter, so a 429 on that one send cannot be retried within the page; a 429 there would fail the test by timeout. Only a suite that exhausts the shared bucket (60 + 1/s) at that moment could cause it.
- The probe windows are written as `client-error-probe` annotations in `results.json` for 204-04's log scan.

## Deviations from Plan

1. **[Rule 2 - Privacy] Engine messages keep only their first line.** The plan's own reporter case (a `TypeError` whose message holds `\n    at Matti Meikalainen (…)`) requires that no part of the body holds the name, but redaction alone leaves the unquoted name in the kept message. `keptMessage` now keeps only the first line (engine messages are single-line), in `scrub.ts`, which both the browser and the server run; a `scrub.test.ts` case pins it. Commit `68daef2fd`.
2. **Reporter shape.** Implemented as the plan's preferred factory `createClientErrorReporter()` returning `{ install, uninstall, reportNavigationError }`, with `installClientErrorReporter`/`reportNavigationError` as thin wrappers over a lazily created page reporter (the factory reads `window.location.origin` itself rather than taking injected `fetch`/`origin`/`now`; tests stub the global `fetch`).
3. **Imports at the top of `hooks.client.ts`** rather than after the logger block, so ES module ordering and lint hold; still additions only. The `func-style` disable header was added because lint failed without it (2 errors).
4. **E2E runs deferred** (wave B rules), see above.

## Known Stubs

None.

## Self-Check: PASSED
