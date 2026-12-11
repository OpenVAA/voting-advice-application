# Phase 215: Ranking Questions in the Voter App - Research

**Researched:** 2026-12-11
**Domain:** Voter App entity details and results (SvelteKit 2 / Svelte 5 runes), base components, Paraglide messages, voter matching, Playwright E2E
**Confidence:** HIGH (every claim below was read or measured in the tree at `81cc8561f`, last code commit `5025cf974`)
**Mode:** autonomous (operator away). The orchestrating session had no subagent tool, so the research, planning and plan-check roles of `/gsd-plan-phase` were carried out in one session, in that order, each from the workflow's own prompt.

## User Constraints (from CONTEXT.md)

### Locked Decisions

All of `215-CONTEXT.md` D-01 … D-15 are locked (each is the ★ option of `v2.19-214-215-DISCUSSION-POINTS.md` §0, §B, §C). In short:

- **D-01** — factual baseline: the spike route is gone, the displays are copied from `.planning/spikes/044-preference-order-demo/source/`; base-9 (`test-e2e-base-qu-opin-base-9-ranking`, 4 choices, `min: 2, max: 3`) is in the base dataset and every candidate and the voter walk rank `['a','b']`; `EntityOpinions` draws only the voter's ranking today; a ranking info answer is a comma `<span>`; strings `components.ranking.notRanked`, `questions.answers.yourAnswer` exist.
- **D-02..D-05** — `RankingDisplay` and `RankingCompare` in `lib/components/ranking/`, base components (`options: Array<AnyChoice>`, answers `Array<Id>`, unknown ids skipped), docstring and `.type.ts`; the display is an `<ol>` with `RankNumber`s and a "Not ranked: …" line; the compare is spike 044's round-3 table (caption, hidden rank header, entity left / voter right, row-header ranks, a shared rank as one `colspan="2"` cell with `headers` and a hidden "You & {entity}" prefix, unranked row last); new `components.ranking.*` strings in seven locales.
- **D-06/D-07** — `EntityOpinions` ranking branch before `OpinionQuestionInput` (both answered → compare; one → display under the notice; Contestant App → display of the entity's own); `InfoAnswer` ranking branch (default → display, `tag` → ranked labels as tags via `formatAnswer` with `map`), `TODO[preferenceOrder]` removed; `EntityInfo` lays a ranking `InfoItem` out `vertical`.
- **D-08..D-10** — no production change for VOTER-01, `countAnswers` unchanged; a `voter-journey` assertion that removing every ranked row deletes the answer, red by negative control; VOTER-02 by a `matchState` unit test, red by negative control.
- **D-11/D-12** — one `voter-journey` check in the CA-AA-Special opinions step, red first; the preview by an `EntityDetails` component test; jsdom axe in the new components' tests; targeted runs of the projects that reach the new surfaces.
- **D-13** — two plans (215-01 components; 215-02 consumers, tests, journey, targeted runs, closing full run judged against Phase 214's).
- **D-14/D-15** — nothing removed from `routes/`; `testIds.ts` append-only under `shared.ranking`.

### Claude's Discretion

Whether `RankingCompare` composes `RankingDisplay`'s item card; key names under `components.ranking.*`; test file names; the `InfoItem` layout detail.

### Deferred Ideas (OUT OF SCOPE)

`countAnswers` validity for every type; score-moving E2E, info rankings in the base dataset and the preview's E2E (Phase 216); the "agree on X of Y" summary and a ranking filter (Future Requirements); the route-level axe of info rankings and the VoiceOver walk (Phase 216).

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VOTER-01 | answer, change, skip, clear in the flow; clearing deletes rather than storing `[]` | Works (fact 10, re-read below). Proof: Finding 4 — the UI alone cannot tell a stored `[]` from a deletion, so the assertion reads the persisted store. |
| VOTER-02 | rankings move results | Finding 5: `matchState` with real questions and the real algorithm; party imputation through `imputeParentAnswers`. |
| VOTER-03 | info ranking as an ordered list with the unranked choices | `RankingDisplay` (Finding 1) through `InfoAnswer` (Finding 3) on the entity page and the preview. |
| VOTER-04 | the captioned side-by-side table | `RankingCompare` (Finding 1) through `EntityOpinions` (Finding 2); journey check (Finding 6). |

## Summary

The phase is two read-only components, three small consumer branches and tests. Research confirmed every CONTEXT fact and found four things the plans must carry that CONTEXT does not spell out:

1. **No jsdom axe exists in the frontend** (Finding 7). D-12's "jsdom axe in the new components' tests" needs `axe-core` importable from `@openvaa/frontend`. It is already resolved in the lockfile at `4.13.0` (`"axe-core@npm:~4.13.0"`, the dependency of the root `@axe-core/playwright`), so declaring `"axe-core": "~4.13.0"` as a devDependency of the frontend reuses that entry and downloads nothing. Measured: axe-core 4.13.0 runs under the frontend's jsdom 30.1.1 and passes `td-headers-attr`, `th-has-data-cells`, `list`, `listitem` on the spike table markup; a broken `headers` id and an `<li>` outside a list each turn it red (the negative control works). `color-contrast` is incomplete in jsdom (no layout, no canvas) and must be disabled in the helper.
2. **D-09's "after a reload" cannot be proven through the UI and should not be a reload** (Finding 4).
3. **The targeted-run set of D-12 is incomplete** (Finding 6): seven more projects open an entity drawer or the preview; one `--project voter-prefs-tracking` run (848 tests) covers the perm chain's ones together with `voter-journey`, `contestant-journey` and `contestant-a11y-scan`.
4. **Base components read `t` from `getComponentContext()`**, not `#lib/i18n/wrapper.ts` as the spike source does (Finding 1); the component tests mock that context, as `RankingInput`'s do.

**Primary recommendation:** 215-01 builds the two components with their strings, a shared jsdom axe helper and component tests; 215-02 wires `EntityOpinions`, `InfoAnswer` and `EntityInfo`, adds the `EntityDetails`, `InfoAnswer` and `matchState` tests and the two `voter-journey` checks (each red by a recorded mutation, the 214-02 precedent), then makes the targeted runs and the phase's full run against `214-full`.

## Project Constraints (from CLAUDE.md)

- E2E hard rule and the 2026-11-09 targeted-runs ruling: per plan, one-project runs (each new or rewritten test red, then green) and one targeted green run per affected project after the plan's last code commit (the wrapper keeps only its last `--project`); the phase's final plan makes the full run, judged against the last full run with the summed deltas. Void = exit 8 with `VOID-host-suspend.txt` only.
- This host: `E2E_SLOW_HOST=1`, 3 workers; `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run; `214-full` took 56 min.
- Comment hygiene; the Context Destructuring Rule (`ctx.appSettings`, never destructured); WCAG 2.1 AA; seven locales with real translations; `@component` docstrings and `.type.ts` per component; `.agents/code-review-checklist.md` (no exact counts that grow with the codebase, no repeated code).

## Architectural Responsibility Map

| Concern | Owner | File |
|---------|-------|------|
| A ranking, read-only | base component (new) | `lib/components/ranking/RankingDisplay.svelte` + `.type.ts` |
| Entity vs voter ranking table | base component (new) | `lib/components/ranking/RankingCompare.svelte` + `.type.ts` |
| Rank number cell | base component (exists) | `lib/components/ranking/RankNumber.svelte` (`aria-hidden`, width of `max`) |
| Barrel | `lib/components/ranking/index.ts` | appends the two components and their types |
| Opinion answers on an entity page / preview | dynamic component | `lib/dynamic-components/entityDetails/EntityOpinions.svelte` |
| Info answers | base component | `lib/components/infoAnswer/InfoAnswer.svelte` (default and `tag`) |
| Info item layout | dynamic component | `lib/dynamic-components/entityDetails/EntityInfo.svelte` (`InfoItem vertical`) |
| Clearing in the flow | voter layout (unchanged) | `routes/(voters)/(located)/questions/+layout.svelte` `handleAnswer` |
| Matching | voter context (unchanged) | `lib/contexts/voter/matchState.svelte.ts`, `lib/utils/matching/imputeParentAnswers.ts`, `borda.ts` |
| Strings | messages | `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json` → `components.ranking.*` |

## Findings

### Finding 1 — the spike source needs four changes to become base components

`source/RankingCompare.svelte` and `source/RankingDisplay.svelte` (read in full):

- **`t`**: the compare imports `t` from `#lib/i18n/wrapper.ts`; every component under `lib/components/` reads `const { t } = getComponentContext()` (`RankingInput.svelte`, `InfoAnswer.svelte`). Use the context, so tests mock `#lib/contexts/component/index.ts` as `RankingInput.svelte.test.ts` and `InfoAnswer.svelte.test.ts` do.
- **Props**: the spike takes `items: Array<{ id, label }>`; D-02 asks for `options: Array<AnyChoice>` (as `RankingInputProps.options`) and answers as `Array<Id>`. `RankingCompare` additionally needs `entityLabel: string` (the left heading, the entity's short name) and `caption: string`; the voter heading is `t('questions.answers.yourAnswer')`. Ids not among `options` are skipped (filter by `options` lookup), and both components must not render a row for them.
- **Hard-coded English**: the compare's `Rank`, `Not ranked` and `Not ranked: …`; the display's `Not ranked: …`, `otherLabel = 'You'` and `'not ranked'` badge. D-03 drops the display's `otherAnswer`/`otherLabel`/`asTag` props; the strings become keys (Finding 8).
- **Numbering**: the spike display uses the `<ol>`'s own `list-decimal`; D-03 wants `RankNumber` with the list numbering suppressed. `RankNumber` is `aria-hidden`, so each row also carries a visually hidden number (the compare's rank `<th>` already does: `<span class="sr-only">{r + 1}</span><RankNumber …/>`). An `<ol>` styled `list-none` needs `role="list"` to keep its semantics in WebKit (the comment and pattern in `RankingInput.svelte`). The rank column width uses `RankNumber`'s `max` (the option count), which replaces the spike's `<col style:width>` computation: the column can be `w-0`/`max-content` with `RankNumber` setting the width, or the spike's `ch` width kept; either keeps every rank one width.

The compare's structure is otherwise final (operator's round-3 asks, `r3-desktop.png`/`r3-mobile.png`): `table-fixed`, `border-separate` with `border-spacing-y-8`, `<caption class="sr-only">`, `thead` with a hidden rank `<th>` and two `scope="col"` headings in the Likert display's label classes (`text-secondary text-xs font-normal uppercase`, the static part of `QuestionChoices.svelte` `displayLabelClass`), `<th scope="row" id=…>` ranks, the shared cell `colspan="2" headers="{rank} {entity} {voter}"` with `<span class="sr-only">{yourAnswer} & {entity}: </span>`, cards `rounded-md bg-base-200 px-sm py-xs break-words` top-aligned, and the unranked row last. Ids come from `$props.id()` (unique per instance; two tables on one page must not share ids). Whether the compare reuses the display's card is discretion; a shared `snippet` cannot cross files, so the simplest is the same class string in both (no repetition worth extracting).

### Finding 2 — `EntityOpinions`: one branch, before the generic input

`EntityOpinions.svelte` computes `answer = nakedEntity.getAnswer(question)` and `voterAnswer = answers?.answers?.[id]` per question, renders the notices by `appType.current` and both answers, then `OpinionQuestionInput mode="display" answer={voterAnswer} otherAnswer={answer}` and the open answer. The ranking branch replaces only the `OpinionQuestionInput` element for `isPreferenceOrderQuestion(question)`:

- Ensure both sides: `question.ensureValue(answer?.value)` and `question.ensureValue(voterAnswer?.value)` give an `Array<Id>` or `MISSING_VALUE` (ensure drops removed ids, rejects duplicates; 211 WR-02 is the reason to never pass raw values to `getChoices`). A side "answered" means an array.
- Contestant App (`appType.current === 'contestant'`): `RankingDisplay options={question.choices} answer={entityRanking}` when the entity's ranking is an array.
- Voter app, both arrays: `RankingCompare options={question.choices} entityAnswer={entityRanking} voterAnswer={voterRanking} entityLabel={shortName} caption={question.text}`.
- Voter app, one array: `RankingDisplay` of that array (the notice above it already names the missing side).
- The existing outer condition `voterAnswer != null || answer != null` and the open answer block stay. Edge: a stored value that ensures to missing on a side that is non-null renders no display; acceptable, and the notices are computed from `== null` as today (unchanged behaviour for every other type).

`EntityDetails` reads `answers` from the voter context only when `appType.current === 'voter'` (`EntityDetails.svelte`), so the preview passes `answers` undefined. The test file `EntityDetails.svelte.test.ts` hard-codes `appType: { current: 'contestant' }` and `getVoterContext: () => undefined`; a voter case needs both made switchable (a hoisted `fake.appType`, and a voter context returning `{ answers: { answers: fake.voterAnswers }, matches: undefined }`). Its data root holds no questions; the ranking cases add a question category of type `opinion` (and `info` for VOTER-03) and the questions through `dataRoot.provideQuestionData` (read `packages/data/src/root/dataRoot.ts` for the shape), and give the candidate `answers`. Without a nomination, `EntityDetails` takes `nakedEntity.answeredQuestions`, so the candidate must answer them.

### Finding 3 — `InfoAnswer` and `EntityInfo`

- `InfoAnswer.svelte`: the multiple-choice/text branch tests `question.type === 'multipleText' || 'multipleChoiceCategorical'`, so a ranking falls to the last `<span>` branch. Add `{:else if isPreferenceOrderQuestion(question)}` before it: ensure the value; default format → `RankingDisplay options={question.choices} answer={ranking} {...restProps}`; `tag` format → `<div {...restProps}>{@html sanitizeHtml(question.formatAnswer({ answer, separator: t('common.multipleAnswerSeparator'), map: formatTagItem }))}</div>`, which `DataRoot.formatAnswer`'s `isPreferenceOrderQuestion` branch already maps to labels in rank order (`packages/data/src/root/dataRoot.ts`, `question.getChoices(ranking).map((c) => c.label)` after `ensureValue`, missing → the missing-answer string). Remove the `TODO[preferenceOrder]` comment and update the `@component` docstring (the elements it renders now include the ranking list).
- `EntityInfo.svelte`: `<InfoItem label={question.text} vertical={longText}>` → `vertical={longText || isPreferenceOrderQuestion(question)}` (with `longText` possibly `undefined`, the expression must be boolean-typed for `InfoItemProps.vertical`).
- `EntityCard` renders `InfoAnswer format="tag"` for card contents (`entityCard/EntityCard.svelte`); no base dataset question is a ranking info question, so the tag path is proven by the `InfoAnswer` component test only (its E2E is Phase 216's).

### Finding 4 — VOTER-01's deletion is invisible in the UI; read the persisted store

`handleAnswer` in the voter questions layout deletes `[]` (first branch) and also deletes any stored answer when `!opinionInputValid` (second branch). With base-9 at `['a','b']`, removing B leaves `['a']`, below `min: 2`, so the **second** branch already deletes the stored answer; removing A then sends `[]` to the first. Consequences for D-09:

- Disabling only the `[]` branch (CONTEXT's negative control) is **not** red: the second branch still deletes. The mutation must skip both delete branches (store every array).
- Even with that mutation the UI shows the same thing: `QuestionActions` gets `answered={answers.answers[id]?.value != null && opinionInputValid}`, and `opinionInputValid` is false for `[]`, so Skip shows and delete is disabled whether `[]` is stored or not. Walking away and back re-seeds `currentRanking` from the stored `[]`, which also renders as empty.
- **A reload is the wrong tool**: the spec's own notes say a full reload of a voter questions route can drop the in-memory election scope and bounce to the election selector (`voter-journey.spec.ts`, `advanceToNumberSlider` and `goToLocatedQuestionsViaMenu` docstrings), which would derail the serial journey.
- What a reload would read is the persisted store: `localStorage['VoterContext-answerStore']`, written by `saveItemToStorage` as `{ version, data }` (`lib/contexts/utils/persistedState.svelte.ts`), `data` keyed by question id. The spec does not know the question's database id, so it compares the **number of stored answers** before and after: `n` with base-9 stored, `n - 1` after removing every ranked row, `n` again after re-ranking. Under the mutation `[]` stays stored and the count stays `n` — red. `page.evaluate` is already used in voter specs (`voter-prefs-tracking.spec.ts`, `analytics-gpc.spec.ts`), and `privacyAllowlists.ts` names the key.

Placement: the "answer survives a multi-step Q→Q run across a question-type boundary" step arrives on base-9 with `['a','b']` stored and asserts it. The check goes right there: count `n`; press Remove of "Rank option B" then "Rank option A" by keyboard (`RankingInput` names them `Remove {option} from the ranking, rank …`); no ranked row, Skip text, delete disabled, count `n - 1`; rank A then B from the pool; `['Rank option A','Rank option B']`, delete enabled, count `n`. The step then walks back as now, and every later step sees `['a','b']` stored (the matching-neutral value).

### Finding 5 — VOTER-02 by `matchState` with the real algorithm

`matchState.svelte.test.ts` today stubs the algorithm and uses a bare-object question. VOTER-02 needs the real chain: `matchState` → `countAnswers` → (`impute` → `imputeParentAnswers` → `borda.ts`) → `MatchingAlgorithm.match`. Shapes that suffice, read from `matchState.svelte.ts`, `imputeParentAnswers.test.ts` and `packages/matching/src/algorithms/matchingAlgorithm.ts`:

- Questions: a real `SingleChoiceOrdinalQuestion` (Likert, as `OpinionQuestionInput.svelte.test.ts` builds one) and a real `PreferenceOrderQuestion` (choices a–d, no bounds or `min: 2`), one `new DataRoot()` as root.
- The algorithm as `voterContext.svelte.ts` builds it: `new MatchingAlgorithm({ distanceMetric: DISTANCE_METRIC.Manhattan, missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum } })`.
- Candidate nominations as fakes with `id`, `answers` (the algorithm reads `target.answers[question.id]?.value`) and `entity.getAnswer(q)` (imputation reads children through it; return `q.ensureAnswer(stored)` as the Borda tests do).
- An organization nomination fake as `makeFakeOrgParent` in `imputeParentAnswers.test.ts` (`objectType: OBJECT_TYPE.OrganizationNomination`, `answers: {}`, `hasFactions: false`, `candidateNominations`, `entity.getAnswer`).
- The voter: `answers: { answers: { likert: { value: … }, ranking: { value: ['a','b','c','d'] } } }`.

Assertions: candidates X (ranking `['a','b','c','d']`) and Y (`['d','c','b','a']`), the same Likert answer as the voter: `X.score > Y.score`; and under `'impute'` the organization whose two candidates rank as the voter is matched on the imputed ranking: its score is higher than under `'answersOnly'` (where its ranking and Likert are missing), and equal to X's when its candidates also give the voter's Likert. `unwrapProxiedMatch` returns the nomination as the match target, with `.score`. Negative controls (recorded, reverted): drop the ranking question from the tree's `opinionQuestions` (X and Y tie → red); return the parent unchanged for preference-order questions in `imputeParentAnswers` (the party scores as under `answersOnly` → red).

### Finding 6 — the E2E budget and the targeted-run set

`--list` totals at `81cc8561f` (dependency chain included): `voter-journey` 4, `voter-journey-mobile` 3, `a11y-smoke` 22, `voter-results-redraw` 7, `cold-entry-dataroot` 5, `contestant-journey` 7, `contestant-a11y-scan` 51, `voter-alliance` 3, `perm-candidate-editing` 820, `voter-prefs-tracking` 848.

Projects whose specs open an entity drawer or the preview (`grep` of `entityDetails`, `voter-entity-detail`, `/preview`): `a11y-smoke`, `contestant-a11y-scan`, `contestant-journey`, `perm-disable-allow-open`, `perm-localisation-positive`, `perm-organization-editing`, `perm-show-feedback-survey`, `voter-alliance`, `voter-journey`, `voter-journey-mobile`, `voter-prefs-tracking`, `voter-results-redraw`, `cold-entry-dataroot` (direct-URL entry), and `analytics-consent-free` (env-gated, not in the default or full run). The project set of `voter-prefs-tracking`'s closure is a strict superset of `perm-candidate-editing`'s (measured with `comm`: only `voter-prefs-tracking` and its tracking setup/teardown are added) and holds `voter-journey`, `contestant-journey`, `contestant-a11y-scan` and the four perm projects above. So 215-02's targeted runs are **six**: `voter-prefs-tracking` (848), `a11y-smoke`, `voter-journey-mobile`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-alliance`.

215-01 changes no route: its source reaches the apps only through the ranking barrel (imported by `OpinionQuestionInput` and `Input`) and the message catalogue. Its targeted runs: `voter-journey` and `contestant-journey`, which drive `RankingInput` through that barrel in both apps.

The new checks sit inside the existing `full voter journey end-to-end` test, so every delta is **+0**; the closing full run expects 1018 (`214-full`) + 0 + 0, `skipped` 0. The journey test took 68 s in `214-full` against its 240 s ceiling; the two checks add a few presses and one drawer read.

`a11y-smoke`'s `voter-detail-drawer` scans the drawer on its default info tab and `contestant-a11y-scan`'s `cand-preview` the preview's default tab, so neither route-level scan reaches the opinions table; the table's axe proof is the jsdom one (D-12), and Phase 216 owns the route-level scans of ranking surfaces.

### Finding 7 — jsdom axe (see Summary item 1)

Probe (`node` with the frontend's `jsdom` and `axe-core/axe.min.js`, scratchpad): `runOnly` tags `wcag2a, wcag2aa, wcag21a, wcag21aa` on the spike table plus an `<ol>`: violations `[]`, passes include `td-headers-attr`, `th-has-data-cells`, `list`, `listitem`; with `headers="r0 e nope"` and an `<li>` replaced by a `<div>`: violations `list` and `td-headers-attr`. Recommended helper, used by the components' tests and the `EntityDetails` test: `apps/frontend/src/lib/testing/axe.ts` exporting `expectNoAxeViolations(element: Element)` that runs `axe.run(element, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] }, rules: { 'color-contrast': { enabled: false } } })` and expects `violations` to equal `[]` (map to `id` + node count for a readable failure). `lib/testing/` already holds the test mocks; no phase owns it.

### Finding 8 — strings

Existing, reused: `components.ranking.notRanked` (seven locales), `questions.answers.yourAnswer`, `common.multipleAnswerSeparator`. New, in all seven locales, following each locale's `rankPosition` wording:

| key | en | fi | sv | da | et | fr | lb |
|---|---|---|---|---|---|---|---|
| `components.ranking.rankHeader` | Rank | Sija | Plats | Plads | Koht | Position | Plaz |
| `components.ranking.notRankedList` | Not ranked: {options} | Ei järjestetty: {options} | Inte rangordnade: {options} | Ikke rangeret: {options} | Järjestamata: {options} | Non classées : {options} | Net klasséiert: {options} |

(`fr` uses the space before the colon as its other messages do.) `{options}` is the labels joined by `common.multipleAnswerSeparator`. Gates: the README's key-parity script, `src/lib/i18n/tests/translations.test.ts`, `paraglide:compile` + `compiledMessages.test.ts`, and `yarn build` (the key union).

### Finding 9 — docs

`generate:docs` writes a page per `@component` docstring: two new pages under `apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/` and changed pages for `InfoAnswer`, `EntityOpinions` and `EntityInfo` if their docstrings change. Each plan runs `yarn workspace @openvaa/docs generate:docs` and `validate:links` and commits what it writes.

## Standard Stack

No new package. One devDependency declaration: `"axe-core": "~4.13.0"` in `apps/frontend/package.json`, resolved to the existing lock entry `axe-core@npm:~4.13.0` → 4.13.0. vitest 5.1.1 + jsdom 30.1.1 component tests (`mount`/`flushSync`), `@openvaa/data` (`isPreferenceOrderQuestion`, `PreferenceOrderQuestion`, `ensureValue`, `formatAnswer`), `@openvaa/matching` (`MatchingAlgorithm`), Playwright via `tests/scripts/e2e-run.sh`.

## Common Pitfalls

1. **Raw values into `getChoices` or the displays** — ensure first (`ensureValue`), 211 WR-02.
2. **`t` from the i18n wrapper in a base component** — use `getComponentContext()`.
3. **Ids shared between two tables** — `$props.id()` per instance.
4. **The number read twice or never** — `RankNumber` is `aria-hidden`; one visually hidden number per row, list numbering off, `role="list"` on the `list-none` `<ol>`.
5. **A D-09 red that is not red** — mutate both delete branches; assert on the stored-answer count, not the UI alone.
6. **Destructuring a reactive accessor** in `EntityOpinions`/`EntityInfo` — keep `ctx.appSettings`; `appType` and `t` are stable.
7. **A hard-coded locale or English string** in the components or the spec's new code (`TEXT_RE` regexes already exist for seed labels).
8. **Comment hygiene** — the docstrings describe current behaviour; no "spike", "moved from", or plan ids in code comments.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest + jsdom (frontend), Playwright (E2E) |
| Config | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run | `cd apps/frontend && npx vitest run src/lib/components/ranking src/lib/components/infoAnswer src/lib/dynamic-components/entityDetails src/lib/contexts/voter src/lib/i18n` |
| Full suite | `yarn build && yarn test:unit && yarn lint:check && yarn format:check` |

### Phase Requirements → Test Map

| Req | Behaviour | Type | Command / file | Exists? |
|-----|-----------|------|----------------|---------|
| VOTER-03 | `RankingDisplay`: ranked labels in order with numbers, unknown ids skipped, "Not ranked" line only when some choice is unranked; axe clean | component | `lib/components/ranking/RankingDisplay.svelte.test.ts` | new |
| VOTER-04 | `RankingCompare`: caption, headings, row headers, shared `colspan` cell with `headers` and hidden prefix, differing ranks in two cells, unequal lengths, unranked row; axe clean, red under a broken `headers` | component | `lib/components/ranking/RankingCompare.svelte.test.ts` | new |
| VOTER-03 | `InfoAnswer` ranking: default → display; `tag` → ranked labels as tags; missing → missing string | component | `lib/components/infoAnswer/InfoAnswer.svelte.test.ts` | new cases |
| VOTER-03/04 | `EntityDetails`: preview (contestant) shows the entity's ranking; voter both → table, one → display under the notice; info ranking as a list in a vertical item | component | `lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts` | new cases |
| VOTER-02 | rankings move scores; party imputed under `impute` | unit | `lib/contexts/voter/matchState.svelte.test.ts` | new cases |
| VOTER-01 | removing every ranked row deletes the stored answer; re-ranking stores it | E2E | `voter-journey` Q→Q step | new assertions |
| VOTER-04 | CA-AA-Special's base-9 opinion is the captioned table with two shared rows | E2E | `voter-journey` CA-AA-Special opinions step | new assertions |
| all | strings in seven locales | unit | `src/lib/i18n/tests/translations.test.ts`, `compiledMessages.test.ts` | existing |

### Sampling Rate

- After every task commit: the quick run scoped to the touched directory.
- Per plan: frontend typecheck; 215-01 `voter-journey` and `contestant-journey` targeted runs; 215-02 the two journey checks red (each under its recorded mutation) then green on `voter-journey`, the six targeted runs, the full suite gates, then the full E2E run.
- Phase gate: full E2E total = 1018 (`214-full`) + 0.

### Wave 0 Gaps

The jsdom axe helper `apps/frontend/src/lib/testing/axe.ts` and the `axe-core` devDependency (215-01 Task 1). Every other test file named above exists or is created with its component.

## Assumptions Log

| # | Claim | Risk if wrong |
|---|-------|---------------|
| A1 | `yarn install` after declaring `axe-core: ~4.13.0` in the frontend reuses the lock entry and needs no new download | Low — the descriptor is identical to the one `@axe-core/playwright` already resolves; the executor checks `git diff yarn.lock` holds only the workspace's dependency line |
| A2 | `import axe from 'axe-core'` works in vitest's jsdom environment as `window.eval` did in the probe | Low — axe-core's UMD build attaches to the jsdom `window`; if the import shape differs, `import * as axe` or `axe.default` is used, recorded in the SUMMARY |
| A3 | The voter's persisted answers are keyed one per answered question, so the count drops by exactly one | Verified by reading `answerState.svelte.ts` (`setAnswer`/`deleteAnswer` over the `localStorageState` record) |
| A4 | CA-AA-Special's short name heads the left column; the spec asserts the right heading by "You" and the left by being non-empty, not by a hard-coded name | — |

## Sources

All primary, read in the tree: the files named in the responsibility map; `.planning/spikes/044-preference-order-demo/{README.md,source/*}`; `v2.19-214-215-DISCUSSION-POINTS.md`; `214-02-SUMMARY.md`, `214-REVIEW-FIX.md`; `tests/tests/specs/voter/voter-journey.spec.ts`, `tests/tests/utils/{ranking.ts,testIds.ts}`, `tests/playwright.config.ts`; `tests/e2e-runs/214-full/{summary.json,head,results.json}` (1018/1018 at `5025cf974`; voter journey 68 s); `npx playwright test --list` totals at HEAD; the scratchpad axe probe.

## Planning Record (autonomous run, 2026-12-11)

Choices `/gsd-plan-phase 215 --ws preference-order` would have asked for, each taken as the recommended or default option:

- **Research before planning:** "Research first (Recommended)".
- **UI design contract:** skipped (`--skip-ui` equivalent), as the operator instructed: spike 044's round-3 displays (`r3-desktop.png`, `r3-mobile.png`, the stashed source) stand in for the design.
- **AI-SPEC:** not applicable (no AI keywords in the phase goal).
- **Pattern mapper:** not run as a separate step; the analog files and anchors are in § Findings and in each plan's `<interfaces>`.
- **Existing plans:** none, so no replan menu.
- **Schema push gate:** no schema file in scope.
- **Interpretations of CONTEXT recorded here, not changes to it:**
  - D-09's "after a reload" is met by reading the persisted answer store, which is what a reload reads; a reload would bounce the serial journey to the election selector (Finding 4). Its negative control mutates both delete branches of `handleAnswer`, because the `[]` branch alone is not red.
  - D-11/D-09 red runs are made against recorded mutations, because each plan lands the behaviour before its E2E task (the 214-02 precedent the plan checker accepted).
  - D-12's targeted-run list is widened to every project that opens an entity drawer or the preview in the default run (Finding 6); `voter-prefs-tracking` stands for the perm chain's ones.
  - D-12's jsdom axe adds a test helper under `lib/testing/` and the `axe-core` devDependency declaration (Finding 7): outside CONTEXT's owned-file list, owned by no wave-C phase, and the only way to run axe in jsdom.
- **Plan check (self-run against the gsd-plan-checker dimensions; the Agent tool is unavailable):** iteration 1 found two issues, both fixed: 215-02 Task 2's `MatchingAlgorithm` grep pinned a HEAD count of 1 where the test file already holds 2 (now `new MatchingAlgorithm`, HEAD 0); 215-02 Task 1's behaviour did not name the XSS case its threat register promised (added). Iteration 2: VOTER-01..04 each covered (VOTER-03/04 in both plans, VOTER-01/02 in 215-02); `check.decision-coverage-plan` 15/15; every task has files, read_first, verify and acceptance criteria with HEAD pins; waves 1 → 2 with 215-02 depending on 215-01; no file outside CONTEXT's boundaries except the recorded axe helper and devDependency; targeted runs per plan and one closing full run judged against `214-full` + 0 + 0. Verdict: pass.
