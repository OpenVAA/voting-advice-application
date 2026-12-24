---
phase: 221-video-audit-and-player-rework
plan: 03
subsystem: frontend/client-errors, frontend/testing
tags: [video, client-error-reporting, jsdom, testing]
requires: []
provides:
  - "reportClientError(error, kind = 'rejection') — caught errors through the page reporter"
  - "toReportableMediaError(mediaError) — code-named, message-free Error"
  - "lib/testing/media.ts — stubMediaPlayback, setVideoDimensions, rejectWith"
affects: [221-09, 221-10, 221-11, 221-12, 221-13]
tech-stack:
  added: []
  patterns:
    - "caught errors reuse the page reporter singleton (pageReporter ??= createClientErrorReporter())"
key-files:
  created:
    - apps/frontend/src/lib/testing/media.ts
  modified:
    - apps/frontend/src/lib/clientErrors/reporter.ts
    - apps/frontend/src/lib/clientErrors/reporter.test.ts
    - apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts
decisions:
  - "221-03: caught errors are reported under the existing kinds 'error' / 'rejection'; CLIENT_ERROR_KINDS stays closed"
  - "221-03: media errors are reported as MediaErrAborted/Network/Decode/SrcNotSupported by code, MediaErrNoSource for no MediaError, MediaErrUnknown otherwise, never with a message"
metrics:
  duration: 15 min
  completed: 2026-12-13
  tasks: 3
  files: 4
---

# Phase 221 Plan 03: Client error relay entry point and shared media stub Summary

`reportClientError` and `toReportableMediaError` let the player report what it catches through the existing `/api/client-error` relay. The errors get the same scrubbing, AbortError drop, fingerprint dedup and per-page cap as unhandled ones, and a media error's message never leaves the browser. The shared jsdom stub `lib/testing/media.ts` replaces the Layout test's inline prototype block.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | reportClientError and toReportableMediaError (TDD) | `e92131991` (RED), `d729c70ef` (GREEN), `57777e57e` (typecheck fix) |
| 2 | Shared jsdom media stub, used by the Layout test | `5953fd707` |
| 3 | Gates and the targeted client-error-reporting run | (runs only) |

## What was built

- `ClientErrorReporter.reportCaught(error, kind)` calls the inner `report(kind, error, page.route.id)`. The exported `reportClientError(error, kind = 'rejection')` sends through the page reporter singleton.
- `toReportableMediaError` uses a frozen static table for codes 1–4. `null`/`undefined` returns `MediaErrNoSource` and any other code returns `MediaErrUnknown`. It returns `Object.assign(new Error(), { name })`, so the message is empty. Every name matches `ERROR_TYPE_PATTERN`, and because none is an engine type the scrubber drops the message anyway.
- `clientErrorReport.ts` is unchanged (`git diff --quiet` passes), so `CLIENT_ERROR_KINDS` is still `['error', 'rejection', 'navigation']`.
- `lib/testing/media.ts`:
  - `stubMediaPlayback({ play? })` returns a restore function.
  - `setVideoDimensions(el, w, h)` sets per-instance configurable getters and dispatches `loadedmetadata`.
  - `rejectWith(name)` returns a `play` stub that rejects with `new DOMException(name, name)`.
- `Layout.svelte.test.ts` uses `stubMediaPlayback()` in `beforeAll` and the restore function in `afterAll`. It has the same 12 tests as before. `grep -c "\.catch()"` returns 0.

## Verification

- Frontend clientErrors suite: 103 passed. Before this plan it had 87, so 16 cases are new: 6 `reportClientError` and 10 `toReportableMediaError`. The media-error case asserts that the body contains neither `cdn.example` nor `token`.
- `yarn test:unit`: 27/27 tasks green, run after `openvaa-stack-up`. The first attempt, made with the stack down, failed only in the dev-seed DB integration test.
- `yarn lint:check`: exit 0.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- Targeted E2E run:
  - Run dir: `tests/e2e-runs/221-03-client-error-reporting`
  - Head: `57777e57e`
  - `wrapper-exit` 0, no `VOID-host-suspend.txt`
  - 9 passed, 0 failed, 0 did not run. This is the 5 `client-error-reporting` tests plus the base setup and teardown chain.
  - `client-error-reporting` count: 5, the same as `218-full` (5). **Delta 0**, and no title pins changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] svelte-check rejected the MediaError-like test fixtures**
- **Found during:** Task 3 (the `frontend check` gate)
- **Issue:** The excess-property check fails on the object literal `{ code, message }` passed to a `{ code?: number }` parameter. Vitest does not typecheck, so it passed there.
- **Fix:** The fixtures are now passed through a local variable. The test assertions did not change.
- **Files modified:** apps/frontend/src/lib/clientErrors/reporter.test.ts
- **Commit:** 57777e57e

**2. [Rule 3 - Lint] `import()` type annotation in the test helper**
- The helper's type is now `import type * as … from './reporter'`, an ESLint `consistent-type-imports` fix. It went into the GREEN commit.

Additions beyond the plan:
- `StubMediaPlaybackOptions` is exported as a named type for the `stubMediaPlayback` option.
- `reportClientError` also has a test that checks the `'rejection'` default.

## TDD Gate Compliance

The RED commit `e92131991` (`test(...)`) comes before the GREEN commit `d729c70ef` (`feat(...)`). All 16 new cases failed at RED.

## Requirements

This plan contributes to VIDEO-05 and VIDEO-02 but does not close them. Nothing was ticked in REQUIREMENTS.md, because the player wiring comes in plans 09–13.

## Known Stubs

None.

## Self-Check: PASSED
