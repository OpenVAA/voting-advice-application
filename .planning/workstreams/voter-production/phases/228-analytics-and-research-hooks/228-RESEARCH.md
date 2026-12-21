# Phase 228: Analytics and Research Hooks - Research

**Researched:** 2026-12-21
**Domain:** Frontend analytics pipeline (closed event vocabulary, batch envelope, same-origin relay, providers), app settings (app-shared type + strict stored schema + deep merge), voter-app session state (sessionStorage), results preview component, survey link, voters' privacy page
**Confidence:** HIGH for the pipeline, schema and settings findings (every claim read in the tree at d262fa148 or measured with the repo's own zod 4.6.7 and SvelteKit 3.4.0); MEDIUM for the SSR/hydration recommendation and the URL-stripping assessment (reasoned from source, not run in a browser)

## Summary

The pipeline is ready for the four new events: each is one `z.strictObject` member of `EventSchema`, one fixture in `events.fixtures.ts`, one catalogue row on the developers' analytics page (a unit test gates that row), and `resultsPreview_entity` in `SENSITIVE_EVENTS`. Nothing in the relay or the providers has to change for them. The two batch fields are the real work. They belong in the strict `BatchSchema` envelope beside `routeId` and `locale`. `parseBatch` returns them, the relay's `BuildContext` carries them, and `buildEvent` stamps them onto every kept event but the pageview. `AnalyticsEvent` gains two optional top-level members beside `visitId`, and the log and PostHog mappers write them as namespaced keys (`openvaa.testCondition`, `openvaa.trackingId`). **The relay has no app settings at hand:** it gets only the env-resolved `AnalyticsConfig`, and the settings live in the per-project DB row read by the universal root load. So the relay can check only the token shape. Both fields use the existing `ID_PATTERN` (`/^[A-Za-z0-9_-]{1,64}$/`), which is exactly D-08's trackingId format. Condition names must be constrained to the same pattern in the stored schema, so a valid deployment name always passes the relay.

The settings side reuses Phase 226/227's pattern. `StoredSettingsSchema` is a single strict object today, so a self-referencing variant needs a split: a base object of today's members, then `Base.extend({ testConditions: z.record(Name, Base.optional().catch(undefined)).optional().catch(undefined) })`. Measured with the repo's zod 4.6.7: `.extend` keeps the object strict, a variant that names `testConditions` fails the strict base (so D-05's "a variant must not override testConditions" falls out of the schema), and a bad record key drops the whole map. A per-entry `.catch` leaves an `undefined` entry that needs a filtering transform. No DB migration is needed. `app_settings.settings` has no write-side validation ("Nothing validates the columns on write", `106-app-settings.sql:97`), and `get_public_app_settings` (closed projects) answers only four members, so conditions are simply off on a closed project. One adapter detail matters: `_getAppSettings` localises `notifications.*.title/content` at the top level only. A variant that sets a notification would reach the app with raw locale objects unless the same localisation runs per variant.

The hard part is **where and when the condition is applied**. `appContext` computes the effective settings in a synchronous field initializer that runs on the server and the client (SSR-correct, no flash). sessionStorage does not exist on the server. Applying the stored condition in the client constructor would make the client's first render differ from the server HTML, and Svelte 5 hydration does not repair text that differs. The safe split is as follows. The URL parameter is honoured in the initializer on both sides, because both can read it identically, so a research link's landing page is server-rendered in its condition. The stored condition is applied after hydration, from the root layout's existing `afterNavigate`, which runs once on `enter` and on every later navigation. That costs a one-time default-to-variant switch on a reload without the parameter; the docs must state it. Route loads (`selectionDataOf` in the `(located)` and `elections` loads, the `nominations` layout gate) merge settings independently and cannot read sessionStorage on the server. **They keep deciding with the base settings**, which bounds D-05's "any app setting" (open question 1).

**Primary recommendation:** Build it in four layers.

1. **Settings (app-shared):** `testConditions` type, name pattern, base/extended stored schema with rejection tests, and a pure `testConditionVariant(settings, name)`.
2. **Pipeline:** event members, fixtures, `SENSITIVE_EVENTS`, envelope fields in `BatchSchema` / `parseBatch` / relay / `AnalyticsEvent` / mappers, and `buildBatch` and the tracking service passing the two fields only when non-pageview events go.
3. **Session state:** one `researchSession` producer in `appContext`. It holds the condition name and the trackingId in sessionStorage, written only when a valid parameter arrives, never as a default. It applies the variant, feeds the tracking service and the survey, and exposes booleans to the privacy page. The root layout's `afterNavigate` drives it.
4. **Surfaces:** `ResultsPreview` tracking with module-level once-per-page-life latches, `{trackingId}` in the survey, the two privacy lines in 7 catalogues, docs and `228-PRIVACY-REVIEW.md`.

Do not touch the `(located)` load. Do not strip the parameters from the URL in this phase (SvelteKit 3.4's non-deprecated shallow `goto` fires the navigation hooks; see Pitfall 6).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Event vocabulary, sensitivity, envelope shape | Shared frontend module `lib/analytics/` (browser + relay run the same `parseBatch`) | — | One schema judged on both sides; the relay re-parses everything |
| Stamping `testCondition` / `trackingId` onto kept events | API / Backend: relay (`lib/server/analytics/relay.ts`) | Browser `buildBatch` (puts them in the envelope only when events may be sent) | The relay is the one place an event is rebuilt; it never stamps the pageview, whatever the browser sent |
| Checking a condition name against the deployment's names | Browser (`researchSession`, against `appSettings.testConditions`) | Relay checks token shape only | The relay has env config only; settings are a per-project DB row read by the universal load |
| `testConditions` shape and validation | `@openvaa/app-shared` (type + `StoredSettingsSchema`) | Supabase JSONB `app_settings.settings` (no write validation, no migration) | Same layer as every other setting; dev-seed's writer validates seeded rows with the same schema |
| Applying the variant | Frontend `appContext` (SSR initializer from the URL; post-hydration from sessionStorage) | — | The only consumer of merged settings that both SSR and client share; loads stay on base settings |
| Keeping condition and trackingId for the tab | Browser sessionStorage via `persistedState.svelte.ts` | — | D-06/D-08 tab lifetime; the server never sees them except inside a batch |
| Preview events | Browser component `ResultsPreview.svelte` (via `voterCtx.track`) | — | The component owns the toggle, the auto-open derivation and the chips |
| Survey `{trackingId}` | Frontend `survey.svelte.ts` producer | — | Existing placeholder substitution site |
| Privacy notice lines | Frontend route `(voters)/privacy/+page.svelte` + 7 message catalogues | — | Existing conditional-notice pattern |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### D-01 Live-results events (ANLT-01, L5) — Kalle: open/close, first shown, entity opened
- `resultsPreview_open {trigger: 'voter' | 'auto'}` — the strip opens; `auto` when it opens itself at the threshold (226 auto-open), `voter` by hand.
- `resultsPreview_close {}` — the voter collapses it.
- `resultsPreview_shown {answerCount}` — once per visit (page lifetime), when the strip first becomes available; `answerCount` a whole number.
- `resultsPreview_entity {entityType, score}` — a chip in the strip opens an entity drawer. `score` is the whole-percentage match score, exactly as `results_ranked_entity` carries it.
- No event when the top list changes after an answer (Luxembourg's `resultsPreview_updated` is not ported).
- Weight events `answer_setWeight {questionId, weight}` / `answer_resetWeight {questionId}` already exist (Phase 225, `questionWeightState.svelte.ts`) and stay as they are; the phase confirms them in the review.

### D-02 Scores in the entity-open event — Kalle's explicit change to the roadmap criterion
ROADMAP success criterion 1 and ANLT-01 say the new events "carry no entity names or scores". Kalle chose `{entityType, score}` for `resultsPreview_entity`, mirroring `results_ranked_entity`. **No entity names or ids**; the score is allowed for this one event. Phase close updates ANLT-01 and criterion 1 wording to "carry no entity names or ids; the entity-open event carries the match score, as `results_ranked_entity` does".

### D-03 Sensitivity — Kalle: only the entity open
`resultsPreview_entity` goes into `SENSITIVE_EVENTS`. `resultsPreview_open`, `_close` and `_shown` are not sensitive. (Weight events are already sensitive.)

### D-04 Test conditions defined in DB app settings (ANLT-02, L3)
A `testConditions` map in the dynamic app settings (`app_settings`), keyed by condition name; each value is a variant. Strict stored schema member like the other settings (`.optional().catch(undefined)` pattern from 226/227), with rejection tests. Off when absent or empty.

### D-05 A variant may override any app setting
A variant is a deep-partial of the dynamic app settings, merged over the merged settings with the existing deep merge (`mergeSettings`, lists replace whole), and the result is validated by the same schema. (A variant must not be able to override `testConditions` itself.)

### D-06 Condition lifetime — Kalle: tab session; unknown value = no condition
`?testCondition=<name>` with a name defined in `testConditions` selects it and stores it in sessionStorage, so it survives navigation and reloads in that tab and ends when the tab closes. A later valid parameter replaces it. An unknown or empty name is ignored (default settings, no condition). No random assignment. Reading the parameter must respect the Results Navigation Invariant (no tracked URL read in the `(located)` load).

### D-07 Condition recorded on every batch
A `testCondition` field in the batch envelope (beside `routeId`/`locale`), validated by the relay, stamped onto every kept event except the pageview. Not a separate event.

### D-08 trackingId (ANLT-03, L4) — Kalle: tab sessionStorage, short token, every batch
- `?trackingId=<token>` is kept in sessionStorage for the tab (survives reloads, gone when the tab closes); a later valid parameter replaces it.
- Accepted format: 1–64 characters of `[A-Za-z0-9_-]`; anything else is ignored.
- Recorded as a `trackingId` batch-envelope field, stamped onto every kept event except the pageview, and only sent when non-pageview events may be sent (provider active, `analytics.trackEvents` on, consent granted or `free` mode, no GPC).
- **Kalle's choice:** unlike `visitId`, `trackingId` also goes on sensitive events in consent-free mode (panel research needs the whole picture per respondent).

### D-09 Survey placeholders — Kalle: keep `{sessionId}`, add `{trackingId}`; no `{vaaSessionId}`
The survey `linkTemplate` keeps `{sessionId}` (the visit id, filled under today's rules) and gains `{trackingId}` (the kept trackingId, or `''`). `{vaaSessionId}` is **not** added. Phase close updates ANLT-03 and ROADMAP criterion 3 wording accordingly.

### D-10 Privacy review — Kalle approved inline (2026-12-21)
The review is this discussion: Kalle approved the event list D-01..D-03, the batch fields D-07/D-08 (with trackingId on all events) and D-11. The phase writes it down as `228-PRIVACY-REVIEW.md` (each event, attribute and batch field: what it reveals, sensitivity, consent gating, approval), with no further sign-off needed. The openvaa-review analytics lens criteria (`anl-*`) still apply in the quality pass.

### D-11 Privacy notice — Kalle: yes, conditionally
The voters' privacy page gains a line when a test condition is active and a line when a trackingId is held, following the existing conditional survey/visit-id notice (`routes/(voters)/privacy/+page.svelte`). All seven catalogues.

### Claude's Discretion
- Exact names of the batch fields and the sessionStorage keys; the helper that reads the two parameters (outside the `(located)` load's tracked reads).
- Whether `testCondition`/`trackingId` are dropped from the URL after being stored.
- How the relay checks `testCondition` against the deployment's names (it may only check the token shape if the server has no settings at hand; say which in research).
- Publisher and developer docs, skills, and E2E throwaways per the standing E2E rule.

### Deferred Ideas (OUT OF SCOPE)
- Random (weighted) assignment of a condition when no parameter is given.
- An event when the preview's top list changes after an answer.
- Admin App UI for test conditions.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ANLT-01 | Weight changes and live-results views and opens are analytics events, in `events.schema.ts` and the relay allowlist, carry no entity names or scores (amended by D-02: no names or ids; the entity-open event carries the score), and pass a privacy review (L5) | § Pattern 1 (schema members), § Pattern 5 (emission sites and latches), § Privacy review inputs; the relay "allowlist" *is* `EventSchema` via `parseBatch`, nothing else to register |
| ANLT-02 | Test conditions selected by `?testCondition=` as setting variants; the condition is recorded in analytics (L3) | § Pattern 2 (envelope + relay stamping), § Pattern 3 (stored schema), § Pattern 4 (`researchSession`, SSR split, variant merge) |
| ANLT-03 | `trackingId` URL parameter kept for the session; survey placeholders filled (amended by D-09: `{sessionId}` + `{trackingId}`, no `{vaaSessionId}`) (L4) | § Pattern 2, § Pattern 4, § Pattern 6 (survey + privacy lines) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Results Navigation Invariants:** the `(located)` load must not read the URL tracked; `layout.tracking.test.ts` guards it. This phase does not touch that load. Parameter reading goes into `appContext` (SSR initializer) and the root layout's `afterNavigate`.
- **Context Destructuring Rule:** never destructure a reactive accessor. New accessors on `appContext` must be own-enumerable (`Object.defineProperty(…, {enumerable: true})` or handle objects), because voter, contestant and admin contexts spread `{ ...appContext }`. `appContext.spread.svelte.test.ts` asserts every member survives. Read `ctx.X` in consumers.
- **Comment hygiene:** no historical narrative, no `.planning/` paths, no `D-NN` ids in code comments; `see phase 228` is the only allowed form. Every touched comment is reviewed.
- **TypeScript strict, no `any`;** TSDoc on exported symbols.
- **Localization:** every user-facing string in all 7 catalogues (en fi sv da et fr lb, `apps/frontend/messages/<locale>/privacy.json`).
- **WCAG 2.1 AA:** the privacy lines are plain paragraphs; the preview is unchanged visually.
- **E2E Hard Rule:** within the phase, targeted `--project` runs only; new tests are throwaways, red first, then green, then parked under the phase's `throwaway/`; the full suite is Phase 229's. A "did not run" test is a failure; a void run (exit 8) is re-run under a new `--run-dir`.
- **Settings architecture:** `DynamicSettings` is the hand-written published contract; `StoredSettingsSchema` describes the stored variant and is strict at every level.
- **Code review checklist** (`.agents/code-review-checklist.md`) and the openvaa-review analytics lens (`anl-coverage`, `anl-schema`, `anl-sensitivity`, `anl-gates`, `anl-contestant-admin`).
- Cloud environment: Docker is not started at boot; run `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run.

## Standard Stack

No new dependency. Everything is in the tree.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| zod | 4.6.7 (catalog `^4.6.6`) [VERIFIED: node_modules/zod/package.json] | Event vocabulary, batch envelope, stored settings | Already the schema layer for all three |
| @sveltejs/kit | 3.4.0 [VERIFIED: node_modules] | `afterNavigate`, `page` from `$app/state` | Existing |
| svelte | 5.57.1 [VERIFIED: node_modules] | runes producers | Existing |
| vitest | repo's | unit tests (`yarn workspace <ws> test:unit`) | Existing |

### Supporting (in-tree modules to reuse)
| Module | Purpose | When to Use |
|---------|---------|-------------|
| `ID_PATTERN` (`lib/analytics/constants.ts:32`) | `/^[A-Za-z0-9_-]{1,64}$/` | trackingId format, relay shape check of both fields |
| `mergeSettings` / `DeepPartial` (`packages/app-shared/src/utils/mergeSettings.ts`) and `mergeAppSettings` (`apps/frontend/src/lib/utils/settings.ts`) | deep merge, lists replace whole, `SETTINGS_REPLACED_WHOLE` | Variant over merged settings (D-05) |
| `sessionStorageState` (`lib/contexts/utils/persistedState.svelte.ts:53`) | sessionStorage handle | Condition + trackingId keys (needs a "do not persist the default" option; see Pitfall 3) |
| `NumAnswersSchema`, `EntityTypeSchema` (`events.schema.ts`) | attribute schemas | `answerCount`, `entityType` |
| `parseWithPartialPreserve` (adapter) | stored settings parse | Already parses the column; the new member rides along |
| `createRelayCapture` / `flushUntil` (`tests/tests/fixtures/shared/relayCapture.fixture.ts`) | E2E batch capture | Throwaway assertions; its `RelayBatch` type needs the two optional fields |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. slopcheck was not run; there is nothing to check.

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 research link  ?testCondition=B&trackingId=r123
        |
        v
 [SSR: appContext field initializer] --reads page.url param + page.data.appSettingsData.testConditions
        |   valid name? -> effective = merge(base, variant B)   (server HTML in condition B)
        v
 [client hydration: same initializer, same URL] -> identical first render
        |
        v
 [root +layout afterNavigate (enter + every nav)] --page.url--> researchSession.applyParams(url)
        |     valid testCondition -> sessionStorage 'appContext-testCondition'
        |     valid trackingId    -> sessionStorage 'appContext-trackingId'
        |     no param            -> read sessionStorage (reload case) -> re-merge variant
        v
 appSettings (variant applied) ----> voter/contestant/admin UIs
        |                       \--> NOT the route loads (selectionDataOf, nominations gate): base settings
        |
 ResultsPreview --track()--> tracking buffer <-- other track() calls
                                   |
           onNavigate / hidden / pagehide flush (submitAllEvents)
                                   |
              sendPolicy: maySendPageview / maySendEvents
                                   |
   buildBatch {routeId, locale, testCondition?, trackingId?, events[]}
       (the two fields only when sendEvents and >=1 non-pageview event)
                                   |
                         POST /api/usage (same origin)
                                   |
 relay: GPC? same-origin? size/type -> parseBatch (BatchSchema strict: ID_PATTERN on both)
                                   |
   buildEvent: pageview -> {routeId, locale, params, duration}  (no visitId, no new fields)
               other    -> {..., visitId? (mode rules), testCondition?, trackingId? (also on sensitive)}
                                   |
                        queue -> provider: log (toLogRecord) | posthog (toPostHogBatchItem)
                                 'openvaa.testCondition', 'openvaa.trackingId' properties

 survey link: linkTemplate {sessionId} <- visitId (mayFillVisitId)  {trackingId} <- held trackingId or ''
 privacy page: line if condition active; line if trackingId held
```

### Recommended file layout (new or touched)

```
packages/app-shared/src/settings/
├── testConditions.ts            # NEW: TEST_CONDITION_NAME_PATTERN (= ID_PATTERN form), TestConditionVariant/TestConditions types, testConditionVariant(settings, name)
├── testConditions.test.ts       # NEW
└── dynamicSettings.type.ts      # + testConditions?: TestConditions; survey.linkTemplate docs ({trackingId})
packages/app-shared/src/data/schemas/storedSettings.schema.ts  # split Base / extended; testConditions member
apps/frontend/src/lib/analytics/
├── events.schema.ts / events.fixtures.ts / *.test.ts   # 4 events, SENSITIVE_EVENTS
├── batch.schema.ts (+test)                             # envelope fields
└── analyticsEvent.type.ts                              # testCondition?, trackingId?; ExceptionEvent omits them
apps/frontend/src/lib/analytics/mappers/toLogRecord.ts, lib/server/analytics/providers/posthog.ts, relay.ts (+tests)
apps/frontend/src/lib/contexts/app/
├── researchSession.svelte.ts (+test)   # NEW producer: params -> sessionStorage -> condition name / trackingId handles
├── appContext.svelte.ts / appContext.type.ts           # wire producer; effective settings incl. variant; own-enumerable `research` handle
├── tracking/trackingService.svelte.ts, batchBuilder.ts # pass the two fields
└── survey.svelte.ts                                    # {trackingId}
apps/frontend/src/lib/utils/settings.ts                 # mergeInitialAppSettings(..., conditionName?) or a sibling
apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts  # option: do not persist the default
apps/frontend/src/lib/dynamic-components/resultsPreview/
├── ResultsPreview.svelte (+test)       # track calls
└── previewEvents.ts (+test)            # NEW: once-per-page-life latches
apps/frontend/src/routes/+layout.svelte                 # afterNavigate -> research params
apps/frontend/src/routes/(voters)/privacy/+page.svelte  # two lines
apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/privacy.json
apps/docs/... (see § Docs and skills)
```

### Pattern 1: An event is a schema member (ANLT-01)

```typescript
// events.schema.ts, inside EventSchema's discriminated union (house style: TSDoc line above each)
/** The voter opened the results preview on the question pages: by hand, or by itself once enough questions are answered. */
z.strictObject({
  name: z.literal('resultsPreview_open'),
  ...COMMON,
  attributes: z.strictObject({ trigger: z.enum(['voter', 'auto']) })
}),
/** The voter collapsed the results preview. */
z.strictObject({ name: z.literal('resultsPreview_close'), ...COMMON, attributes: NO_ATTRIBUTES }),
/** The results preview first appeared in this page life, with how many questions the voter had answered then. */
z.strictObject({
  name: z.literal('resultsPreview_shown'),
  ...COMMON,
  attributes: z.strictObject({ answerCount: NumAnswersSchema })
}),
/** A match in the results preview opened its details. */
z.strictObject({
  name: z.literal('resultsPreview_entity'),
  ...COMMON,
  attributes: z.strictObject({ entityType: EntityTypeSchema, score: z.number().int().min(0).max(100) })
}),
```

Then add `'resultsPreview_entity'` to `SENSITIVE_EVENTS` and extend its docblock ("which entity they opened from the results preview and how well it matched"). Add one `VALID_EVENTS` entry per name in `events.fixtures.ts`; `toLogRecord.test.ts` iterates `EVENT_NAMES` over `VALID_EVENTS`, so a missing fixture fails there. Add four rows to `## Event catalogue` on `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md`. `eventCatalogue.test.ts` fails without them and checks that the last cell says `sensitive` exactly for `resultsPreview_entity`. [VERIFIED: codebase] The relay needs no allowlist edit: `parseBatch` parses every event with `EventSchema`.

### Pattern 2: Envelope fields, relay stamping (ANLT-02/03)

```typescript
// batch.schema.ts
const EnvelopeTokenSchema = z.string().regex(ID_PATTERN);
export const BatchSchema = z.strictObject({
  routeId: ...,
  locale: ...,
  /** The test condition the visitor's tab is in; see phase 228. */
  testCondition: EnvelopeTokenSchema.optional(),
  /** The research tracking id the tab holds. */
  trackingId: EnvelopeTokenSchema.optional(),
  events: ...
});
// ParsedBatch ok-arm gains testCondition?: string; trackingId?: string
```

```typescript
// relay.ts buildEvent, non-pageview arm
const built: AnalyticsEvent = { name: event.name, time, app, attributes: { ...event.attributes } };
const visitId = keptVisitId(event, config, receivedAt);
if (visitId !== undefined) built.visitId = visitId;
if (testCondition !== undefined) built.testCondition = testCondition;
if (trackingId !== undefined) built.trackingId = trackingId;   // also on sensitive events in free mode (D-08)
// the pageview arm is untouched: it never gets either field
```

- `AnalyticsEvent` gets `testCondition?: string; trackingId?: string` beside `visitId`, not inside `attributes`, because attributes are per-vocabulary and a top-level member cannot collide with one. `ExceptionEvent` becomes `Omit<…, 'visitId' | 'testCondition' | 'trackingId'>`.
- `toLogRecord`: `...(event.testCondition === undefined ? {} : { 'openvaa.testCondition': event.testCondition })`, and the same for `openvaa.trackingId`, mirroring `openvaa.app` and `session.id`.
- `toPostHogBatchItem`: the same two properties. Mirror the defensive pageview rule there (`event.name === PAGEVIEW ? undefined : …`) as it does for `visitId`. Do **not** use trackingId as `distinct_id`; keep `$process_person_profile: false`.
- **The relay check is shape-only** (Claude's discretion resolved): `RelayDeps` holds `config: AnalyticsConfig` from env (`lib/server/analytics/env.ts`). The settings are a per-project row read by the universal root load with the visitor's cookies, and the relay must read no cookie (`relay.ts` docblock, `noAddressOrAgent.test.ts`). The browser sends only names it found in `appSettings.testConditions`. A hostile client can still send any token-shaped label. Record that in the privacy review: it is bounded to 64 characters of `[A-Za-z0-9_-]`, like any id attribute. [VERIFIED: codebase]
- An invalid envelope token refuses the whole body (400), as the strict envelope does today for a bad `routeId`. The browser validates first, so a legitimate client never hits it.

```typescript
// batchBuilder.ts — new optional inputs; include them only when at least one non-pageview event survives
const fields = rest.length > 0 ? { ...(testCondition && { testCondition }), ...(trackingId && { trackingId }) } : {};
// the byte budget's empty-envelope size must be JSON.stringify({ routeId, locale, ...fields, events: [] })
```

`TrackingServiceImpl.submitAllEvents` passes `testCondition` and `trackingId` only when `sendEvents` (`maySendEvents(input)`), exactly like `visitId` today. That is D-08's gating: provider active, `trackEvents`, consent or `free`, no GPC. New constructor inputs: `testCondition: () => string | undefined`, `trackingId: () => string | undefined`. They are read at flush time, not at `track` time. The root layout's `onNavigate` flush runs before the next page's `afterNavigate`, so the events of one page go out with the values that held on it.

### Pattern 3: Stored schema with a self-excluding variant (D-04/D-05)

```typescript
// storedSettings.schema.ts
const StoredSettingsBaseSchema = z.strictObject({ /* every member of today's StoredSettingsSchema */ });

/** A condition name: the token the relay admits in a batch envelope. */
const TestConditionNameSchema = z.string().regex(TEST_CONDITION_NAME_PATTERN);

export const StoredSettingsSchema = StoredSettingsBaseSchema.extend({
  testConditions: z
    .record(TestConditionNameSchema, StoredSettingsBaseSchema.optional().catch(undefined))
    .transform((conditions) =>
      Object.fromEntries(Object.entries(conditions).filter(([, variant]) => variant !== undefined))
    )
    .optional()
    .catch(undefined)
});
```

Measured against zod 4.6.7 in this repo:
- `.extend` on a `strictObject` stays strict: an unknown top-level key still fails.
- `{ testConditions: { ok: {...}, 'bad name': {} } }` with a whole-map `.catch` → `testConditions` dropped entirely: one bad key drops every condition.
- A variant `{ testConditions: {} }` fails the strict base → caught. That is D-05's self-override guard, free.
- With a per-entry `.optional().catch(undefined)`, an invalid variant becomes an `undefined` entry, so the transform above is needed to drop it. [VERIFIED: node run in packages/app-shared]

Rejection tests to add in `storedSettings.schema.test.ts`:
- an unknown key inside a variant drops only that condition;
- a variant naming `testConditions` drops only that condition;
- a name with a space, an empty name or a 65-character name drops the map;
- a non-object map drops the map;
- siblings (`matching`, `questions`, …) survive every case;
- `{}` and an absent member parse.

The top-level docblock lists the members that "parse as absent" (the 226/227 exceptions). `testConditions` joins that list.

`DynamicSettings` (hand-written contract) gains:

```typescript
/** Named variants a research deployment selects with `?testCondition=<name>`; see `testConditions.ts`. */
testConditions?: Record<string, TestConditionVariant>;
// testConditions.ts
export type TestConditionVariant = DeepPartial<Omit<DynamicSettings, 'testConditions'>>;
```

No default in `dynamicSettings.ts` (absent = off). No migration: the column has no write validation (`106-app-settings.sql:97`). Closed projects get no conditions, because `get_public_app_settings` answers four members. [VERIFIED: codebase] dev-seed's writer parses seeded rows with `StoredSettingsSchema` (`packages/dev-seed/src/writer.ts:153`), so an E2E template or a throwaway write can carry `testConditions`, and the parse proves it. That writer uses `merge_jsonb_column`; check whether that deep-merges a map before relying on a partial write that removes a condition (the 226 throwaway restored the whole row with `replaceAppSettings`; do the same).

**Adapter:** in `_getAppSettings`, apply the notification localisation to every variant's `notifications` too. Extract the loop into a helper used for the root and per variant. Otherwise a variant's notification renders `[object Object]`.

### Pattern 4: `researchSession` producer, the SSR split and the variant merge (D-05/D-06/D-08)

- **Pure helpers** (unit-testable, no runes):
  - `readTestConditionParam(searchParams, names)` → name or `undefined`. Empty, unknown or repeated → `undefined`. Use `searchParams.get`, the first value.
  - `readTrackingIdParam(searchParams)` → token matching `ID_PATTERN` or `undefined`.
  - `testConditionVariant(settings, name)` → `settings.testConditions?.[name]`, guarded with `Object.hasOwn` (no prototype keys).
- **Effective settings:**

```typescript
effective = name && variant ? mergeAppSettings(mergeInitialAppSettings(static, dynamic, db), variant) : mergeInitialAppSettings(static, dynamic, db)
```

  This is one helper in `lib/utils/settings.ts` (for example `mergeInitialAppSettings(static, dynamic, db, testCondition?)`), used by the field initializer **and** the post-navigation re-merge `$effect` in `appContext`. Any of the three re-merge sites that forgets the condition drops the variant on the next payload.
- **Initializer (SSR and client identical):** read `page.url.searchParams` and validate against the DB payload's `testConditions`. No sessionStorage read here: on the server it does not exist, and a client-only read would make the hydration render differ from the server HTML.
- **After hydration:** the root `+layout.svelte` already has `afterNavigate(() => { startPageview(...); ... })`. Add `appCtx.applyResearchParams(page.url)` there. It is a method on `appContext`, an arrow field, so it survives the spreads.
  1. A valid param is stored and replaces the old value (D-06/D-08: "a later valid parameter replaces it").
  2. An invalid or absent param leaves the stored value.
  3. Without a valid param, the stored condition is applied if its name still exists in `testConditions`.
  4. The settings are re-merged only when the active name changes (reference guard, like `#prevAppSettingsData`, to avoid the filter-group cascade documented in `appContext.svelte.ts:265-267`).
- **Why the root `afterNavigate`, not the `appContext` constructor:** `AppContextProvider` is constructed headlessly in `appContext.spread.svelte.test.ts` with `$app/state` mocked and no navigation module. Registering `afterNavigate` there would need new mocks. The root layout already owns the navigation hooks (and `routes/layout.tracking.svelte.test.ts` fakes the app context, so it needs the new method on its fake). This touches no load, so the Results Navigation Invariant holds by construction. [VERIFIED: codebase]
- **Surface:**
  - Forward an own-enumerable `research` handle: `{ readonly testCondition: string | undefined; readonly holdsTrackingId: boolean }`, for the privacy page. Add it to the spread test's member list.
  - Withhold the trackingId value itself, like `visitId` (`appContext.svelte.ts:233`). Only `trackingService` and `surveyLink` read it, straight from the producer.
- **Keys:** `appContext-testCondition` and `appContext-trackingId`, following the `<context>-<name>` convention of `appContext-userPreferences` and `voterContext-resultsPreviewOpen`.

### Pattern 5: Preview events (D-01/D-03)

In `ResultsPreview.svelte`, which owns the toggle, the derived `open`, the chips and `answeredCount`:
- **Toggle `onclick`:** `track(open ? 'resultsPreview_close' : 'resultsPreview_open', …)`, with `{trigger: 'voter'}` on open, then `voterCtx.setResultsPreviewOpen(!open)`.
- **Auto:** `open` is `voterCtx.resultsPreviewOpen ?? (!!settings?.initiallyOpen && reachedAtQuestionStart)`. Send `{trigger: 'auto'}` when `open` becomes true while `voterCtx.resultsPreviewOpen === null`, **at most once per page life**. The component remounts whenever the questions layout leaves a `[questionId]` page (category intros, the intro page), and `reachedAtQuestionStart` is re-derived on mount. An effect watching `open` would otherwise send `auto` again on every remount.
- **Shown:** when the strip first renders (`settings && election && answeredCount !== undefined`), once per page life, `{answerCount: answeredCount}`.
- **Entity:** chip `onclick`: `const { entity, match } = unwrapEntity(m); track('resultsPreview_entity', { entityType: entity.type, score: match!.score }); onOpenEntity(m)`. The chips come only from `isMatch` matches. `MatchBase.score` is `Math.round(matchFraction * 100)`, already an integer (`packages/matching/src/match/matchBase.ts:60`). The score is sent even when `contents` hides it from the voter, as `results_ranked_entity` does. [VERIFIED: codebase]
- **Latches:** put them in a tiny module (`previewEvents.ts`: `markOnce(kind: 'shown' | 'auto'): boolean`, `resetPreviewEventsForTests()`). A module variable lives exactly one document, the same lifetime as `visitId.ts`, so "per visit" means the same thing in both. Not voter-context state: `resetVoterData` (start over) must not resend `shown`.
- `track` comes from `getVoterContext()` (a stable reference, safe to destructure). The component test (`ResultsPreview.svelte.test.ts`) mocks the voter context, so add a `track` spy there.
- Update the component docblock (`### Tracking` or a line under Settings listing the four events) and the docs component page, which is generated from it.

### Pattern 6: Survey `{trackingId}` and the privacy lines (D-09/D-11)

```typescript
// survey.svelte.ts
const TRACKING_ID_PLACEHOLDER = /\{\s*trackingId\s*\}/g;
linkTemplate.replace(VISIT_ID_PLACEHOLDER, visitId ?? '').replace(TRACKING_ID_PLACEHOLDER, trackingId ?? '')
```

- The producer gets a third input handle, `trackingId`.
- The token alphabet is URL-safe, so no encoding is needed. `encodeURIComponent` is harmless; keep the behaviour identical to `{sessionId}`, which is unencoded.
- Add `linkTemplateCarriesTrackingId(template)` beside `linkTemplateCarriesVisitId` for the privacy page.

The privacy page gets two paragraphs, inside `{#if policy.projection.active}` after the survey notice:
- **`privacy.analytics.testCondition`:** shown when `ctx.research.testCondition !== undefined`. It says this visit is part of a study in which settings differ between groups, that the group's name goes with the usage events, and that it is kept in the tab until it is closed.
- **`privacy.analytics.trackingId`:** shown when `ctx.research.holdsTrackingId`. It says the research identifier from the link that opened the app is kept in this tab until it is closed, that it goes with every usage event, **including events that reveal answers**, and that it is added to the survey link when the survey asks for it.

Should these lines also require `policy.trackEvents`? Without `trackEvents` neither value is ever sent. But the condition still changes settings, and the trackingId still fills the survey link. Recommend:
- the condition line whenever `projection.active`, or even without an active provider, since the settings change is real;
- the trackingId line whenever held.

That is a wording question for the catalogues; see open question 4. All 7 catalogues: `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/privacy.json`. Update the privacy page's docblock `### Analytics` list.

### Anti-Patterns to Avoid
- **Reading the parameters in a load**, in particular the `(located)` load (CLAUDE.md invariant), or adding a `url` dependency to the root load, which would rerun it on every navigation and re-merge settings.
- **Applying the stored condition in the client's initial `$state`**: a hydration mismatch Svelte 5 does not repair (text nodes keep the server's value).
- **Persisting the default `null`** with today's `sessionStorageState`, which writes the default on construction (`persistedState.svelte.ts` "Persist the default on init"). That puts an `appContext-trackingId` key on every visitor's device.
- **Auto-granting consent when a trackingId arrives.** Luxembourg's `2e40e70f7` did this ("Data collection consent will be automatically granted if the parameter is provided"). D-08 keeps the normal gates. Do not port it.
- **A `trackingId_set` event** (Luxembourg): D-07/D-08 chose envelope fields instead.
- **Stamping in the browser per event:** the envelope is per batch, and the relay stamps. Per-event members would need every vocabulary member to admit them.
- **Putting the new fields in `attributes`:** they would collide with the strict per-event attribute objects and fail `EventSchema`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Deep merge of the variant | a new merge | `mergeAppSettings` (→ `mergeSettings`, `skipNullAtRoot`) | Already handles lists-replace-whole, `SETTINGS_REPLACED_WHOLE`, prototype keys, null at depth |
| Variant validation | a hand-written validator | `StoredSettingsBaseSchema` reused as the variant schema | D-05 "validated by the same schema"; strictness at every level comes for free |
| Token format | a new regex | `ID_PATTERN` | Identical to D-08's format; already the id-attribute rule |
| sessionStorage | raw `sessionStorage.getItem/setItem` | `sessionStorageState` + a `persistDefault: false` option | SSR gating, JSON parse fallback, one storage core |
| Batch capture in E2E | a new network listener | `createRelayCapture` | Already captures every batch body; extend `RelayBatch` with the two fields |
| Once-per-visit identity | sessionStorage flags | a module variable (like `visitId.ts`) | Page-life semantics with no device write |

**Key insight:** every hard piece already exists. The risk is in the seams: SSR vs client, settings vs loads, browser vs relay, consent text vs new identifiers.

## Common Pitfalls

### Pitfall 1: Hydration mismatch from sessionStorage in the initial settings
**What goes wrong:** the client reads the stored condition in the `$state` initializer and the first client render differs from the server HTML. Svelte 5 leaves mismatched text as the server wrote it.
**How to avoid:** the initializer reads only the URL parameter, which both sides see. Apply the stored value from `afterNavigate` (`enter`), which runs after hydration.
**Warning signs:** a throwaway reload without the parameter shows mixed default and variant text.

### Pitfall 2: Route loads ignore the variant
**What goes wrong:** `selectionDataOf` (`(located)/+layout.ts`, `elections/+page.ts`) and `(voters)/nominations/+layout.ts` call `mergeInitialAppSettings` themselves. A variant setting `elections.disallowSelection`, `elections.startFromConstituencyGroup` or `entities.showAllNominations` changes the UI but not the redirects, or the reverse.
**How to avoid:** document it as a limitation ("settings read by route loads follow the base settings"), or decide otherwise with Kalle (open question 1). Do not read sessionStorage in a universal load: the server pass cannot, and SSR and CSR would then redirect differently.

### Pitfall 3: A tracking identifier key on every device
**What goes wrong:** `sessionStorageState(key, null)` writes `null` at construction, so every voter journey leaves `appContext-trackingId` in sessionStorage. The device-state check in `analytics-privacy`, `analytics-gpc`, `voter-tracking-consent-free` and `contestant-terms-tracking` then fails. Adding the key to `ALLOWED_DEVICE_STATE` would contradict that allowlist's stated claim: "Nothing that identifies a visit is on it, so a tracking identifier in any store fails the check by name" (`tests/tests/utils/privacyAllowlists.ts`).
**How to avoid:** write the keys only when a valid parameter arrives. Give `sessionStorageState` an option not to persist the default, or let the producer keep `undefined` until a valid value comes. Then the canonical journeys write neither key and the allowlist needs no change. The throwaway asserts the two keys explicitly when it uses the parameters. This differs from CONTEXT's "Specific Ideas" note that the keys will need the allowlist like 226's did; see open question 5.

### Pitfall 4: Existing consent copy becomes untrue
**What goes wrong:**
- `privacy.analytics.content.free` says "Each event that reveals an answer or a preference carries no identifier shared with any other event … Nothing about this is stored on your device". With a held trackingId (D-08), sensitive events share it, and it is in sessionStorage.
- The developers' analytics page has the same false claims under Privacy mechanism: "nothing is kept in the browser for analytics but the consent choice", and the visit-id bullet.

**How to avoid:** the conditional trackingId line must state the exception plainly, in all 7 catalogues. The docs page gets a "Research hooks" subsection and amended bullets. `228-PRIVACY-REVIEW.md` records the exception as Kalle's D-08 decision.

### Pitfall 5: The analytics review lens will flag trackingId
**What goes wrong:** `anl-sensitivity` says no attribute may be "an identifier that links to a person", and `anl-gates` says no visit id on sensitive events in free mode. A panel trackingId is a respondent pseudonym, and D-08 puts it on sensitive events in free mode.
**How to avoid:** do not change the decision. The privacy review records it as an approved exception, with the reasoning:
- research deployments only;
- the value arrives in the visitor's own link;
- it is gated by the same send policy;
- it is disclosed on the privacy page.

Optionally add a one-line note to `.claude/skills/openvaa-review/references/lenses/analytics.md` naming the approved exception, so the quality pass does not re-raise it as `critical`.

### Pitfall 6: Stripping the parameters from the URL
**What goes wrong:**
- In SvelteKit 3.4.0, `replaceState` from `$app/navigation` is deprecated: it warns in dev, `client.js:2879`.
- The replacement, `goto(url, { shallow: true, replace: true })`, runs `before_navigate` and the `onNavigate` callbacks (`client.js:2906-2969`). The root layout's `onNavigate` then flushes and may start a document View Transition. `afterNavigate` then starts a new pageview for the same page.
- Raw `history.replaceState` is patched by SvelteKit (`client.js:155`).

**How to avoid:** do not strip in this phase (Claude's discretion resolved). The residual risk is that a copied address-bar URL carries the trackingId to another person. The in-app share action shares the Home route without parameters (`ShareAction.svelte:44`). Record the risk in the privacy review and the docs: researchers should send each respondent a personal link and expect occasional forwarding.

### Pitfall 7: Variant overrides with side effects
**What goes wrong:**
- A variant with `analytics.trackEvents: false` silences its own group, so no batch carries its condition.
- `access.underMaintenance` closes the app for one group.
- `survey` replaces the survey link per group, which is fine.

**How to avoid:** this is allowed by D-05. Add a short docs warning with the trackEvents example. The variant applies app-wide (voter, contestant, admin) in that tab; events from any app carry the condition.

### Pitfall 8: Byte budget and envelope size
**What goes wrong:** `buildBatch` computes the size from `JSON.stringify({ routeId, locale, events: [] })`. Adding up to 2×(64 + key) bytes without counting them can push a body over `MAX_BATCH_BYTES` by about 160 bytes.
**How to avoid:** include the fields in the empty-envelope size. Add a test at the boundary.

### Pitfall 9: Re-merge sites forget the condition
**What goes wrong:** `appContext` has the initializer and a post-navigation `$effect` that recomputes from `staticSettings, dynamicSettings, data` (`appContext.svelte.ts:270-276`). A new payload, such as signing in, would drop the variant.
**How to avoid:** route both through the one helper that takes the active condition name. Unit-test that a new payload keeps the variant.

### Pitfall 10: Unknown name when a condition is already stored
**What goes wrong:** D-06 "unknown or empty name is ignored (default settings, no condition)" can be read as "clear the stored one" or "keep the stored one".
**How to avoid:** implement "ignored" as "the parameter has no effect", so the stored condition stays, symmetric with trackingId's "anything else is ignored". A stored name that is no longer in `testConditions` reads as no condition. Flagged as open question 2.

## Code Examples

### Relay stamping test shape (relay.test.ts style)
```typescript
// Source: existing relay.test.ts idiom (relay({request, origin}, {config, enqueue, now}))
it('stamps testCondition and trackingId on every kept event but the pageview, sensitive ones included in free mode', async () => {
  const kept: Array<AnalyticsEvent> = [];
  await relay(
    { request: batchRequest({ routeId, locale: 'en', testCondition: 'B', trackingId: 'r_123', events: [pageview, answer, menuOpen] }), origin },
    { config: { ...config, consentMode: 'free' }, enqueue: (e) => (kept.push(...e), e.length), now: () => NOW }
  );
  expect(kept[0]).not.toHaveProperty('trackingId');           // pageview
  expect(kept[1]).toMatchObject({ name: 'answer', trackingId: 'r_123', testCondition: 'B' });
  expect(kept[1]).not.toHaveProperty('visitId');               // free + sensitive
});
```

### Privacy-page condition (existing pattern)
```svelte
<!-- Source: routes/(voters)/privacy/+page.svelte -->
{#if ctx.research.testCondition !== undefined}
  <p>{t('privacy.analytics.testCondition')}</p>
{/if}
{#if ctx.research.holdsTrackingId}
  <p>{t('privacy.analytics.trackingId')}</p>
{/if}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Luxembourg: `trackingId_set` event + auto-granted consent | Envelope field under the normal send policy | This phase (D-07/D-08) | No consent bypass; no extra event |
| Luxembourg: `{vaaSessionId}` | `{sessionId}` (unchanged) + `{trackingId}` | D-09 | ROADMAP criterion 3 / ANLT-03 wording changes at close |
| SvelteKit `replaceState()` | `goto(url, { shallow: true, replace: true })` (fires nav hooks) | SvelteKit 3.x [VERIFIED: node_modules/@sveltejs/kit/types/index.d.ts:2932] | Reason not to strip params here |

**Docs drift found (fix in this phase's docs task):** the catalogue's Fields column disagrees with the schema in several rows.
- `results_ranked_entity` lists `entityId`, which the schema does not have. This matters for D-02's premise that results events carry no id.
- `results_browse_entity` lists `entityId`.
- `results_browse`, `results_ranked` and `results_changeElection` list `election` where the schema has `electionId`.
- `results_changeTab` lists `section` where the schema has `entityType`.

The catalogue test checks only names and sensitivity, so this went unnoticed. [VERIFIED: codebase, analytics `+page.md` lines 61-66 vs `events.schema.ts`]

## Privacy review inputs (for `228-PRIVACY-REVIEW.md`)

| Item | Reveals | Sensitive | Gating | Visit id | trackingId / testCondition |
|------|---------|-----------|--------|----------|-----------------------------|
| `answer_setWeight {questionId, weight}` (225, unchanged) | how much a question matters | yes (existing) | maySendEvents | gated: yes; free: no | yes / yes |
| `answer_resetWeight {questionId}` (225, unchanged) | that a weight was removed | yes (existing) | same | same | yes / yes |
| `resultsPreview_open {trigger}` | that the voter opened the preview, by hand or auto | no | same | yes (mode memory) | yes / yes |
| `resultsPreview_close {}` | that the voter collapsed it | no | same | yes | yes / yes |
| `resultsPreview_shown {answerCount}` | the preview appeared; answers so far (a count) | no | same | yes | yes / yes |
| `resultsPreview_entity {entityType, score}` | the type and match % of an entity the voter opened; no name, no id | yes | same | gated: yes; free: no | yes / yes (D-08) |
| envelope `testCondition` | the research group the tab is in; a deployment-chosen label (token, 1–64 chars) | label, not opinion | only with non-pageview events | — | relay checks shape only; a client can send any token |
| envelope `trackingId` | a respondent pseudonym from the research link; links all of a tab's events, sensitive included, across reloads in that tab | cross-system identifier | only with non-pageview events (D-08) | independent of visit-id mode (see open question 3) | kept in sessionStorage; also filled into `{trackingId}` |
| survey `{trackingId}` | the same pseudonym back to the survey | — | filled whenever held (D-09 literal; open question 4) | — | — |
| privacy page lines | discloses the two above | — | shown conditionally (D-11) | — | — |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Svelte 5 hydration does not repair text that differs between server HTML and the client's first render | Pitfall 1 | If it does repair, the stored condition could go into the initializer (simpler); the recommended split is still correct |
| A2 | `goto(..., {shallow: true})` in SvelteKit 3.4 fires `afterNavigate` as well as `onNavigate` (read `finish_navigation` call path, not run) | Pitfall 6 | If not, stripping might be cheaper; it remains discretion and is not required |
| A3 | `merge_jsonb_column` (dev-seed `updateAppSettings`) deep-merges maps, so removing a condition by partial write may not remove it | Pattern 3 | Throwaway restore must use the whole-row replace, as 226 did |
| A4 | The `perm-analytics-tracking` dataset has enough answers, nominations and results sections for the preview to show matches once `questions.resultsPreview.enabled` is written | Validation | Otherwise the throwaway writes a lower `minAnswers` or runs on another dataset |

## Open Questions (RESOLVED)

1. **Do variants have to reach route loads?** (D-05 "any app setting")
   - What we know: three loads merge settings independently, and the server pass cannot read sessionStorage.
   - Recommendation: document that settings read by route loads (election/constituency implication, the nominations gate) follow the base settings. Ask Kalle only if a planned study needs to vary them.
   - **RESOLVED:** D-12 (Kalle): pages only. Route loads (election selection, the nominations gate) keep the base settings; documented in plan 10.
2. **Unknown parameter while a condition is stored:** keep it (recommended, "the parameter is ignored") or clear it to default? D-06's wording allows both readings.
   - **RESOLVED:** D-12 (Kalle): keep the stored condition; the unknown value is ignored. Implemented in plans 06 and 07.
3. **Visit-id mode `none`:** D-08 lists the send gates and not the visit-id mode. As written, trackingId is still sent when `ANALYTICS_VISIT_ID_MODE=none`. Recommend following D-08 literally (the deployer of a research study chose to link by trackingId) and stating it in the docs' deployer checklist. Flag to Kalle if `none` was meant as "no linking at all".
   - **RESOLVED:** D-12 (Kalle): yes, trackingId is still sent in visit-id mode `none`, and the docs and deployer checklist say so (plans 04, 05, 10).
4. **Survey `{trackingId}` and the privacy lines without event sending:** D-09 fills it "whenever held", even with consent denied in gated mode. It is the panel's own id going back to the panel. Recommend as written. Should the privacy lines show when `projection.active` is false (no provider) or `trackEvents` is off? Recommend:
   - condition line: whenever a condition is active (the settings change regardless);
   - trackingId line: whenever held.

   Both could sit outside the `projection.active` block.
   - **RESOLVED:** Plan choice: `{trackingId}` is filled whenever one is held (D-09 literal; plan 07). Both privacy lines show whenever their hook applies, regardless of `trackEvents`, and bring the Analytics heading with them (plan 09).
5. **E2E allowlist:** CONTEXT's "Specific Ideas" expects the two keys to join the device-state allowlist. Research recommends write-on-demand instead (Pitfall 3), so no allowlist change and its "no tracking identifier" claim stays true. This conflicts with no locked decision; the planner may choose either, but adding `appContext-trackingId` to the allowlist needs the allowlist docblock amended.
   - **RESOLVED:** Plan choice: write on demand (`persistDefault: false`, plan 06); the device-state allowlist is unchanged.
6. **What "first becomes available" means for `resultsPreview_shown`:** when the strip (the toggle) first renders, so `answerCount` is often 0 (recommended), or when it first has matches (threshold reached)? Kalle approved "when the strip first becomes available".
   - **RESOLVED:** D-12 (Kalle): when it first has results (minimum answers reached and matches shown): the open strip first lists matches (plan 08).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest | ✓ | v24.21.0 | — |
| Yarn | workspaces | ✓ | 4.18.1 | — |
| Docker daemon + Supabase | E2E, `yarn dev` | client ✓, daemon not started at boot | 29.9.3 | `openvaa-stack-up` before any E2E |
| `ANALYTICS_PROVIDER=log` | relay capture in default and standalone runs | ✓ (`.env.example:337`) | — | — |
| slopcheck | package audit | not installed | — | not needed (no new packages) |

**Missing dependencies with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (per workspace) + Playwright via `tests/scripts/e2e-run.sh` |
| Config file | `apps/frontend/vite.config.*` / `packages/app-shared` vitest config; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend test:unit -- src/lib/analytics src/lib/contexts/app src/lib/dynamic-components/resultsPreview` and `yarn workspace @openvaa/app-shared test:unit -- src/settings src/data/schemas` |
| Full suite command | `yarn test:unit` (unit); full E2E is Phase 229's |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ANLT-01 | 4 members strict; trigger enum; score int 0–100; answerCount bound; `resultsPreview_entity` sensitive | unit | `vitest run src/lib/analytics/events.schema.test.ts` | ✅ extend |
| ANLT-01 | fixtures for every name; mappers iterate `EVENT_NAMES` | unit | `vitest run src/lib/analytics/mappers src/lib/server/analytics/providers` | ✅ extend |
| ANLT-01 | catalogue rows and sensitive cell | unit | `vitest run src/lib/analytics/eventCatalogue.test.ts` | ✅ (docs rows needed) |
| ANLT-01 | component emits open voter/auto (once), close, shown once, entity with type+score and no name/id | unit (component) | `vitest run src/lib/dynamic-components/resultsPreview` | ✅ extend + ❌ `previewEvents.test.ts` |
| ANLT-02 | `testConditions` parse/reject cases; siblings survive | unit | `yarn workspace @openvaa/app-shared test:unit -- storedSettings.schema` | ✅ extend |
| ANLT-02 | param reading, variant lookup, merge (lists whole), no self-override, re-merge keeps variant | unit | `vitest run src/lib/utils/settings.test.ts src/lib/contexts/app/researchSession` | ✅ extend + ❌ new |
| ANLT-02/03 | envelope fields accepted/refused; `parseBatch` returns them | unit | `vitest run src/lib/analytics/batch.schema.test.ts` | ✅ extend |
| ANLT-02/03 | builder includes fields only with non-pageview events; byte budget | unit | `vitest run src/lib/contexts/app/tracking/batchBuilder.test.ts` | ✅ extend |
| ANLT-02/03 | service passes fields only when `maySendEvents` | unit | `vitest run src/lib/contexts/app/tracking/trackingService.svelte.test.ts` | ✅ extend |
| ANLT-02/03 | relay stamps both on non-pageview events, trackingId on sensitive in free mode, never on pageview | unit | `vitest run src/lib/server/analytics/relay.test.ts` | ✅ extend |
| ANLT-03 | `{trackingId}` filled / empty; `{sessionId}` unchanged | unit | `vitest run src/lib/contexts/app/survey.svelte.test.ts` | ✅ extend |
| ANLT-03 | privacy lines conditional | unit (route) | `vitest run "src/routes/(voters)/privacy"` | ✅ extend |
| spread safety | new `research` member own-enumerable; `applyResearchParams` arrow field | unit | `vitest run src/lib/contexts/app/appContext.spread.svelte.test.ts` | ✅ extend |
| root layout | `afterNavigate` calls research params; fakes updated | unit | `vitest run src/routes/layout.tracking.svelte.test.ts` | ✅ extend fakes |
| invariant | `(located)` load untouched | unit | `vitest run "src/routes/(voters)/(located)/layout.tracking.test.ts"` | ✅ unchanged, must stay green |
| all | browser proof | E2E throwaway | see below | ❌ Wave 0 (throwaway) |

### E2E: throwaway plan (standing rule)
- **Throwaway A**, `tests/tests/specs/voter/228-research-hooks.throwaway.spec.ts`. Runs under `analytics-default-standalone` through an uncommitted widening of its `testMatch` in `tests/playwright.config.ts`, with `fullyParallel: false` and one worker. It needs `PLAYWRIGHT_ANALYTICS_STANDALONE=1`; the dataset is `perm-analytics-tracking`, gated mode, provider `log` from `.env`.
  - **Settings:** each test writes its settings over the seeded row: `testConditions` with a visible variant (for example `{ B: { questions: { resultsPreview: { enabled: true, minAnswers: 1, initiallyOpen: true } } } }` against a base with the preview off), plus `survey.linkTemplate` with `{sessionId}` and `{trackingId}`. It restores the whole row in `finally` with `replaceAppSettings`.
  - **Proofs:**
    1. `?testCondition=B&trackingId=r_1`, consent granted: the variant is visible on SSR and after hydration; the non-pageview batches carry both fields; a pageview-only batch (before consent) carries neither.
    2. A reload without parameters keeps both (sessionStorage); a fresh context has neither.
    3. An unknown condition and a malformed trackingId (`a b`, 65 characters) are ignored.
    4. Preview events: `shown` once with `answerCount`, `open {auto}` once, `open {voter}` and `close` on the toggle, `resultsPreview_entity {entityType, score}` on a chip, with no other attribute keys.
    5. The survey link href holds the trackingId and the visit id.
    6. The privacy page shows both lines only in the conditioned tab.
    7. Device state: exactly `appContext-testCondition` and `appContext-trackingId` added, and absent without parameters.
- **Throwaway B**, `228-research-hooks-free.throwaway.spec.ts`, under `analytics-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`): an `answer` batch carries `trackingId` and no `visitId`; `menu_open` carries both.
- **Red first:** run each throwaway against the tree with the wiring disabled, as in 226/227: for example, `buildBatch` not passing the fields, `ResultsPreview` without `track`, `applyResearchParams` a no-op. Record that each designed test fails at its designed assertion, then green on HEAD. Then revert the widening (`git checkout tests/playwright.config.ts`), move the specs to `phases/228-analytics-and-research-hooks/throwaway/` and commit only the parked copies.
- **Targeted runs at close** (one `--project` each; baselines from `227-11-SUMMARY`):

  | Project | Baseline |
  |---------|----------|
  | `analytics-default-standalone` | 26 |
  | `analytics-consent-free` | 5 |
  | `a11y-smoke` | 26 |
  | `voter-results-redraw` | 5 |
  | `cold-entry-dataroot` | 5 |
  | `voter-journey-mobile` | 1 |
  | `voter-pageview-only` | no recorded baseline: take `npx playwright test -c tests/playwright.config.ts --list --project voter-pageview-only` at the phase base and confirm `git diff --stat` over its spec is empty |

  `voter-prefs-tracking` (same four files as `analytics-default-standalone`) and `perm-show-feedback-survey` run only in the perm chain. They are covered by the standalone run and by unit tests, and Phase 229's full run includes them. Planned canonical test-count delta: 0.

### Sampling Rate
- **Per task commit:** the quick vitest commands for the touched folders.
- **Per wave merge:** `yarn test:unit`, `yarn lint:check`, and `yarn build --filter=@openvaa/frontend` (app-shared type change).
- **Phase gate:** the two throwaways red then green, the targeted runs green at baseline, unit suite green.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/contexts/app/researchSession.test.ts` (or `.svelte.test.ts`): param parsing, store-on-valid, ignore-invalid, stored-name-no-longer-defined
- [ ] `packages/app-shared/src/settings/testConditions.test.ts`
- [ ] `apps/frontend/src/lib/dynamic-components/resultsPreview/previewEvents.test.ts`
- [ ] the `RelayBatch` type in `relayCapture.fixture.ts` gains `testCondition?`, `trackingId?` (a test-fixture edit, committed)

## Docs and skills

- **Developers, `configuration/analytics/+page.md`:**
  - four catalogue rows (`resultsPreview_entity`: "No; sensitive");
  - the envelope paragraph names `testCondition` and `trackingId`;
  - a new "Research hooks" subsection: parameters, tab lifetime, shape-only relay check, the free-mode exception for trackingId;
  - Privacy mechanism bullets amended ("nothing is kept in the browser for analytics but the consent choice" gains the exception);
  - a deployer's checklist item for research deployments;
  - fix the Fields drift listed above.
- **Developers, `configuration/app-settings/+page.md`:** a `testConditions` row; the `survey.linkTemplate` row gains `{trackingId}`.
- **Publishers, `publishers-guide/app-settings/+page.md`:** a `testConditions` section (what a variant is, lists replace whole, a variant cannot name `testConditions`, loads follow the base settings, the one-time switch on reload, the trackEvents warning); `survey.linkTemplate` gains `{trackingId}`. Also check `publishers-guide/preparing/what-data-should-be-collected/+page.md` for a research-study note.
- **Generated component docs:** `ResultsPreview` and privacy page docblocks.
- **Skills:**
  - `.claude/skills/openvaa-review/references/lenses/analytics.md`: name the approved trackingId exception (Pitfall 5);
  - `.claude/skills/database/schema-reference.md`: the `app_settings.settings` member list, if it enumerates members;
  - `.claude/skills/components/context-reactivity.md`: add `research` to the accessor list if it is a bare reactive accessor.
- **Planning at phase close:** ANLT-01, ANLT-03 and ROADMAP criteria 1 and 3 reworded per D-02/D-09; `228-PRIVACY-REVIEW.md` written from the table above.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no (trackingId is not a session credential; never used for authorization) | — |
| V4 Access Control | no; variants are client-side only and cannot change RLS (`access.contestantEditing` is read by policies from the stored row, never from a variant) | — |
| V5 Input Validation | yes | zod: `ID_PATTERN` on both params (browser) and the envelope (relay); `StoredSettingsSchema` on variants |
| V6 Cryptography | no | — |
| V8 Data Protection / privacy | yes | send policy gates, sessionStorage only, conditional privacy notice, recorded privacy review |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Client sends a forged `testCondition` or `trackingId` | Tampering | Shape check (64 chars, `[A-Za-z0-9_-]`); analysts filter by the deployment's known names; accepted residual |
| Free text or PII smuggled via the envelope | Information disclosure | No free text admitted; token alphabet excludes spaces and `@` |
| trackingId leaks via a forwarded URL | Information disclosure / spoofing of panel data | In-app share omits parameters; documented residual (no stripping, Pitfall 6) |
| Survey-link injection via trackingId | Tampering | Alphabet is URL-safe; the template is the deployment's own |
| A variant disables analytics or opens maintenance for a group | Denial of service (self-inflicted) | Docs warning; the deployment's own settings |

## Sources

### Primary (HIGH confidence)
- Codebase at d262fa148:
  - `apps/frontend/src/lib/analytics/{events.schema,batch.schema,constants,modes,analyticsEvent.type}.ts`, `mappers/toLogRecord.ts`
  - `lib/server/analytics/{relay,config,runtime}.ts`, `providers/posthog.ts`
  - `lib/contexts/app/{appContext.svelte,survey.svelte}.ts`, `tracking/*`
  - `lib/utils/settings.ts`, `lib/routes/selectionData.ts`, `routes/+layout.{ts,server.ts,svelte}`, `routes/(voters)/(located)/+layout.ts`, `routes/(voters)/privacy/+page.svelte`
  - `lib/dynamic-components/resultsPreview/ResultsPreview.svelte`, `lib/contexts/voter/{voterContext.svelte,resultsPreviewChoice.svelte}.ts`, `lib/contexts/utils/persistedState.svelte.ts`
  - `packages/app-shared/src/{data/schemas/storedSettings.schema,utils/mergeSettings,settings/dynamicSettings.type}.ts`, `packages/matching/src/match/matchBase.ts`
  - `apps/supabase/supabase/schema/106-app-settings.sql`
  - `tests/tests/utils/privacyAllowlists.ts`, `tests/tests/fixtures/shared/{deviceStores,relayCapture}.fixture.ts`, `tests/playwright.config.ts`
  - `apps/docs/.../analytics/+page.md`, `.claude/skills/openvaa-review/references/lenses/analytics.md`
- zod 4.6.7 behaviour measured in `packages/app-shared` (extend strictness, record key and value catch)
- SvelteKit 3.4.0 source: `node_modules/@sveltejs/kit/src/runtime/client/client.js` (replaceState deprecation, shallow `goto` navigation hooks), `types/index.d.ts` (GotoOptions)
- `.planning/.../227-small-ports-and-settings/227-11-SUMMARY.md` (baselines), `226-08-SUMMARY.md` (allowlist precedent, throwaway idiom)
- Luxembourg reference commits `2e40e70f7`, `472be6eff`, `0fa6b49df` (read, not ported)

### Secondary / Tertiary
- None. No web sources were needed.

## Metadata

**Confidence breakdown:**
- Pipeline and envelope: HIGH. Every file was read, and the relay's inputs were confirmed to be env-only.
- Settings schema: HIGH. The zod behaviour was measured.
- SSR/hydration split and loads limitation: MEDIUM-HIGH. The source facts are verified; the hydration-repair claim is A1.
- Preview event semantics: HIGH for the mechanics, MEDIUM for the meaning of "shown" (open question 6).
- Pitfalls: HIGH. Each was found in the code or the copy.

**Research date:** 2026-12-21
**Valid until:** 2027-01-20 (stable in-tree code; re-check if `appContext` or the relay change first)
