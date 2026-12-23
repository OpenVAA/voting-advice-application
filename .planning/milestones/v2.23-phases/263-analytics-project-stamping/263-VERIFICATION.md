---
phase: 263-analytics-project-stamping
verified: 2026-12-13T16:25:42Z
status: passed
score: 6/6 must-haves verified
overrides_applied: 0
---

# Phase 263: Analytics Project Stamping Verification Report

**Phase Goal:** One shared analytics destination can tell every event's project and host apart, and no client can lie about either.
**Verified:** 2026-12-13T16:25:42Z
**Status:** passed
**Re-verification:** No, initial verification
**Tree verified:** `feat/multi-tenant-foundations` at `252d5d765` (the E2E tip `363314e97` plus one commit that touches `.planning/` only)

## Goal Achievement

### Observable Truths

Roadmap success criteria 1 to 3, merged with the truths of `263-01-PLAN.md`.

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Every event the relay forwards carries `openvaa.project` and `openvaa.host`, set on the server (SC 1) | VERIFIED | `AnalyticsEvent.project` and `.host` are required members (`apps/frontend/src/lib/analytics/analyticsEvent.type.ts:16-18`). `buildEvent` sets both in the pageview branch and the other branch (`apps/frontend/src/lib/server/analytics/relay.ts:145-146`, `:155`). Both mappers write them after the attribute spread (`providers/posthog.ts:52-55`, `apps/frontend/src/lib/analytics/mappers/toLogRecord.ts:22-25`). No other non-test file builds an `AnalyticsEvent` (only `relay.ts` and `clientErrors/toExceptionEvent.ts`). Observed in a real run: 2071 lines of `tests/e2e-runs/264-full/devserver.log` carry `"openvaa.project":"00000000-0000-0000-0000-0000000000e2"` and `"openvaa.host":"localhost:5273"`. |
| 2 | A client-sent `openvaa.project` or `openvaa.host` does not reach the provider (SC 2, in the accepted reading: dropped by the strict vocabulary, not rewritten) | VERIFIED | As an event attribute the event is dropped and the planted value is in no queued event and no log call (`relay.test.ts:793-800`). As an envelope member the request is refused with 400 (`relay.test.ts:807-814`; `BatchSchema` is `z.strictObject`, `apps/frontend/src/lib/analytics/batch.schema.ts:19`). Second layer: if an attribute of that name did reach a mapper, the envelope value wins, proven by my mutation (attributes spread last) failing `posthog.test.ts` and `toLogRecord.test.ts` "writes the envelope app, project and host whatever the attributes hold under those names". |
| 3 | A test sends an event from each of two projects and finds each stamped with its own project, and fails with the stamp removed (SC 3) | VERIFIED | `relay.test.ts:613-755` runs three interleaved requests of two projects through one queue and one flush, at the PostHog provider and the log provider. I removed the stamp in memory and reran: see Mutation results. |
| 4 | The stamp is taken per request, never from a module-level value and never at flush | VERIFIED | `requestStamp(origin)` is called inside `handleUsageRequest` (`runtime.ts:51-53`) and inside the `forward` callback of each client error request (`clientErrors/runtime.ts:36-39`); `stamp.ts:23-25` reads `constants.PUBLIC_PROJECT_ID` inside the function. The queue and providers only read `event.project`/`event.host`. Hoisting the call to module scope fails the tests (mutations `stampCaptured`, `runtimeCaptured`, `clientErrorCaptured`). |
| 5 | The client error runtime's `$exception` event carries the same stamp | VERIFIED | `toExceptionEvent.ts:47-48` copies `stamp.project` and `stamp.host`; mutation `exceptionNoStamp` fails `toExceptionEvent.test.ts` and `clientErrors/runtime.test.ts`. |
| 6 | A single-project deployment behaves as before; the phase closes on a green full E2E run | VERIFIED | `tests/e2e-runs/264-full/results.json`: 1034 expected, 0 unexpected, 0 skipped, 0 flaky; `exit` 0, `wrapper-exit` 0, `head` `363314e97`, no `VOID-host-suspend.txt`, clean `worktree-status.txt`. `264-full-consent-free`: 7 expected, 0 unexpected. |

**Score:** 6/6 truths verified

### Mutation results (run by the verifier)

In-memory source mutations through a Vite `transform` plugin in a scratch config; no file of the tree was changed. Command: `vitest run src/lib/server/analytics src/lib/server/clientErrors src/lib/analytics` in `apps/frontend`. Unmutated: 20 files, 678 passed.

| Mutation | Result |
| --- | --- |
| `posthog.ts`: the two stamp lines deleted | 7 failed, among them `relay.test.ts` "through the PostHog provider > every event arrives with the project and host of its own request" |
| `toLogRecord.ts`: the two stamp lines deleted | 39 failed, among them the log-provider two-project case |
| `relay.ts`: `project, host` dropped from the pageview branch | 8 failed (`relay: the events it builds`, both two-project cases) |
| `relay.ts`: `project, host` dropped from the other branch | 8 failed |
| `posthog.ts`: attributes spread after the envelope | 1 failed, the forged-attribute case |
| `toLogRecord.ts`: attributes spread after the envelope | 1 failed, the forged-attribute case |
| `stamp.ts`: project captured in a module constant | 5 failed in `stamp.test.ts`, among them "reads the configured project on every call" |
| `runtime.ts`: stamp captured at module load | 1 failed, "asks for the stamp on every request" |
| `clientErrors/runtime.ts`: stamp captured at module load | 1 failed, "gives the event of each report the project and host asked for on that request" |
| `toExceptionEvent.ts`: stamp blanked | 2 failed |

Every mutation was killed.

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `apps/frontend/src/lib/server/analytics/stamp.ts` | `EventStamp`, `requestStamp(origin)` | VERIFIED | 25 lines, imported by `runtime.ts:10` and `clientErrors/runtime.ts:8` |
| `apps/frontend/src/lib/server/analytics/stamp.test.ts` | normalisation, host, per-call read | VERIFIED | 4 cases, green |
| `apps/frontend/src/lib/analytics/analyticsEvent.type.ts` | required `project`, `host` | VERIFIED | `:16`, `:18` |
| `apps/frontend/src/lib/server/analytics/providers/posthog.ts` | `openvaa.project`, `openvaa.host` on each item | VERIFIED | `:54-55`, after `...event.attributes` |
| `apps/frontend/src/lib/analytics/mappers/toLogRecord.ts` | the same on each log record | VERIFIED | `:24-25` |
| `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md` | envelope description | VERIFIED | `:23` names the project and the host of the origin; `:83` the strict vocabulary |
| `.claude/skills/openvaa-review/references/lenses/analytics.md` | criterion `anl-envelope` | VERIFIED | `:15` |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `routes/api/usage/+server.ts:14` | `runtime.ts` | `handleUsageRequest(request, url.origin)` | WIRED | |
| `runtime.ts:52` | `stamp.ts` | `...requestStamp(origin)` per request | WIRED | |
| `routes/api/client-error/+server.ts:12` | `clientErrors/runtime.ts:37` | `requestStamp(origin)` inside `forward` | WIRED | |
| `relay.ts:114` | queue | `enqueue(batch.events.map(buildEvent))` | WIRED | |
| `posthog.ts:54`, `toLogRecord.ts:24` | `event.project`, `event.host` | written below the attribute spread | WIRED | |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Analytics and client-error unit tests | `vitest run src/lib/server/analytics src/lib/server/clientErrors src/lib/analytics` | 20 files, 678 passed | PASS |
| Stamped lines in a real run | `grep -c '"openvaa.project":"…00e2"' tests/e2e-runs/264-full/devserver.log` | 2071, every one with `"openvaa.host":"localhost:5273"` | PASS |
| Full E2E on the integrated tip | `tests/e2e-runs/264-full/results.json` | 1034 expected, 0 unexpected | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| ANL-01 | 263-01, 263-02 | The relay stamps every event with `openvaa.project` and `openvaa.host` on the server; a client-sent value is overwritten; a test proves two projects | SATISFIED | Truths 1 to 5. "Overwritten" is met in the accepted reading: a forged value is dropped before the queue, and the mappers write the envelope last. |

No orphaned requirement: `REQUIREMENTS.md:340` maps only ANL-01 to this phase.

### Anti-Patterns Found

None in the files this phase changed. No `TBD`, `FIXME`, `XXX`, `TODO` or placeholder in `stamp.ts`, `relay.ts`, `runtime.ts`, `posthog.ts`, `toLogRecord.ts`, `toExceptionEvent.ts` or `clientErrors/runtime.ts`.

### Notes (not gaps)

1. **`openvaa.host` is the server's own value only where `ORIGIN` is set.** The host is `new URL(url.origin).host` (`stamp.ts:24`). On a deployment `ORIGIN` is required (`infra/modules/frontend-service/task-environment.json:22-25`), so the host is fixed. Without `ORIGIN` (the local dev server, and the E2E run, which shows `localhost:5273`) the origin is derived from the request's `Host` header, so a non-browser client that forges both `Host` and `Origin` passes the same-origin check and chooses the stamped host. Phase 265 moves the origin to `HOST_HEADER`/`PROTOCOL_HEADER`; from then on the stamp is as trustworthy as that header, which is Phase 264's edge function plus the load balancer's origin-secret rule.
2. **The project is read per call from `constants`, which is itself an eager module object** (`apps/frontend/src/lib/utils/constants.ts:14`). In `single` mode that is one value per process by design; the per-call read in `stamp.ts` is the seam Phase 265 reroutes. The roadmap states this dependency.
3. **Plan 263-02 deviation:** the three targeted runs (`voter-pageview-only`, `client-error-reporting`, `voter-prefs-tracking`) were not made separately; the full run on the integrated tip covers them.
4. **`yarn test:unit` is red on this branch for an unrelated reason:** `apps/frontend/src/lib/components/labelWrap.test.ts` fails ("is not copied into any component as a utility beside `label`"). No commit since the base `a3e7cdd7f` touches the files it names; it is logged in Phase 264's `deferred-items.md`. It is a unit test, not an E2E test, and not this phase's.

### Human Verification Required

None. A real PostHog destination was not observed; the batch item shape is unchanged apart from two added properties, and the log provider's output was observed in a real run.

### Gaps Summary

No gaps. The stamp is set per request by both producers, written last by both mappers, a browser's value is dropped by the strict vocabulary or refused with 400, and each of ten source mutations that removes or weakens the stamp fails the suite.

---

_Verified: 2026-12-13T16:25:42Z_
_Verifier: Claude (gsd-verifier)_
