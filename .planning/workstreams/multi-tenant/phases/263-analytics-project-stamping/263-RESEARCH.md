# Phase 263: Analytics Project Stamping - Research

**Researched:** 2026-12-13
**Domain:** the frontend server's usage relay (`apps/frontend/src/lib/server/analytics/`), its two providers and the client error forward
**Confidence:** HIGH for the code path and the tests (all read on this tree at `60af442ff`); MEDIUM for the seam shape Phase 265 will want (265 is not planned yet)

Provenance tags: `[VERIFIED: path:line]` was read in this session on this branch. `[ASSUMED]` is a design judgement or something not observed. Paths are relative to the repository root; `FE` stands for `apps/frontend/src`.

## Summary

The stamp is small and the code is already shaped for it. An event passes through one envelope type, `AnalyticsEvent` (`name`, `time`, `app`, optional `visitId`, `attributes`), and through exactly two mappers that turn the envelope into what a provider sends. The existing server-set member `app` shows the pattern: the relay sets it on the envelope, and each mapper writes it as `'openvaa.app'` **after** spreading the event's attributes, so an attribute of the same name cannot win. `openvaa.project` and `openvaa.host` follow the same pattern.

Three facts decide the design. First, the queue is one per process and batches across requests, so the stamp must be on each event before `enqueue`; a provider never sees a request and one PostHog POST holds events of many requests. Second, there are two producers of events, not one: the usage relay and the client error runtime, which hands `$exception` events to the same queue when the provider is `posthog`. Third, a client cannot send either attribute today: the wire vocabulary is `z.strictObject` at every level, so an event with an unknown attribute is dropped and an envelope with an unknown member is refused with 400. "A client value is overwritten" is therefore proven in two layers: the relay never copies an envelope value from the wire, and the mappers write the server values last.

No new package, no schema change, no migration, no user-facing string, no route change and no E2E test is needed. Existing unit tests number 307 in 15 files over the touched directories and are green on this tree.

**Primary recommendation:** add required `project` and `host` members to `AnalyticsEvent`; have the relay and the client error runtime set them per request from one small function (`requestStamp(origin)`, the single new read of `constants.PUBLIC_PROJECT_ID`); write them in `toPostHogBatchItem` and `toLogRecord` after the attributes spread; `openvaa.host` is `new URL(origin).host` of the origin the route already passes.

## User Constraints

No `263-CONTEXT.md` exists (the phase directory was empty). The constraints below are the roadmap's and the operator's, copied from `.planning/workstreams/multi-tenant/ROADMAP.md`.

### Locked decisions

- **R10 stamp only:** one analytics destination; events carry the project and host (ROADMAP line 18). No per-tenant PostHog key, no per-destination queue.
- **Requirement ANL-01:** the relay stamps every event with `openvaa.project` and `openvaa.host` on the server; a client-sent value is overwritten; a test proves an event from each of two projects is stamped with its own project.
- **Success criteria (ROADMAP § Phase 263):** (1) every forwarded event carries both, set on the server; (2) a client's own value reaches the provider as the server's; (3) the two-project test is seen failing with the stamp removed; the phase closes on a green full E2E run.
- **Depends on nothing:** the relay reads the project from the existing single accessor; Phase 265 reroutes it per request.
- **Standing rules:** single-project deployments keep working unchanged; a guard or test counts only once seen failing; targeted E2E runs inside plans, one full run at the phase's end; comment hygiene on every touched file.

### Claude's discretion

- The names of the envelope members and of the seam function, and the file the seam lives in.
- Whether `$exception` events from the client error path are stamped in this phase (recommended: yes).
- Whether an E2E assertion on a stamped log line is added (recommended: no; see Open Questions).

### Deferred (out of scope)

- Per-project analytics off switch (CFG-04, Phase 267), per-project consent and visit-id modes (CFG-02, Phase 267).
- The request's own origin in `host` mode (RES-03, Phase 265) and the `PUBLIC_PROJECT_ID` read guard (RES-02, Phase 265).
- The project id on other server log lines (OBS-01, Phase 270).
- Per-tenant destinations (AUDIT § 6, second bullet).

<phase_requirements>
## Phase Requirements

| ID | Description | Research support |
|----|-------------|------------------|
| ANL-01 | Stamp every relayed event with `openvaa.project` and `openvaa.host` on the server; overwrite a client value; a two-project test | Answers 1 to 5 below; Pattern 1 to 3; Validation Architecture |

Neighbouring requirements this phase must not block, and how the recommended shape serves them:

| ID | Phase | What it needs from this phase |
|----|-------|-------------------------------|
| RES-02 | 265 | Exactly one new read of `constants.PUBLIC_PROJECT_ID`, in one function, called per request and never captured at module load |
| RES-03 | 265 | The host derived from the `origin` the route passes, so it follows when `url.origin` becomes the tenant's |
| CFG-04 | 267 | The project is a per-request input of `relay()`, so "send nothing for this project" is one early return there |
| OBS-01 | 270 | The `log` provider's lines carry `openvaa.project`, which the guide may name as one way to read per-project figures |
</phase_requirements>

## Answers to the six questions

### 1. The path of an event, and where the stamp belongs

**Browser.** The tracking service buffers events and posts one batch body `{ routeId, locale, events }` to `RELAY_PATH` (`/api/usage`) with `credentials: 'omit'` and `keepalive` `[VERIFIED: FE/lib/contexts/app/tracking/relayTransport.ts:16-22]`. The browser never sends a project or a host; the body has no such member.

**Route.** `POST` reads only `request` and `url` and calls `handleUsageRequest(request, url.origin)` `[VERIFIED: FE/routes/api/usage/+server.ts:13-16]`. A unit test wraps the event in a Proxy that throws on any other member, `locals` included `[VERIFIED: FE/routes/api/usage/server.test.ts:27, 48-52, 79-85]`.

**Runtime.** `runtime.ts` builds one provider and one queue at module load and exports `handleUsageRequest`, which calls `relay({ request, origin }, { config, enqueue })`, and `enqueueClientErrorEvents`, which is the same `enqueue` only when the provider is `posthog` `[VERIFIED: FE/lib/server/analytics/runtime.ts:20-52]`.

**Relay.** `relay()` returns 204 at once for provider `none` or a `Sec-GPC` header, checks same origin against `origin`, the media type and the size, parses the batch, derives `app` from the envelope's route id, and enqueues `batch.events.map(buildEvent)` `[VERIFIED: FE/lib/server/analytics/relay.ts:67-104]`. `buildEvent` has two branches `[VERIFIED: relay.ts:121-140]`:
- the page view (`:123-135`) is rebuilt from the envelope's `routeId` and `locale`, the allowed params and a coarsened duration, and never gets a visit id;
- every other event (`:136-139`) copies the parsed attributes and keeps the visit id only under the modes.

**Queue.** One `pending` array per process; `flush` hands slices of up to 100 to `provider.capture` `[VERIFIED: FE/lib/server/analytics/queue.ts:63-89]`.

**Providers.** `posthog` maps each event with `toPostHogBatchItem` and sends one POST per slice `[VERIFIED: FE/lib/server/analytics/providers/posthog.ts:42-58, 75-77]`. `log` writes `JSON.stringify(toLogRecord(event))` per event `[VERIFIED: providers/log.ts:21-23; FE/lib/analytics/mappers/toLogRecord.ts:15-27]`. `none` keeps nothing.

**Second producer.** `/api/client-error` calls `handleClientErrorRequest(request, url.origin)`; its `forward` maps the written log record to an `$exception` `AnalyticsEvent` with `toExceptionEvent` and calls `enqueueClientErrorEvents([event])` `[VERIFIED: FE/routes/api/client-error/+server.ts:11-14; FE/lib/server/clientErrors/runtime.ts:26-41; toExceptionEvent.ts:67-94]`. These events reach PostHog through the same queue and bypass `relay()` entirely.

**Where a client value is refused or stripped today.**
- The batch envelope is `z.strictObject({ routeId, locale, events })`; an extra member refuses the whole body with 400 `[VERIFIED: FE/lib/analytics/batch.schema.ts:19-26; relay.test.ts:396]`.
- Every event and its `attributes` are `z.strictObject`; an unknown key fails the parse and the event is dropped, only the count logged `[VERIFIED: FE/lib/analytics/events.schema.ts:6, 127-272; batch.schema.ts:50-54; relay.ts:97]`.
- Page view param names match `^[A-Za-z][A-Za-z0-9_]{0,63}$`, so a dotted name cannot be a param, and params are nested under `attributes.params` `[VERIFIED: events.schema.ts:56-60]`; the relay then filters them through the per-route allowlist `[VERIFIED: relay.ts:132]`.
- Both mappers write the server's envelope member after `...event.attributes` `[VERIFIED: posthog.ts:50-51; toLogRecord.ts:22-23]`.
- Leak tests: `posthog.test.ts` plants request values and scans the outgoing POST with `findLeaks` and `FORBIDDEN_MEMBERS = ['$ip', '$raw_user_agent', '$current_url', '$referrer']`, with a leaky-provider control `[VERIFIED: posthog.test.ts:56, 132-150, 344-369]`; `relay.test.ts` does the same over queued events and log calls, with a leaky-relay control `[VERIFIED: relay.test.ts:535-579]`; `noAddressOrAgent.test.ts` scans seven source roots for forbidden tokens `[VERIFIED: noAddressOrAgent.test.ts:26-34, 50-61]`.

**Where the stamp belongs.**
1. **On the envelope type:** `AnalyticsEvent` gains required `project: string` and `host: string` `[VERIFIED: FE/lib/analytics/analyticsEvent.type.ts:8-19 is the type]`. Required members make the compiler refuse any producer, present or future, that builds an unstamped event. That is the "every event kind" guarantee.
2. **Set at the two producers, per request, before `enqueue`:** in `buildEvent` for both branches (the page view at `relay.ts:124-134` and the rest at `:136`), and in the client error forward (`clientErrors/runtime.ts:35-38`).
3. **Written at the two mappers, after the attributes spread:** next to `'openvaa.app'` at `posthog.ts:51` and `toLogRecord.ts:23`.

Not in the queue or the provider (they have no request; see answer 3), and not in the route (it "owns no logic" and its test forbids reading anything but `request` and `url`).

### 2. Where the project and the host come from

**Project today.** `constants.PUBLIC_PROJECT_ID` is `env.PUBLIC_PROJECT_ID ?? ''` `[VERIFIED: FE/lib/utils/constants.ts:14]`. Server code that needs the served id without throwing uses `constants.PUBLIC_PROJECT_ID.trim().toLowerCase()`, which is the adapter's whole normalisation `[VERIFIED: FE/hooks.server.ts:53-56]`; the shared helper is `normaliseProjectId` `[VERIFIED: FE/lib/utils/projectId.ts:24-26]`. The adapter's `resolveProjectId` throws on an unusable value `[VERIFIED: FE/lib/api/adapters/supabase/supabaseAdapter.ts:29-39]` and must not be used on the relay's path, which "never throws for anything a client sends". The server refuses to start on an unusable id `[VERIFIED: FE/lib/server/startup/requiredEnv.ts:61-67]`.

**The seam.** One function, called once per request, in one new module:

```ts
// FE/lib/server/analytics/stamp.ts  [ASSUMED design]
export type EventStamp = { project: string; host: string };
export function requestStamp(origin: string): EventStamp {
  return { project: normaliseProjectId(constants.PUBLIC_PROJECT_ID), host: new URL(origin).host };
}
```

Both runtimes call it per request and hand the result to their pure function (`relay`, `toExceptionEvent`). The relay and the mappers never read configuration themselves. Phase 265 then has one body to reroute. It has two ways, and this phase does not choose between them: give `requestStamp` the request's project as a parameter threaded from the two routes, or read `getRequestEvent().locals` inside it (`getRequestEvent` is exported by `$app/server` in the installed SvelteKit 3.4.0 `[VERIFIED: node_modules/@sveltejs/kit/types/index.d.ts:3639; package.json version 3.4.0]`). The one rule for this phase: the value is read inside the function on every call, never into a module constant.

This adds one read site of `PUBLIC_PROJECT_ID` for RES-02's later guard, beside the existing ones in `hooks.server.ts:56`, `supabaseAdapter.ts:30`, `projectDefaultLocale.ts:150` and `requiredEnv.ts:67` `[VERIFIED: grep over FE]`. Do not refactor `hooks.server.ts` to share it; that file is Phase 265's and 268's.

**Host today.** Both routes pass `url.origin`. In production adapter-node (6.0.5) builds the request URL from `ORIGIN` whenever it is set and reads `HOST_HEADER`/`PROTOCOL_HEADER` only when it is not `[VERIFIED: node_modules/@sveltejs/adapter-node/src/handler.js:22-36, 74-78]`. `ORIGIN` is required at start-up `[VERIFIED: requiredEnv.ts:12-14]`, and CloudFront does not forward the viewer's `Host` `[VERIFIED: infra/modules/frontend-service/edge.tf:97]`. So in production `url.origin` is `ORIGIN`, and a client cannot influence it. Under `vite dev` there is no `ORIGIN` and the URL comes from the request's `Host` header, which is the developer's own machine.

**Recommendation for `single` mode:** `openvaa.host` holds `new URL(origin).host`, the host (with a non-default port) of the same origin the same-origin check uses. In production that is the host of `ORIGIN`, e.g. `staging.openvaa.org`; in local dev and E2E it is `localhost:<port>`. Reasons:
- it is the one host value that is not client-controlled in production;
- it needs no new header read, so the relay's "five headers" contract (`relay.ts:8`) and the `noAddressOrAgent` scan stay untouched;
- when Phase 265 switches `url.origin` to the tenant's origin in `host` mode (RES-03 names "the analytics same-origin check"), the stamp follows with no change here.

`URL.host` lower-cases the name and drops a default port, so no further normalisation is needed `[ASSUMED: WHATWG URL behaviour, not re-tested here]`.

### 3. Does the queue batch across requests? Yes.

`enqueue` pushes every request's events onto the one `pending` array (`queue.ts:67-73`); `flush`, on a timer (default 2000 ms) or at shutdown, takes everything and slices by 100 (`:81-84`); the PostHog provider serialises one slice into one body with one `api_key` (`posthog.ts:77`). A slice therefore mixes events of many requests, and in `host` mode of many projects. The provider type says it receives "events only, never the request" `[VERIFIED: providers/provider.type.ts:5]`. **The stamp must be on each event at enqueue.** A stamp added at flush or in the provider would label a whole mixed batch with one value.

### 4. Naming, allow-lists and docs

- **Convention:** `openvaa.app` is the only `openvaa.*` attribute in the tree; `toLogRecord`'s header states the rule: envelope members are namespaced "so that they cannot collide with a payload attribute" `[VERIFIED: toLogRecord.ts:4; posthog.ts:51; grep found no other openvaa.<name> attribute]`. `openvaa.project` and `openvaa.host` fit it. The log record also uses `session.id` for the visit id.
- **No attribute schema for the envelope exists.** The wire vocabulary (`events.schema.ts`) covers what the browser sends, and the stamp is not part of it; it must not be added there. `SENSITIVE_EVENTS` is about event names, not envelope members; nothing to add.
- **`.agents/code-review-checklist.md`** has one tracking item (line 12, "tracking events are enabled") and no attribute list or sensitivity allow-list `[VERIFIED: grep]`. No change is required.
- **Review lens:** `.claude/skills/openvaa-review/references/lenses/analytics.md` lists `anl-schema`, `anl-sensitivity`, `anl-gates`. A one-line criterion is worth adding (envelope members `openvaa.*` are set on the server only and written after the attributes; a new producer of `AnalyticsEvent` stamps the project and host). Optional `[ASSUMED]`.
- **Docs that describe the envelope:** `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md` line 23 lists the envelope (name, time, app, visit id), line 87 "What a provider sees", and line 89 records that staging events "carried no ... URL, referrer or host" `[VERIFIED]`. Line 23 gains the two members; line 87 or 89 needs one sentence that `openvaa.host` is the deployment's own public host, set by the server, and not the visitor's `$host`. `eventCatalogue.test.ts` checks only the table under `## Event catalogue`, so prose edits do not trip it `[VERIFIED: FE/lib/analytics/eventCatalogue.test.ts:1-2]`.
- **Deployed privacy query:** `infra/scripts/posthog-read.sh:119` counts `properties.$host IS NOT NULL OR properties.host IS NOT NULL`, and `:99` selects events by `properties['openvaa.app']` `[VERIFIED]`. A property keyed `openvaa.host` is a different key from `host`, so the count should stay zero `[ASSUMED: not run against a PostHog project in this session]`. No edit to `infra/` is needed.

### 5. Tests

**Existing unit tests to extend** (all green now: 15 files, 307 tests `[VERIFIED: vitest run in this session]`):

| File | What changes |
|------|--------------|
| `FE/lib/server/analytics/relay.test.ts` | `call()` passes the stamp input (`:149-163`); the "stamping each event" case (`:403-412`) also checks `project` and `host`; new cases below |
| `FE/lib/server/analytics/providers/posthog.test.ts` | `EVENTS` fixtures gain the members (`:61-81`); the exact `toEqual` (`:215-228`) gains the two properties; new overwrite case |
| `FE/lib/analytics/mappers/toLogRecord.test.ts` | exact `toEqual` at `:26-37` and `:43-47`; new overwrite case |
| `FE/lib/server/analytics/runtime.test.ts` | `EVENT` fixture (`:13`); new case that `handleUsageRequest` asks the seam per request |
| `FE/lib/server/clientErrors/toExceptionEvent.test.ts`, `runtime.test.ts` | the event carries the stamp it was given |
| `queue.test.ts`, `providers/log.test.ts`, `providers/index.test.ts` | fixtures only (the type gains required members) |
| `FE/routes/api/usage/server.test.ts`, `api/client-error/server.test.ts` | unchanged if the routes keep their signature (recommended) |

**"Two projects" before `host` mode exists.** `relay()` is a pure function of its input, so no server and no mode is needed:
1. One real queue (`createQueue`) in front of the real PostHog provider with the recording `fetch` (both helpers exist: `relay.test.ts:215-239`, `posthog.test.ts:91-101`).
2. Call `relay` twice, interleaved: project A with origin `https://a.vaa.example.org`, project B with origin `https://b.vaa.example.org`, each with a page view and one other event.
3. `flush()` once. Assert **one** `fetch` call (this proves the events shared a batch) and that each item's `openvaa.project` and `openvaa.host` are its own request's.
4. Repeat the assertion over the `log` provider's lines.

A second, smaller test at the runtime: mock `./stamp` so that `requestStamp` returns A, then B; two `handleUsageRequest` calls enqueue A-stamped, then B-stamped events. It fails if the runtime captures the stamp at module load.

**Negative controls.** The project's pattern is an in-test wrong variant run through the same detector (`leakyRelay`, `createLeakyProvider`). The roadmap also asks that the test be *seen* failing. Do both:

| Control | In-test variant (kept in the file) | Product mutation (run once red, recorded in the plan summary, then reverted) |
|---------|------------------------------------|-------------------------------------------------------------------------------|
| Stamp removed | a relay variant whose `enqueue` deletes `project` and `host` is reported by the two-project detector | delete the two property lines in `toPostHogBatchItem`: the two-project test goes red |
| Stamp at flush, not per event | a provider variant that labels the whole batch with the last request's project is reported | not needed |
| Client value allowed through | a mapper variant that spreads attributes last is reported by the overwrite detector | move `...event.attributes` below the `openvaa.*` lines in `posthog.ts` and `toLogRecord.ts`: both overwrite tests go red |

**Overwrite tests (criterion 2).** Two layers, because of the strict vocabulary:
- **Relay layer:** a batch whose one event carries `attributes['openvaa.project']` and `['openvaa.host']` with planted values, beside a valid event. Assert the planted strings occur nowhere in the queued events or the log calls, and the valid event carries the server's stamp. Also an envelope with a top-level `openvaa.project` answers 400. (The forged event is dropped, not rewritten; see Open Question 1.)
- **Mapper layer:** an `AnalyticsEvent` whose `attributes` hold planted `openvaa.project`, `openvaa.host` and `openvaa.app` maps to an item and a log record with the envelope's values, for both mappers.

**E2E projects that exercise the relay** `[VERIFIED: tests/playwright.config.ts:567-585, 935-957, 1074-1110]`:

| Project | Specs | Note |
|---------|-------|------|
| `voter-pageview-only` | `voter/voter-pageview-only.spec.ts` | leaf on `data-setup-base`; cheap |
| `client-error-reporting` | `ops/client-error-reporting.spec.ts` | drives `/api/client-error`; needs the wrapper's `E2E_DEVSERVER_LOG` |
| `voter-prefs-tracking` | `voter-prefs-tracking`, `analytics-privacy`, `analytics-gpc`, `contestant-terms-tracking` | hangs off the tail of the perm chain, so `--project voter-prefs-tracking` pulls the whole chain |
| `analytics-default-standalone` | the same four spec files | opt-in, `PLAYWRIGHT_ANALYTICS_STANDALONE=1`; depends on nothing |
| `analytics-consent-free` | `voter-tracking-consent-free.spec.ts` | opt-in, needs `ANALYTICS_CONSENT_MODE=free`; **no full-suite run collects it** |

These specs observe what the browser sends (`relayCapture.fixture.ts` listens to requests) and, for client errors, the dev server's log. None reads a stamped analytics line, so none should change: expected test-count delta is 0 for every project and no title pin moves `[ASSUMED until the targeted runs confirm]`.

Targeted runs for the plan that changes the source, after its last code commit, one wrapper invocation per project: `voter-pageview-only`, `client-error-reporting`, and for the tracking specs either `voter-prefs-tracking` (long) or `analytics-default-standalone` (short, same four files). The phase-closing full run is the orchestrator's, on the integrated tip. `tests/README.md` states that a phase's final full run is **two** invocations, the full suite and then the consent-free project `[VERIFIED: tests/README.md:14-19]`. `openvaa-stack-up` must run first in this environment (user instructions). The baseline directory `tests/e2e-runs/242-full` is not in this checkout (`tests/e2e-runs/` is absent), so its counts are unobserved here.

### 6. Pitfalls and plan split

See Common Pitfalls and Recommended plan split below.

## Architectural Responsibility Map

| Capability | Primary tier | Secondary tier | Rationale |
|------------|--------------|----------------|-----------|
| Deciding an event's project and host | Frontend server (relay and client error runtime) | — | The browser must not be trusted with either; the server knows which project and origin it serves |
| Sending events | Browser | — | Unchanged; the wire shape gains nothing |
| Writing `openvaa.project` / `openvaa.host` in a provider's format | Frontend server (the two mappers) | — | The one place an envelope becomes a provider item |
| Filtering by project | Analytics destination (PostHog) or the log store | — | R10: one destination, filtered by property |
| Resolving the project per request | Frontend server hooks (Phase 265) | Database (`project_domains`, Phase 262) | Not this phase; this phase only leaves one function to reroute |

## Standard Stack

No new library. The phase uses what is installed:

| Library | Version | Purpose |
|---------|---------|---------|
| `@sveltejs/kit` | 3.4.0 `[VERIFIED: node_modules]` | routes, `$app/server` |
| `@sveltejs/adapter-node` | 6.0.5 `[VERIFIED: node_modules]` | `ORIGIN` handling |
| `vitest` | 5.1.1 `[VERIFIED: test run banner]` | unit tests |
| `zod` | catalog version | the wire vocabulary (not changed) |

## Package Legitimacy Audit

Not applicable: this phase installs no package. slopcheck was not run.

## Architecture Patterns

### Data flow with the stamp

```
browser                frontend server                                         destination
-------                ----------------------------------------------------   -----------
tracking service
  POST /api/usage ---> route (+server.ts): request, url.origin
  {routeId,locale,          |
   events}                  v
  (no project, no host)  runtime.handleUsageRequest
                            |-- requestStamp(origin) --> { project, host }   <-- the seam (265 reroutes)
                            v
                         relay(): provider none? GPC? same origin? JSON? size?
                            |      strict parse: unknown member -> 400 / event dropped
                            v
                         buildEvent(): pageview branch | other branch
                            |      sets name,time,app + project,host on EVERY event
                            v
client error           +--> enqueue ----> one queue per process (mixes requests)
  POST /api/client-error    ^                  |  timer / shutdown flush, slices of 100
     route -> clientErrors/ |                  v
     runtime: requestStamp  |            provider.capture(slice)
     -> toExceptionEvent ---+              |- posthog: toPostHogBatchItem -> POST /batch/ ---> PostHog
        (posthog only)                     |    {...attributes, openvaa.app/project/host, ...}
                                           |- log: toLogRecord -> one JSON line on stdout ---> log store
```

### Files

```
apps/frontend/src/
├── lib/analytics/analyticsEvent.type.ts        # + project, host (required)
├── lib/analytics/mappers/toLogRecord.ts        # + two attributes, after the spread
├── lib/server/analytics/stamp.ts               # NEW: EventStamp, requestStamp(origin)
├── lib/server/analytics/relay.ts               # RelayInput + stamp; BuildContext; buildEvent both branches
├── lib/server/analytics/runtime.ts             # handleUsageRequest calls requestStamp per request
├── lib/server/analytics/providers/posthog.ts   # + two properties, after the spread
├── lib/server/clientErrors/toExceptionEvent.ts # takes the stamp
└── lib/server/clientErrors/runtime.ts          # forward passes requestStamp(origin)
```

### Pattern 1: envelope member, set by the producer

```ts
// relay.ts, in buildEvent  [ASSUMED design, following relay.ts:124-136]
if (event.name === 'pageview') {
  return { name: event.name, time, app, project, host, attributes: { routeId, locale, /* ... */ } };
}
const built: AnalyticsEvent = { name: event.name, time, app, project, host, attributes: { ...event.attributes } };
```

### Pattern 2: the mapper writes server values last

```ts
// posthog.ts, toPostHogBatchItem  [ASSUMED design, following posthog.ts:49-56]
properties: {
  ...event.attributes,
  'openvaa.app': event.app,
  'openvaa.project': event.project,
  'openvaa.host': event.host,
  distinct_id: distinctId,
  // ...
}
```

The same three lines, in the same order, in `toLogRecord`.

### Pattern 3: the per-request seam

`handleUsageRequest(request, origin)` keeps its signature and does `relay({ request, origin, ...requestStamp(origin) }, deps)`. `handleClientErrorRequest` builds the stamp once per request and closes over it in `forward`. Neither stores it.

### Anti-patterns to avoid

- **Stamping in the queue, at flush or in a provider:** they have no request; a batch mixes requests.
- **A module constant for the project** (`const PROJECT = normaliseProjectId(constants.PUBLIC_PROJECT_ID)` at the top of `runtime.ts`): correct in `single` mode and a cross-tenant mislabel the day Phase 265 lands, with no test failing.
- **Loosening the strict vocabulary** so that a forged attribute can be "overwritten" end to end: it would admit unknown keys from the browser, which is the privacy boundary.
- **Reading a `Host` or `x-forwarded-host` header in analytics code:** the relay's contract is five named headers; the host comes from `origin`.
- **Optional `project?`/`host?` members:** a producer could then omit them silently.
- **Adding the stamp to the wire schema or to the browser's batch.**

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---------|-------------|-------------|-----|
| Normalising the project id | a new trim/lower-case | `normaliseProjectId` (`FE/lib/utils/projectId.ts:24`) | it is the form every query is scoped by |
| Parsing the host out of an origin | a regex | `new URL(origin).host` | lower-cases, drops default ports |
| Negative controls | ad-hoc `it.fails` | the in-test wrong-variant pattern already in `relay.test.ts:549-578` and `posthog.test.ts:160-180` | one detector, two subjects |
| A recording provider or `fetch` | new stand-ins | `recordingFetch`, `createQueue` with a stub provider | already in the test files |

## Common Pitfalls

### Pitfall 1: one stamp for a mixed batch
**What goes wrong:** the stamp is attached where the batch is sent. **Why:** it looks like the natural place for "properties every item shares". **Avoid:** stamp in `buildEvent` and in the client error forward. **Detect:** the two-project test flushes both requests in one `capture` call and checks each item.

### Pitfall 2: the client error path is forgotten
**What goes wrong:** `$exception` events reach PostHog with no project. **Why:** they enter the queue through `enqueueClientErrorEvents`, not through `relay()` (`runtime.ts:41`, `clientErrors/runtime.ts:35-38`). **Avoid:** required members on `AnalyticsEvent`; the compiler then points at `toExceptionEvent.ts:80`. **Detect:** `yarn workspace @openvaa/frontend typecheck`.

### Pitfall 3: spread order
**What goes wrong:** `'openvaa.project'` written before `...event.attributes` lets an attribute of that name win. **Avoid:** keep the three `openvaa.*` lines together below the spread. **Detect:** the mapper-layer overwrite test and its control.

### Pitfall 4: a throwing resolver on the relay's path
**What goes wrong:** using the adapter's `resolveProjectId` turns a misconfigured id into a 500 on every usage request. **Avoid:** `normaliseProjectId(constants.PUBLIC_PROJECT_ID)`, as `hooks.server.ts:56` does.

### Pitfall 5: exact-shape tests and fixtures
**What goes wrong:** `toEqual` assertions on whole items (`posthog.test.ts:215-228`, `toLogRecord.test.ts:26-37, 43-47`) and every hand-built `AnalyticsEvent` fixture (six test files) break. **Avoid:** plan them as part of the same task; they are expected red, not regressions.

### Pitfall 6: reading `locals` in the route now
**What goes wrong:** the route tests' Proxy throws on any member but `request` and `url`. **Avoid:** leave both routes untouched in this phase; Phase 265 widens `READABLE_MEMBERS` when it has a request-scoped project.

### Pitfall 7: `openvaa.host` mistaken for the visitor's host
**What goes wrong:** a reviewer or the docs' "no host" sentence (analytics page line 89) reads the new property as a privacy regression. **Why:** PostHog's own `$host` describes the page a browser was on. **Avoid:** say in the docs that `openvaa.host` is the deployment's public host, set by the server; keep the key namespaced so `posthog-read.sh:119` still counts zero.

### Pitfall 8: the dev host is not `ORIGIN`
**What goes wrong:** a test or a doc claims the host is always `ORIGIN`'s. Under `vite dev` and in E2E it is the request's `Host` (`localhost:<port>`). **Avoid:** word it as "the host of the origin the server serves the request on".

### Pitfall 9: comment hygiene
New comments describe the code as it is: no "Phase 265 will reroute this", no `ANL-01`, no `D-NN`. A bare `see phase 265` is the most that is allowed, and is probably not needed.

### Pitfall 10: the consent-free project at phase close
No full-suite run collects `analytics-consent-free`; the close is two invocations (`tests/README.md:14-19`). This is the orchestrator's run, noted here so it is not missed.

### For Phase 265, not this phase
The usage request is sent with `credentials: 'omit'` (`relayTransport.ts:21`), so on the central Admin host in `host` mode the relay cannot learn the project from a session, and the host names no project. What `openvaa.project` holds for Admin App events there is Phase 265's question (RES-06).

## Code Examples

### The two-project detector (sketch)

```ts
// relay.test.ts  [ASSUMED design, built from helpers at relay.test.ts:215-239 and posthog.test.ts:91-101]
const A = { project: '00000000-0000-0000-0000-00000000000a', origin: 'https://a.vaa.example.org' };
const B = { project: '00000000-0000-0000-0000-00000000000b', origin: 'https://b.vaa.example.org' };

/** The project and host of every item of the one request the provider sent. */
async function stampsSent(run: Relay): Promise<Array<{ project: unknown; host: unknown }>> {
  const { fetch, calls } = recordingFetch();
  const queue = createQueue({ provider: createPostHogProvider({ host: HOST, key: KEY, fetch, randomId }), flushIntervalMs: 60_000 });
  for (const { project, origin } of [A, B, A])
    await run({ request: validRequestAt(origin), origin, project, host: new URL(origin).host }, { config, now, enqueue: queue.enqueue });
  await queue.flush();
  queue.stop();
  expect(calls).toHaveLength(1); // the three requests shared one batch
  return JSON.parse(String(calls[0].init.body)).batch.map((item) => ({
    project: item.properties['openvaa.project'],
    host: item.properties['openvaa.host']
  }));
}
```

The request helper must set the request's `origin`/`sec-fetch-site` to match each origin, or the same-origin check answers 403.

## State of the Art

Nothing external has changed that bears on this phase. PostHog accepts arbitrary property names on batch items; the tree already sends a dotted one (`openvaa.app`) `[VERIFIED: posthog.ts:51]`.

## Assumptions Log

| # | Claim | Section | Risk if wrong |
|---|-------|---------|---------------|
| A1 | Dropping a forged event at the vocabulary, plus mapper order, satisfies "a client-sent value is overwritten" | Answer 5, Open Question 1 | The operator may want a literal end-to-end rewrite; that would need a vocabulary change and a privacy review |
| A2 | `$exception` events are in scope of "every event the relay forwards" | Answers 1, 6 | If out of scope, the envelope members cannot be required and the compile-time guarantee is lost |
| A3 | `openvaa.host` is `URL.host` (name plus non-default port), not `hostname` | Answer 2 | Phase 262's `project_domains.host` format is not written yet; a mismatch is a one-line change |
| A4 | `properties.host` in HogQL does not match a property keyed `openvaa.host` | Answer 4 | The deployed privacy check would report a host count; fix would be in `infra/scripts/posthog-read.sh` (Phase 264's directory) |
| A5 | No E2E spec asserts the exact shape of an analytics log line | Answer 5 | A targeted run would go red; fix is the spec's expectation |
| A6 | Phase 265 can reroute `requestStamp` by a parameter or by `getRequestEvent()` | Answer 2 | 265 changes two more signatures; no rework here |
| A7 | Phases 262 and 264 touch no file under `apps/frontend/src` or the analytics docs page | Plan split | A merge conflict at integration; their plans do not exist yet |
| A8 | The wrapper's `devserver.log` holds the dev server's stdout (where the `log` provider writes) as well as stderr | Open Question 2 | The optional log-line evidence would not be found |

## Open Questions (RESOLVED)

All three are resolved: the strict vocabulary stays and the overwrite is proven in two layers (orchestrator ruling); no new E2E test, log-line evidence only (plan 263-02); the key is always written (plan 263-01).

1. **Is "dropped" as good as "overwritten"?**
   - Known: the strict vocabulary drops any event that carries an unknown attribute, and refuses an envelope with an unknown member. No forged value can reach a mapper today.
   - Unclear: criterion 2 says the event "reaches the provider with the server's values instead".
   - Recommendation: keep the vocabulary strict; prove non-survival at the relay and overwriting at the mappers; state this reading in the plan and the verification. Ask the operator only if they object.

2. **An E2E assertion on a stamped line?**
   - Known: the E2E server runs on the suite's own project (not the default id) with `ANALYTICS_PROVIDER=log` in `.env.example:350`, so a `pageview` line in the run's `devserver.log` carrying `"openvaa.project":"<suite project>"` would be the only integrated proof that the served project reaches the provider.
   - Unclear: whether stdout reaches that log (A8), and it would tie another project to `E2E_DEVSERVER_LOG`, which a plain `yarn test:e2e` lacks.
   - Recommendation: no new E2E test. After the targeted `voter-pageview-only` run, grep the run directory's `devserver.log` for the stamped line and record the line in the plan summary as evidence. Phase 273's two-project spec is the place for a standing E2E check.

3. **An empty project id.** With `PUBLIC_PROJECT_ID` unset the stamp would be `''`. The production server refuses to start in that state, so this is a local-only case. Recommendation: always write the key, whatever the value, so "every event carries it" has no exception.

## Environment Availability

| Dependency | Required by | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node | unit tests, typecheck | yes | 24.21.0 | — |
| Yarn | workspaces | yes | 4.18.1 | — |
| vitest | unit tests | yes | 5.1.1 | — |
| Docker client | E2E | yes | 29.9.3 (daemon not started at boot) | run `openvaa-stack-up` first |
| `openvaa-stack-up` | E2E | yes | `/usr/local/bin` | — |
| Root `.env` | E2E, `yarn dev` | not present | — | `openvaa-stack-up` fills it |
| `tests/e2e-runs/242-full` | baseline comparison | not present in this checkout | — | the orchestrator holds the baseline counts (1028/1028 at `32d4a3a23`, per STATE.md) |
| Context7 / `ctx7` | library docs | no | — | not needed: no library question arose |

Nothing blocks the unit work. The E2E runs need the stack started.

## Validation Architecture

### Test framework

| Property | Value |
|----------|-------|
| Framework | vitest 5.1.1 |
| Config | `apps/frontend/vite.config.ts` |
| Quick run | `cd apps/frontend && yarn vitest run src/lib/server/analytics src/lib/analytics/mappers src/lib/server/clientErrors src/routes/api/usage src/routes/api/client-error` (about 3 s) |
| Full unit suite | `yarn test:unit` |
| Types | `yarn workspace @openvaa/frontend typecheck` |

### Requirement to test map

| Behaviour | Type | Command | Exists? |
|-----------|------|---------|---------|
| Every event the relay builds carries `project` and `host` (page view and each other name) | unit | quick run, `relay.test.ts` | extend |
| Both mappers write `openvaa.project` and `openvaa.host` | unit | `posthog.test.ts`, `toLogRecord.test.ts` | extend |
| A forged attribute or envelope member never reaches the queue | unit | `relay.test.ts` | new case |
| A forged attribute on an envelope loses to the server's value in both mappers | unit, with control | `posthog.test.ts`, `toLogRecord.test.ts` | new case |
| Two projects, one batch, each item its own stamp | unit, with control and one recorded red run | `relay.test.ts` | new case |
| The runtime asks the seam per request | unit | `runtime.test.ts` | new case |
| `$exception` events carry the stamp | unit | `toExceptionEvent.test.ts`, `clientErrors/runtime.test.ts` | extend |
| `requestStamp` normalises the id and takes the host from the origin | unit | `stamp.test.ts` | new file |
| No producer can omit the stamp | types | typecheck | — |
| The relay still works in a browser | E2E | targeted runs below | existing specs, unchanged |

### Sampling

- **Per task commit:** the quick run and the typecheck.
- **Per plan close:** `yarn test:unit`, `yarn lint:check`, `yarn format:check`, then the targeted E2E runs (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/263-<project> --no-db-reset --no-watch --project <project>`), one invocation per project.
- **Phase gate:** the orchestrator's full run on the integrated tip, plus the consent-free invocation.

### Wave 0 gaps

- `FE/lib/server/analytics/stamp.test.ts`, written red before `stamp.ts`.
- No framework or fixture work.

## Security Domain

| ASVS category | Applies | Control |
|---------------|---------|---------|
| V2 Authentication | no | the relay is anonymous by design |
| V3 Session management | no | the request carries no cookie |
| V4 Access control | no | — |
| V5 Input validation | yes | the strict zod vocabulary, unchanged; the stamp never comes from input |
| V6 Cryptography | no | none used; hashing is forbidden in these directories by `noAddressOrAgent.test.ts` |
| V7 Logging | yes | the `log` provider's line gains two non-personal attributes; failure records still carry counts and codes only |

| Threat | STRIDE | Mitigation |
|--------|--------|------------|
| A client labels its events as another project's | Spoofing, Tampering | server-set envelope; strict vocabulary; mapper order; overwrite tests with controls |
| One request's stamp applied to another's events in a shared batch | Tampering | per-event stamp at enqueue; two-project test |
| A spoofed `Host` changes `openvaa.host` | Spoofing | production takes the origin from `ORIGIN` (required at start-up); in `host` mode Phase 264's CloudFront Function and Phase 265's trusted header own this |
| The stamp identifies a visitor | Information disclosure | both values describe the deployment, not the visitor; the page view stays without a visit id |
| A new read of `PUBLIC_PROJECT_ID` survives Phase 265 unrerouted | Tampering (cross-tenant mislabel) | one read, in one function, per call; RES-02's guard will list it |

## Recommended plan split

Two plans, in sequence. No migration, no `[db]` commit, no locale string.

### Plan 263-01: the stamp and its unit proof

Tests first (red), then the code, in this order: `stamp.test.ts` and `stamp.ts`; the envelope type; `relay.ts` and its tests; the two mappers and their tests; the client error forward; fixtures in the remaining test files. Then the two product mutations, each run once red and recorded.

Files:
- `apps/frontend/src/lib/analytics/analyticsEvent.type.ts`
- `apps/frontend/src/lib/analytics/mappers/toLogRecord.ts`, `toLogRecord.test.ts`
- `apps/frontend/src/lib/server/analytics/stamp.ts` (new), `stamp.test.ts` (new)
- `apps/frontend/src/lib/server/analytics/relay.ts`, `relay.test.ts`
- `apps/frontend/src/lib/server/analytics/runtime.ts`, `runtime.test.ts`
- `apps/frontend/src/lib/server/analytics/providers/posthog.ts`, `posthog.test.ts`
- `apps/frontend/src/lib/server/analytics/providers/log.test.ts`, `index.test.ts`, `provider.type.ts` (doc comment only, if at all)
- `apps/frontend/src/lib/server/analytics/queue.test.ts`
- `apps/frontend/src/lib/server/clientErrors/toExceptionEvent.ts`, `toExceptionEvent.test.ts`, `runtime.ts`, `runtime.test.ts`

Not touched: both `+server.ts` routes and their tests, `hooks.server.ts`, `constants.ts`, `events.schema.ts`, `batch.schema.ts`, anything under `tests/`, `infra/` or `apps/supabase/`.

### Plan 263-02: docs, the review lens and the browser proof

- `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md`: the envelope sentence (line 23), one sentence under "What a provider sees" (line 87 to 89), and one line on filtering a shared PostHog project by `openvaa.project`.
- `.claude/skills/openvaa-review/references/lenses/analytics.md`: one criterion on server-set envelope members (optional).
- Targeted E2E runs after 01's last code commit: `voter-pageview-only`, `client-error-reporting`, and `analytics-default-standalone` (or `voter-prefs-tracking`), each green, with the recorded deltas (expected 0) and the stamped log line as evidence.

The two could be one plan; they are split so the docs and the E2E evidence do not hold up the code review of 01.

### Files shared with Phases 262 and 264

- **Product code, tests, infra, Supabase: none.** 263 stays inside `apps/frontend/src/lib/{analytics,server/analytics,server/clientErrors}`; 262 is `apps/supabase`, `packages/supabase-types` and the bootstrap; 264 is `infra/` and `apps/supabase/supabase/config.toml` (ROADMAP wave table). This is from the roadmap's description: neither phase has plans yet, so it is unobserved (A7).
- **Docs:** 263 edits only the analytics configuration page. 262 and 264 are expected to edit the deployment guide. No overlap expected.
- **Planning files all three write:** `.planning/workstreams/multi-tenant/ROADMAP.md` (the phase checkboxes and the Progress table), `STATE.md` and `REQUIREMENTS.md` (the traceability table). These will conflict if each worktree commits them; the orchestrator should write them on the integrated branch.
- **`infra/scripts/posthog-read.sh`** is read by this research and not edited. If A4 turns out wrong, the fix lands in Phase 264's directory.

## Project Constraints (from CLAUDE.md)

- Failing E2E is a cardinal failure; a "did not run" counts as failed; a void run is not evidence; no flaky exemption.
- Inside a phase: targeted `--project` runs only, each new or rewritten test red first, one targeted green run per affected project after the plan's last code commit, with test-count deltas and title pins recorded; the full run is at the phase's end.
- E2E goes through `tests/scripts/e2e-run.sh --run-dir ... --no-db-reset`; in this cloud environment `openvaa-stack-up` first and `--no-watch`.
- Comment hygiene: no history, no planning references beyond `see phase N`, nothing addressed to a reviewer; exported symbols carry TSDoc.
- TypeScript strictly, no `any`; imports use the `#lib/...` aliases with file extensions.
- Never commit `.env` or secrets.
- User-facing strings in all locales: none are added here.
- Check the work against `.agents/code-review-checklist.md` (documentation updated; tests assert behaviour, not incidental counts).

## Sources

### Primary (HIGH): this repository at `60af442ff`
- `apps/frontend/src/lib/server/analytics/` (`relay.ts`, `runtime.ts`, `queue.ts`, `providers/*.ts`, and their tests), `apps/frontend/src/lib/analytics/` (`analyticsEvent.type.ts`, `batch.schema.ts`, `events.schema.ts`, `mappers/toLogRecord.ts`), `apps/frontend/src/lib/server/clientErrors/`, `apps/frontend/src/routes/api/{usage,client-error}/`
- `apps/frontend/src/lib/utils/{constants,projectId}.ts`, `hooks.server.ts`, `lib/server/startup/requiredEnv.ts`
- `node_modules/@sveltejs/adapter-node/src/handler.js` (6.0.5), `node_modules/@sveltejs/kit` (3.4.0)
- `infra/modules/frontend-service/edge.tf`, `infra/scripts/posthog-read.sh`
- `tests/playwright.config.ts`, `tests/README.md`, `tests/tests/fixtures/shared/relayCapture.fixture.ts`
- `.planning/workstreams/multi-tenant/{ROADMAP,REQUIREMENTS,STATE}.md`, `.planning/research/multi-tenant/{AUDIT,CONFIG-AUDIT}.md`
- A local run of the 15 analytics and client error test files: 307 passed

### Not consulted
- PostHog's documentation and any live PostHog project (A4).
- Context7 (not installed; no library question needed it).

## Metadata

**Confidence breakdown:**
- Event path and stamp location: HIGH, every step read at file and line.
- Tests and controls: HIGH for what exists; the new cases are designs.
- Seam for Phase 265: MEDIUM, 265 is unplanned.
- E2E impact (delta 0): MEDIUM until the targeted runs confirm.

**Research date:** 2026-12-13
**Valid until:** the next change to `lib/server/analytics/` or the planning of Phase 265, whichever comes first.
