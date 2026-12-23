---
phase: 263-analytics-project-stamping
plan: 01
subsystem: analytics
tags: [multi-tenant, analytics, relay, posthog, client-errors]
requires: []
provides:
  - "EventStamp and requestStamp(origin) in apps/frontend/src/lib/server/analytics/stamp.ts: the one new read of constants.PUBLIC_PROJECT_ID"
  - "Required project and host members on AnalyticsEvent, set by both producers per request"
  - "openvaa.project and openvaa.host written by both mappers below the attributes spread"
affects: [265, 267, 270, 273]
tech-stack:
  added: []
  patterns:
    - "Envelope member set by the producer, written by the mapper after the attributes"
    - "In-test wrong variant run through the same detector as the real subject"
key-files:
  created:
    - apps/frontend/src/lib/server/analytics/stamp.ts
    - apps/frontend/src/lib/server/analytics/stamp.test.ts
  modified:
    - apps/frontend/src/lib/analytics/analyticsEvent.type.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/runtime.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.ts
    - apps/frontend/src/lib/analytics/mappers/toLogRecord.ts
    - apps/frontend/src/lib/server/clientErrors/toExceptionEvent.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
decisions:
  - "The strict client vocabulary stays; 'a client-sent value is overwritten' is proven in two layers (relay drop / 400, mapper order)"
  - "openvaa.host is URL.host of the origin the route passes: name plus non-default port; no header is read"
  - "The key is always written, with an empty project when none is configured"
metrics:
  completed: 2026-12-13
  tasks: "3 of 3"
  files: 20
---

# Phase 263 Plan 01: Analytics project stamping Summary

Every usage event is stamped on the server with the project and the host: `requestStamp(origin)` is called per request by both producers, `AnalyticsEvent` requires `project` and `host`, and both mappers write `openvaa.project` and `openvaa.host` after the event's attributes.

## How this plan reads success criterion 2

The roadmap says an event a client sends with its own `openvaa.project` or `openvaa.host` "reaches the provider with the server's values instead". The browser's vocabulary stays strict, so such an event cannot reach a mapper at all. "A client-sent value is overwritten" is therefore proven in two layers:

1. **At the relay:** a forged `openvaa.project` / `openvaa.host` from the browser never reaches the queue. As an attribute of an event, that event is dropped (only a count is logged) while the valid events of the same batch go on with the server's stamp; as a member of the batch envelope, the whole request is answered 400.
2. **At the mappers:** an envelope whose `attributes` do carry those names (which no browser can produce, but a future producer could) is mapped with the envelope's server-set values, because both mappers write them after the attributes spread.

The strict vocabulary is not loosened to make a forged event travel end to end.

## Contracts as built (for Phase 265)

```ts
// apps/frontend/src/lib/server/analytics/stamp.ts
export type EventStamp = { project: string; host: string };
export function requestStamp(origin: string): EventStamp;
// = { project: normaliseProjectId(constants.PUBLIC_PROJECT_ID), host: new URL(origin).host }
```

- `requestStamp` is the only new read of `constants.PUBLIC_PROJECT_ID`. It reads inside the function on every call; nothing is kept at module level.
- `AnalyticsEvent` gained required `project: string` and `host: string`, after `app`.
- `RelayInput` is `{ request; origin; project; host }`. `buildEvent` sets both in the page view branch and in the other branch.
- `toExceptionEvent(record: LogRecord, stamp: EventStamp)`.
- Unchanged signatures: `handleUsageRequest(request, origin)`, `handleClientErrorRequest(request, origin)`, `relay(input, deps)`, `toPostHogBatchItem(event, randomId)`, `toLogRecord(event)`.
- Call sites: `handleUsageRequest` does `relay({ request, origin, ...requestStamp(origin) }, …)`; the client error `forward` does `toExceptionEvent(record, requestStamp(origin))`.
- Both mappers, directly below `...event.attributes`, in this order: `'openvaa.app'`, `'openvaa.project'`, `'openvaa.host'`.
- The typecheck named no producer of `AnalyticsEvent` outside this plan's file list.

## Commits

| Task | Commit | Message |
| ---- | ------ | ------- |
| 1 | `9f54655c1` | feat: stamp usage events with the project and host at the relay and the client error forward |
| 2 | `82f1c42d5` | feat: write openvaa.project and openvaa.host at both analytics providers |
| 3 | none | the mutations were reverted and no gate forced a fix in this plan's files |

## Red first: Task 1

| Test | Red against | Failure seen |
| ---- | ----------- | ------------ |
| `stamp.test.ts` › trimmed and lower-cased | body `{ project: constants.PUBLIC_PROJECT_ID, host: origin }` | `expected '  00000000-0000-0000-0000-00000000000…' to be '00000000-0000-0000-0000-00000000000a'` |
| `stamp.test.ts` › host of the origin (3 cases) | same body | `expected { …(2) } to deeply equal { …(2) }` in each |
| `stamp.test.ts` › both members when no project is configured | same body | `expected { project: '', …(1) } to deeply equal { Object (project, host) }` |
| `stamp.test.ts` › reads the configured project on every call | id read into a module constant | `expected '' to be '00000000-0000-0000-0000-00000000000a'` (this variant also failed the trim case and the three host cases; 5 failed, 1 passed) |
| `relay.test.ts` › stamping each event … the project and host it was handed | relay before the change | `expected [ { name: 'pageview', …(4) }, …(2) ] to deeply equal […]` |
| `relay.test.ts` › gives every event of the vocabulary the project and host it was handed | relay before the change | `expected { project: undefined, host: undefined } to deeply equal { …(2) }` |
| `relay.test.ts` › gives the events of each call the project and host of that call | relay before the change | same message |
| analytics `runtime.test.ts` › asks for the stamp on every request … | (a) `runtime.ts` before it passes the stamp | `expected [] to deeply equal [ [ 'https://vaa.example.org' ], …(1) ]` |
| same | (b) variant keeping the first `requestStamp` result in a module variable | `expected [ [ 'https://vaa.example.org' ] ] to deeply equal [ [ 'https://vaa.example.org' ], …(1) ]` |
| `clientErrors/runtime.test.ts` › gives the event of each report the project and host asked for on that request | (a) before the change; (b) the same memoising variant | (a) `expected [] to deeply equal […]`; (b) `expected [ [ 'https://vaa.example.org' ] ] to deeply equal [ […], …(1) ]` |
| `toExceptionEvent.test.ts` › maps a voter error record … | mapper before the change | `expected { name: '$exception', …(3) } to match object { name: '$exception', …(4) }` |

Before the implementation the quick run was 6 failed, 311 passed (317) in 16 files; with the two memoising variants 2 failed, 315 passed; with the real code 317 passed.

## Red first: Task 2

Run before the two mapper lines existed: 46 failed across `posthog.test.ts`, `toLogRecord.test.ts` and `relay.test.ts`.

| Test | Failure seen |
| ---- | ------------ |
| `posthog.test.ts` › uses the visit id as distinct_id … (exact item) | `expected { event: 'answer', …(3) } to deeply equal { event: 'answer', …(3) }` |
| `posthog.test.ts` › gives a pageview the project and host of its envelope | `expected { …(6) } to match object { …(2) }` |
| `posthog.test.ts` › writes the envelope app, project and host whatever the attributes hold | `expected [ 'zz9plural-forged-project', …(1) ] to deeply equal []` |
| `posthog.test.ts` › sends the key and one item per event … | `toMatchObject` mismatch |
| `toLogRecord.test.ts` › both exact `toEqual` cases, the overwrite case, and the per-event case for every event name | `to deeply equal` / `to match object` mismatches; overwrite: `expected [ 'zz9plural-forged-project', …(1) ] to deeply equal []` |
| `relay.test.ts` › the stamp across requests that share one batch › through the PostHog provider and through the log provider › every event arrives with the project and host of its own request | `expected [ { project: undefined, …(1) }, …(5) ] to deeply equal [ { …(2) }, …(5) ]` |
| same › control: a relay that queues events without the stamp | `expected [ { project: undefined, …(1) }, …(5) ] to deeply equal [ { project: '', host: '' }, …(5) ]` |
| same › control: a provider that stamps a batch with one value | `expected [ { project: undefined, …(1) }, …(5) ] to deeply equal […]` |

**Green on first run, control reports** (the vocabulary is already strict; what counts is the in-test control):

- `relay: a project or host the browser sends` › drops the event that carries them as attributes and queues the valid one with the stamp it was handed: 204, only `menu_open` queued with the server's stamp, no forged string in the queue or the logger and console calls. Control: `forgingRelay`, whose `enqueue` sets the forged values as `project` and `host`, is reported by the same detector (both forged strings found).
- answers 400 and queues nothing for an envelope with the member `openvaa.project` / `openvaa.host`. Control: the same envelope without such a member answers 204 and queues its page view.
- Both mapper overwrite controls (a mapper variant that spreads the attributes last) report all three forged values.

## Product mutations (Task 3), each run once and reverted

`git status --short` was empty after each `git checkout -- <file>`.

| Mutation | File | Result | Failures recorded |
| -------- | ---- | ------ | ----------------- |
| A: the two stamp lines deleted | `providers/posthog.ts` | 7 failed, 326 passed | `relay.test.ts` › the stamp across requests that share one batch › through the PostHog provider › every event arrives with the project and host of its own request: `expected [ { project: undefined, …(1) }, …(5) ] to deeply equal [ { …(2) }, …(5) ]`; its two controls; `posthog.test.ts` › the exact item, the page view case, the overwrite case and "sends the key and one item per event" |
| A: the two stamp lines deleted | `mappers/toLogRecord.ts` | 39 failed, 294 passed | `relay.test.ts` › … › through the log provider › every event arrives with the project and host of its own request (same message); its two controls; `toLogRecord.test.ts` › both exact cases, the overwrite case and every per-event case |
| B: `...event.attributes` moved below the `openvaa.*` lines | `providers/posthog.ts` | 1 failed, 332 passed | `posthog.test.ts` › toPostHogBatchItem › writes the envelope app, project and host whatever the attributes hold under those names: `expected [ 'zz9plural-forged-project', …(2) ] to deeply equal []` |
| B: the same move | `mappers/toLogRecord.ts` | 1 failed, 332 passed | `toLogRecord.test.ts` › toLogRecord › writes the envelope app, project and host whatever the attributes hold under those names: same message |

Mutation A is the roadmap's "seen failing with the stamp removed", observed for both providers.

## Unit test counts

Quick run (`src/lib/server/analytics src/lib/analytics/mappers src/lib/server/clientErrors src/routes/api/usage src/routes/api/client-error`): 307 tests in 15 files before; **333 tests in 16 files** after, all passing.

## Gates on the last code commit

| Gate | Result |
| ---- | ------ |
| `yarn build` | green: 14 of 14 tasks |
| `yarn workspace @openvaa/frontend typecheck` | green: 3914 files, 0 errors, 0 warnings |
| `yarn lint:check` | green (exit 0) on the second run. The first run failed at `@openvaa/supabase#typecheck` because Deno could not fetch npm metadata under turbo, which does not hand it the proxy CA variable; running `yarn typecheck` once in `apps/supabase` filled Deno's cache, after which the gate passed. No file changed. |
| `yarn format:check` | green: all matched files use Prettier code style |
| `yarn test:unit` | **red, three tests, none in a file this plan touched** (below) |

`yarn test:unit` by stage: `assert:unit-coverage` exit 0; `turbo run test:unit` 25 of 27 tasks; `test:unit:tests` 536 passed in 24 files; `test:unit:infra` 963 passed in 28 files. Workspaces: core 19, llm 49, filters 22, matching 67, argument-condensation 31, app-shared 362, question-info 22, repo-gates 323 passed and 1 skipped, supabase 1623, docs 48, data 335, all green. The frontend ran 12367 passed, 1 failed, 33 skipped (12401) in 441 files; dev-seed 1279 to 1280 passed of 1283.

The three red tests, reported and not fixed here:

1. `apps/frontend/src/lib/components/labelWrap.test.ts` › the label wrap rule › is not copied into any component as a utility beside `label`: `expected [ …(2) ] to deeply equal []`, naming `lib/admin/components/formField/CheckboxGroup.svelte` and `FormField.svelte`. Both files and the test are byte-identical to `feat/multi-tenant-foundations`, and the test reads source text only, so it is red on the base.
2. `packages/dev-seed/tests/integration/default-template.integration.test.ts` › the integration tier either RUNS or is provably unavailable: "A local Supabase is answering on port 54321, but SUPABASE_URL is unset". The worktree has no root `.env` while the shared stack is up. The remedy the message names would run the seeding integration tier against the shared database during the E2E run in progress, so it was not applied.
3. `packages/dev-seed/tests/cli/localityGuard.test.ts` › refuses a remote host by name without leaking the key: `Test timed out in 5000ms` in the second full run only (load average about 17 on 4 CPUs). It passed in the first full run and alone (24 of 24).

## For the orchestrator

- No file under `tests/` changed, so the expected E2E test-count delta is 0 for every project and no title pin moves. No E2E run was made here.
- `git diff --stat feat/multi-tenant-foundations...HEAD` lists this plan's files and the lens of plan 263-02 only: neither `+server.ts` route, nothing under `tests/`, `infra/` or `apps/supabase/`, and none of ROADMAP.md, STATE.md, REQUIREMENTS.md.
- `providers/provider.type.ts` was left out: its wording stays true.

## Deviations from Plan

- **Branch.** The work is on `phase/263-analytics-stamping`, created at the tip of `feat/multi-tenant-foundations`, as the orchestrator instructed; the worktree's own `worktree-agent-*` branch was left at its starting commit.
- **`post()` in `relay.test.ts`** took an origin parameter, and the two-project requests carry an `Origin` header with no `Sec-Fetch-Site`, so the same-origin check compares each request with its own origin.
- **The two-project controls assert what the wrong variant produces** (every item blank; every item the last request's stamp) rather than "does not equal the expected list", so they were red before the mapper change too.
- The forged-envelope detector is written once in `posthog.test.ts` and once in `toLogRecord.test.ts` (about ten lines each); a shared helper would have needed a file outside this plan's list.

## Known Stubs

None.

## Self-Check: PASSED

`stamp.ts` and `stamp.test.ts` exist; commits `9f54655c1` and `82f1c42d5` are on `phase/263-analytics-stamping`.
