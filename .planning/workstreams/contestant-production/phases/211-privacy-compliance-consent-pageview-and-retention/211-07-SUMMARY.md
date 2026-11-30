---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 07
subsystem: analytics
tags: [privacy, analytics, consent, view, tracking, e2e]
requires:
  - "211-03: the `view` wire event in the vocabulary and the relay"
  - "211-04: the server-side pageview count"
  - "211-05: the view machinery names (startView, takeView, ViewDraft)"
provides:
  - "trackingService: startView times a view only while maySendEvents; refreshView (start at a grant, drop view and buffer at a refusal); submitAllEvents sends nothing when events may not be sent"
  - "batchBuilder: buildBatch({ view, viewEvent?, events, ... }) puts a `view` event first, with the visit id of a non-sensitive event"
  - "viewTracker.clear()"
  - "sendPolicy without maySendPageview"
  - "root layout lifecycle listeners gated on maySendEvents(appCtx.analyticsPolicy.current)"
  - "relayCapture: reachEveryFlushPoint, expectNoRelayRequest, describeBatches (request-barrier absence check)"
affects: [211-08, 211-09, 211-10, 211-11, 211-12, 211-13]
tech-stack:
  added: []
  patterns:
    - "Absence of a relay send asserted after a same-origin barrier request, on a hydrated document"
    - "Consent change = resetAllEvents, refreshView, then track the grant"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts
    - apps/frontend/src/lib/contexts/app/tracking/viewTracker.ts
    - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.type.ts
    - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
    - apps/frontend/src/lib/contexts/app/appContext.type.ts
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/routes/layout.tracking.svelte.test.ts
    - tests/tests/fixtures/shared/relayCapture.fixture.ts
    - tests/tests/specs/voter/voter-pageview-only.spec.ts
    - tests/tests/specs/voter/analytics-privacy.spec.ts
    - tests/tests/specs/voter/voter-prefs-tracking.spec.ts
    - tests/tests/specs/voter/voter-tracking-consent-free.spec.ts
    - tests/tests/specs/voter/analytics-gpc.spec.ts
    - tests/tests/specs/contestant/contestant-terms-tracking.spec.ts
    - tests/tests/deployed/voter.smoke.ts
    - tests/playwright.config.ts
    - tests/README.md
decisions:
  - "refreshView is on the TrackingService type but withheld from AppContext (Omit), like visitId: only setDataConsent calls it, straight off the producer"
  - "takeView keeps its single take per view: a view's `view` event goes out at its first flush only"
  - "The `view` event carries the visit id when mayAttachVisitId allows it on a non-sensitive event (gated + memory, free + memory)"
  - "PRIV-01 and PRIV-02 stay open: plan 08 removes the client pageview (which still carries a duration) from the vocabulary and the relay, and closes them"
metrics:
  duration: "~35 min"
  completed: "2026-11-30"
  tasks: 3
  commits: 9
---

# Phase 211 Plan 07: The browser sends nothing before the choice Summary

The browser no longer sends a pageview. It times a view, and sends that view's duration-bearing `view` event, only while events may be sent: consent granted (or `free` mode), with `trackEvents` on and no Global Privacy Control. Before that, the root layout registers no `visibilitychange`, `pagehide` or `pageshow` listener. A grant starts the view current at that moment, so its duration counts from the grant. A refusal drops the view and the event buffer.

## End of the intermediate double counting

**The double counting that plan 04 began ends here.** Since plan 04, each page load was counted twice: once by the server and once by the browser's client `pageview`. From commit `0773958a5` on, the browser sends no `pageview`, so only the server counts pageviews. Plan 08 then removes the client `pageview` from the vocabulary and the relay.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 3 (red half first) | Analytics E2E specs: no relay request before the choice, `view` after it | `2fdce8fe1` (red spec rewrite), `1fcf03782` (two assertion fixes found in the green run), `c75e80b12` (config/README text) |
| 1 | Policy, view tracker, batch builder and tracking service send nothing without consent | `daf80b2a0` (test, red), `0773958a5` (feat), `727d4db8a` (style), `ddfea296c` (fix, see deviations) |
| 2 | Root layout lifecycle listeners only while events may be sent | `0f02a4bba` (test, red), `765de3b77` (feat) |

Task 3's spec commit landed first, as the plan requires, and its red runs were made against the tree before Tasks 1 and 2.

## What changed

- **`sendPolicy.ts`:** `maySendPageview` is removed. The module docblock and `maySendEvents` say that the browser never sends a pageview and that every send needs `maySendEvents`. The test asserts the absence twice: at runtime (`Object.keys` of the module namespace) and in the types (`@ts-expect-error`).
- **`viewTracker.ts`:** adds `clear()`. `takeView` is unchanged: one take per view.
- **`batchBuilder.ts`:** the input `pageview` is replaced by `viewEvent` (a `ViewDraft`). That draft becomes `{ name: 'view', ago: 0, attributes: { params, duration } }`, placed first and never dropped by the caps. It carries the visit id under `mayAttachVisitId({ sensitive: isSensitiveEvent('view') })`, which is false.
- **`trackingService.svelte.ts`:**
  - `startView` records the last `{ routeId, params }`. It starts a view only when `maySendEvents` holds, and clears the tracker otherwise.
  - `refreshView` is a new arrow field. When sending is allowed and no view is current, it starts one for the last route. When sending is not allowed, it clears the view and the buffer.
  - `submitAllEvents` empties the buffer. It returns when there is no view, and then when events may not be sent. Otherwise it sends the view's draft and the events.
  - The type now has eight own-enumerable members.
- **`appContext.svelte.ts`:** `setDataConsent` now runs `resetAllEvents`, then `refreshView`, then tracks `dataConsent_granted` (on a grant), so the grant rides the first batch of the refreshed view. `appContext.type.ts` uses `Omit<TrackingService, 'refreshView'>`, and the forward list stays as it was.
- **`+layout.svelte`:** `const eventsAllowed = $derived(maySendEvents(appCtx.analyticsPolicy.current))` gates the lifecycle `$effect`. The tracking comments now describe the server count and the consent gate.

## Verification

- **Unit tests:** `yarn workspace @openvaa/frontend test:unit` passes: 15 212 passed, 33 skipped. The new tracking cases were each seen failing first: 15 in `trackingService`, 12 in batchBuilder/sendPolicy/viewTracker, 3 in the appContext consent wiring, 2 in `layout.tracking`, and 1 for the server flush. `yarn test:unit` at the root passes (27/27 tasks).
- **Typecheck and lint:** `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings. `yarn lint:check` exits 0. `yarn build` passes (14/14).
- **Acceptance greps:**
  - `rg "maySendPageview|takePageview|name: 'pageview'"` over the production sources of `lib/contexts` finds nothing.
  - `refreshView` is present in `trackingService.svelte.ts`, `trackingService.type.ts` and `appContext.svelte.ts`.
  - `maySendEvents(appCtx.analyticsPolicy.current)` is in `+layout.svelte`, and `analyticsActive` is not.
  - `voter-pageview-only.spec.ts` has no `'pageview'`.

### E2E

Each run used `flock -o tests/e2e-runs/.stack-run.lock` (the orchestrator's override of the stack lock) with `--no-db-reset --no-watch`. Every run had 0 preflight failures, no void marker, and a shared-stack restore that ended ok.

**Red runs,** on the tree with the spec commit and without Tasks 1 and 2:

| Project | Run dir | Result |
| ------- | ------- | ------ |
| voter-pageview-only | `tests/e2e-runs/211-07-red-voter-pageview-only` | exit 1. It failed for the intended reason: 6 batches of client `pageview` reached `/api/usage` with `trackEvents` off. |
| analytics-default-standalone | `tests/e2e-runs/211-07-red-analytics-default-standalone` | exit 1. 5 failed (Contestant/Admin/voter sends before the choice, no `view`, `pageview` at page leave, pageviews before a choice and after a decline, the Contestant grant). 6 did not run behind them, in serial describes. 18 passed. |

**Green runs:**

| Project | Run dir | Result | Count on this branch (`--list`) | Delta from this plan |
| ------- | ------- | ------ | -------------------------------- | -------------------- |
| voter-pageview-only | `tests/e2e-runs/211-07-voter-pageview-only-2` | exit 0, 3 passed | 3 (setup, 1 test, teardown); 1 test in full3 | 0 |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `tests/e2e-runs/211-07-analytics-default-standalone-2` | exit 0, 29 passed | 29 (28 in 211-05) | **+1** |
| analytics-consent-free (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | `tests/e2e-runs/211-07-analytics-consent-free` | exit 0, 7 passed | 7 | 0 |
| voter-journey | `tests/e2e-runs/211-07-voter-journey` | exit 0, 4 passed | 4 (2 tests + setup/teardown), same as full3 | 0 |

The voter-pageview-only and analytics-default-standalone runs above are the second green attempts. The first attempts, `211-07-voter-pageview-only` (exit 6, a preflight HTTP 500) and `211-07-analytics-default-standalone` (exit 1, 2 failed and 2 did not run), found the defects listed under the deviations. Both are fixed, and the runs after the fixes are green.

**The +1:** the full-run project `voter-prefs-tracking` runs the same four spec files, so it gets the same +1. It was not run on its own, because it pulls the whole perm chain. The plan names `analytics-default-standalone` as its stand-in, and the phase-end full run (211-13) covers it. In `analytics-privacy.spec.ts`, the old test "pageviews are sent for all three apps" became two tests:
- "nothing is sent to the relay before the choice, in the Contestant, Admin and voter apps"
- "after the grant the voter app sends a view with its duration, and no batch holds a pageview"

**Title pins** (renamed or new; old title first):
- voter-pageview-only: "only pageviews without an id are sent, and no consent prompt appears" became "the browser sends nothing to the relay, and no consent prompt appears".
- analytics-privacy: "pageviews are sent for all three apps" became the two titles above.
- voter-prefs-tracking.spec: "before a choice and after a decline only pageviews are sent, with no id, and the declined prompt does not open again" became "before a choice and after a decline nothing is sent, and the declined prompt does not open again".
- analytics-gpc: "the same first steps show the prompt and send to the relay" became "the same first steps show the prompt, and a grant sends to the relay".
- voter-tracking-consent-free: "no prompt is shown" became "no prompt is shown, and each view is sent with its duration".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A flush after a server render read `page.data` outside the request**
- **Found during:** Task 3's first green run of voter-pageview-only. The dev server answered HTTP 500, so the preflight failed with exit 6.
- **Issue:** the root layout's `onDestroy(() => submitAllEvents())` also runs after a server render. Task 1's `submitAllEvents` read the send-policy input (`page.data` through the projection) before checking for a view. That read throws "Can only read 'page.data' on the server during rendering".
- **Fix:** check for a view first, as the code did before; a view exists only while events may be sent. A regression test, "a flush with no view reads no send-policy input", uses a projection handle that throws when read. It was seen failing first.
- **Files modified:** `trackingService.svelte.ts`, `trackingService.svelte.test.ts`
- **Commit:** `ddfea296c`

**2. [Rule 1 - Bug] The GPC spec's control waited for a send before any choice**
- **Found during:** Task 3's first green run of analytics-default-standalone.
- **Issue:** `analytics-gpc.spec.ts` (not in the plan's file list, but in the project) had a control without the signal that expected a batch before any choice. The browser no longer sends one.
- **Fix:** the control grants through the prompt, then waits for the batch. Its docblock and title say so.
- **Files modified:** `tests/tests/specs/voter/analytics-gpc.spec.ts`
- **Commit:** `1fcf03782`

**3. [Rule 1 - Bug] My own new assertion compared view ids with the answer's**
- **Found during:** the same run.
- **Issue:** voter-prefs-tracking's grant test required every `view` to carry the answer's visit id. The view of the privacy page belongs to an earlier document, which has its own visit id.
- **Fix:** each view must carry a UUIDv7 visit id and a numeric duration.
- **Commit:** `1fcf03782`

**4. [Rule 3 - Blocking] Adding `refreshView` to `TrackingService` would have forced every context to forward it**
- **Issue:** `AppContext` is `... & TrackingService`.
- **Fix:** `Omit<TrackingService, 'refreshView'>` in `appContext.type.ts` (one line, outside the plan's file list). The appContext spread test now asserts that `refreshView` is withheld and checks the call order `resetAllEvents, refreshView, track`. The `appContext.dataConsent` stub gained `refreshView`.
- **Commit:** `0773958a5`

**5. Text kept consistent:** the comments of the `voter-pageview-only` and `voter-prefs-tracking` projects in `tests/playwright.config.ts`, and the `voter-pageview-only` row of `tests/README.md`, described client pageviews. They now describe the current behaviour (`c75e80b12`). The docs site's analytics pages still describe the client pageview; plan 13 owns them.

## Notes for later plans

- **Plan 08:** the relay still accepts a client `pageview`, which carries a duration, from any client. Removing it closes PRIV-01, and with it PRIV-02's last gap, so plan 08 should mark both requirements complete. `analytics-privacy.spec.ts`'s page-leave batch already uses a `view` event.
- **Plan 09:** the Admin App still reads the voter app's choice (`consentPreferenceKey`). After a voter grant, Admin pages therefore send `view` events. `analytics-privacy` asserts zero sends from the Admin App only before any choice, so it keeps passing when plan 09 gives the Admin App its own key.
- **Absence checks:** `relayCapture.fixture.ts` now has `expectNoRelayRequest(page, capture, message)`. It hides and shows the tab, dispatches `pagehide`, then waits for a barrier `fetch('/favicon.png?relay-barrier=…')`. Call it only on a hydrated page.

## Known Stubs

None.

## Threat Flags

None. No new endpoint or trust-boundary surface. T-211-22, T-211-23 and T-211-24 are mitigated, and their unit and E2E tests are listed above.

## Self-Check: PASSED

- All modified files exist. Commits `2fdce8fe1`, `daf80b2a0`, `0773958a5`, `727d4db8a`, `0f02a4bba`, `765de3b77`, `ddfea296c`, `1fcf03782` and `c75e80b12` are in `git log`.
- The red and green run directories listed above exist under `tests/e2e-runs/`.
