# Phase 226: Live Top Results - Pattern Map

**Mapped:** 2026-12-20 (tree at 44ebb49f2)
**Files analyzed:** 27 new or changed
**Analogs found:** 26 / 27 (no in-tree `animate:flip` precedent)

Each new or changed file with its closest analog in the tree. Executors read the analog before writing. Line numbers are at 44ebb49f2.

## File Classification

| New / changed file | Role | Data flow | Analog (read first) | Match |
|--------------------|------|-----------|---------------------|-------|
| `packages/app-shared/src/settings/resultsPreview.ts` (new) | settings vocabulary + resolver | transform | `packages/app-shared/src/settings/questionWeights.ts` | exact |
| `packages/app-shared/src/settings/resultsPreview.test.ts` (new) | unit | transform | `packages/app-shared/src/settings/questionWeights.test.ts` | exact |
| `packages/app-shared/src/index.ts` (barrel line) | config | — | its own line 24 `export * from './settings/questionWeights';` | exact |
| `packages/app-shared/src/settings/dynamicSettings.type.ts` (extend `questions`) | type | — | its own `questions.autoAdvance` (218-225) and `matching.questionWeights` (169-172) | exact |
| `packages/app-shared/src/settings/dynamicSettings.ts` (extend `questions`) | config defaults | — | its own `matching`/`questions` blocks (50-68) | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (extend `questions`) | strict stored schema | validation | its own `matching.questionWeights` (155) and `contestantApp.questions` (206-209) | exact |
| `packages/app-shared/src/data/schemas/storedSettings.schema.test.ts` (extend) | rejection tests | validation | its own `describe('… matching.questionWeights and questions.autoAdvance')` (522-551) and header (1-5) | exact |
| `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` (restructure) | reactive state | event-driven (answers → matches) | itself (whole body, 41-150) + the class/arrow-field shape of `questionWeightState.svelte.ts` | exact (self) |
| `apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts` (extend) | unit: equality, spy, laziness | event-driven | its own `setup()` (31-50), `weightedState` (243-265), `$effect.root` recompute test (282-292) | exact |
| `apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts` (extend) | context provider | request-response | its own `#matches` producer (112-120), `#currentResultsEntityType` (212-232), arrow field `resetVoterData` (413-420), getters (431-490) | exact |
| `apps/frontend/src/lib/contexts/voter/voterContext.type.ts` (extend) | type docs | — | its own `questionWeights` / `autoAdvance` entries (15-27) | exact |
| `apps/frontend/src/lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts` (add `options?`) | hook | event-driven | itself (16-48) | exact (self) |
| `apps/frontend/src/lib/dynamic-components/entityDetails/openEntityDrawer.svelte.test.ts` (extend) | unit | — | itself (`setup()` 49-63, payload test 72-85) | exact |
| `apps/frontend/src/lib/components/expander/Expander.svelte` + `.type.ts` + test (optional `bind:expanded`) | component | event-driven | itself (55-86, 138-163) | exact (self) |
| `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/questions.json` (extend) | i18n catalogue | — | `questions.category.numQuestions` (en 18-28), `questions.weights` (en 88-93); commit cabd816c3 (225-06) | exact |
| `apps/frontend/src/lib/types/generated/translationKey.ts` (regenerated) | generated type | — | `questions.weights.*` lines 1423-1426 | exact |
| `apps/frontend/src/lib/i18n/tests/translations.test.ts` (allowlist only if needed) | unit | — | its same-as-base allowlist (154ff) | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte` (new) | dynamic component | reads context, renders | `dynamic-components/introSteps/IntroSteps.svelte` (shape), `components/expander/Expander.svelte` (disclosure ARIA), results `[[id]]/+page.svelte` (sort + drawer), `entityCard/EntityCard.svelte` (MatchScore use) | role-match |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.type.ts` + `index.ts` (new) | type + barrel | — | `dynamic-components/introSteps/IntroSteps.type.ts`, `introSteps/index.ts` | exact |
| `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte.test.ts` (new) | mount + axe | — | `dynamic-components/introSteps/IntroSteps.svelte.test.ts` | exact |
| `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` (change) | route layout | event-driven | itself (`MainContent` 236-321); `note` snippet in contestant `questions/[questionId]/+page.svelte:364-368`; `beforeNavigate` at the same file :60,135-137; `QuestionExtendedInfoButton.svelte:70-73` | exact |
| `apps/docs/.../publishers-guide/app-settings/+page.md` § `questions` | docs | — | 225's `matching.questionWeights` / `questions.autoAdvance` bullets (commit b2e8d4892; current lines 138-152) | exact |
| `apps/docs/.../developers-guide/configuration/app-settings/+page.md` (table rows) | docs | — | 225's two rows (commit b2e8d4892) | exact |
| `apps/docs/.../publishers-guide/preparing/the-voter-see-when-using/+page.md` (line 31, § at 143) | docs | — | 225's "optional (not yet available): set statement weight" → "optional: …" edit | exact |
| `apps/docs/.../about/features/+page.md` line 106 | docs | — | 225's line 107 edit | exact |
| `apps/docs/.../frontend/components/generated/dynamic-components/resultsPreview/ResultsPreview/+page.md` (generated) + generated index | generated docs | — | `generated/dynamic-components/introSteps/IntroSteps/+page.md`; commit c319b2974 | exact |
| `phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts` (parked; run from `tests/tests/specs/perm/`) | E2E throwaway | — | `phases/225-question-weights/throwaway/225-question-weights.throwaway.spec.ts`; `tests/tests/specs/perm/perm-org-matching.spec.ts`; `tests/tests/specs/voter/voter-results-redraw.spec.ts` + `fixtures/voter/viewTransitionLog.fixture.ts` | exact |
| `tests/playwright.config.ts` (UNCOMMITTED widening, reverted) | config | — | `PERM_CHAIN` entry `{ name: 'perm-org-matching' }` at line 367; the 225-10 widening of `perm-branding` | exact |
| keyed `{#each}` + `animate:flip` in `ResultsPreview` | motion | — | none: no `animate:` in `apps/frontend/src`. Nearest: `AccordionSelect.svelte:122-136` (`prefersReducedMotion() ? 0 : DELAY.sm`) | partial |

## Pattern Assignments

### `packages/app-shared/src/settings/resultsPreview.ts` (settings vocabulary + resolver)

**Analog:** `packages/app-shared/src/settings/questionWeights.ts`

Imports (1-4) — `z`, schema helpers, parity types:
```ts
import { z } from 'zod';
import type { Expect, MutuallyAssignable } from './schemaParity.type';
```
`as const` vocabulary with derived type and TSDoc on every export (37-46):
```ts
export const QUESTION_WEIGHT_PRESET_NAMES = ['half-normal-double', 'normal-double'] as const satisfies ReadonlyArray<…>;
export type QuestionWeightPresetName = (typeof QUESTION_WEIGHT_PRESET_NAMES)[number];
```
→ `RESULTS_PREVIEW_CONTENTS = ['score'] as const`, `type ResultsPreviewContent = (typeof RESULTS_PREVIEW_CONTENTS)[number]`, `RESULTS_PREVIEW_MAX = 10`. Entity-type tuple: mirror `ORGANIZATION_MATCHING_METHODS` (`dynamicSettings.type.ts:389-394`) — `['candidate','organization'] as const`.
Parity check (77-82) — optional, copy if the planner keeps a schema in this module:
```ts
export type QuestionWeightsSettingSchemaParity = Expect<
  MutuallyAssignable<z.infer<typeof QuestionWeightsSettingSchema>, QuestionWeightsSetting>
>;
```
(`DeepRequired` in `schemaParity.type.ts` compares optional keys too.)
Resolver with destructured object arg and documented default (96-112):
```ts
export function resolveAutoAdvance({
  autoAdvance,
  questionWeights
}: {
  autoAdvance?: boolean;
  questionWeights: QuestionWeightsSetting;
}): boolean {
  return autoAdvance ?? getQuestionWeightOptions(questionWeights).length === 0;
}
```
→ `resolveResultsPreview({ resultsPreview, minimumAnswers }): ResolvedResultsPreview | undefined` — `undefined` when `!enabled`; clamp `numResults` to `1..RESULTS_PREVIEW_MAX` (integer); `minAnswers = Math.max(resultsPreview.minAnswers ?? minimumAnswers, minimumAnswers)`; `contents` filtered to `RESULTS_PREVIEW_CONTENTS` (unknown dropped, `[]` kept).
Barrel: add `export * from './settings/resultsPreview';` beside `packages/app-shared/src/index.ts:24`.

### `packages/app-shared/src/settings/resultsPreview.test.ts`

**Analog:** `questionWeights.test.ts` (1-40): plain `describe/it/expect` from vitest, imports from `./resultsPreview`, one `describe` per export, short `it` titles stating the rule (`'returns an explicit value whatever the weights'`). Cases from RESEARCH § 3: clamp at 10, `numResults` 0/2.5 → clamped/int, `minAnswers` below `minimumAnswers` lifted, unknown part dropped, `contents: []` kept, disabled → `undefined`.

### `dynamicSettings.type.ts` / `dynamicSettings.ts`

**Analog (type):** `dynamicSettings.type.ts:218-225`:
```ts
    /**
     * Whether answering a single-choice or boolean question moves to the next question. When unset, it is on when `matching.questionWeights` offers no options and off when it does. Read it with `resolveAutoAdvance`.
     */
    autoAdvance?: boolean;
  };
```
→ add `resultsPreview: ResultsPreviewSettings;` (required; RESEARCH § 3 recommends required so `mergeAppSettings` supplies the shipped members to a stored partial) with a TSDoc naming `resolveResultsPreview` and the neutrality note in one sentence. Import the type at the top like line 7 `import type { QuestionWeightsSetting } from './questionWeights';`.

**Analog (defaults):** `dynamicSettings.ts:50-68` — add inside `questions` after `showResultsLink: true`:
```ts
    resultsPreview: { enabled: false, entityType: 'candidate', numResults: 3, contents: ['score'], initiallyOpen: true }
```
(`minAnswers` omitted = `matching.minimumAnswers`.) Note `questions` has a second occurrence at line 95 (`contestantApp.questions`) — not that one.

### `storedSettings.schema.ts` (extend `questions`)

**Analog:** same file, lines 151-169 and 204-210:
```ts
      questionWeights: QuestionWeightsSettingSchema.optional().catch(undefined)
…
  questions: z
    .strictObject({
      …
      showResultsLink: z.boolean().optional(),
      autoAdvance: z.boolean().optional()
    })
    .optional(),
…
      questions: z
        .strictObject({ hideVideo: z.boolean().optional(), hideHero: z.boolean().optional() })
        .optional()
        .catch(undefined),
```
→ `resultsPreview: z.strictObject({ enabled: z.boolean().optional(), entityType: z.enum(<tuple>).optional(), numResults: z.number().int().min(1).optional(), minAnswers: z.number().int().min(0).optional(), contents: z.array(z.string()).optional(), initiallyOpen: z.boolean().optional() }).optional().catch(undefined)`.
`contents` as open strings: the rule stated at line 32 (`cardContents` are plain strings so an older reader does not reject a newer part).
**Also update the doc block at line 71** ("`contestantApp.questions` and `matching.questionWeights` are the exceptions: an invalid one parses as absent …") to name `questions.resultsPreview` as a third exception.

### `storedSettings.schema.test.ts` (extend)

**Analog:** lines 522-551:
```ts
describe('StoredSettingsSchema — matching.questionWeights and questions.autoAdvance', () => {
  it('ships `matching.questionWeights` as `none`', () => {
    expect(dynamicSettings.matching.questionWeights).toBe('none');
  });

  it('parses a rejected `matching.questionWeights` as absent and keeps `minimumAnswers` beside it', () => {
    const result = StoredSettingsSchema.safeParse({
      matching: { minimumAnswers: 3, questionWeights: [{ weight: 2 }, { weight: 3 }] }
    });
    expect(result.success === false ? result.error.issues : result.data).toEqual({ matching: { minimumAnswers: 3 } });
  });

  it('accepts a preset name unchanged', () => {
    const value = { matching: { questionWeights: 'half-normal-double' } };
    const result = StoredSettingsSchema.safeParse(value);
    expect(result.success === false ? result.error.issues : result.data).toEqual(value);
  });
```
→ new `describe('StoredSettingsSchema — questions.resultsPreview')`: ships `enabled: false`; full value accepted unchanged; unknown member / `entityType: 'party'` / `numResults: 0` / `numResults: 2.5` each parse to `{ questions: { autoAdvance: false } }` (sibling survives). **Append `questions.resultsPreview (a rejected value parses as absent)` to the header enumeration at line 4.**

### `matchState.svelte.ts` (split into cells)

**Analog:** itself. Keep, verbatim per cell, these blocks (line refs current):
- deps type and thunk shape (31-39) — unchanged contract; `matchState(deps): { readonly value: MatchTree }` (152-154) widens to also expose `get(electionId, entityType)` and `entityTypes(electionId)`.
- per-type gates (60-83): `countAnswers` vs `minAns` → plain `nominations`; `'none'` for org/faction/alliance → plain `nominations`; empty → `[]`.
- `questionGroups` (86-88), weights spread (50-51, 131) — `Object.keys(weights).length ? { ...weights } : undefined` then `...(questionWeights ? { questionWeights } : {})`.
- imputation (90-125) — org branch caches `orgProxiesById` only for `ENTITY_TYPE.Organization`; alliance reads it as `childProxies`. **Org-first condition to preserve in the alliance cell:** the org cell's proxies are used only when `organization` precedes `alliance` in `Object.entries(electionContent)` order, has nominations, passes the count gate and the method is `'impute'`; otherwise pass an empty `Map` (RESEARCH § 2).
- unwrap (134-137): `proxies ? matches.map((m) => unwrapProxiedMatch(m as Match<MatchingProxy<…>>)) : matches`.
Class shape to copy for `MatchCell` / `ImputationCell`: `MatchStateImpl` itself (41-150): `#deps` private field, constructor assigns, `#value = $derived.by(...)`, `get value()`. Cells built inside `#cells = $derived.by(() => new Map(...))` keyed on `nominationsAndQuestions()` + `organizationMatchingMethod()` (RESEARCH Code Examples — never created on first read).
Comment hygiene: the existing comment at 113-114 ("A customer override that listed alliance first …") is present-tense and may move with the code; add nothing historical.

### `matchState.svelte.test.ts` (extend)

**Analog:** itself.
Spy harness (31-50):
```ts
  const match = vi.fn(({ targets }: { targets: Array<unknown> }) =>
    targets.map((target) => ({ target, score: 50, matched: true }))
  );
  const state = matchState({
    answers: { answers: { q1: { value: 1 } } } as unknown as AnswerState,
    nominationsAndQuestions: () => tree,
    algorithm: { match } as unknown as MatchingAlgorithm,
    minAnswers: () => 1,
    calcSubmatches: () => [],
    organizationMatchingMethod: () => method
  });
```
Reactive source via getter (247-252) and `$effect.root` recompute (282-292):
```ts
    const source = $state({ weights: {} as Record<Id, number>, answers: voterAnswers });
    let state!: ReturnType<typeof weightedState>;
    const cleanup = $effect.root(() => {
      state = weightedState(source);
    });
    const before = candidateMatch(state).distance;
    source.weights = { q2: 0.5 };
    expect(candidateMatch(state).distance).toBeLessThan(before);
    cleanup();
```
→ (a) equality: a `referenceMatchTree(deps)` function holding today's body copied from 47-148 inside the test file, compared `toEqual` over the RESEARCH § 2 matrix with a real `MatchingAlgorithm` (as 255-258) and the real `DataRoot` questions of 218-229; (b) single-cell read inside `$effect.root` (first read inside the effect, then answer change → re-read sees the new value; `match` called once per change); (c) `entityTypes()` → `match` 0 calls; (d) imputation once across answer changes (`vi.spyOn` on `#lib/utils/matching/index.ts` `imputeParentAnswers` via `vi.mock` partial, or count `getAnswer` calls on the fake nominations as in 117-126).
No `voterContext.svelte.test.ts` exists; the keys-only `currentResultsEntityType` is pinned via (c) here, plus `routes/(voters)/(located)/results/[[electionTab]]/layout.svelte.test.ts` (fake context getter at 52) stays green.

### `voterContext.svelte.ts` / `voterContext.type.ts`

**Analog:** itself.
Producer (112-120) unchanged in shape. Arrow field for the new method (413) — stable reference, destructurable like `getRoute`:
```ts
  resetVoterData = (): void => {
    this.#answers.reset();
    this.#questionWeights.reset();
    this.#firstQuestionId.set(null);
```
→ `getMatches = (electionId: Id, entityType: EntityType): Array<MaybeWrappedEntityVariant> | undefined => this.#matches.get(electionId, entityType);` (and, if the planner picks it, `getOpinionQuestions = (electionId, entityType) => this.#nominationsAndQuestions.value[electionId]?.[entityType]?.opinionQuestions ?? []`, the same set the cell's count gate uses).
Keys-only change in `#currentResultsEntityType` (212-217):
```ts
    const matchesForElection = this.#matches.value[this.#currentResultsElection.id];
    if (!matchesForElection) return undefined;
    const availableTypes = Object.keys(matchesForElection) as Array<EntityType>;
```
→ `const availableTypes = this.#matches.entityTypes(this.#currentResultsElection.id);` keeping the `undefined` when the election is absent from the tree.
If Open Question 1 is accepted (start over clears the preview choice): add the clear to `resetVoterData` (413-420); the choice handle then lives in the context like `#firstQuestionId = sessionStorageState('voterContext-firstQuestionId', null as Id | null)` (58).
Type doc analog (`voterContext.type.ts:15-27`):
```ts
  /**
   * … 
   * A reactive accessor: read it as `ctx.autoAdvance` and never destructure it from the context (CLAUDE.md Context Destructuring Rule).
   */
  autoAdvance: boolean;
```
→ for `getMatches` say the opposite: a stable function that may be destructured, but must be **called** inside a tracking scope (`$derived.by`), never its result captured at init.

### `openEntityDrawer.svelte.ts` (+ test)

**Analog:** itself (16-48). The hard-coded payload to make optional:
```ts
        props: () => ({ entity: shownEntity(), class: 'min-h-full' }),
        onDismiss: onClose,
        // The results specs locate the drawer by this id.
        testId: 'voter-results-drawer'
```
→ `export function openEntityDrawer(getEntity, onClose, options: { testId?: string; excludeTabs?: EntityDetailsProps['excludeTabs'] } = {})`; `props: () => ({ entity: shownEntity(), class: 'min-h-full', ...(options.excludeTabs ? { excludeTabs: options.excludeTabs } : {}) })`; `testId: options.testId ?? 'voter-results-drawer'`. `excludeTabs` already exists on `EntityDetails` (`EntityDetails.type.ts:12`, used at `EntityDetails.svelte:49,85-86`; consumer precedent `contestant/.../preview/+page.svelte:121`). Update the TSDoc `@param` list.
The one existing caller (`results/.../[[id]]/+page.svelte:120`) stays two-arg; its existing test asserts `payload.props()).toEqual({ entity: A, class: 'min-h-full' })` (line 81) — keep that exact for the no-options case.
Test: add `setup(options?)` passing through `openEntityDrawer(() => current, onClose, options)` (52-54) and assert `payload.testId` / `payload.props().excludeTabs`.

### `Expander` optional `bind:expanded` (if chosen over an in-component disclosure)

**Analog:** itself:
```ts
  // svelte-warning: accepted — `defaultExpanded` only seeds the state at mount; the expander owns its state from then on.
  // svelte-ignore state_referenced_locally
  let expanded = $state(defaultExpanded);
…
  <button
    type="button"
    aria-expanded={expanded}
    aria-controls={expanded ? contentId : undefined}
    onclick={toggleExpanded}
```
(75-77, 139-144, 159-163). A bindable would be `expanded = $bindable(defaultExpanded)` in the `$props()` destructure (55-67), dropping the accepted-warning line. Note the ResultsPreview open state is a **derived** (`choice.current ?? auto`), which cannot be bound; RESEARCH's "write the disclosure in the component with the same ARIA" is the simpler path — copy 139-163 into `ResultsPreview` with `aria-expanded={open}`, `aria-controls={open ? regionId : undefined}`, `$props.id()` for ids, `onclick={() => choice.set(!open)}`, and `{#if open}` around the region.

### `apps/frontend/messages/*/questions.json` + key type

**Analog:** `messages/en/questions.json:17-28` (exact `=1` then `*` last; README rule 6, `messages/README.md:45-51`):
```json
      "numQuestions": [
        {
          "declarations": ["input numQuestions"],
          "selectors": ["numQuestions"],
          "match": {
            "numQuestions=-1": "",
            "numQuestions=1": "1 question",
            "numQuestions=*": "{numQuestions} questions"
          }
        }
      ],
```
→ `questions.resultsPreview.answerMore` with `numQuestions=1` / `numQuestions=*` (no `=-1`), plus `questions.resultsPreview.title` ("Your top matches so far") and, if used, a rank pattern (e.g. `rank: "{rank}."`). Nest under `questions` beside `weights` (en 88-93). All seven catalogues in one commit as cabd816c3 did; then `yarn workspace @openvaa/frontend paraglide:compile` and `generate:translation-key-type` (package.json:15,18) so `translationKey.ts` gains the keys next to 1423-1426. Any string equal to `en` in another locale must be added to the allowlist at `translations.test.ts:154ff` (225's fr "Importance" precedent) or translated.

### `ResultsPreview.svelte` / `.type.ts` / `index.ts` (new dynamic component)

**Analog for shape:** `dynamic-components/introSteps/IntroSteps.svelte`.
Doc block with Properties / Settings / Usage (1-24) — list `questions.resultsPreview` and `matching.minimumAnswers` under `### Settings`, and add `### Accessibility` (as `Expander.svelte:30-34`).
Context read with no destructuring of reactive accessors (26-45):
```svelte
<script lang="ts">
  import { getQuestionWeightOptions } from '@openvaa/app-shared';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { IntroStepsProps } from './IntroSteps.type';

  let { ...restProps }: IntroStepsProps = $props();

  // `t` is a stable reference; `appSettings`, `dataRoot`, … are reactive accessors and are read as `voterCtx.X`.
  const voterCtx = getVoterContext();
  const { t } = voterCtx;
```
`.type.ts` (`IntroSteps.type.ts`): `export type ResultsPreviewProps = HTMLAttributes<HTMLElement> & { … }` with TSDoc. `index.ts`: `export { default as ResultsPreview } from './ResultsPreview.svelte'; export * from './ResultsPreview.type';`.

**Analog for sort + top-N:** results `[[id]]/+page.svelte:85-89`:
```ts
  // `toSorted`, NOT `sort`: `voterCtx.matches[...]` is reactive context state and must not be mutated in place.
  const activeMatches = $derived<Array<MaybeWrappedEntityVariant> | undefined>(
    activeElectionId && activeEntityType
      ? voterCtx.matches[activeElectionId]?.[activeEntityType]?.toSorted(compareMaybeWrappedEntities(voterCtx.locale))
      : undefined
  );
```
→ `$derived.by(() => voterCtx.getMatches(e.id, s.entityType))`, `filter(isMatch)` (`isMatch` from `@openvaa/matching`, as `lib/utils/entities.ts:2`), cut at the N-th distance plus ties, then `toSorted(compareMaybeWrappedEntities(voterCtx.locale))` (`lib/utils/sorting.ts:73`) and `slice(0, N)`. Read the cell only under `{#if open}` so a closed strip computes nothing.

**Analog for drawer state:** same file :120 and `openEntityDrawer` doc:
```ts
  openEntityDrawer(() => (drawerVisible ? drawerEntity : undefined), handleDrawerClose);
```
→ `let previewEntity = $state.raw<MaybeWrappedEntityVariant>(); openEntityDrawer(() => previewEntity, () => (previewEntity = undefined), { excludeTabs: ['children'] });` (if the drawer state lives in the layout instead, the component takes an `onOpen(entity)` callback prop — planner's call; RESEARCH § 4 places it on the layout).

**Analog for score:** `EntityCard.svelte:336-340`:
```svelte
          <MatchScore
            id="{baseId}_callout"
            score={parsed.match.score}
            showLabel={variant !== 'subcard'}
```
`MatchScore` (`components/matchScore/MatchScore.svelte:30-34`) renders `t('components.matchScore.score', { score })` with `data-testid="match-score"`. Avatar: `<Avatar entity={…} size="sm" />` (`components/avatar/Avatar.type.ts:11`, `size?: 'sm' | 'md'`).

**Analog for session choice:** `components/video/component-stores.svelte.ts:40-43` (a component-level session preference):
```ts
/**
 * Whether the voter paused the waiting loop. The choice lasts for the tab's session, in `sessionStorage`, …
 */
export const loopPausedPreference = sessionStorageState('video-loopPaused', false);
```
and `voterContext.svelte.ts:58` `sessionStorageState('voterContext-firstQuestionId', null as Id | null)`. API: `lib/contexts/utils/persistedState.svelte.ts:17-24,53-55` (`current`, `set`, `update`; raw JSON, browser-gated). **Key casing:** session keys in the tree are `voterContext-…`/`video-…`; RESEARCH's `'VoterContext-resultsPreviewOpen'` copies the localStorage casing (`VoterContext-questionWeights`, `VoterContext-answerStore`) — pick one deliberately; `voterContext-resultsPreviewOpen` matches the sessionStorage sibling.

**Analog for reduced motion:** `components/accordionSelect/AccordionSelect.svelte:27,122`:
```svelte
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
…
        transition:slide={{ duration: prefersReducedMotion() || correcting ? 0 : DELAY.sm }}
```
→ `animate:flip={{ duration: prefersReducedMotion() ? 0 : DELAY.sm }}` on the direct child of `{#each top as m (key)}`; `import { flip } from 'svelte/animate'`; `DELAY` from `#lib/utils/timing.ts`. No in-tree `animate:` precedent exists.

### `ResultsPreview.svelte.test.ts` (mount + axe)

**Analog:** `introSteps/IntroSteps.svelte.test.ts`.
Header docblock (1-5); imports (7-11):
```ts
import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
```
Fake context of getters over a `$state` box, mocked before the dynamic import (38-73):
```ts
let version = $state(0);
const box = { dataRoot: new DataRoot(), appSettings: settingsWith() };
function settingsWith(elections: Partial<AppSettings['elections']> = {}): AppSettings {
  return { ...staticSettings, ...dynamicSettings, elections: { ...dynamicSettings.elections, ...elections } };
}
const context = {
  t: (key: string) => key,
  get appSettings() {
    return box.appSettings;
  },
  …
};
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
const { IntroSteps } = await import('./index');
```
Mount/unmount (75-91) with `mount(Component, { target, props }); flushSync();` and `await expectNoAxeViolations(target)` (test at ~line 109). The fake context needs `getMatches`, `currentResultsElection`, `selectedElections`, `answers.answers`, `locale`, and `appSettings.questions.resultsPreview`; also mock `#lib/contexts/component/index.ts` for `MatchScore`/`Avatar` (`getComponentContext`) as `results/[[electionTab]]/layout.svelte.test.ts:65-67` does, and `openEntityDrawer` (`vi.mock('#lib/dynamic-components/entityDetails/index.ts', …)` or the drawerHost mock of `openEntityDrawer.svelte.test.ts:24-26`). Clear `sessionStorage` in `afterEach`.

### `questions/+layout.svelte` (placement, drawer close, auto-open latch)

**Analog:** itself + contestant question page.
`MainContent` currently opens with `hero` (236-243):
```svelte
    <MainContent title={text}>
      {#snippet hero()}
        <figure role="presentation" data-testid="voter-questions-hero" style="view-transition-name: question-hero">
```
Add a `note` snippet before it, as in `contestant/.../questions/[questionId]/+page.svelte:363-368`:
```svelte
    <MainContent title={text}>
      {#snippet note()}
        {#if answersLocked}
          <NotEditableNote reason="answersLocked" data-testid="contestant-answers-locked-warning" />
        {/if}
      {/snippet}
```
with `noteRole="none"` and an overriding `noteClass` (`MainContent.svelte:37-38,69-71`: default `'text-secondary text-center max-w-xl'`, `role={noteRole}`); not in `hero`, which is skipped on video (`MainContent.svelte:77-79`). One inline `style="view-transition-name: results-preview"` on the strip wrapper, like line 238/251.
Drawer close before navigation: `beforeNavigate` import and use as at contestant page :60 and :135-137:
```ts
  import { beforeNavigate, goto } from '$app/navigation';
…
  beforeNavigate(() => {
    if (refreshing) navigatedWhileRefreshing = true;
  });
```
→ `beforeNavigate(() => (previewEntity = undefined));`. Alternative/extra guard: `QuestionExtendedInfoButton.svelte:70-73`:
```ts
  $effect(() => {
    void question?.id;
    return () => drawerHost.close(key);
  });
```
Auto-open latch on question change: copy the layout's own question-id-keyed reset (146-150):
```ts
  let opinionInputValid = $state(true);
  $effect(() => {
    void question?.id;
    opinionInputValid = true;
  });
```
→ `reachedAtQuestionStart` set from the answer count when `question?.id` changes (read the count in `untrack`). Update the layout's `## Settings` doc block (15-19) with `questions.resultsPreview`. Do not touch `(located)/+layout.ts`.

### Docs

- Publishers' settings (`publishers-guide/app-settings/+page.md` § `questions`, lines 138-152): bullet in 225's style (b2e8d4892) — one-sentence what it does, then sub-bullets for each member with `Default:`; then the neutrality paragraph (anchoring after few answers, steering; off by default; `contents: []` hides percentages; higher `minAnswers` reduces early noise); end with "There is no Admin App control for this setting yet." (225's wording). Bullets in this section are alphabetical-ish with `autoAdvance` first; place `resultsPreview` after `questionsIntro` (149-150) and before `showCategoryTags`.
- Developers' table (`developers-guide/configuration/app-settings/+page.md`): rows in 225's column format, e.g. `| \`questions.resultsPreview.enabled\` | \`false\` | boolean |`, one per member, sorted among the `questions.*` rows.
- `publishers-guide/preparing/the-voter-see-when-using/+page.md:31`: "optional (not yet available): see real-time results …" → "optional: …"; add a sentence under § at line 143 pointing to `questions.resultsPreview` (225 pattern: "Weights are switched on with … see [Application settings](/publishers-guide/app-settings#matching)").
- `about/features/+page.md:106`: drop "(not yet available in the application)", as 225 rewrote 107.
- Generated component page: `yarn workspace @openvaa/docs generate:component-docs` (`apps/docs/package.json:20`); commit the generated `dynamic-components/resultsPreview/ResultsPreview/+page.md`, the generated index and any page whose doc block changed (`Expander`, `openEntityDrawer` has none) — the 225-09 commit c319b2974 shape.

### Throwaway E2E (`226-live-top-results.throwaway.spec.ts`)

**Analog:** `phases/225-question-weights/throwaway/225-question-weights.throwaway.spec.ts`.
Header (1-18): purpose, which project and the uncommitted widening, dataset arithmetic, numbered "What it proves", "Rigidity contract: every assertion is HARD."
Settings write/restore (131-153 + every test's `try/finally`):
```ts
test.describe.configure({ mode: 'serial' });

test.describe('225 throwaway: question weights', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('225 throwaway: the project has no settings row');
    seededSettings = settings;
  });
…
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seededSettings);
  }
…
      await client.updateAppSettings(WEIGHTS_ON);
      …
    } finally {
      await restore();
    }
```
Imports (20-28): `@playwright/test`, `fixtures/voter/*`, `utils/buildRoute`, `utils/supabaseAdminClient`, `utils/testIds`, `utils/voterNavigation` (`navigateToFirstQuestion`). Pitfall from 225-10: the first question URL carries the `__first__` placeholder — read ids from storage, not the URL.
Dataset: `packages/dev-seed/src/templates/e2e/perm/perm-org-matching.ts:40-54` — `ca-1-1a` 5,1,5,5; `ca-2-1a` 3,3,3,3; `MINIMAL_BASE_APP_SETTINGS` (`perm/shared.ts:43-72`, `minimumAnswers: 1`, `organizationMatching: 'impute'`). The existing spec `perm-org-matching.spec.ts` restores only `{ matching: { organizationMatching: 'impute' } }` in `afterAll` (47-50); the throwaway must restore the whole row (225 pattern) so `perm-org-matching.spec.ts` and later perm links see the seed.
VT + node identity: `voter-results-redraw.spec.ts` (`skipUnlessTransitionsAreObservable` at 82, positive control then absence at 198-250) with `createViewTransitionLog` (`fixtures/voter/viewTransitionLog.fixture.ts:36-44,73-96`; `ViewTransitionCall.dialogOpen`, `.names`).
Config widening (UNCOMMITTED, reverted with `git checkout tests/playwright.config.ts`): change `tests/playwright.config.ts:367` from `{ name: 'perm-org-matching' },` to
```ts
  { name: 'perm-org-matching', specMatch: /[\\/](perm-org-matching\.spec|226-live-top-results\.throwaway\.spec)\.ts$/, workers: 1 },
```
(the 225-10 form, `225-10-SUMMARY.md:83`; `specMatch`/`workers` options at `playwright.config.ts:188-190,204-229`). Run with `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/226-throwaway --no-db-reset --no-watch --project perm-org-matching`, then move the file from `tests/tests/specs/perm/` to `phases/226-live-top-results/throwaway/` and commit only the parked copy; `tests/` must equal HEAD.

## Shared Patterns

### Context reads (A5, CLAUDE.md Context Destructuring Rule)
**Source:** `IntroSteps.svelte:35-37`, `questions/+layout.svelte:54-59`
**Apply to:** `ResultsPreview.svelte`, `questions/+layout.svelte`
Destructure only stable refs (`t`, `getRoute`, `track`, `answers`, new `getMatches`); read `voterCtx.appSettings`, `voterCtx.currentResultsElection`, `voterCtx.selectedElections`, `voterCtx.locale` at use sites; never alias `dataRoot`.

### Strict stored setting that degrades to absent
**Source:** `storedSettings.schema.ts:155,206-209` + doc at 71; test pattern 527-532
**Apply to:** `questions.resultsPreview`

### Settings resolver in app-shared, read through the context
**Source:** `questionWeights.ts:96-112` (`resolveAutoAdvance`) and its consumer `voterContext` `#autoAdvance`
**Apply to:** `resolveResultsPreview` in `ResultsPreview` (or a `voterCtx.resultsPreview` derived if the planner prefers the `autoAdvance` route)

### Drawer through the host, latched payload
**Source:** `openEntityDrawer.svelte.ts:16-48`, `QuestionExtendedInfoButton.svelte:40-73`
**Apply to:** preview chip drawer, layout close-on-navigate

### Mount + axe test with a fake context
**Source:** `IntroSteps.svelte.test.ts:38-91`
**Apply to:** `ResultsPreview.svelte.test.ts`, any `Expander` change

### Comment hygiene
At most `see phase 226`; no `.planning` paths, no D-ids, no "previously". The existing `matchState` comments that move into cells must be re-read for that.

## No Analog Found

| File / feature | Role | Reason |
|----------------|------|--------|
| `animate:flip` on the keyed chip list | motion | No `animate:` directive anywhere in `apps/frontend/src`; use Svelte's `svelte/animate` `flip` directly with the `AccordionSelect` reduced-motion gate. `animate:` must sit on the direct child of the keyed `{#each}` |
| Lazy per-cell `$derived` built inside a tree-keyed `$derived` | reactive state | New pattern in this tree; verified only in RESEARCH § 2's scratch harness. The laziness test in `matchState.svelte.test.ts` is its guard |

## Metadata

**Analog search scope:** `packages/app-shared/src/{settings,data/schemas}`, `apps/frontend/src/lib/{contexts,components,dynamic-components,utils}`, `apps/frontend/src/routes/(voters)`, contestant question route, `apps/frontend/messages`, `apps/docs/src/routes/(content)`, `tests/{playwright.config.ts,tests/specs,tests/fixtures}`, `packages/dev-seed/src/templates/e2e/perm`, phase 225 throwaway and commits cabd816c3, b2e8d4892, c319b2974
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-20
