---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 03
subsystem: analytics
tags: [privacy, analytics, vocabulary, relay, posthog, view]
requires: []
provides:
  - "`view` member of EventSchema: COMMON (ago, optional visitId), attributes { params, duration }; not sensitive"
  - "TrackingEventName excludes 'view' (and 'pageview'): only the tracking service builds it"
  - "relay rebuilds a view from the batch route id and locale, allowedPageviewParams and coarseDuration; visit id via keptVisitId"
  - "posthog maps a view like other events: its visit id is distinct_id and $session_id"
  - "docs event catalogue row for `view`"
affects: [211-04, 211-05, 211-07, 211-08, 211-13]
tech-stack:
  added: []
  patterns:
    - "One `viewAttributes` builder shared by the client pageview and the view in the relay"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/analytics/events.schema.ts
    - apps/frontend/src/lib/analytics/events.schema.test.ts
    - apps/frontend/src/lib/analytics/events.fixtures.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingEvent.type.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingEvent.type.test.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/relay.test.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.test.ts
    - apps/frontend/src/lib/server/analytics/providers/log.test.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
decisions:
  - "The relay's view record carries routeId and locale from the batch envelope beside params and duration, exactly as the client pageview's record does, so the two differ only in the visit id"
  - "A view keeps its visit id under the same keptVisitId rule as every non-sensitive event (memory mode, current UUIDv7; kept in free mode)"
metrics:
  duration: "~35 min"
  completed: 2026-11-30
---

# Phase 211 Plan 03: The duration-bearing `view` event Summary

A non-sensitive `view` event (visible duration plus allowlisted route params, visit id when the modes allow) joins the closed vocabulary, the relay and the providers additively; the client `pageview` stays admitted unchanged, and `track()` cannot emit either.

## What was done

- **Vocabulary** (`events.schema.ts`): strict `view` member with `...COMMON` and `attributes: { params: PageviewParamsSchema, duration: int >= 0 }`, TSDoc "the visible time a consenting visitor spent on one view, sent only when events may be sent". Not in `SENSITIVE_EVENTS`. Module and `SENSITIVE_EVENTS` docblocks updated so they hold with both members. The `pageview` member is unchanged.
- **Client types** (`trackingEvent.type.ts`): `TrackingEventName = Exclude<EventName, 'pageview' | 'view'>`; a `@ts-expect-error` control `track('view', …)` in `trackingEvent.type.test.ts` (svelte-check: 0 errors, 0 warnings, so the directive is used).
- **Fixtures/tests**: a `view` sample with a visit id; rejected twins (non-UUIDv7 visit id, negative/fractional/missing duration, extra attribute, nine params, a param value with a space); an explicit accept test with and without a visit id; `isSensitiveEvent('view')` is false.
- **Docs catalogue**: `eventCatalogue.test.ts` requires one row per vocabulary name, so the analytics page gained a `view` row (consent column `No`, not sensitive). The plan's file list did not name the page; the test required it.
- **Relay** (`relay.ts`): a shared `viewAttributes()` builds `{ routeId, locale, duration: coarseDuration(...), params: allowedPageviewParams(...) }` for both the client pageview and the view; the view then goes through `keptVisitId`. Docblock "What it keeps" rewritten in present tense for both.
- **PostHog** (`posthog.ts`): no logic change was needed (only `pageview` is special-cased); its TSDoc now says a view keeps the visit id. Tests pin `distinct_id`/`$session_id` for a view; the log provider test pins one line with attributes and `session.id`.

## Verification

- RED first: task 1 (3 failing: fixture/name set, batch sample, view accept); task 2 (3 failing relay tests). The posthog and log tests passed at RED because both providers already map any non-pageview generically; they pin the behaviour.
- `yarn workspace @openvaa/frontend test:unit src/lib/analytics src/lib/server/analytics src/lib/contexts/app/tracking`: 21 files, 1010 tests pass; `noAddressOrAgent.test.ts` 18 pass.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn build`, `yarn lint:check`, `yarn test:unit`, `yarn format:check`: exit 0.
- **Targeted E2E** (relay serves `/api/usage`):
  - `tests/e2e-runs/211-03-standalone`, `PLAYWRIGHT_ANALYTICS_STANDALONE=1 … --project analytics-default-standalone`: exit 0, 28 passed (setup, 26 tests, teardown), no void marker. This opt-in project is not in the last full run (`review-fix-861-889-full3`) and has no earlier local run; the plan changed no spec, so its count delta is 0 by construction.
  - `tests/e2e-runs/211-03-pageview-only`, `--project voter-pageview-only`: exit 0, 3 passed (setup, 1 test, teardown), no void marker. Against `review-fix-861-889-full3`: 1 → 1 (delta 0). No titles changed.

## Commits

- `c6a0a6f82` test(211-03): specify the view event of the vocabulary
- `94d55a837` feat(211-03): add the duration-bearing view event to the vocabulary
- `c03dd075c` test(211-03): specify how the relay and the providers carry a view
- `d70259af1` feat(211-03): rebuild the view in the relay and forward it with its visit id
- `a47af8a50` style(211-03): format the view row of the event catalogue

## Deviations from Plan

- **[Rule 3 - Blocking] Docs catalogue row:** `eventCatalogue.test.ts` fails without a row for each vocabulary name, so `apps/docs/.../analytics/+page.md` got a `view` row (the plan anticipated "a doc row it checks"). The repo-root Prettier left the row unpadded; the docs workspace's Prettier fixed it in `a47af8a50`.
- **Stack lock:** per the orchestrator's override, E2E runs used `flock -o tests/e2e-runs/.stack-run.lock` rather than `flock tests/e2e-runs/.stack.lock`.
- **posthog.ts:** only its TSDoc changed; the mapping already treated a view as an ordinary event.

## Known Stubs

None. The browser does not send `view` yet: plan 07 switches it, and plan 08 removes the client `pageview` from the vocabulary and the relay (and its catalogue row).

## Requirements

PRIV-02 is **not** ticked: this plan adds the event; the server-counted pageview (04) and the browser switch to `view` (07/08) complete it.

## Self-Check: PASSED

- FOUND: all modified files listed above
- FOUND: commits c6a0a6f82, 94d55a837, c03dd075c, d70259af1, a47af8a50
