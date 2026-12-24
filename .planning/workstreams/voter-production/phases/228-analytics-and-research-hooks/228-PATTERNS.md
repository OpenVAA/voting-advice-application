# Phase 228: Analytics and Research Hooks - Pattern Map

**Mapped:** 2026-12-21
**Files analyzed:** 46 new or modified files (grouped below by surface)
**Analogs found:** 45 / 46. The one without a close analog is the `appContext` research-param application: no URL parameter changes settings today. Its parts each have an analog (SSR field initializer, prev-ref guard, root `afterNavigate`).
**Tree read at:** 09e3c8eed (`docs(228): record Kalle's answers to the research questions`)

All line numbers are at that commit. "Copy" means take the shape and conventions, not the literal names. D-12 (Kalle, after research) overrides three research recommendations, and this map follows D-12:
- `resultsPreview_shown` is sent when the strip first **has results**, not when it first renders.
- An unknown `?testCondition=` keeps the stored condition.
- In visit-id mode `none`, `trackingId` is still sent.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/frontend/src/lib/analytics/events.schema.ts` (4 members, `SENSITIVE_EVENTS`) | schema (zod) | validation | same file: `results_ranked_entity` (:289-297), `menu_open` (:208), `contestantAnswer_saved` enum attr (:166-171), `SENSITIVE_EVENTS` (:319-333) | exact |
| `apps/frontend/src/lib/analytics/events.fixtures.ts` | test fixture | n/a | same file `results_ranked_entity` (:146-151), `menu_open` (:78) | exact |
| `apps/frontend/src/lib/analytics/events.schema.test.ts` | test | validation | same file `REJECTED_TWINS.results_ranked_entity` (:453-475), `SENSITIVE_EVENTS` set test (:688-702), enum cases (:636-646) | exact |
| `apps/frontend/src/lib/analytics/eventCatalogue.test.ts` | test (docs gate) | file-I/O | itself, unchanged; it fails until the docs rows exist | exact |
| `apps/frontend/src/lib/analytics/batch.schema.ts` (+ `ParsedBatch`) | schema (zod) | validation | same file `routeId`/`locale` (:19-26), `ParsedBatch` (:32-33), `parseBatch` return (:55) | exact |
| `apps/frontend/src/lib/analytics/batch.schema.test.ts` | test | validation | same file refusal table (:74-95), locale `it.each` (:102) | exact |
| `apps/frontend/src/lib/analytics/analyticsEvent.type.ts` | type | n/a | same file `visitId?` (:20-21), `ExceptionEvent` Omit (:27) | exact |
| `apps/frontend/src/lib/analytics/mappers/toLogRecord.ts` (+test) | mapper | transform | same file `session.id` spread (:24) | exact |
| `apps/frontend/src/lib/server/analytics/providers/posthog.ts` (+test) | mapper | transform | same file `visitId` pageview guard (:43), `$session_id` spread (:53) | exact |
| `apps/frontend/src/lib/server/analytics/relay.ts` | service (relay) | request-response | same file `BuildContext` (:93-99), `context` build (:87), `buildEvent` non-pageview arm (:122-125) | exact |
| `apps/frontend/src/lib/server/analytics/relay.test.ts` | test | request-response | same file `describe('relay: the visit-id rules')` (:413-454), `batch()` helper (:97) | exact |
| `apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts` | utility (pure) | transform | same file `visitId` input (:34-42), empty-envelope size (:65), body (:75) | exact |
| `apps/frontend/src/lib/contexts/app/tracking/batchBuilder.test.ts` | test | transform | same file `describe('the visit id')` (:92-137), byte-cap test (:173-214) | exact |
| `apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts` | service (rune producer) | event-driven | same file inputs type (:25-38), constructor defaults (:103-117), `submitAllEvents` `visitId` gate (:163-180) | exact |
| `apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.test.ts` | test | event-driven | same file `inputs()` (:62-75), free-mode case (:175-190), `none` case (:192-205), "never writes to a browser store" (:307-320) | exact |
| `packages/app-shared/src/settings/testConditions.ts` (NEW) | utility (pure) + type | transform | `packages/app-shared/src/settings/questionWeights.ts` (type + exported schema), `resultsPreview.ts` (consts + resolver) | exact |
| `packages/app-shared/src/settings/testConditions.test.ts` (NEW) | test | transform | `packages/app-shared/src/settings/resultsPreview.test.ts`, `questionWeights.test.ts` | exact |
| `packages/app-shared/src/settings/dynamicSettings.type.ts` | config/type | n/a | same file `survey.linkTemplate` doc (:20-23), `analytics` block (:394-402), type imports (:5-10) | exact |
| `packages/app-shared/src/index.ts` | barrel | n/a | line 26 `export * from './settings/resultsPreview';` | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` | schema (zod) | validation | same file whole `StoredSettingsSchema` (:83-250), `.optional().catch(undefined)` members (:158-159, :172-182, :206-217), docblock exceptions list (:74) | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts` | test | validation | same file `elections.fewNominationsWarning` block (:618-647), coverage header (:4) | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (notification localisation per variant) | adapter | request-response | same file `_getAppSettings` localisation loop (:322-337) | exact |
| `.../supabase/dataProvider/supabaseDataProvider.test.ts` | test | request-response | its existing `getAppSettings` notification-localisation case | exact |
| `apps/frontend/src/lib/utils/settings.ts` (condition-aware merge) | utility (pure) | transform | same file `mergeInitialAppSettings` (:37-45) | exact |
| `apps/frontend/src/lib/utils/settings.test.ts` | test | transform | same file `mergeAppSettings` cases (:122-131 lists replace whole) | exact |
| `apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts` (do-not-persist-default option) | utility (store) | file-I/O (sessionStorage) | same file constructor persist-on-init (:100-110), `sessionStorageState` (:53-55) | exact |
| `apps/frontend/src/lib/contexts/utils/persistedState.svelte.test.ts` | test | file-I/O | same file `persists the default on init` (:312-324), SSR no-persist (:326-333) | exact |
| `apps/frontend/src/lib/contexts/app/researchSession.svelte.ts` (NEW) | store (rune producer) | file-I/O + transform | `apps/frontend/src/lib/contexts/voter/resultsPreviewChoice.svelte.ts` (whole file) | role-match |
| `apps/frontend/src/lib/contexts/app/researchSession.svelte.test.ts` (NEW) | test | file-I/O | `apps/frontend/src/lib/contexts/voter/resultsPreviewChoice.svelte.test.ts` (:1-40) | exact |
| `apps/frontend/src/lib/contexts/app/appContext.svelte.ts` | context (orchestrator) | reactive derive | itself: SSR initializer (:71-78), prev-ref guard (:100-102), producers (:208-228), `Object.defineProperty` (:164-170), re-merge `$effect` (:270-276), withheld `visitId` note (:253) | partial (no URL-param precedent) |
| `apps/frontend/src/lib/contexts/app/appContext.type.ts` | type | n/a | itself `analyticsPolicy` (:19-24), `surveyLink` (:45-48) | exact |
| `apps/frontend/src/lib/contexts/app/appContext.spread.svelte.test.ts` | test | n/a | itself member list (:181-210), `$app/state` mock (:109), `./survey.svelte` mock (:133-138) | exact |
| `apps/frontend/src/lib/contexts/app/appContext.settingsRemerge.svelte.test.ts` | test | reactive derive | itself (:107-124) | exact |
| `apps/frontend/src/lib/contexts/app/survey.svelte.ts` | store (rune producer) | transform | itself (:3-12, :21-55) | exact |
| `apps/frontend/src/lib/contexts/app/survey.svelte.test.ts` | test | transform | itself (:16-62, "fed by the tracking producer" :63-90) | exact |
| `apps/frontend/src/routes/+layout.svelte` | layout | event-driven (navigation) | itself `afterNavigate` (:175-181), destructure list (:55-56) | exact |
| `apps/frontend/src/routes/layout.tracking.svelte.test.ts` | test | event-driven | itself fake app context (:159-172), `afterNavigate` mock (:40-48) | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/previewEvents.ts` (NEW) | utility (module state) | event-driven | `apps/frontend/src/lib/contexts/app/tracking/visitId.ts` (whole file) | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/previewEvents.test.ts` (NEW) | test | n/a | `apps/frontend/src/lib/contexts/app/tracking/visitId.test.ts` (:1-30) | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte` | dynamic component | event-driven | itself (:48-73 derivations, :116 toggle, :150 chip); `SurveyButton.svelte:20-22, 40-48` (`### Tracking events` + `track`); results drawer `+page.svelte:131-137` | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte.test.ts` | test | component | itself fake context (:71-102), toggle/chip cases (:267-307) | exact |
| `apps/frontend/src/routes/(voters)/privacy/+page.svelte` | page | n/a | itself `showSurveyNotice` (:49-54), `{#if showSurveyNotice}` (:96-98), docblock `### Analytics` (:17-25) | exact |
| `apps/frontend/src/routes/(voters)/privacy/page.svelte.test.ts` | test | component | itself `box` + fake context (:18-58), survey-notice table (:158-177) | exact |
| `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/privacy.json` + `src/lib/types/generated/translationKey.ts` | i18n | n/a | `messages/en/privacy.json` `privacy.analytics.survey`; `translationKey.ts:1389` | exact |
| `apps/docs/.../developers-guide/configuration/analytics/+page.md`, `.../configuration/app-settings/+page.md`, `publishers-guide/app-settings/+page.md` | docs | n/a | analytics catalogue row (:66), envelope paragraph (:25), Privacy mechanism (:92-93), checklist (:102); app-settings `survey.linkTemplate` row (:53); publishers `### survey` (:45), `### analytics` (:273-277) | exact |
| `tests/tests/fixtures/shared/relayCapture.fixture.ts` (`RelayBatch`) | test fixture | n/a | itself `RelayBatch` (:98-102) | exact |
| throwaways `228-research-hooks.throwaway.spec.ts`, `228-research-hooks-free.throwaway.spec.ts` | E2E (throwaway) | n/a | `phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts` (:1-21, :167-215); `tests/tests/specs/voter/voter-tracking-consent-free.spec.ts` (:25-47, :192-266); projects `tests/playwright.config.ts:1163-1194` | exact |
| skills `.claude/skills/openvaa-review/references/lenses/analytics.md` (:13-14), `.claude/skills/components/context-reactivity.md` (accessor list) | agent doc | n/a | themselves | exact |

---

## Pattern Assignments

### 1. Event vocabulary (`lib/analytics/events.schema.ts`, `events.fixtures.ts`, tests, docs catalogue)

**Analog:** `results_ranked_entity` and `menu_open` in the same file. `TrackingEventName` is derived from the schema (`tracking/trackingEvent.type.ts:6`, `Exclude<EventName, 'pageview'>`), so nothing else needs registering. The relay's "allowlist" is `EventSchema` via `parseBatch`.

**Member with a TSDoc line** (`events.schema.ts:154-159`, house style: a one-line `/** */` above each new member):
```ts
  /** The voter gave a question a weight other than the default. */
  z.strictObject({
    name: z.literal('answer_setWeight'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema, weight: z.number().positive() })
  }),
```
- **Score attribute:** copy `:289-297` for `resultsPreview_entity`:
  ```ts
  attributes: z.strictObject({
    entityType: EntityTypeSchema,
    /** The match score, a whole percentage. */
    score: z.number().int().min(0).max(100)
  })
  ```
- **Enum attribute** (`trigger`): copy `contestantAnswer_saved` `:166-171` (`z.enum(['list', 'question'])`).
- **No attributes** (`resultsPreview_close`): copy `:208`, `z.strictObject({ name: z.literal('menu_open'), ...COMMON, attributes: NO_ATTRIBUTES })`.
- **Count** (`answerCount`): use the existing private `NumAnswersSchema` (`:38`).
- **Placement:** the union is roughly alphabetical (`registration_modeChosen` :251, `results_browse` :256). Put the four `resultsPreview_*` members after `registration_modeChosen` and before `results_browse`. `EVENT_NAMES` follows declaration order, and so does the docs catalogue check.

**Sensitivity** (`:319-333`): add `'resultsPreview_entity'` to the `Set`. Extend the docblock sentence "which entity they looked at in the results and how well it matched them" to cover the preview. The sensitive-set test (`events.schema.test.ts:688-702`) lists the set literally; add the name there.

**Fixture** (`events.fixtures.ts:146-151`). The `satisfies Record<EventName, WireEvent>` at `:173` stops compilation until every name has a sample:
```ts
  results_ranked_entity: {
    name: 'results_ranked_entity',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', score: 73 }
  },
```
Every sample carries `visitId: SAMPLE_VISIT_ID` and each optional attribute.

**Rejected twins** (`events.schema.test.ts:71`, `REJECTED_TWINS: Record<EventName, …>`, so a new name without twins does not compile). Copy `:453-475` for `resultsPreview_entity`:
```ts
    {
      why: 'the id of the entity the voter opened',
      input: withAttributes('results_ranked_entity', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    },
```
Add a twin for a `name` attribute too: D-02 forbids names and ids. For `resultsPreview_open`, add twins for an unknown `trigger` and a missing `trigger`. For `_close`, copy the "an attribute" twin of `menu_open` at `:276`. For `_shown`, add a fractional, a negative and a missing `answerCount`. Add an `it.each(['voter', 'auto'])` admit case after `:636-646`.

**Mapper sweep:** `toLogRecord.test.ts:58` does `describe.each(EVENT_NAMES…)` over `VALID_EVENTS`, and `events.schema.test.ts:533/546/550/554` iterate `EVENT_NAMES`, so the fixtures alone cover them.

**Docs catalogue row** (`apps/docs/.../configuration/analytics/+page.md:66`). `eventCatalogue.test.ts` (lines 1-70) fails without a row per name, and requires `sensitive` in the last cell exactly for `SENSITIVE_EVENTS`:
```md
| `results_ranked_entity`                | The visitor opens a ranked entity from the results                                                                                                             | `entityType`, `entityId`, `score` (the match, a whole percentage)                                                                                                                                                                            | No; sensitive                                                                                                                                                    |
```
- The three non-sensitive rows' last cell follows the `menu_open` row's wording.
- Fix the Fields drift research found in the same edit: `results_ranked_entity` and `results_browse_entity` list `entityId`; `results_browse`, `results_ranked` and `results_changeElection` say `election` for `electionId`; `results_changeTab` says `section` for `entityType`. Prettier re-pads the table.

---

### 2. Batch envelope, relay stamping, kept event, mappers

**Envelope** (`batch.schema.ts:19-26`). Add two optional members beside `routeId`/`locale`, with `ID_PATTERN` (`constants.ts:32`, `/^[A-Za-z0-9_-]{1,64}$/`). The import pattern is `events.schema.ts:16` (`import { ID_PATTERN, MAX_EVENT_AGE_MS } from './constants';`):
```ts
export const BatchSchema = z.strictObject({
  routeId: z.string().max(MAX_ENVELOPE_STRING_LENGTH).refine(isPageviewRoute, { message: 'Unknown route id' }),
  locale: z
    .string()
    .max(MAX_ENVELOPE_STRING_LENGTH)
    .refine((value) => (locales as ReadonlyArray<string>).includes(value), { message: 'Unsupported locale' }),
  events: z.array(z.unknown()).min(1).max(MAX_BATCH_EVENTS)
});
```
- Widen the `ParsedBatch` ok arm (`:32-33`) with `testCondition?: string; trackingId?: string`.
- Return them from `parseBatch` (`:55`). Spread them conditionally, `...(envelope.data.testCondition !== undefined && { testCondition: … })`, so `toEqual` assertions on the existing ok-shape stay exact.
- Update the docblocks at `:1-5` and `:16-18`.

**Envelope tests** (`batch.schema.test.ts:74-95`): add rows to the refusal table, each refused whole (`{ ok: false }`):
```ts
    ['a locale outside the locale list', { ...body([VALID_EVENTS.menu_open]), locale: 'de' }],
```
- refusal rows: `testCondition: 'a b'`, `trackingId: 'x'.repeat(65)`, `trackingId: ''`, `trackingId: 7`;
- accept cases beside `:27-31`: both fields present and returned; absent, so no member on the result.

**Kept event type** (`analyticsEvent.type.ts:20-27`):
```ts
  /** The visit id, present only when the event may carry it. */
  visitId?: string;
...
export type ExceptionEvent = Omit<AnalyticsEvent<typeof EXCEPTION_EVENT, ExceptionEventAttributes>, 'visitId'>;
```
Add `testCondition?`/`trackingId?` with one-line TSDoc each, and widen the `Omit` to `'visitId' | 'testCondition' | 'trackingId'`.

**Relay** (`relay.ts:86-99, 122-125`):
```ts
  const receivedAt = now();
  const context: BuildContext = { config, app, routeId: batch.routeId, locale: batch.locale, receivedAt };
...
  const built: AnalyticsEvent = { name: event.name, time, app, attributes: { ...event.attributes } };
  const visitId = keptVisitId(event, config, receivedAt);
  if (visitId !== undefined) built.visitId = visitId;
  return built;
```
- `BuildContext` gains the two optional fields.
- The non-pageview arm stamps them **unconditionally**: no `isSensitiveEvent` and no `visitIdMode` check (D-08, D-12). The pageview arm (`:109-121`) is untouched.
- Add a sentence to the "What it keeps" docblock (`:10-12`).

**Relay tests** (`relay.test.ts:413-443`), as a new `describe('relay: the research fields')`:
```ts
  it('consent mode free: every sensitive event loses its visit id and every other event keeps it', async () => {
    const { queued } = await call(post(batch(everyEvent)), { ...LOG_CONFIG, consentMode: 'free' });
    expect(queued.find(({ name }) => name === 'answer')).not.toHaveProperty('visitId');
```
The `batch(events, routeId)` helper at `:97` builds the envelope. Add an envelope-overrides parameter, or spread `{ ...batch(…), testCondition, trackingId }`. Cases:
- both fields on every queued event but the pageview, in `memory`/`gated`;
- the same in `free`, sensitive events included;
- the same in `visitIdMode: 'none'`;
- none on the pageview, even when sent;
- no member when the envelope has none;
- a malformed token: 400 and nothing queued, like `:326-330`.

**Log mapper** (`mappers/toLogRecord.ts:21-25`):
```ts
    attributes: {
      ...event.attributes,
      'openvaa.app': event.app,
      ...(event.visitId === undefined ? {} : { 'session.id': event.visitId })
    }
```
Add `'openvaa.testCondition'` and `'openvaa.trackingId'` the same way. The module docblock (`:1-5`) names the namespaced keys, so extend it.

**PostHog mapper** (`providers/posthog.ts:42-58`). Mirror the pageview guard of `:43` (`event.name === PAGEVIEW ? undefined : event.visitId`) for both fields, and spread them into `properties` like `$session_id` at `:53`. Keep `distinct_id` from the visit id or `randomId` only. Never use trackingId as `distinct_id`, and keep `$process_person_profile: false`.

---

### 3. Browser batch builder and tracking service

**`buildBatch` input + size** (`batchBuilder.ts:34-42, 65, 75`):
```ts
export function buildBatch(input: {
  view: View;
  pageview?: PageviewDraft;
  events: ReadonlyArray<BufferedEvent>;
  visitId?: string;
  projection: AnalyticsProjection;
  now: number;
}): string | undefined {
...
  let size = byteLength(JSON.stringify({ routeId: view.routeId, locale: view.locale, events: [] }));
...
  return JSON.stringify({ routeId: view.routeId, locale: view.locale, events });
```
- Add `testCondition?: string; trackingId?: string`.
- Build `fields` only when `rest.length > 0` after checking, so a pageview-only body never carries them. Use them in both the empty-envelope size (`:65`) and the body (`:75`).
- The `rest` emptiness must be judged after the cap loop, which can drop every non-pageview event. Recompute, or decide before sizing and accept a few spare bytes.
- Extend the bullet list in the docblock (`:22-29`).

**Builder tests** (`batchBuilder.test.ts:92-137`): add a sibling `describe('the research fields')`:
- the fields go on the envelope with ≥1 non-pageview event;
- a lone pageview has none (`:243` style);
- the byte cap counts the fields. Copy `:173-214` and add 2×64-character values; assert `≤ MAX_BATCH_BYTES` and that the next event would not have fitted.

The `parse(body)` helper (`:33-38`) already runs `parseBatch`, so a malformed field is caught there.

**Tracking service** (`trackingService.svelte.ts:25-38, 103-117, 163-180`):
```ts
  /**
   * Whether an administrator is acting as an entity, read at each `startPageview` and `track` ... Default: never.
   */
  actingAs?: () => boolean;
...
    routeId = () => undefined,
    actingAs = () => false
...
    const sendEvents = maySendEvents(input);
    const body = buildBatch({
      view,
      pageview,
      events: sendEvents ? buffered : [],
      visitId: sendEvents && input.projection.visitIdMode === 'memory' ? getVisitId() : undefined,
```
- New optional inputs `testCondition?: () => string | undefined` and `trackingId?: () => string | undefined`, with TSDoc saying "read at each flush". Default `() => undefined`, as `routeId` is.
- At flush, pass `testCondition: sendEvents ? this.#testCondition() : undefined`, and the same for `trackingId`. That is D-08's gate, independent of `visitIdMode` (D-12).
- Extend the "What it does" list (`:44-50`). That list says "Nothing is written to or read from a browser store". Leave it true for this class: the producer reads the thunks, and sessionStorage belongs to `researchSession`.

**Service tests** (`trackingService.svelte.test.ts:62-75, 175-205`): extend `inputs()` with optional thunks. Add `trackingId`/`testCondition` to the local `SentBody` type (`:78`). Cases:
- with consent: the body carries both fields;
- gated without consent: pageview only, neither field;
- `trackEvents` off: neither;
- free mode: present;
- visit-id `none`: present (D-12);
- GPC (`:207`): nothing sent.

The "never writes to a browser store" case (`:307-320`) must stay green.

---

### 4. Settings: `testConditions` (app-shared)

**New module `settings/testConditions.ts`.** Copy the shape of `questionWeights.ts` (the module that both declares a settings type and exports its zod schema; imports at `:1-4`):
```ts
import { z } from 'zod';
import { LocalizedStringSchema } from '../data/schemas/localizedString.schema';
import type { LocalizedString } from '../data/localized.type';
import type { Expect, MutuallyAssignable } from './schemaParity.type';
```
It holds:
- `TEST_CONDITION_NAME_PATTERN`, the same literal as the frontend `ID_PATTERN`. app-shared cannot import the frontend, so the comment says it must equal the relay's envelope token rule. A frontend unit test can assert `TEST_CONDITION_NAME_PATTERN.source === ID_PATTERN.source`.
- `TestConditionVariant = DeepPartial<Omit<DynamicSettings, 'testConditions'>>`. `DeepPartial` comes from `../utils/mergeSettings` (`:6-7`).
- A pure lookup `testConditionVariant(settings, name)` guarded by `Object.hasOwn`, and `readTestConditionParam(searchParams, names)`. Use the named-argument resolver style of `resultsPreview.ts:78`.
- The const-plus-TSDoc style of `resultsPreview.ts:1-30`.

Export it from `index.ts` next to `:26`.

**Test** (`resultsPreview.test.ts`): `describe(fn)` + `it.each([[input, expected]])` tables, no mocks. Cases:
- a valid name;
- an unknown name;
- `''`;
- a prototype key (`'__proto__'`, `'constructor'`);
- an absent map;
- a repeated parameter (first value).

**`DynamicSettings` member** (`dynamicSettings.type.ts:394-402`). Same TSDoc style as `analytics`:
```ts
  /**
   * Settings related to usage analytics.
   */
  analytics: {
```
`testConditions?: Record<string, TestConditionVariant>` goes as the last member. The type is imported from its own module, as at `:9` (`import type { ResultsPreviewSettings } from './resultsPreview';`). No default in `dynamicSettings.ts`: absent means off.

Amend `survey.linkTemplate`'s TSDoc (`:20-23`): it gains `{trackingId}`, the kept research id, or nothing.

**Stored schema** (`storedSettings.schema.ts:83-250`). Today it is one `z.strictObject({...})`. Rename the body to a non-exported `StoredSettingsBaseSchema` and export:
```ts
export const StoredSettingsSchema = StoredSettingsBaseSchema.extend({
  testConditions: z
    .record(TestConditionNameSchema, StoredSettingsBaseSchema.optional().catch(undefined))
    .transform(/* drop undefined entries */)
    .optional()
    .catch(undefined)
});
```
The `.optional().catch(undefined)` idiom is the one at `:158-159` and `:172-182`:
```ts
      questionWeights: QuestionWeightsSettingSchema.optional().catch(undefined),
      distanceMetric: z.enum(DISTANCE_METRIC_NAMES).optional().catch(undefined)
```
- Extend the docblock exceptions list at `:74` ("`contestantApp.questions`, `matching.questionWeights`, … are the exceptions: an invalid one parses as absent") with `testConditions`. State that a bad variant drops only itself, and a bad name drops the map.
- `StoredSettings` (`:255`) stays `z.infer<typeof StoredSettingsSchema>`.

**Rejection tests** (`storedSettings.schema.test.ts:618-647`):
```ts
  it.each([
    ['a zero threshold', { thresholds: { candidate: 0 } }],
    ...
  ])('parses %s as absent and keeps `disallowSelection` beside it', (_case, fewNominationsWarning) => {
    const result = StoredSettingsSchema.safeParse({ elections: { disallowSelection: true, fewNominationsWarning } });
    expect(result.success === false ? result.error.issues : result.data).toEqual({
      elections: { disallowSelection: true }
    });
  });
```
New `describe('StoredSettingsSchema — testConditions')`:
- **Accepts unchanged:** a two-condition map, `{}`, and a variant naming a list (`results.sections`).
- **Drops only that condition:** a variant with an unknown key, and a variant naming `testConditions`.
- **Drops the map, keeping a sibling** (`matching: { minimumAnswers: 3 }`): a name with a space, `''`, a 65-character name, a non-object map.

Add `testConditions` to the coverage header at `:4`.

**Adapter** (`supabaseDataProvider.ts:322-337`). Extract the notification localisation loop into a private helper, and run it on the root and on every `settings.testConditions[name]` that has `notifications`:
```ts
    if (settings.notifications && typeof settings.notifications === 'object') {
      const notifications: Record<string, unknown> = { ...stored.notifications };
      for (const key of ['contestantApp', 'voterApp'] as const) {
        const notif = stored.notifications?.[key];
        if (notif && typeof notif === 'object') {
          notifications[key] = {
            ...notif,
            title: getLocalized(notif.title, locale, this.defaultLocale),
            content: getLocalized(notif.content, locale, this.defaultLocale)
          };
```
The `// reason:` cast comment at `:339` stays accurate.

---

### 5. Condition-aware merge (`lib/utils/settings.ts`)

**Analog:** `mergeInitialAppSettings` (`:37-45`):
```ts
export function mergeInitialAppSettings(
  staticSettings: StaticSettings,
  dynamicSettings: DynamicSettings,
  dbData: DynamicSettings | Error | undefined
): AppSettings {
  const base = mergeAppSettings(staticSettings, dynamicSettings);
  if (dbData && !(dbData instanceof Error)) return mergeAppSettings(base, dbData);
  return base;
}
```
Add an optional fourth parameter, `testCondition?: string`. When `dbData` holds that variant, the result is `mergeAppSettings(merged, variant)`. It must be one helper, used by the `appContext` initializer (`appContext.svelte.ts:78`) and by the re-merge `$effect` (`:275`) (Pitfall 9).

The route loads (`selectionDataOf`, `(voters)/nominations/+layout.ts`) keep calling it without the argument (D-12 "pages only"). Do not touch them.

The variant's `DeepPartial` type needs a cast at `mergeAppSettings`'s `additional` (it accepts `AppSettings | DynamicSettings`). Mirror the reason-comment style.

**Tests** (`settings.test.ts`, the style of `:122-131`):
- a variant replaces a list whole;
- a variant with no matching name is ignored;
- `testConditions` itself never leaks into the effective settings, or does so harmlessly: decide, and state it;
- an `Error` payload ignores the condition.

---

### 6. sessionStorage state written on demand

**Problem analog:** `persistedState.svelte.ts:100-110` writes the default on construction:
```ts
  constructor(type: StorageType, key: string, defaultValue: TValue) {
    ...
    const stored = getItemFromStorage<TValue>(type, key);
    this.#value = $state<TValue>(stored ?? defaultValue) as TValue;

    // Persist the default on init when nothing valid was stored, so a non-deterministic default round-trips a reload. ...
    if (stored === null) saveItemToStorage(type, key, defaultValue);
```
This is why `voterContext-resultsPreviewOpen` (default `null`, `resultsPreviewChoice.svelte.ts:20`) had to join `ALLOWED_DEVICE_STATE` in 226 (`tests/tests/utils/privacyAllowlists.ts:62-66`). For 228, add an options argument to `sessionStorageState(key, defaultValue, { persistDefault: false })`, threaded through `storageState` to the constructor guard. Alternatively, `researchSession` keeps `undefined` in its own `$state` and only creates or writes the key when a valid parameter arrives.

Either way, a journey without parameters writes neither key. The allowlist docblock (`privacyAllowlists.ts:8`, "Nothing that identifies a visit is on it, so a tracking identifier in any store fails the check by name") stays true, and no allowlist entry is added. This supersedes CONTEXT § Specific Ideas.

**Option tests** (`persistedState.svelte.test.ts:312-333`, the `importWithBrowser(true)` + `mockStorageData` idiom):
```ts
    it('does NOT persist on init under the SSR (browser=false) path', async () => {
      const { sessionStorageState } = await importWithBrowser(false);
      const cleanup = $effect.root(() => {
        sessionStorageState('ss-ssr-noinit', 'default');
        expect(mockStorageData['ss-ssr-noinit']).toBeUndefined();
```
Add: with `persistDefault: false` in the browser, nothing is written on init; `set` writes.

**Producer `researchSession.svelte.ts` (NEW).** Copy the handle-wrapping shape of `resultsPreviewChoice.svelte.ts` (whole file, 30 lines):
```ts
export function resultsPreviewChoice(): ResultsPreviewChoice {
  const stored = sessionStorageState<boolean | null>('voterContext-resultsPreviewOpen', null);
  return {
    get current() {
      const value: unknown = stored.current;
      return typeof value === 'boolean' ? value : null;
    },
    set: (open: boolean) => stored.set(open),
    reset: () => stored.set(null)
  };
}
```
- **Keys:** `appContext-testCondition` and `appContext-trackingId`, following the `<context>-<name>` convention: `appContext-userPreferences` (`appContext.svelte.ts:90`), `voterContext-resultsPreviewOpen`.
- **Shape checks on read:** a stored value that is not a string matching the pattern reads as `undefined`, as `:23-24` does for non-booleans.
- **`applyParams(url, names)` rules:**
  - a valid parameter replaces the stored value (D-06, D-08);
  - an invalid or absent parameter leaves it (D-12);
  - a stored name no longer in `names` reads as no condition.

**Test** (`resultsPreviewChoice.svelte.test.ts:1-40`):
```ts
vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

const { resultsPreviewChoice } = await import('./resultsPreviewChoice.svelte');

const KEY = 'voterContext-resultsPreviewOpen';

afterEach(() => {
  sessionStorage.clear();
});
```
Cases:
- nothing is written without a parameter;
- a valid parameter writes and reads back;
- a later valid one replaces it;
- an invalid one (`a b`, 65 characters, unknown name) leaves the stored value;
- a corrupt stored value reads as `undefined`;
- a stored name dropped from the settings reads as no condition.

---

### 7. `appContext` wiring (initializer, re-merge, `research` handle, `applyResearchParams`)

**SSR initializer** (`appContext.svelte.ts:76-78`):
```ts
  // prettier-ignore
  #appSettingsValue = $state<AppSettings>(mergeInitialAppSettings(staticSettings, dynamicSettings, page.data?.appSettingsData as DynamicSettings | Error | undefined));
```
- Pass the condition read from `page.url.searchParams` against `page.data.appSettingsData.testConditions`. **No sessionStorage read here** (Pitfall 1; the docblock at `:71-75` explains why the initializer is SSR-shared).
- The `$app/state` mock in `appContext.spread.svelte.test.ts:109` and `settingsRemerge.svelte.test.ts` already supplies `url: new URL('http://localhost/')`.

**Prev-ref guard** (`:100-102`), to copy for the active condition name, so a re-merge fires only on a change (the cascade warning at `:268`):
```ts
  #prevAppSettingsData: DynamicSettings | Error | undefined = page.data?.appSettingsData as
    DynamicSettings | Error | undefined;
```

**Re-merge `$effect`** (`:270-276`): pass the active condition into the same helper:
```ts
      this.#appSettingsValue = mergeInitialAppSettings(staticSettings, dynamicSettings, data);
```

**Producer wiring** (`:219-228`):
```ts
    this.#tracking = trackingService({
      appSettings: appSettingsHandle,
      ...
      actingAs: () => !!page.data?.actAs
    });
    this.#survey = surveyLink({ appSettings: appSettingsHandle, visitId: this.#tracking.visitId });
```
Construct the research producer before both, and give `trackingService` the `testCondition`/`trackingId` thunks and `surveyLink` a `trackingId` handle.

**Withheld value** (`:252-253`): "WITHHELD, deliberately: `visitId`. Only `surveyLink(...)` above reads it". Withhold the raw trackingId the same way.

**Own-enumerable surface:**
- `research`: a `{ readonly testCondition: string | undefined; readonly holdsTrackingId: boolean }` handle object, installed like `appCustomization` (`:172-176`, an object literal with getters closing over `self`).
- `applyResearchParams`: an arrow field, like `setDataConsent` (`:336`).

**Type** (`appContext.type.ts:19-24, 45-48`): add both with TSDoc in the same voice ("A reactive … read it as `ctx.research.X`, never destructured").

**Spread test** (`appContext.spread.svelte.test.ts:181-210`): add `'research'` and `'applyResearchParams'` to the member list. If the producer module is mocked like `./survey.svelte` at `:133-138`, add a stub. Keep the forward test (`:275-285`) asserting no trackingId value is forwarded.

**Remerge test** (`settingsRemerge.svelte.test.ts:107-124`): add "a new payload keeps the active condition's variant".

**Root layout** (`routes/+layout.svelte:175-181`):
```ts
  afterNavigate(() => {
    startPageview(page.route.id, page.params); // start the analytics view
    settleLogoutDeadline(discardContestantDrafts, 'navigation');
    if (typeof document === 'undefined') return;
```
Add `applyResearchParams(page.url)` as the first line, before `startPageview`. Add it to the destructure at `:56`; it is an arrow field, so destructuring is safe. The `onNavigate` flush (`:156-157`) runs before it, so the events of a page leave with that page's values.

**Layout test fake** (`routes/layout.tracking.svelte.test.ts:159-172`): add `applyResearchParams: () => undefined`, or a spy and one case asserting it is called with the page URL on enter and on a client navigation.

**Invariant guard:** `routes/(voters)/(located)/layout.tracking.test.ts` is untouched and must stay green. No load changes.

---

### 8. Survey `{trackingId}` (`contexts/app/survey.svelte.ts`)

**Analog:** the file itself (`:3-12, :25-28`):
```ts
/** The `{sessionId}` placeholder of `survey.linkTemplate`, tolerating whitespace inside the braces. */
const VISIT_ID_PLACEHOLDER = /\{\s*sessionId\s*\}/g;

export function linkTemplateCarriesVisitId(template?: string): boolean {
  return !!template && template.search(VISIT_ID_PLACEHOLDER) !== -1;
}
...
  #linkValue = $derived.by(() => {
    const linkTemplate = this.#appSettings.current.survey?.linkTemplate;
    return linkTemplate ? linkTemplate.replace(VISIT_ID_PLACEHOLDER, this.#visitId.current ?? '') : undefined;
  });
```
- Add `TRACKING_ID_PLACEHOLDER = /\{\s*trackingId\s*\}/g` and chain a second `.replace`.
- Add a third constructor input, `trackingId: ReactiveHandle<string | undefined>`, in both the class and the `surveyLink` factory signature (`:30-55`).
- Add `linkTemplateCarriesTrackingId` beside `:10` only if the privacy page needs it (research § Pattern 6). The D-11 line is conditioned on holding a trackingId, so it may not.
- Update the class docblock (`:14-20`).
- Do not add `{vaaSessionId}` (D-09).

**Tests** (`survey.svelte.test.ts:16-62`): the `handle()` helper plus `$effect.root`:
```ts
      const appSettings = handle({
        survey: { linkTemplate: 'https://survey.example/?s={sessionId}' }
      } as unknown as AppSettings);
      const visitId = handle<string | undefined>('abc-123');
      const link = surveyLink({ appSettings, visitId });
      expect(link.current).toBe('https://survey.example/?s=abc-123');
```
Every existing call gains `trackingId: handle(undefined)`. Cases:
- both placeholders filled;
- `{ trackingId }` whitespace is tolerated;
- an empty value when none is held;
- `{sessionId}` behaviour unchanged.

---

### 9. Preview events (`ResultsPreview.svelte`, `previewEvents.ts`)

**Latch module** (copy `tracking/visitId.ts` whole: a module variable plus a `ForTests` reset, with the docblock stating the page-life lifetime):
```ts
/** The id of the current visit, created on first use. */
let visitId: string | undefined;

export function getVisitId(): string {
  visitId ??= createUuidV7();
  return visitId;
}

export function resetVisitIdForTests(): void {
  visitId = undefined;
}
```
`markOnce(kind: 'shown' | 'auto'): boolean` and `resetPreviewEventsForTests()`. Test shape: `visitId.test.ts:1-30` (`beforeEach(reset)`, the same value on repeat, true again after a reset).

**Emission sites in `ResultsPreview.svelte`:**
- `track` comes from the voter context, which is safe to destructure. Line `:52`, `const { t } = voterCtx;`, becomes `const { t, track } = voterCtx;`. Analog: `SurveyButton.svelte:40`, `const { setSurveyStatus, track, surveyLink, t } = getAppContext();`.
- **Toggle** (`:116`, `onclick={() => voterCtx.setResultsPreviewOpen(!open)}`): extract a `toggle()` function that tracks `resultsPreview_close {}` when `open`, otherwise `resultsPreview_open { trigger: 'voter' }`, then sets. Copy the `handleClick` shape of `SurveyButton.svelte:42-48`.
- **Auto** (derived `open` at `:73`): an `$effect` that sends `resultsPreview_open { trigger: 'auto' }` when `open && voterCtx.resultsPreviewOpen === null && markOnce('auto')`.
- **Shown:** D-12 says "when the strip first has results (minimum answers reached and matches shown)". `top` (`:76-86`) is computed only while open, so "matches shown" means `top.length > 0`. Send in an `$effect` when `reached && top.length > 0 && markOnce('shown')` with `{ answerCount: answeredCount }`. If the planner reads D-12 as `reached` alone (matches available even while collapsed), state that choice in the plan and in `228-PRIVACY-REVIEW.md`.
- **Entity** (chip `:150`, `onclick={() => onOpenEntity(match)}`): use the `matchResult` already unwrapped at `:136` (`{@const { entity, match: matchResult } = unwrapEntity(match)}`). Call `track('resultsPreview_entity', { entityType: entity.type, score: matchResult!.score })`, then `onOpenEntity(match)`. Analog for the attribute pair: the results drawer, `+page.svelte:131-137`, `track('results_ranked_entity', { entityType, score: drawerEntity.score })`.
- **Docblock:** add a `### Tracking events` section like `SurveyButton.svelte:20-22`, listing the four events. The docs component page is generated from it.

**Component test** (`ResultsPreview.svelte.test.ts:71-102`): add `const track = vi.fn();` to the fake `context` object and `track.mockClear()` in `beforeEach` (`:160-171`). Call `resetPreviewEventsForTests()` there too. Extend these cases:
- the chip case (`:267-273`): `track` called with `('resultsPreview_entity', { entityType: 'candidate', score: <n> })`, and its attributes have exactly those two keys;
- the toggle cases (`:288-307`): `open {voter}`, then `close {}`;
- the auto case (`:275-286`): `open {auto}` once, and not again after a remount or a `questionId` change;
- `shown` once with `answerCount`, and not again on remount.

---

### 10. Privacy page lines (`routes/(voters)/privacy/+page.svelte`, 7 catalogues)

**Analog:** the conditional survey notice (`:49-54, :96-98`):
```svelte
  const showSurveyNotice = $derived(
    policy.trackEvents &&
      policy.projection.visitIdMode === 'memory' &&
      linkTemplateCarriesVisitId(ctx.appSettings.survey?.linkTemplate)
  );
...
        {#if showSurveyNotice}
          <p>{t('privacy.analytics.survey')}</p>
        {/if}
```
- Add `{#if ctx.research.testCondition !== undefined}<p>{t('privacy.analytics.testCondition')}</p>{/if}` and `{#if ctx.research.holdsTrackingId}<p>{t('privacy.analytics.trackingId')}</p>{/if}`. Read `ctx.research.X` directly, never destructured; the comment at `:43` is the style.
- Placement: research recommends that both lines show whatever `projection.active` is, since the settings change and the survey fill happen regardless. That puts them outside the `{#if policy.projection.active}` block (`:86-102`) or in a small block of their own. Record the choice in the plan.
- Extend the docblock `### Analytics` list (`:17-25`).

**Page test** (`page.svelte.test.ts:18-58, 158-177`): add `research: { testCondition: undefined as string | undefined, holdsTrackingId: false }` to `box`, and a `research` getter on the fake `context`. Reset it in `afterEach`. Add an `it.each` table like `:158-177`, asserting `text.includes('privacy.analytics.testCondition')` and `…trackingId` with their controls.

**Catalogues:** `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/privacy.json`, under `privacy.analytics`, beside `"survey"` (en, line 10). Keys are alphabetical in the file (`content`, `gpc`, `pageviews`, `survey`, `title`). Add `testCondition` and `trackingId` in order. Regenerate `src/lib/types/generated/translationKey.ts`; the generator reads one locale (`messages/README.md:123-124`), and its existing entry is at `:1389`.
- The en `privacy.analytics.content.free` text ("Each event that reveals an answer or a preference carries no identifier shared with any other event … Nothing about this is stored on your device") becomes untrue while a trackingId is held (Pitfall 4). The new `trackingId` line must state the exception, in all 7 locales.

---

### 11. Docs

- **`developers-guide/configuration/analytics/+page.md`**
  - catalogue rows (§1 above), and the Fields drift fix;
  - the envelope paragraph (`:25`) names `testCondition` and `trackingId`;
  - a new `### Research hooks` subsection under `## How it works`, covering: the parameters, the tab lifetime, that the relay checks shape only, that trackingId goes on sensitive events in `free` mode and is sent in visit-id mode `none`, and that variants apply to pages only;
  - **Privacy mechanism** bullets `:92-93` amended: "nothing is kept in the browser for analytics but the consent choice" gains the sessionStorage exception;
  - a **checklist** item after the visit-id one (`:102`), in the same bold-lead question form ("**Research hooks.** Do you link a panel survey to …?").
- **`developers-guide/configuration/app-settings/+page.md`**
  - the `survey.linkTemplate` row (`:53`, "`{sessionId}` becomes the visit id") gains `{trackingId}`;
  - add a `testConditions` row. The rows are in schema order, so it goes after the `analytics.*` rows, last.
  - Prettier re-pads the table.
- **`publishers-guide/app-settings/+page.md`**
  - `### survey` `linkTemplate` bullet (`:45`) gains `{trackingId}`;
  - a new `### testConditions` section after `### analytics` (`:273-277`), in the same voice. It covers:
    - what a variant is;
    - that lists replace whole;
    - that a variant cannot name `testConditions`;
    - that the election picker and nominations gate follow the base settings;
    - the one-time default-to-variant switch on a reload without the parameter;
    - the `analytics.trackEvents: false` warning.

### 12. E2E throwaways (standing rule) and the capture fixture

**`RelayBatch`** (`tests/tests/fixtures/shared/relayCapture.fixture.ts:98-102`):
```ts
export interface RelayBatch {
  routeId: string;
  locale: string;
  events: Array<RelayEvent>;
}
```
Add `testCondition?: string; trackingId?: string`. Update the module docblock's body shape (`:8`). This is a committed fixture edit.

**Throwaway header and settings lifecycle.** Copy from `226-live-top-results.throwaway.spec.ts:1-21` (docblock: dataset, project, widening, numbered proofs, "Rigidity contract: every assertion is HARD") and `:167-189`:
```ts
test.describe.configure({ mode: 'serial' });

test.describe('226 throwaway: live top results', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('226 throwaway: the project has no settings row');
    seededSettings = settings;
  });
  ...
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seededSettings);
  }
```
Each test is `try { await client.updateAppSettings({...}) … } finally { await restore(); }` (`:204-215`). To change `testConditions`, write the whole value with `replaceAppSettings({ ...seededSettings, testConditions })`. A partial `updateAppSettings` goes through `merge_jsonb_column` and may deep-merge the map (research A3).

**Capture + device state.** Copy from `voter-tracking-consent-free.spec.ts:25-47` (imports), `:192` (`capture = createRelayCapture(context)` before the first navigation), `:205` (`flushUntil(page, () => …, MESSAGE)`) and `:264-266` (`expectOnlyAllowedDeviceState(context, page)`). For the run with parameters, assert the two keys explicitly instead: they are not on the allowlist (§6).

**Projects** (`tests/playwright.config.ts:1163-1194`):
- Throwaway A runs under `analytics-default-standalone`, through an uncommitted widening of its `testMatch` regex (`:1180-1181`).
- Throwaway B runs under `analytics-consent-free` (`:1186-1193`, widen `testMatch` `/voter-tracking-consent-free\.spec\.ts$/`).
- Both need `PLAYWRIGHT_ANALYTICS_STANDALONE=1` and a single `--project`, under the guard at `:1146-1155`.
- Red first, by disabling the wiring. Then green. Then `git checkout tests/playwright.config.ts` and park the specs under `phases/228-analytics-and-research-hooks/throwaway/`, as 226 and 227 did.

---

## Shared Patterns

### Spread-safe context members
**Source:** `apps/frontend/src/lib/contexts/app/appContext.svelte.ts:37-47` (docblock), `:164-176` (`Object.defineProperty` and handle objects), arrow-field methods (`:292-362`).
**Apply to:** `research` and `applyResearchParams` on `appContext`. Every new member is own-enumerable; methods are arrow fields. The spread test member list (`appContext.spread.svelte.test.ts:181-210`) is the gate.

### Strict schema, catch-to-absent, rejection tables
**Source:** `packages/app-shared/src/data/schemas/storedSettings.schema.ts:158-159, 172-182, 206-217` and its tests at `:618-647`. For events: `events.schema.ts` strict members and `REJECTED_TWINS` (`events.schema.test.ts:71`).
**Apply to:** `testConditions`, the four events, the two envelope fields.

### One token rule
**Source:** `apps/frontend/src/lib/analytics/constants.ts:32` `ID_PATTERN`.
**Apply to:** the envelope fields (relay and browser), `readTrackingIdParam`, and the stored condition-name pattern (mirrored literal in app-shared, with a parity test).

### Send-policy gating
**Source:** `trackingService.svelte.ts:168-176` (`maySendEvents(input)` decides `events` and `visitId`).
**Apply to:** both envelope fields: passed only when `sendEvents`, ignoring `visitIdMode` (D-12) and sensitivity (D-08). The relay stamps without re-gating, beyond the envelope reaching it.

### Comment hygiene
No `D-NN`, no `.planning/` paths, no history in code comments; `see phase 228` is the only reference form (CLAUDE.md § Comment Hygiene). TSDoc on every exported symbol (`testConditions.ts`, `previewEvents.ts`, `researchSession.svelte.ts`, new `buildBatch`/service inputs).

### Localisation
All 7 catalogues for every new key, with the translation-key union regenerated (§10).

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `appContext.svelte.ts` research-param application (initializer reading `page.url`, post-hydration apply) | context | reactive derive | No URL parameter alters settings today (`PERSISTENT_SEARCH_PARAMS` only carries ids). Compose from: the SSR initializer (`:76-78`), the prev-ref guard (`:100-102`), the root `afterNavigate` (`+layout.svelte:175-181`), and research § Pattern 4 / Pitfall 1 for the SSR-versus-hydration split. |

## Metadata

**Analog search scope:**
- `apps/frontend/src/lib/{analytics,server/analytics,contexts/app,contexts/voter,contexts/utils,dynamic-components/{resultsPreview,survey},utils,api/adapters/supabase}`
- `apps/frontend/src/routes/{+layout.svelte,layout.tracking.svelte.test.ts,(voters)/privacy,(voters)/(located)/results}`
- `packages/app-shared/src/{settings,data/schemas,utils}`
- `apps/docs/src/routes/(content)/{developers-guide/configuration,publishers-guide}`
- `tests/{playwright.config.ts,tests/fixtures/shared,tests/utils,tests/specs/voter}`
- `phases/226-*/throwaway`

**Files scanned:** about 45.
**Pattern extraction date:** 2026-12-21.
