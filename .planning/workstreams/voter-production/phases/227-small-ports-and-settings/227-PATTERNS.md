# Phase 227: Small Ports and Settings - Pattern Map

**Mapped:** 2026-12-21
**Files analyzed:** 44 new or modified files (grouped below by surface)
**Analogs found:** 42 / 44 (the two without one are the offered-elections helper's exact logic and the constituency-picker warning line, both with partial analogs)
**Tree read at:** d01c57c4f (`docs(227): research small ports and settings`)

All line numbers are at that commit. "Copy" means take the shape and conventions, not the literal names.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/app-shared/src/settings/dynamicSettings.type.ts` (4 members + `DISTANCE_METRIC_NAMES`, `FEW_NOMINATIONS_PLACEMENTS`) | config/type | n/a | same file: `resultsPreview` member (:227-230), `ORGANIZATION_MATCHING_METHODS` (:388-399) | exact |
| `packages/app-shared/src/settings/dynamicSettings.ts` (defaults) | config | n/a | same file `matching` (:50-54), `questions.resultsPreview` (:69-75), `elections` (:87-91) | exact |
| `packages/app-shared/src/settings/fewNominationsWarning.ts` (NEW) | utility (pure) | transform | `packages/app-shared/src/settings/resultsPreview.ts` | exact |
| `packages/app-shared/src/settings/fewNominationsWarning.test.ts` (NEW) | test | transform | `packages/app-shared/src/settings/resultsPreview.test.ts` | exact |
| `packages/app-shared/src/index.ts` | barrel | n/a | line 25 `export * from './settings/resultsPreview';` | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` | schema (zod) | validation | same file :152-158 (`questionWeights .optional().catch(undefined)`), :169-179 (`resultsPreview`) | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts` | test | validation | same file :522-600 + coverage header line 4 | exact |
| `packages/app-shared/src/data/customData.type.ts` (`Question.rangeLabels`) | type | n/a | same file `arguments`/`infoSections`/`terms` doc lines (~:98-110) | exact |
| `apps/frontend/src/lib/api/base/dataProvider.type.ts` (`getNominationCounts`) | interface | request-response | same file `getElectionData` (:31-37) | exact |
| `apps/frontend/src/lib/api/base/dataTypes.ts` (`nominationCounts` collection) | type | n/a | same file `DPDataType` (:16-33) | exact |
| `apps/frontend/src/lib/api/base/getDataOptions.type.ts` (`GetNominationCountsOptions`) | type | n/a | same file `GetElectionsOptions` (:24-27) | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (`getNominationCounts`, `_getNominationCounts`, `localizeRangeLabels` call) | service/adapter | request-response (paged select) | same file `getElectionData` (:193-195) + `_getElectionData` (:428-460); `localizeCustomDataLists` call (:833-843) | exact |
| `.../supabase/dataProvider/supabaseDataProvider.test.ts` | test | request-response | same file `describe('getElectionData')` (:1460-1500), `getEntityData` paging (:1872-1910), mock client (:60-100, :169-184) | exact |
| `.../supabase/utils/localizeRangeLabels.ts` (NEW) | utility | transform | `.../supabase/utils/localizeCustomDataLists.ts` | exact |
| `.../supabase/utils/localizeRangeLabels.test.ts` (NEW) | test | transform | `.../supabase/utils/localizeCustomDataLists.test.ts` | exact |
| `apps/frontend/src/routes/(voters)/elections/+page.ts` | route load | request-response (redirect) | itself + `routes/(voters)/nominations/+layout.ts` (:13-40, provider construction) | exact |
| `apps/frontend/src/routes/(voters)/constituencies/+page.ts` | route load | request-response | `elections/+page.ts`, `nominations/+layout.ts` | exact |
| elections/constituencies load tests (NEW, e.g. `elections/page.load.test.ts`) | test | request-response | `routes/(voters)/(located)/layout.load.test.ts` (:1-60) | exact |
| `apps/frontend/src/lib/routes/<offeredElections>.ts` (+test) (NEW pure helper) | utility | transform | `lib/routes/selectionOrder.ts` `listedElections` (:187-209); test `selectionOrder.test.ts` (:1-40) | role-match |
| `apps/frontend/src/routes/(voters)/elections/+page.svelte` | page | request-response | itself (:43-52, :87-95) | exact |
| `apps/frontend/src/routes/(voters)/constituencies/+page.svelte` | page | request-response | itself + contestant nomination `Warning role="status"` (details `+page.svelte:675-689`) | role-match |
| `apps/frontend/src/lib/components/electionSelector/ElectionSelector.svelte` + `.type.ts` | component | event-driven (bind:group) | itself (:28-70) + `Button aria-describedby={noteId}` (contestant details `+page.svelte:682-689`), `idRefs` (`lib/utils/components.ts:106`) | exact |
| `.../electionSelector/ElectionSelector.svelte.test.ts` (NEW) | test | component | `lib/components/constituencySelector/MultiConstituencySelector.svelte.test.ts` (:1-40) | exact |
| `apps/frontend/src/lib/components/warning/Warning.svelte` | component (reuse, unchanged) | n/a | itself | exact |
| `apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte` | dynamic component | n/a | itself (:75-91) | exact |
| `.../questionHeading/QuestionHeading.svelte.test.ts` (NEW) | test | component | `lib/dynamic-components/entityCard/tests/EntityCard.svelte.test.ts` (:1-70, app-context fake with `appType`) + `ResultsPreview.svelte.test.ts` (:60-110) | role-match |
| `apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte` + `.type.ts` | component | n/a | itself; `QuestionExtendedInfo.svelte:28,81` (renders `QuestionArguments`) | exact |
| `.../questions/QuestionBasicInfo.svelte.test.ts` (NEW) | test | component | `.../questions/QuestionArguments.svelte.test.ts` (:1-60) | exact |
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` | layout | n/a | itself (:286-302) | exact |
| `apps/frontend/src/lib/components/ranking/RankingInput.svelte` / `RankingDisplay.svelte` / `RankingCompare.svelte` + `.type.ts` | component | n/a | `RankingDisplay.svelte:46-52` (`small-label` line), `RankingInput.svelte:111-119` (`groupDescription`/`joinIds`), `:346` (pool label) | exact |
| ranking tests (extend `RankingInput/Display/Compare.svelte.test.ts`) | test | component | `RankingDisplay.svelte.test.ts` (:1-40) | exact |
| `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte` | component | n/a | itself (:190-237) | exact |
| `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte` | component | n/a | itself (:109-118) | exact |
| `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts` | context/store | reactive derive | itself: `#algorithm` (:73-81), `#nominationsAvailable` (:201-209), `#currentResultsElection` (:175-180), getters (:456-499) | exact |
| `apps/frontend/src/lib/contexts/voter/voterContext.type.ts` | type | n/a | itself :63-88 (`resultsPreview`, `nominationsAvailable`) | exact |
| `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` (+ `.testUtils.ts`, `.svelte.test.ts`) | store | reactive derive | itself :19-39 (`MatchStateDeps`, thunk deps), :146 (`this.#deps.algorithm.match`) | exact |
| `apps/frontend/src/lib/utils/matching/distanceMetric.ts` (NEW `toDistanceMetric`) + test | utility | transform | `lib/utils/matching/mode.ts` + `mode.test.ts`; barrel `lib/utils/matching/index.ts` | role-match |
| `routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte`, `[[entityTab=etPl]]/+layout.svelte`, `.../[[id]]/+page.svelte` | layout/page | reactive | themselves (:74-76 / :53-55 / :67-69), panel `div` at entity-tab `:104-112` | exact |
| `results/[[electionTab]]/layout.svelte.test.ts` (fake context) | test | component | itself :21-60 | exact |
| `apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/{elections,constituencies,results}.json` + `src/lib/types/generated/translationKey.ts` | i18n | n/a | `messages/en/elections.json`, `messages/fi/constituencies.json`, `messages/README.md` | exact |
| `apps/docs/.../developers-guide/configuration/app-settings/+page.md`, `publishers-guide/app-settings/+page.md` (+ feature pages) | docs | n/a | Phase 226 `questions.resultsPreview.*` rows (:77-82) and § `questions` bullet (:151-159) | exact |
| `packages/dev-seed/src/templates/defaults/questions-override.ts` (rangeLabels example) | seed | n/a | itself :68, :175-177 | exact |
| `packages/dev-seed/src/templates/e2e/perm/perm-missing-nominations.ts` + `tests/tests/specs/perm/perm-missing-nominations.spec.ts` (rewrite) | seed + E2E | n/a | themselves | exact |
| throwaways `227-small-ports.throwaway.spec.ts`, `227-elections-nominations.throwaway.spec.ts` | E2E (throwaway) | n/a | `phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts`; `226-08-PLAN.md` Task 1 | exact |
| `.claude/skills/components/context-reactivity.md` (accessor list) | agent doc | n/a | itself :45-56 | exact |

---

## Pattern Assignments

### 1. Settings layer (`packages/app-shared/src/settings/*`, `data/schemas/storedSettings.schema*.ts`)

**Analog:** Phase 226 `questions.resultsPreview`, plus Phase 225 `matching.questionWeights`.

**Const list + derived type** (`dynamicSettings.type.ts:388-399`); copy for `DISTANCE_METRIC_NAMES` and `FEW_NOMINATIONS_PLACEMENTS` (place beside it, or in `fewNominationsWarning.ts` as `resultsPreview.ts:1-20` does for its own lists):
```ts
/**
 * The values of `matching.organizationMatching`:
 * - `none`: ...
 */
export const ORGANIZATION_MATCHING_METHODS = ['none', 'answersOnly', 'impute'] as const;

/**
 * The method with which organizations, factions and alliances are matched. See {@link ORGANIZATION_MATCHING_METHODS}.
 */
export type OrganizationMatchingMethod = (typeof ORGANIZATION_MATCHING_METHODS)[number];
```

**Type member with TSDoc** (`dynamicSettings.type.ts:161-174` for `matching`, `:215-230` for `questions`, `:303-319` for `elections`). New members go into those blocks:
```ts
    /**
     * A short list of the voter's best-matching entities ... Read it with `resolveResultsPreview`. ...
     */
    resultsPreview: ResultsPreviewSettings;
```
The type of a structured setting is imported from its own module (`dynamicSettings.type.ts:7-8`: `import type { ResultsPreviewSettings } from './resultsPreview';`). Do the same with `FewNominationsWarningSettings` from `./fewNominationsWarning`. **Amend** the `elections` block's sentence at `:303-305` ("These have no effect if there is just one election"), because the results warning applies with one election.

**Defaults** (`dynamicSettings.ts:50-54, :55-76, :87-91`):
```ts
  matching: {
    minimumAnswers: 5,
    organizationMatching: 'impute',
    questionWeights: 'none'
    // + distanceMetric: 'manhattan'
  },
  questions: {
    ...
    showCategoryTags: true,
    showResultsLink: true,
    // + showQuestionNumber: false, showArgumentsInBasicInfo: false
    resultsPreview: { enabled: false, entityType: 'candidate', numResults: 3, contents: ['score'], initiallyOpen: true }
  },
  elections: {
    disallowSelection: false,
    showElectionTags: true,
    startFromConstituencyGroup: undefined
    // + fewNominationsWarning: { thresholds: {}, showIn: ['results', 'picker'] }
  },
```

**Pure resolver module** (copy `resultsPreview.ts:32-101` for `fewNominationsWarning.ts`): a settings type with per-member TSDoc, then an exported function taking a named-argument object and returning a resolved value, with the TSDoc `@param`/`@returns` lines:
```ts
export function resolveResultsPreview({
  resultsPreview,
  minimumAnswers
}: {
  resultsPreview?: Partial<ResultsPreviewSettings>;
  minimumAnswers: number;
}): ResolvedResultsPreview | undefined {
  if (!resultsPreview?.enabled) return undefined;
  ...
  const contents = (resultsPreview.contents ?? ['score']).filter((part): part is ResultsPreviewContent =>
    (RESULTS_PREVIEW_CONTENTS as ReadonlyArray<string>).includes(part)
  );
```
`isFewNominations(count, threshold?)` and `fewNominationTypes(counts, settings)` take the `Partial<...>` input, the same way, so a reader tolerates absent members. Export from `packages/app-shared/src/index.ts` next to line 25.

**Resolver test** (`resultsPreview.test.ts:1-40`): `describe(fn)`, `it.each([[input, expected]])` tables, no mocks:
```ts
import { describe, expect, it } from 'vitest';
import { resolveResultsPreview } from './resultsPreview';
...
  it.each([
    [25, 10],
    [0, 1],
    [2.7, 2],
    [NaN, 3]
  ])('clamps numResults %s to %s', (numResults, expected) => { ... });
```

**Strict stored schema** (`storedSettings.schema.ts:152-158` and `:169-179`). Structured or enum members that must not reset their siblings use `.optional().catch(undefined)`. Plain booleans use `.optional()` (`:166-168`):
```ts
  matching: z
    .strictObject({
      minimumAnswers: z.number().optional(),
      organizationMatching: z.enum(ORGANIZATION_MATCHING_METHODS).optional(),
      questionWeights: QuestionWeightsSettingSchema.optional().catch(undefined)
      // + distanceMetric: z.enum(DISTANCE_METRIC_NAMES).optional().catch(undefined)
    })
    .optional(),
  questions: z
    .strictObject({
      ...
      showCategoryTags: z.boolean().optional(),
      showResultsLink: z.boolean().optional(),
      autoAdvance: z.boolean().optional(),
      // + showQuestionNumber: z.boolean().optional(), showArgumentsInBasicInfo: z.boolean().optional()
      resultsPreview: z
        .strictObject({
          enabled: z.boolean().optional(),
          entityType: z.enum(RESULTS_PREVIEW_ENTITY_TYPES).optional(),
          numResults: z.number().int().min(1).optional(),
          ...
        })
        .optional()
        .catch(undefined)
    })
    .optional(),
  elections: z
    .strictObject({
      disallowSelection: z.boolean().optional(),
      showElectionTags: z.boolean().optional(),
      startFromConstituencyGroup: z.string().optional()
      // + fewNominationsWarning: z.strictObject({ thresholds: z.strictObject({ candidate: z.number().int().min(1).optional(), organization: ... }).optional(), showIn: z.array(z.enum(FEW_NOMINATIONS_PLACEMENTS)).optional() }).optional().catch(undefined)
    })
    .optional(),
```
The imports come from the settings modules (`:8-16`): `import { RESULTS_PREVIEW_ENTITY_TYPES } from '../../settings/resultsPreview';`. **Update the header paragraph** at `:72`, which lists the `.catch` exceptions ("`contestantApp.questions`, `matching.questionWeights` and `questions.resultsPreview` are the exceptions ..."), to add `matching.distanceMetric` and `elections.fewNominationsWarning`.

**Schema tests** (`storedSettings.schema.test.ts:522-600`). Copy the three shapes: "ships the default", `it.each` accept-unchanged, and `it.each` "parses %s as absent and keeps `<sibling>` beside it":
```ts
  it('parses a rejected `matching.questionWeights` as absent and keeps `minimumAnswers` beside it', () => {
    const result = StoredSettingsSchema.safeParse({
      matching: { minimumAnswers: 3, questionWeights: [{ weight: 2 }, { weight: 3 }] }
    });
    expect(result.success === false ? result.error.issues : result.data).toEqual({ matching: { minimumAnswers: 3 } });
  });
...
  it.each([
    ['an unknown member', { enabled: true, color: 'red' }],
    ['an unknown entity type', { entityType: 'party' }],
    ['zero results', { numResults: 0 }],
    ['a fractional number of results', { numResults: 2.5 }],
    ...
  ])('parses %s as absent and keeps `autoAdvance` beside it', (_case, resultsPreview) => {
    const result = StoredSettingsSchema.safeParse({ questions: { autoAdvance: false, resultsPreview } });
    expect(result.success === false ? result.error.issues : result.data).toEqual({ questions: { autoAdvance: false } });
  });
```
For the two booleans, copy the `autoAdvance` pair (`:540-550`: accept a boolean; reject a string "at its path" with `result.error.issues[0]?.path`). Extend the coverage list in the file header (line 4) with the new members.

---

### 2. `getNominationCounts` (data provider, request-response, paged select)

**Interface** (`api/base/dataProvider.type.ts:31-37`). Add a member in the same TSDoc form:
```ts
  /**
   * Get `ElectionData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getElectionData: (options?: GetElectionsOptions) => DPReturnType<'elections'>;
```
Add `nominationCounts: Array<{ electionId: Id; constituencyId: Id; entityType: EntityType; electionRound: number; count: number }>` (or the planner's shape) to `DPDataType` (`api/base/dataTypes.ts:16-33`) so `DPReturnType<'nominationCounts'>` works. Add an options alias in `getDataOptions.type.ts` like `:27`: `export type GetNominationCountsOptions = GetDataOptionsBase;`.

**Public wrapper + protected implementation** (`supabaseDataProvider.ts:193-195` and `:428-460`):
```ts
  getElectionData(options?: GetElectionsOptions): DPReturnType<'elections'> {
    return this._getElectionData(options).then((data) => this.ensureColors(data));
  }
...
  protected async _getElectionData(options?: GetElectionsOptions): Promise<DPDataType['elections']> {
    const data = await fetchAllRows(
      (from, to) => {
        let query = this.scopedFrom('elections')
          .select('*, election_constituency_groups(constituency_group_id)')
          .order('sort_order')
          .order('id');
        ...
        return query.range(from, to);
      },
      { pageSize: staticSettings.dataAdapter.pageSize, label: 'getElectionData' }
    );
```
`fetchAllRows` and `staticSettings` are already imported from `@openvaa/app-shared` (`:1-13`). Order by `id` (a unique key) so page boundaries are stable (see the comment at test `:1873`). Add `.eq('confirmed', true)` and aggregate client-side. The wrapper needs no `ensureColors`.

**Test-double impact:** the interface gains a member. `createDataProvider` is mocked structurally in `routes/(voters)/(located)/layout.load.test.ts:14-20`, `layout.tracking.test.ts:24` and `nominations/layout.load.test.ts:8-13`. Those mocks are partial objects, so they compile unchanged. A new picker-load test adds `getNominationCounts` to its own mock.

**Provider test** (`supabaseDataProvider.test.ts`). Use the mock client's per-table responses and queues (`:60-100`) and the helpers `rangeCallsFor`/`orderCallsFor` (`:164-184`):
```ts
    it('reads past a full first page of 50,000 candidates with a second ranged request', async () => {
      ...
      mockSupabase._mockResponseQueues['candidates'] = [
        { data: fullPage, error: null },
        { data: [], error: null }
      ];
      ...
      expect(rangeCallsFor(mockSupabase, 'candidates')).toEqual([
        [0, 49999],
        [50000, 99999]
      ]);
```
The chain mock supports `select/order/eq/in/range` (`:73-80`), which covers `.eq('confirmed', true)`. Assert the `eq` call on `mockSupabase._chains.filter(e => e.table === 'nominations')`, as the comment at `:97` describes for the project filter.

---

### 3. Picker loads: `elections/+page.ts`, `constituencies/+page.ts`

**Analog:** the files themselves (`elections/+page.ts:25-64`, `constituencies/+page.ts:24-58`) for the outcome mapping, plus `nominations/+layout.ts:13-40` for building a provider inside a load.

Provider construction inside a universal load (`nominations/+layout.ts:6-8, 17, 30`):
```ts
import { createDataProvider } from '#lib/api/dataProvider.ts';
...
  const { appSettingsData, supabaseClient } = await parent();
...
  const dataProvider = createDataProvider({ fetch, client: supabaseClient });
```
The elections load today (`elections/+page.ts:25-45`) destructures `{ appSettingsData, constituencyData, electionData }` from `parent()`. Add `supabaseClient` and `fetch` to the `load` arguments. Then pass `elections: offered` into the existing call:
```ts
  const outcome = electionsStepOutcome({
    dataRoot,
    appSettings,
    honourDisallowSelection: true,
    implyWithinChosenConstituencies: false,
    skipWhenFullyImplied: false,
    constituencyIds: constituencyId ? [constituencyId].flat() : undefined
    // + elections: offered
  });
```
`SelectionInput.elections` is already "the elections on offer ... every election of `dataRoot` when absent" (`lib/routes/selectionOrder.ts:44-45`). The `goto` branch already forwards `electionId` (`:53-57`). Update the header comment's table and the comment at `:36` ("Every election is on offer ...") to describe the new rule. Return the counts (or a derived `{ disabledIds, fewNotes }`) from the load instead of `return;` at `:59`, for the page to read through `let { data }: { data: PageData } = $props();` (pattern: `routes/admin/(protected)/branding/+page.svelte:52`).

Failure mode: wrap the count read so that a failure degrades to "no counts" and logs once with `log` from `@openvaa/app-shared` (already the logger in `supabaseDataProvider.ts:9`). Do not throw `error(500)`.

**Load test analog** (`routes/(voters)/(located)/layout.load.test.ts:9-60`). It mocks `createDataProvider` with `vi.fn` spies, imports `load` after the mock, and calls it with the minimum SvelteKit surface. Its `redirectOf` helper catches the `Redirect` shape:
```ts
vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getQuestionData: (...args: Array<unknown>) => getQuestionData(...(args as [])),
    getNominationData: (...args: Array<unknown>) => getNominationData(...(args as []))
  }),
  createSupabaseUniversalClient: vi.fn()
}));

const { load } = await import('./+layout');

function runLoad(search: string) {
  return load({
    data: { supabaseCookies: [] },
    fetch: (async () => new Response()) as typeof fetch,
    parent: async () => ({
      appSettingsData: Promise.resolve({}),
      constituencyData: Promise.resolve({ groups: [], constituencies: [] }),
      electionData: Promise.resolve([])
    }),
    ...
    url: new URL(`https://vaa.test/results${search}`)
  } as unknown as Parameters<typeof load>[0]);
}
```
For the elections load, the parent also returns `supabaseClient: {}` and pass `params: {}` and `route: { id: '/(voters)/elections' }` (the load calls `parseParams({ params, url })` and `buildRoute(..., { params, route, url })`).

**Do not touch** `routes/(voters)/(located)/+layout.ts` (tracked-URL invariant; `layout.tracking.test.ts` stays green) or `results/[[electionTab]]/+layout.ts:44-60` (URL-only guard).

---

### 4. Offered-elections pure helper (NEW, `apps/frontend/src/lib/routes/`)

**Analog:** `listedElections` (`lib/routes/selectionOrder.ts:187-209`). It is pure, takes named values (never a context) and defaults `elections` to `dataRoot.elections`:
```ts
/**
 * The elections a step of the selection lists: ...
 * @param appSettings - The application settings.
 * @param dataRoot - The data root.
 * @param constituencies - The chosen constituencies.
 * @param elections - The elections on offer. Defaults to every election of the data root.
 * @returns The elections, in the order given.
 */
export function listedElections({
  appSettings,
  dataRoot,
  constituencies,
  elections = dataRoot.elections
}: {
  appSettings: AppSettings;
  dataRoot: DataRoot;
  constituencies: Array<Constituency>;
  elections?: Array<Election>;
}): Array<Election> {
  return usesSingleConstituencyGroup({ appSettings, constituencyGroups: dataRoot.constituencyGroups })
    ? dataRoot.getElectionsHeldIn(constituencies, elections)
    : elections;
}
```
Add the new module to the barrel `lib/routes/index.ts` (alphabetical `export * from './…';`). The body to adapt is RESEARCH § Code Examples "Offered elections". **Test analog:** `selectionOrder.test.ts:1-40`, which builds a real `DataRoot` from an `ELECTIONS` table and a `rootWith(...names)` helper. Reuse that fixture style; a `countOf` stub is a plain function.

---

### 5. `ElectionSelector` disabled option with an `aria-describedby` note

**Analog:** the component itself (`components/electionSelector/ElectionSelector.svelte:28-70`):
```svelte
  let { elections, selected = $bindable([]), onChange, ...restProps }: ElectionSelectorProps = $props();

  const groupName = $props.id();

  // If there's only one option, it is automatically selected. ...
  $effect(() => {
    if (elections.length === 1 && !selected.length) {
      selected = [elections[0].id];
      handleChange();
    }
  });
...
  {#each elections as { id, name }}
    <label
      class="label gap-sm cursor-pointer justify-start !p-0"
      class:pointer-events-none={elections.length === 1}
      data-testid="election-selector-option-label">
      <input
        bind:group={selected}
        type="checkbox"
        class="checkbox"
        name={groupName}
        value={id}
        disabled={elections.length === 1}
        data-testid="election-selector-option"
        onchange={handleChange} />
      <span>
        {name}
      </span>
    </label>
  {/each}
```
Change `elections.length === 1` at `:38, :53, :62` to a `selectable` derived count, and add the `disabledIds`/`notes` props (document them in `ElectionSelector.type.ts` with TSDoc as at `:75-88` and in the `@component` Properties list at `:11-16`). Build each note's id from `groupName` (`${groupName}-${id}-note`), never a global constant, so two selectors on a page share no id.

**`aria-describedby` on a control that points at a note** (contestant nomination editor, `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte:663, 675-689`):
```svelte
        {@const removedNoteId = `${view.idPrefix}-removed-note`}
        ...
              <Warning class="mt-md" role="status" id={removedNoteId} data-testid="nomination-editor-removed-note">
                {t(...)}
              </Warning>
              <Button
                ...
                aria-describedby={removedNoteId}
```
To join two describedby ids (the empty note and the few-candidates note), use `idRefs` (`lib/utils/components.ts:106-108`):
```ts
export function idRefs(...ids: Array<string | false | null | undefined>): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}
```
Use the class `small-info` / `text-secondary` for the visible "no candidates yet" note. Contestant details `+page.svelte:692` uses `<p class="small-info mt-md" ...>` for a note line. The few-candidates note under an option is a `Warning` (§ 6).

**Page changes** (`elections/+page.svelte:50-52`): `selected` defaults to selectable ones only:
```ts
  $effect(() => {
    selected = (voterCtx.selectedElections.length ? voterCtx.selectedElections : elections).map((e) => e.id);
  });
```
`:89` ingress `elections.length === 1` counts the selectable ones. `:112-113` `onDisabledPress` already queries `input:not([disabled])`, so leave it as is.

**Component test analog** (`constituencySelector/MultiConstituencySelector.svelte.test.ts:1-40`): mount/flushSync/unmount with a teardown list, a component-context mock and minimal stand-in objects cast with `as unknown as Election`:
```ts
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en' })
}));

const { MultiConstituencySelector } = await import('.');

let teardown: Array<() => void> = [];
afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});
```
Add `expectNoAxeViolations` from `#lib/testing/axe.ts` (as `RankingDisplay.svelte.test.ts:7` and `ResultsPreview.svelte.test.ts:11` do) for the disabled-with-note state. `ElectionSelector` reads no context today. If notes come in as strings it stays context-free and needs no mock.

---

### 6. `Warning` component usage (results line, picker lines)

**Component** (`components/warning/Warning.svelte:17-32`, unchanged). It is text plus an icon, and `role`, `id` and `class` pass through `restProps`:
```svelte
<div {...concatClass(restProps, 'flex items-start gap-6 text-warning')}>
  <div>
    <Icon name="warning" />
  </div>
  <div class="flex-grow text-left">
    {@render children?.()}
  </div>
</div>
```
Import: `import { Warning } from '#lib/components/warning/index.ts';`. Usage with `role="status"` and a test id: contestant details `+page.svelte:675` (above).

**Results placement** (`results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte:104-112`). Insert as a sibling inside the panel `div`, **before** the existing `{#if}` and never wrapping `{@render children()}` (results-redraw node identity). No `view-transition-name`:
```svelte
  <div {...panel}>
    {#if activeEntityType || drawerVisible}
      {@render children()}
    {:else}
      <div class="py-lg text-error text-center text-lg" data-testid="voter-results-no-nominations-warning">
        {t('error.noNominations')}
      </div>
    {/if}
  </div>
```
The count comes from `voterCtx.nominationCounts[activeElectionId]?.[activeEntityType]` (§ 9), read as `voterCtx.X` and never destructured. The `activeEntityType` derive is at `:69`.

**Constituency picker:** `constituencies/+page.svelte:121-127` renders `<ConstituencySelector ... />`. Add one `Warning role="status"` per affected election after it, keyed from the page's `selected` map (`:43`). The `Select` options cannot carry icons (RESEARCH § PORT-02).

---

### 7. `QuestionHeading` + its NEW unit test

**Analog:** the component itself (`dynamic-components/questionHeading/QuestionHeading.svelte:75-91`):
```svelte
<HeadingGroup {...concatClass(restProps, 'relative')}>
  <PreHeading class="gap-sm flex flex-row flex-wrap items-center justify-center">
    {#if appSettings.elections.showElectionTags}
      ...
    {/if}
    {#if appSettings.questions.showCategoryTags}
      <CategoryTag
        category={question.category}
        suffix={blockWithStats ? `${blockWithStats.indexInBlock + 1}/${blockWithStats.block.length}` : undefined}
        {onShadedBg} />
    {:else if blockWithStats}
      {t('common.question')}
      <span class="text-secondary">{blockWithStats.index + 1}/{numQuestions}</span>
    {/if}
  </PreHeading>
```
Reuse the `{:else if}` markup after the tag when `appSettings.questions.showQuestionNumber`, with `suffix={undefined}`. Add the setting to the `### Settings` list in the `@component` doc (`:15-17`). The generated component docs read that list.

**Test analogs.** `QuestionHeading` reads `getAppContext()` (`appType`, `t`, `appSettings`, `dataRoot`) and, by `appType.current`, `getVoterContext()` or `getContestantContext()` (`:45-55`). Copy the app-context fake with getters from `entityCard/tests/EntityCard.svelte.test.ts:13-40`:
```ts
const fake = vi.hoisted(() => ({
  appSettings: {} as Record<string, unknown>,
  dataRoot: {} as Record<string, unknown>
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    appType: { current: 'contestant' },
    ...
    t: (key: string) => key,
    get appSettings() {
      return fake.appSettings;
    },
    get dataRoot() {
      return fake.dataRoot;
    }
  })
}));

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => undefined
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));
```
Use `appType: { current: 'voter' }` and a `getVoterContext` fake with `get selectedElections() { return []; }`. Build `questionBlocks` with the real `toQuestionBlocks` (`lib/contexts/utils/questionBlocks.ts`; fixture style in `questionBlocks.test.ts:5-14`: `{ id, category: { id } } as unknown as AnyQuestionVariant`). The question needs `text`, `category` (with what `CategoryTag` reads: `name`, `color`) and `customData: {}`. The four cases are tags on/off × setting on/off.

---

### 8. `QuestionBasicInfo` with an optional `question` prop + the voter layout

**Component today** (`components/questions/QuestionBasicInfo.svelte:18-31`):
```svelte
<script lang="ts">
  import { Expander } from '#lib/components/expander/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import type { QuestionBasicInfoProps } from './QuestionBasicInfo.type';

  let { info, onCollapse = undefined, onExpand = undefined, ...restProps }: QuestionBasicInfoProps = $props();

  const { t } = getComponentContext();
</script>

<Expander onCollapse={() => onCollapse?.()} onExpand={() => onExpand?.()} title={t('common.readMore')} {...restProps}>
  {@html sanitizeHtml(info)}
</Expander>
```
How the sibling component embeds arguments (`QuestionExtendedInfo.svelte:28` import, `:81` use):
```svelte
  import { QuestionArguments } from '.';
...
          <QuestionArguments {question} />
```
`QuestionArguments` renders nothing without `customData.arguments` (`QuestionArguments.svelte:30, 55`). Add `question?: AnyQuestionVariant` to `QuestionBasicInfo.type.ts` (TSDoc as at `:35-46`) and to the `@component` Properties list.

**Voter layout call site** (`routes/(voters)/(located)/questions/+layout.svelte:286-302`):
```svelte
      {#if !customData.video}
        {#if appSettings.questions.interactiveInfo?.enabled && hasExtendedInfo(question)}
          ...
        {:else if info}
          <QuestionBasicInfo
            {info}
            onCollapse={() => track('questionInfo_collapse')}
            onExpand={() => track('questionInfo_expand')}
            data-testid="voter-questions-info-button" />
        {/if}
      {/if}
```
`info` comes from `{@const { info, text } = question}` at `:259`. `getCustomData` is already imported (`:24`). `hasExtendedInfo` (`lib/utils/questions/extendedInfo.ts:9-12`) shows the arguments check: `getCustomData(question).arguments?.length`. The contestant call site stays without `question`.

**Test analog** (`questions/QuestionArguments.svelte.test.ts:1-60`): the component-context mock with `t` and the `question(objectType, args)` fixture cast to the prop type:
```ts
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string, params?: { option?: string }) => (params?.option ? `${key}|${params.option}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    locale: 'en',
    locales: ['en'],
    darkMode: false
  })
}));
const QuestionArguments = (await import('./QuestionArguments.svelte')).default;
```
`Expander` content may be collapsed. Check `components/expander/Expander.svelte` for whether the body is in the DOM before expansion, and click the title in the test if it is not.

---

### 9. Voter-context additions (`nominationCounts`, `electionsWithNominations`, the derived `algorithm` getter)

**`#nominationsAvailable`, the shape to copy for `#nominationCounts`** (`voterContext.svelte.ts:201-209`):
```ts
  #nominationsAvailable = $derived.by(() => {
    const nq = this.#nominationsAndQuestions.value;
    return Object.fromEntries(
      Object.entries(nq).map(([id, contents]) => [
        id,
        Object.values(contents).some(({ nominations }) => nominations.length > 0)
      ])
    );
  });
```
`#nominationCounts` maps `contents` to `Object.fromEntries(Object.entries(contents).map(([type, { nominations }]) => [type, nominations.length]))`. `#electionsWithNominations = $derived(this.#selectedElections.filter((e) => this.#nominationsAvailable[e.id]))`.

**Getter block** (`:456-499`, alphabetical prototype getters):
```ts
  get nominationsAvailable() {
    return this.#nominationsAvailable;
  }
```
**Type** (`voterContext.type.ts:63-88`). Copy the reactive-accessor TSDoc from `resultsPreview` (`:67-72`):
```ts
  /**
   * The resolved `questions.resultsPreview` setting, ...
   *
   * A reactive accessor: read it as `ctx.resultsPreview` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  resultsPreview: ResolvedResultsPreview | undefined;
```
**`#currentResultsElection` rule 2** (`:175-180`): `if (this.#selectedElections.length === 1)` becomes `electionsWithNominations.length === 1`. Update the resolution comment at `:171-174`.

**Algorithm as a derived getter** (today `:73-81`, passed by value at `:122-130`):
```ts
  /**
   * The matching algorithm handed to `#matches`.
   */
  #algorithm = new MatchingAlgorithm({
    distanceMetric: DISTANCE_METRIC.Manhattan,
    missingValueOptions: {
      method: MISSING_VALUE_METHOD.RelativeMaximum
    }
  });
...
  #matches: MatchState = matchState({
    algorithm: this.#algorithm,
    answers: this.#answers,
    nominationsAndQuestions: () => this.#nominationsAndQuestions.value,
    minAnswers: () => this.#minAnswers,
    ...
```
The other deps are thunks (`() => this.#minAnswers`), which is the established form. Make `algorithm: () => this.#algorithm` and `#algorithm = $derived(new MatchingAlgorithm({ distanceMetric: toDistanceMetric(this.#appSettings.matching.distanceMetric), ... }))`. Then `#algorithm` reads `#appSettings`, which is declared later (`:89-91`). That is legal for a lazy `$derived`; the class header comment at `:40-44` and the projections comment at `:139` state the rule. Move the field below the app-context block anyway if the planner prefers declaration order.

**`matchState`** (`matchState.svelte.ts:31-39`, `:146`):
```ts
export type MatchStateDeps = {
  answers: AnswerState;
  nominationsAndQuestions: () => NominationAndQuestionTree;
  algorithm: MatchingAlgorithm;            // -> () => MatchingAlgorithm
  minAnswers: () => number;
  ...
};
...
    const matches = this.#deps.algorithm.match<...>({   // -> this.#deps.algorithm().match(...)
```
Update the `@param algorithm` line in the TSDoc above (`:20-29`). Test call sites: `matchState.testUtils.ts:231-236` (`fixtureAlgorithm()`), `matchState.svelte.test.ts:55` (`algorithm: { match } as unknown as MatchingAlgorithm` becomes `algorithm: () => ({ match }) as unknown as MatchingAlgorithm`), and the other call sites RESEARCH lists (`:162, :215, :266`).

**`toDistanceMetric` (NEW, `lib/utils/matching/`).** Small pure function plus test, exported from `lib/utils/matching/index.ts` (which lists `export * from './mode';` etc.). It maps `'euclidean'` to `DISTANCE_METRIC.Euclidean` and anything else to `DISTANCE_METRIC.Manhattan` (`packages/matching/src/distance/metric.ts:14-30`). Test style: `mode.test.ts` (`describe` + `test`).

**Fakes that must gain the new accessors.** `results/[[electionTab]]/layout.svelte.test.ts:31-60` fakes the voter context with getters (`get nominationsAvailable() { return { candidate: true }; }`, `get selectedElections() { return [ELECTION]; }`). Add `get electionsWithNominations()` (and `nominationCounts` where the entity-tab layout is mounted). `ResultsPreview.svelte.test.ts:76-100` fakes the context too; it needs no change unless it reads the new members.

**Skill doc:** add `nominationCounts` and `electionsWithNominations` to the accessor list in `.claude/skills/components/context-reactivity.md:45-56` (after `nominationsAvailable`).

---

### 10. Results layouts: elections with nominations

Same three fallbacks, same edit. Election-tab layout `+layout.svelte:58, 74-76` (and accordion `:170-173`); entity-tab layout `:41-55`; `[[id]]/+page.svelte:67-69`:
```ts
  // Local alias for template readability. `selectedElections` is value-replacing, so a $derived read alias is safe and correct.
  const elections = $derived(voterCtx.selectedElections);
...
  const activeElectionId = $derived<string | undefined>(
    _urlElectionTab ?? (elections.length === 1 ? elections[0].id : undefined)
  );
```
`electionsWithNominations` is value-replacing too (a filtered array), so a `$derived(voterCtx.electionsWithNominations)` alias is allowed. Only `dataRoot` is barred from aliasing. The accordion condition `voterCtx.dataRoot.elections.length > 1` (`:170`) reads `dataRoot` directly, which is correct; it becomes the with-nominations count.

---

### 11. Ranking components: `rangeLabels` prop and the `small-label` style

**The style** (`apps/frontend/src/app.css:383-385`):
```css
  .small-label {
    @apply text-secondary text-xs font-normal uppercase;
  }
```
**In-component use** (`RankingDisplay.svelte:46-52`; `RankingInput.svelte:346` pool label):
```svelte
  {#if unranked.length}
    <p class="small-label mt-md text-secondary wrap-anywhere" data-testid="ranking-display-unranked">
```
```svelte
        <p id="{baseId}-pool-label" class="small-label mb-sm text-secondary">{t('components.ranking.poolLabel')}</p>
```
**Ids into the group description** (`RankingInput.svelte:109-119`):
```ts
  const countId = $derived(`${baseId}-count`);
  const capId = $derived(`${baseId}-cap`);
  const poolDescription = $derived(joinIds(describedBy, countId));
  const groupDescription = $derived(
    joinIds(ariaDescribedBy ?? undefined, describedBy, !locked && countId, !locked && capReached && capId)
  );
```
Add `${baseId}-range-top`/`-range-bottom` only when the labels are given. The ranked `ol` is at `:263-330` (`{#if selection.selected.length}` … `{:else}` empty hint `:325`), and the labels go around that `data-testid="ranking-list"` div. The `locked` branch renders `RankingDisplay` (`:259-260`), so pass `rangeLabels` through there too.

**Prop typing** (`RankingDisplay.type.ts:3-12`), with TSDoc per member:
```ts
export type RankingDisplayProps = SvelteHTMLElements['div'] & {
  /**
   * The choices of the ranking question, ...
   */
  options: Array<AnyChoice>;
  ...
};
```
**`RankingCompare`:** `restProps` land on the `<table>` (`RankingCompare.svelte:87-89`), so the labels above and below need a wrapper element or a fragment around the table. Keep `class`/`data-testid` on the table so existing tests and callers (`OpinionQuestionInput.svelte:217-223`) are unchanged. The table already uses `headingClass = 'text-secondary text-xs font-normal uppercase ...'` (`:75`), the same tokens as `small-label`.

**Threading** (`OpinionQuestionInput.svelte:190-237`). Add `rangeLabels={getCustomData(question).rangeLabels}` to the three ranking components there, and to `InfoAnswer.svelte:117` (`<RankingDisplay options={question.choices} ranked={question.getChoices(ranking)} {...restProps} />`). Render with `{label}`, never `{@html}`.

**Test analog** (`RankingDisplay.svelte.test.ts:1-40`): the shared harness `./__tests__/rankingTestHarness.svelte` (`choices`, `msg`) and a `render(ids, props)` helper:
```ts
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: msg })
}));
const { default: RankingDisplay } = await import('./RankingDisplay.svelte');
const OPTIONS = choices(4);
...
function render(ids: Array<Id>, props: Partial<RankingDisplayProps> = {}): HTMLElement {
```
Each file adds a "no labels leaves no element" case and a "labels render above and below, in order" case, plus `expectNoAxeViolations`.

---

### 12. `localizeRangeLabels` next to `localizeCustomDataLists`

**Analog** (`api/adapters/supabase/utils/localizeCustomDataLists.ts:1-35`):
```ts
import { pickLocalized } from '@openvaa/core';
...
/**
 * Resolve the locale-keyed lists of a question's custom data to the list of one locale, with the same fallback as every other localized value: the requested locale, a matching one, the default locale, then the first locale stored.
 * ...
 * @param customData - The question's `custom_data`. It is not mutated.
 * @param locale - The requested locale.
 * @param defaultLocale - The fallback locale.
 * @returns ...
 */
export function localizeCustomDataLists(
  customData: Record<string, unknown>,
  locale: string,
  defaultLocale: string
): Record<string, unknown> {
  const result = { ...customData };
  ...
    const list =
      stored != null && typeof stored === 'object' && !Array.isArray(stored)
        ? pickLocalized(stored as Record<string, unknown>, { locale, defaultLocale })
        : undefined;
    if (Array.isArray(list)) result[key] = list;
    else delete result[key];
  ...
  return result;
}
```
Same signature, same no-mutation rule, same "a malformed value fails only itself" rule. Keep a plain string as it is, drop blank or non-string results, and drop `rangeLabels` when neither label survives.

**Call site** (`supabaseDataProvider.ts:833-843`). Chain it for `row.type === 'preferenceOrder'` only, like the bounds branch at `:846-853`:
```ts
        const customData: { allowOpen: boolean } & Record<string, unknown> = {
          allowOpen: (row.allow_open as boolean | null) ?? true,
          ...localizeCustomDataLists(
            (obj.customData as Record<string, unknown> | undefined) ?? {},
            locale,
            this.defaultLocale
          )
        };
```
Import beside `:21`: `import { localizeRangeLabels } from '../utils/localizeRangeLabels';`.

**Test analog** (`localizeCustomDataLists.test.ts:1-37`): fixture constants, then cases for resolve, fallback to the default and then the first locale, plain value kept, malformed value left out, and no mutation:
```ts
  it('falls back to the default locale, then to the first locale stored', () => {
    expect(localizeCustomDataLists({ arguments: { fi: FI, sv: SV } }, 'en', 'sv')).toEqual({ arguments: SV });
    ...
  it('does not mutate its input', () => {
```
**Type** (`packages/app-shared/src/data/customData.type.ts`, `Question` block ~:98-110). Copy the doc sentence form: "Stored for each locale as …; this is the … of the locale the data was read in."

---

### 13. i18n messages (7 catalogues) + regenerated `translationKey.ts`

**Namespace files**: `apps/frontend/messages/<locale>/elections.json`, `constituencies.json`, `results.json`. Each holds a namespace root object (`messages/en/elections.json`):
```json
{
  "elections": {
    "selectionRequired": "Select at least one election to continue.",
    "title": "Select an election"
  }
}
```
Keys are kept alphabetical inside a namespace (see `fi/constituencies.json`: `multipleGroupsInfo`, `noElectionHeld`, `selectionRequired`, `title`). Placeholder precedent with `{election}`/`{constituency}`: `messages/en/adminApp.contestants.json:185-188`, which also shows per-entity-type keys (`candidate`/`organization`) instead of an interpolated noun. The rules are in `messages/README.md`: every key in all of `en fi sv da et fr lb`, an identical placeholder set, and plural forms in the `declarations/selectors/match` format (`messages/en/results.json:3-15`).

**Regenerate**: `yarn workspace @openvaa/frontend generate:translation-key-type` (`apps/frontend/package.json:18`). That rewrites `src/lib/types/generated/translationKey.ts`, where entries look like `| 'elections.selectionRequired'` (:1321). The completeness gate is `src/lib/i18n/tests/translations.test.ts`.

---

### 14. Docs rows

**Developers' table** (`apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md:68-82`). Columns are key | default | values, padded, alphabetical within the root:
```md
| `matching.organizationMatching`                            | `'impute'`                                 | `none`, `answersOnly` or `impute`                                                      |
| `matching.questionWeights`                                 | `'none'`                                   | `none`, `half-normal-double`, `normal-double` or a list of `{ weight, label? }`        |
| `questions.resultsPreview.enabled`                         | `false`                                    | boolean                                                                                |
```
**Publishers' guide** (`publishers-guide/app-settings/+page.md`): § `matching` bullets `:124-133`, § `questions` bullets `:139-159` (the `resultsPreview` bullet with nested sub-bullets and a closing paragraph about invalid values is the model for `elections.fewNominationsWarning`), § `elections` `:186-192` (its lead sentence "These have no effect if there is just one election" needs amending). Run Prettier on the tables (`yarn format`) so the column padding holds. Feature pages and generated component docs: RESEARCH § Settings and docs.

---

### 15. Seed template example and the `perm-missing-nominations` rewrite

**Ranking custom data** (`packages/dev-seed/src/templates/defaults/questions-override.ts:68, :175-177`):
```ts
  { type: 'preferenceOrder', categoryType: 'opinion', ranking: { choiceCount: 5, customData: { maxSelections: 3 } } },
...
    } else if (plan.type === 'preferenceOrder') {
      row.choices = buildCategoricalChoices(faker, plan.ranking.choiceCount);
      if (plan.ranking.customData) row.custom_data = { ...plan.ranking.customData };
```
Widen `RankingPlan.customData` (`:37`, today `{ maxSelections: number }`) to carry `rangeLabels`, and write `{ en, fi, sv }` by hand. The locale fan-out does not touch `custom_data`.

**Perm template** (`packages/dev-seed/src/templates/e2e/perm/perm-missing-nominations.ts:22-34`):
```ts
export const permMissingNominationsTemplate: Template = buildMinimal({
  externalIdPrefix: P,
  elections: 2,
  candidates: 1,
  organizations: 1,
  opinionQuestions: 1,
  infoQuestions: 0,
  // INTENTIONAL: el-2 has zero nominations to trigger the missing-nominations modal 'some' variant.
  nominationsInElectionIndices: [0]
});
```
This becomes `elections: 3`, `nominationsInElectionIndices: [0, 2]`; rewrite the header block (`:1-19`) to the new topology. **Spec** (`tests/tests/specs/perm/perm-missing-nominations.spec.ts:1-40`): keep the header form (topology, "Rigidity contract: every assertion is HARD", navigation shape), the `../../fixtures/voter/views` `test` and `testIds` imports, and the `voterHomePage.goToPage('en')` start. Add any new test id to `tests/tests/utils/testIds.ts` (`testIds.voter.elections.*`).

---

### 16. Throwaway specs

**Analog:** `.planning/workstreams/voter-production/phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts`; procedure in `226-08-PLAN.md` Task 1 (`:64-97`).

**Header** (`:1-24`): `@file` line naming the dataset and that it is parked for Phase 229; the uncommitted `specMatch`/`testMatch` widening and `workers: 1`; how the settings row is restored; a numbered "What it proves" list; "Rigidity contract: every assertion is HARD."

**Imports** (`:26-33`):
```ts
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertAxeGates, assertDarkThemeApplied, awaitAnimationsSettled, WCAG_TAGS } from '../../utils/axeScan';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion } from '../../utils/voterNavigation';
```
**Serial + settings snapshot/restore** (`:167-189`), and each test's `try { … } finally { await restore(); }` (`:191-217`):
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

  test('2. a stored numResults of 0 leaves the preview off', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { resultsPreview: { enabled: true, numResults: 0 } } });
      ...
    } finally {
      await restore();
    }
  });
```
Row writes for question `custom_data` and nominations use `SupabaseAdminClient.findData(collection, filters)` (`tests/tests/utils/supabaseAdminClient.ts:526`) and `update(collection, id, data)` (`:600`). Restore them in `finally` as well.

**Project widening.** 226 widened a perm chain entry: `{ name: 'perm-org-matching', specMatch: /[\\/](perm-org-matching\.spec|226-live-top-results\.throwaway\.spec)\.ts$/, workers: 1 },` (226-08-PLAN `:54`). For the base-dataset throwaway, widen `voter-alliance` (`tests/playwright.config.ts:683-689`, `testMatch: /voter-alliance\.spec\.ts/`) to `/(voter-alliance|227-small-ports\.throwaway)\.spec\.ts/` and add `fullyParallel: false, workers: 1`. For the second one, widen the chain entry `{ name: 'perm-missing-nominations' }` (`:341`) with `specMatch` and `workers: 1`. Revert with `git checkout tests/playwright.config.ts`.

**Procedure** (226-08-PLAN `:88`): red first (an uncommitted product edit that disables the wiring, run under `tests/e2e-runs/227-throwaway-red`), then green under `227-throwaway`, `-2`, …, then move the file to `phases/227-small-ports-and-settings/throwaway/` and commit only the parked copy. The automated check at `:90` (latest non-red run `wrapper-exit` 0, no `VOID-host-suspend.txt`, red dir exists, `git status --short apps packages tests` empty, spec gone from `tests/`, parked file present) is the template for the plan's verify line.

---

## Shared Patterns

### Context Destructuring Rule
**Source:** `routes/(voters)/elections/+page.svelte:29-33`, `[[entityTab=etPl]]/+layout.svelte:36-42`
**Apply to:** every Svelte file that reads `nominationCounts`, `electionsWithNominations`, `appSettings`, `selectedElections`
```ts
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  // appSettings/dataRoot are reactive accessors — read via voterCtx.X, never destructure.
  const appSettings = $derived(voterCtx.appSettings);
```
Value-replacing accessors may be `$derived` aliases. `dataRoot` may not: read `voterCtx.dataRoot.<prop>` in place.

### Settings read in components
**Source:** `QuestionHeading.svelte:45-48` (app context) and `routes/(voters)/(located)/questions/+layout.svelte:287` (`appSettings.questions.interactiveInfo?.enabled`)
**Apply to:** `QuestionHeading`, the questions layout, the results entity-tab layout, the picker pages

### Fake contexts in component tests
**Source:** `ResultsPreview.svelte.test.ts:57-106` (getters over a `$state` box; `vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }))`), `EntityCard.svelte.test.ts:13-40` (`vi.hoisted` fake + app context with `appType`)
**Apply to:** `QuestionHeading.svelte.test.ts`, the results layout test, and any new layout test

### Accessibility gate in unit tests
**Source:** `import { expectNoAxeViolations } from '#lib/testing/axe.ts';` (`RankingDisplay.svelte.test.ts:7`)
**Apply to:** ElectionSelector (disabled + note), ranking label cases, QuestionBasicInfo with arguments

### Logging a degraded read
**Source:** `log` from `@openvaa/app-shared` (imported in `supabaseDataProvider.ts:9` and `voterContext.svelte.ts:4`)
**Apply to:** the picker loads' count-read failure (log once, continue with no counts)

### Comment hygiene
No phase, plan or `D-NN` references in code comments (CLAUDE.md § Comment Hygiene). Existing load headers (`elections/+page.ts:1-18`) describe behaviour as a table; update the table rather than appending narrative.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `lib/routes/<offeredElections>.ts` (exact logic) | utility | transform | `listedElections` gives the shape, but nothing filters elections by counts today; use RESEARCH § Code Examples "Offered elections" for the body |
| Constituency-picker few-candidates line | page fragment | reactive | No picker shows per-option warnings today. `Select` options cannot hold icons, so use a `Warning role="status"` below `ConstituencySelector` (shape from contestant details `+page.svelte:675`) |

## Metadata

**Analog search scope:** `packages/app-shared/src/{settings,data}`, `apps/frontend/src/lib/{api,components,dynamic-components,contexts/voter,routes,utils/matching}`, `apps/frontend/src/routes/(voters)/**`, `apps/frontend/messages/`, `apps/docs/src/routes/(content)/{developers-guide,publishers-guide}/**/app-settings`, `packages/dev-seed/src/templates/**`, `tests/{playwright.config.ts,tests/specs/perm,tests/utils}`, `.planning/workstreams/voter-production/phases/226-live-top-results/`
**Files scanned:** ~55
**Pattern extraction date:** 2026-12-21
