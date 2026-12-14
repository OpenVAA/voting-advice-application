---
phase: 267-per-project-settings-and-admin-contact
plan: 07
subsystem: frontend
tags: [analytics, relay, client-errors, settings, multi-tenant, docs]
requires:
  - phase: 267-05
    provides: "effectiveModes / effectiveProjection; projectAnalytics.settingsFor (project-keyed memo, 10 s first-read bound, undefined when never read, never rejects)"
provides:
  - "relay(): RelayDeps.settingsFor; after provider none, awaits the project's settings and answers 204 with nothing of the request read when they are undefined or enabled === false; the visit-id rule and the built events use { ...config, ...effectiveModes(config, projectSettings) }"
  - "handleUsageRequest wires settingsFor: projectAnalytics.settingsFor"
  - "handleClientErrorRequest: with provider posthog only, the forward reads the memo after the answer (detached, never rejects) and enqueues the $exception event only when the settings are defined and enabled !== false; the error-stream line is written as before"
  - "docs: per-project analytics keys (analytics page § Per-project settings), env modes as deployment defaults, SMTP_FROM + mail.senderName, four new keys in the developers' app-settings reference"
affects: [267-09, 265]
tech-stack:
  added: []
  patterns:
    - "A server gate on a per-project memo placed before any read of the request, pinned by a recording Proxy over the Request"
    - "A gated forward run as a detached promise so the response never waits on a settings read"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/relay.test.ts
    - apps/frontend/src/lib/server/analytics/runtime.ts
    - apps/frontend/src/lib/server/analytics/runtime.test.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.test.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
decisions:
  - "The client-error runtime reads the provider from `#lib/server/analytics/env.ts` (`analyticsConfig.provider !== 'posthog'` returns before the stamp, the event and the settings read), so a `log` or `none` deployment makes no settings read."
  - "The client-error forward builds the event first and reads the settings only for a report that yields an event (a route of the apps)."
  - "The relay's off-check test wraps a real Request in a Proxy that records every member read and throws on the body members; it asserts no member at all is read (stronger than body-only), with a control case on the switch on."
requirements-completed: []  # CFG-02, CFG-03, CFG-04: server halves done here; plan 09's full run closes them
metrics:
  duration: "about 1 h 15 min (of which about 50 min E2E)"
  completed: 2026-12-14
---

# Phase 267 Plan 07: the relay and client errors follow the project's analytics switch and modes Summary

The server now enforces each project's stored analytics settings. Before the relay reads anything of a usage request, it awaits the project-keyed memo. For a project with `analytics.enabled` false, or one whose settings have never been read, it answers 204 and keeps nothing, the identifier-free pageview included, without touching the headers or the body. Otherwise it keeps or removes visit ids under the project's stored modes, falling back to the environment's. A project that stores nothing is relayed exactly as before. Client errors follow the same switch: the line is always written to the error stream, but on a PostHog deployment the `$exception` event is queued only for a project whose switch is on. Three docs pages describe the per-project keys and the environment as the deployment's default.

Plan start: `00e4c6f38`.

## Operator round

Every item at the ★. Q3 (client errors follow the switch) and A10 (fail closed only when no value was ever read; the first read is awaited up to 10 s) are applied as written.

## Tasks

| Task | Commit | What |
|------|--------|------|
| 1 | `881eab7aa` | `RelayDeps.settingsFor`; the gate after provider `none` (line 86) and before `sec-gpc` (line 90); effective config in `buildEvent`/`keptVisitId`; `runtime.ts` passes `settingsFor: projectAnalytics.settingsFor` |
| 2 | `ff278e2ff` | client-error forward gated on the memo (posthog only, detached); docs pages |

## Red-first outputs

- **Task 1, relay.test.ts** (new describe `relay: the project's analytics switch`; the deps helper `call` gained a `settingsFor` argument defaulting to `nothingStored`, `async () => ({})`, also added to the four literal deps objects). Before the change: `7 failed | 64 passed`. Red: on/off (`expected [ Array(1) ] to deeply equal []`), switch-off body untouched (`Error: the body was read`), never-read (`Error: the body was read`), asks for the stamped project (`expected [] to deeply equal [ Array(1) ]`), and the three mode overrides (visitIdMode none, consentMode free, visitIdMode memory over a `none` deployment). Passing before, as intended: the switch-on control of the watched request, the two "storing nothing / only trackEvents" cases (they pin that nothing changes), and "memory and gated, nothing stored". Every existing relay case stayed green. After: 71/71.
- **Task 1, runtime.test.ts:** the new case "hands the relay the process's memo of each project's analytics settings" was run against the committed `runtime.ts` (old copy restored for the run): `AssertionError: expected undefined to be [AsyncFunction Mock]`. After: green.
- **Task 2, clientErrors/runtime.test.ts:** `4 failed | 131 passed`. Red: switch off (`expected [] to deeply equal [ Array(1) ]`, the settings never asked), the nothing-stored control (same), never-read (`expected "vi.fn()" to not be called at all, but actually been called 1 times`), "answers without waiting for the settings" (same). The `log`/`none` cases passed before, as intended (no settings read existed). The existing cases gained an `await settle()` (ten microtask turns) before asserting on `enqueueClientErrorEvents`, and the module mocks of `env.ts` (provider `posthog`) and `projectAnalytics.ts` (`{}`), so each keeps its meaning. After: 135/135.

## Controls

- **Removed relay gate.** The line `if (projectSettings === undefined || projectSettings.enabled === false) return 204;` was deleted in the working copy and `yarn workspace @openvaa/frontend vitest run relay` run: `3 failed | 68 passed`, red on "queues the pageview and the event with the switch on, and nothing with it off", "with the switch off, answers 204 and reads nothing of the request, its body included" and "treats a project whose settings were never read as off". Restored from the saved copy (the file was not yet committed, so `git checkout --` would have dropped the task's edit); then 71/71.
- **Removed client-error `enabled` check.** `if (settings === undefined || settings.enabled === false) return;` became `if (settings === undefined) return;`; `vitest run clientErrors`: `1 failed | 134 passed`, red on "with the switch off, writes the line but queues no event" (`expected "vi.fn()" to not be called at all, but actually been called 1 times`). Restored; 135/135.

## Gates

| Gate | Result |
|------|--------|
| `yarn workspace @openvaa/frontend vitest run clientErrors relay server/analytics/runtime noAddressOrAgent` | 232/232 |
| `yarn test:unit` | frontend 12523 passed, 1 failed: only `labelWrap.test.ts` (known); every other workspace green |
| `yarn workspace @openvaa/frontend typecheck` | 0 errors, 0 warnings |
| `yarn typecheck` | green |
| `yarn lint:check` (comment hygiene, scoped-query guard included) | green after each task |
| `yarn format:check` | green |
| `yarn workspace @openvaa/docs validate:links` | 0 findings |
| Acceptance greps | relay: `provider === 'none'` line 83 < `await settingsFor(` line 86 < `sec-gpc` line 90; `settingsFor: projectAnalytics.settingsFor` in runtime.ts: 1; clientErrors/runtime.ts `settingsFor` 1, `.rpc(`/`PUBLIC_PROJECT_ID` 0; `consentMode` 3 in analytics and 3 in app-settings; `senderName` 1 in environmental-variables |

## Targeted E2E runs (baseline `tests/e2e-runs/266-full`, `266-full-consent-free` for the last)

All four at `ff278e2ff`.

| Run dir | Exit | Void | Run total | Project passed / failed / did not run | Baseline | Delta | Title pin |
|---------|------|------|-----------|------------------|----------|-------|-----------|
| `267-07-voter-pageview-only` | 0 | no | 3 passed | 1 / 0 / 0 | 1 | 0 | passed |
| `267-07-client-error-reporting` | 0 | no | 9 passed | 5 / 0 / 0 | 5 | 0 | passed |
| `267-07-analytics-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | 0 | no | 7 passed (with setup and teardown; baseline run 7) | 5 / 0 / 0 | 5 | 0 | passed |
| `267-07-voter-prefs-tracking` | 0 | no | 854 passed (the perm chain, 45.5 min) | 26 / 0 / 0 | 26 | 0 | passed |

## Deviations from Plan

**1. [Test seam] Removed-gate control restored from a copy, not `git checkout --`**
- The control ran before the task's commit, so `git checkout --` would have reverted the whole task. The working copy was saved and restored instead; `git status --short` afterwards showed only the task's intended edits. The client-error control used the same method.

**2. [Test] "Body untouched" asserts no member read at all**
- The plan asks for throwing body getters and `text()`/`arrayBuffer()`. The test wraps a real `Request` in a Proxy that records every member read and throws on `body`, `text`, `arrayBuffer`, `json`, `blob`, `formData`, `bytes` and `clone`, and asserts the recorded list is empty, so the headers are pinned unread too. A control case shows the same wrapper records `headers` and a body member with the switch on.

**3. [Test] "Nothing stored = default" compares with an explicit expectation and the default run**
- There is no runnable copy of the old relay to snapshot against, so the case asserts the queued events' fields explicitly (pageview without a visit id, `answer` and `menu_open` with it) and `toEqual` with a run under the helper's default deps (`{}`), which every pre-existing case also uses.

**4. [Docs] Table widths kept**
- The environment-variable table's two mode rows are unchanged; their override note is a paragraph below the table, so Prettier did not realign the whole table. The developers' app-settings page also corrects its "No row" bullet from four to seven values answered by `get_public_app_settings` (true since plans 04 and 05).

ROADMAP.md and REQUIREMENTS.md are not touched; the requirements stay open for plan 09's full run.

## Known Stubs

None.

## Threat Flags

None. The relay and the client-error runtime read only the existing memo; no new endpoint, RPC or environment read. T-267-60/61/62 are mitigated by the gate, the body-untouched case and the client-error case, each with its control seen red.

## Rebase note

The base (`akita-ship-wip`) reshapes the relay's preamble into `readSameOriginJson` (+5/-19). The `settingsFor` gate (the `await settingsFor(project)` line and the `undefined`/`enabled === false` return) must stay directly after `if (config.provider === 'none') return 204;` and before `readSameOriginJson` and the `sec-gpc` check. The "with the switch off, answers 204 and reads nothing of the request" case pins this: it fails if any member of the request is read first. Keep `settingsFor` in every deps literal the base adds to `relay.test.ts`, and the `context.config` line `{ ...config, ...effectiveModes(config, projectSettings) }`.

## Notes for later plans

- **267-09 (full run):** `client-error-reporting` reads the log, not the provider, and stays green. No fixture stores `analytics.enabled: false`, so the full run exercises only the "nothing stored" path end to end; the off path is pinned by the unit cases above.
- **Phase 265:** `clientErrors/runtime.ts` now also imports `#lib/server/analytics/env.ts` and `projectAnalytics.ts`; the project still comes from `requestStamp(origin)`, which Phase 265 reroutes.
- The client-error forward is detached from the response: a test asserting on `enqueueClientErrorEvents` must let microtasks run first (`settle()` in the test file).

## Self-Check: PASSED

- Files: `relay.ts`, `relay.test.ts`, `runtime.ts`, `runtime.test.ts`, `clientErrors/runtime.ts`, `clientErrors/runtime.test.ts` and the three docs pages exist; `git diff --stat 00e4c6f38..HEAD` lists only these nine files.
- Commits `881eab7aa` and `ff278e2ff` are in `git log`.
- Run directories `267-07-voter-pageview-only`, `267-07-client-error-reporting`, `267-07-analytics-consent-free` and `267-07-voter-prefs-tracking` each have `exit` 0 and no VOID marker.
