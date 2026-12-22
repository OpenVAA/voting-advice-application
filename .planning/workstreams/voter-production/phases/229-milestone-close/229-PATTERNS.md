# Phase 229: Milestone Close - Pattern Map

**Mapped:** 2026-12-22
**Files analyzed:** 38 table rows, some covering a group of files
**Analogs found:** 37 / 38. The one row without a code analog holds documents: Kalle's walk checklist and the evidence branch commit.
**Tree read at:** 2b58b5a82 (`docs(229): research phase domain`)

All line numbers are at that commit. "Copy" means take the shape and conventions, not the literal names. No test, build, server or database command was run for this map.

Five findings correct or narrow the inputs. Plan from these:

1. **D-11's `servedEntityTypes` note would be wrong as decided.** CONTEXT D-11, RESEARCH D-11 and 228-VERIFICATION say a test condition's `contestantApp.servedEntityTypes` is added to the stored map. It is not: the variant's map **replaces** the stored one.
   - `packages/app-shared/src/utils/mergeSettings.ts:13` lists the path in `SETTINGS_REPLACED_WHOLE`, and `apps/frontend/src/lib/utils/settings.ts:63` merges the variant from the root, so the path matches.
   - `mergeSettings` run in Node on the source, stored `{candidate, organization}` and variant `{organization}`, gave `{organization}` only.
   - So the note must say: the map is replaced whole, and a type the variant leaves out is not served. See § 13.
2. **A translation-sheet exporter already exists**, in `apps/frontend/scripts/translation-review/`. RESEARCH does not mention it. It serves `fi` and `sv` only, so D-10 reuses its helpers rather than its command. See § 12.
3. **`buildMinimal` cannot express the `perm-small-ports` dataset.** It makes Likert-5 opinion questions, text info questions and one constituency only. Spread its result and replace collections. See § 5.
4. **`buildMinimal` elections carry no `info`** (`packages/dev-seed/src/templates/_helpers/buildMinimal.ts:215-229`), which D-06's browser assertion needs.
5. **The `share` event must also stay out of the share sheet's `try`**, not only the copy's. An exception from `track` there falls through to the clipboard and copies the link after a completed share. See § 2.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte` | layout | reactive derive | itself: picker and info text (:171-188) | exact |
| `.../results/[[electionTab]]/layout.svelte.test.ts` | test | reactive derive | itself: § `the election picker` (:207-261) | exact |
| `apps/frontend/src/lib/analytics/events.schema.ts` | schema (zod) | validation | same file: `resultsPreview_open` (:271-276) | exact |
| `apps/frontend/src/lib/analytics/events.fixtures.ts` | test fixture | n/a | same file: `results_ranked_entity` (:177-182) | exact |
| `apps/frontend/src/lib/analytics/events.schema.test.ts` | test | validation | same file: twins (:408-420), positives (:748-767), not sensitive (:826-845) | exact |
| `apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte` | component | event-driven | `ResultsPreview.svelte` (tracking and its docblock section) | role-match |
| `.../topBarActions/ShareAction.svelte.test.ts` | test | event-driven | itself: hoisted `tracking` (:11-20), `expectNoTracking` (:98-100) | exact |
| `apps/docs/.../developers-guide/configuration/analytics/+page.md` | docs | n/a | rows :87-88 | exact |
| `apps/docs/.../generated/dynamic-components/topBarActions/ShareAction/+page.md` | generated docs | n/a | generated, never edited by hand | exact |
| `228-PRIVACY-REVIEW.md` (addendum) | planning doc | n/a | its own event table and lens criteria | exact |
| `packages/dev-seed/src/templates/e2e/perm/perm-content-pages.ts` (NEW) | dataset | batch | `perm-front-page.ts` (whole, 102 lines) | exact |
| `.../perm/perm-question-weights.ts` (NEW) | dataset | batch | `perm-missing-nominations.ts` | exact |
| `.../perm/perm-small-ports.ts` (NEW) | dataset | batch | `perm-localisation-positive.ts` (:41-50); ranking from `e2e/base.ts` (:107-112, :861-869) | role-match |
| `.../perm/perm-missing-nominations.ts` (election info) | dataset | batch | same spread form as above | exact |
| `packages/dev-seed/src/templates/index.ts`, `src/index.ts` | barrel, registry | n/a | import :14-49, entry :126-136, re-export :160-218 | exact |
| `packages/dev-seed/tests/templates/perm-*.test.ts` (3 NEW) | test | validation | `perm-front-page.test.ts` (:47-96) | exact |
| `tests/tests/setup/perm/perm-content-pages.{setup,teardown}.ts` (NEW) | test setup | batch | `perm-front-page.{setup,teardown}.ts` | exact |
| `tests/tests/setup/perm/perm-question-weights.*`, `perm-small-ports.*` (NEW) | test setup | batch | `perm-org-matching.{setup,teardown}.ts` | exact |
| `tests/tests/specs/perm/perm-content-pages.spec.ts` (NEW) | test (E2E) | request-response | `perm-front-page.spec.ts` (whole) | exact |
| `tests/tests/specs/perm/perm-question-weights.spec.ts` (NEW) | test (E2E) | request-response | parked 225 and `perm-front-page.spec.ts` | exact |
| `tests/tests/specs/perm/perm-results-preview.spec.ts` (NEW) | test (E2E) | request-response | parked 226 and `perm-front-page.spec.ts` | exact |
| `tests/tests/specs/perm/perm-small-ports.spec.ts` (NEW) | test (E2E) | request-response | parked 227-small-ports and `perm-front-page.spec.ts` | exact |
| `tests/tests/specs/perm/perm-missing-nominations.spec.ts` | test (E2E) | request-response | itself: test 2 (:86-116), `ELECTIONS_SCAN` (:24-29) | exact |
| `tests/tests/specs/voter/voter-research-hooks.spec.ts` (NEW) | test (E2E) | event-driven | `voter-prefs-tracking.spec.ts` | exact |
| `tests/tests/specs/voter/voter-research-hooks-free.spec.ts` (NEW) | test (E2E, opt-in) | event-driven | `voter-tracking-consent-free.spec.ts` | exact |
| `tests/tests/specs/perm/perm-front-page.spec.ts` (320 px, key press) | test (E2E) | request-response | itself (:245-273) | exact |
| `tests/tests/specs/perm/perm-question-video.spec.ts` (dark, captions) | test (E2E) | request-response | itself (:1249-1290, :1380-1404) | exact |
| `tests/tests/specs/perm/perm-branding-editor.spec.ts` (large upload) | test (E2E) | file-I/O | itself (:361-383, :845-846) | exact |
| `tests/tests/utils/testIds.ts` | test registry | n/a | voter groups (:491-653), `shared.ranking` (:732-754) | exact |
| `tests/playwright.config.ts` | config | n/a | `PERM_CHAIN` (:325-383), `voter-prefs-tracking` (:1021-1029) | exact |
| `tests/README.md` | docs | n/a | diagrams :450-461 and :592-601, tables :479+ and :607+ | exact |
| `.github/workflows/main.yaml` | CI config | n/a | itself :560-563 | exact |
| `229-milestone-close/scripts/` sheet script (NEW) | one-off script | file-I/O, transform | `translation-review/exportReviewSheets.ts` (:312-343), `csv.ts`, `cli.ts` | role-match |
| `apps/docs/.../developers-guide/configuration/app-settings/+page.md` | docs | n/a | table rows :61-62 | exact |
| `apps/docs/.../publishers-guide/app-settings/+page.md` | docs | n/a | itself :297 | exact |
| `apps/frontend/src/lib/utils/settings.test.ts` (variant map) | test | transform | itself :137-141 | exact |
| `.claude/skills/components/SKILL.md` | skill | n/a | § `Shared components` (:212-260) | exact |
| Walk checklist, evidence commit | document, git operation | n/a | none in code | none |

## Pattern Assignments

### 1. Results layout: one election to show (D-06)

**File:** `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte`

`activeElection` is derived at :76-82, the ingress is at :154-169, and the picker is at :171-188:

```svelte
{#if voterCtx.dataRoot.elections.length > 1 && electionsWithNominations.length > 1}
  {@const activeIndex = ...}
  <AccordionSelect ... class="-mt-md mb-lg" style="view-transition-name: results-election-select" data-testid="voter-results-election-select" />
  {#if activeElection?.info}
    <p transition:slide={{ duration: DELAY.sm }} class="text-secondary text-center text-sm">{activeElection.info}</p>
```

Add the exclusive branch of RESEARCH § Code Examples beside it. Rules a copy could miss:
- Read `voterCtx.dataRoot.elections` directly, never through an alias of `dataRoot` (comments :48-59).
- Use `activeElection`, not `electionsWithNominations[0]`.
- No `view-transition-name`, no `slide`, no `{@html}`, no live region, no `+layout.ts` change.
- Update the `@component` docblock (:5, "election picker") and the comment at :171.

**Unit test:** `layout.svelte.test.ts`. The fake context is a box (:20-33) read through getters (:37-78). `afterEach` (:126-137) resets the box, so **any new box member must be reset there**. The tests at :215 and :246 gain the name assertion. The file docblock (:4) lists what the file holds; extend it.

**Browser test:** `perm-missing-nominations.spec.ts` test 2 (:86-116) already opens el-1 with el-2 and asserts no `electionAccordion` at :113. Add the name there and extend the docblock's "What it proves" (:4-8). Changing an existing title needs a title pin; adding assertions does not.

### 2. Share event (D-07)

**Schema**, `events.schema.ts:271-276`, the shape to copy:

```typescript
/** The voter opened the results preview on the question pages, by hand or by itself once enough questions were answered. */
z.strictObject({
  name: z.literal('resultsPreview_open'),
  ...COMMON,
  attributes: z.strictObject({ trigger: z.enum(['voter', 'auto']) })
}),
```

- Members are alphabetical: `share` goes after `results_ranked_entity` (:328-336) and before `survey_opened` (:337).
- The method and outcome pairs are a `discriminatedUnion` **inside** `attributes` (RESEARCH § Code Examples). Two members named `share` throw at load.
- Both branches are `strictObject`, so the docblock's "strict at every level" (:6) stays true.
- `SENSITIVE_EVENTS` does not change; its docblock (:358-373) gains a sentence saying why `share` is not in it.

**Fixture**, `events.fixtures.ts:177-182`, inserted before `survey_opened` (:183):

```typescript
results_ranked_entity: {
  name: 'results_ranked_entity',
  ago: 800,
  visitId: SAMPLE_VISIT_ID,
  attributes: { entityType: 'candidate', score: 73 }
},
```

`satisfies Record<EventName, WireEvent>` (:204) makes a missing sample a compile error.

**Schema tests**, `events.schema.test.ts`:
- `REJECTED_TWINS: Record<EventName, ...>` (:71) needs a `share` entry or the file does not compile. Copy :408-420.
- A twin is a patch over the sample. If the sample is a `sheet` share, the `clipboard` with `cancelled` twin must patch **both** members.
- Expected paths: `attributes.outcome` for that pair, `attributes.method` for an unknown method, `attributes.url` for an extra key.
- Accepted pairs follow the `it.each` at :748-767; add `share` to the not-sensitive `it.each` (:826-845). The exact set test (:810-824) is unchanged.

**Component**, `ShareAction.svelte:43-59`. `track` joins `getRoute, t` in the destructure at :29; it is a stable function. Today's flow:

```typescript
if (typeof navigator.share === 'function') {
  try {
    await navigator.share({ title: t('dynamic.share.title'), text: t('dynamic.share.description'), url });
    return;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
}
try {
  await navigator.clipboard.writeText(url);
  announce(t('components.share.linkCopied'));
} catch {
  announce(t('components.share.copyFailed'));
}
```

- Decide the result inside each `try`; call `track` outside both. Inside the first `try`, an exception from `track` would reach the clipboard path; inside the second it would announce a failed copy.
- The docblock (:7-10) says no analytics event is sent. Replace that and add the `### Tracking events` section `ResultsPreview.svelte` has. The generated page comes from this docblock.

**Component test**, `ShareAction.svelte.test.ts`: `expectNoTracking()` is called at :128, :138, :148, :166 and :175. Keep it only for a failed copy. The others assert `track` once with exact arguments and that the other tracking functions were not called. The file docblock (:2) states the old rule.

**Docs row**, `developers-guide/configuration/analytics/+page.md`, between :87 and :88. Columns: name, when, attributes, consent. The consent cell is `No`, without `; sensitive`. `eventCatalogue.test.ts` compares the exact set of names, so it is red until the row exists.

**Covered without edits:** `toLogRecord.test.ts:74` and `providers/index.test.ts:106` iterate `EVENT_NAMES`; `infra/scripts/posthog-read.sh:84` follows `SENSITIVE_EVENTS`.

### 3. Adopting a parked spec (D-02): the house shape

**Analog:** `tests/tests/specs/perm/perm-front-page.spec.ts`

- `@file` docblock (:1-22): runs on, what it pins, how expected values are derived, the restore layers, the rigidity contract, the one test type the file uses.
- Scan routes as `RawAxeRoute` constants (:79-84).
- Settings are captured once (:142-149):

```typescript
test.beforeAll(async () => {
  client = new SupabaseAdminClient();
  stored = await client.getAppCustomization();
  const settings = await client.getAppSettings();
  if (!settings) throw new Error('perm-front-page: the project has no settings row');
  seededSettings = settings;
```

- Restored in the writing test's `finally` (:301-307) and again in the last describe's `afterAll` (:345-351), which also empties the customization.

**What to change in every parked file** (under `.planning/workstreams/voter-production/phases/<phase>/throwaway/`):

| Found in the parked files | Becomes |
|---|---|
| "throwaway", "Phase 229", "uncommitted widening" in headers, errors and literals | gone; describe the spec as it is |
| Titles numbered "1. ..." or prefixed "225 throwaway:" | plain behaviour titles |
| `getByTestId('literal')` | `testIds` constants (§ 8) |
| `new AxeBuilder` with `assertAxeGates` (226 :158, 227-elections :107) | `assertAxeScan` with a `RawAxeRoute` |
| `console.log` of scores or timings (226, 227-small-ports :242, :261) | gone; an attachment only where it is evidence |
| `waitForTimeout` with an ESLint disable (225 :87-91) | keep only for "does not advance", with a reason after the disable |
| Relative imports into `apps/frontend` | recount the depth from `specs/perm/` or `specs/voter/` |

**Per spec:**
- **224 content pages** (6 tests): needs a hero customization, hence its own triad.
- **225 weights** (7): 75, 67 and 83 % hold for two candidates answering 3 on two Likert-5 questions in one category. `buildMinimal`'s default answers give that. The arrow-key step runs with weights off; 225-VERIFICATION suggests a weights-on step on adoption.
- **226 live results** (11): the 50 % scores come from `perm-org-matching`'s four questions. Test 10 opens its own context. Test 11 scans both schemes in one test; two themed tests (§ 9) change the count.
- **227 elections** (2): goes into `perm-missing-nominations.spec.ts`. Remove its duplicate `idOf`. Test 1 unconfirms el-3's nominations and restores them in `finally`; keep that. Keep both picker scans, since their states differ.
- **227 small ports** (8): `P = 'test-e2e-base-'`, `REGIONAL`, `INFO_QUESTION`, `RANKING_QUESTION` and `INTERMEDIATE` name `e2e/base` rows. Rework them, and derive the Euclidean and Manhattan scores from the new dataset before writing them. `gotoCandidates` works round a landing election chosen by UUID order; one election makes it unnecessary.
- **228 research hooks** (8) and **consent-free** (4): § 7.

**Shared settings row:** two files in one project need `workers: 1`. `perm-org-matching.spec.ts:40-43` restores only `organizationMatching`, so the preview spec must restore everything it writes.

**Red first:** each adopted behaviour is seen failing once, by breaking its product line or inverting its expected value.

### 4. Simple dataset triads: `perm-content-pages`, `perm-question-weights`

**Template analog:** `packages/dev-seed/src/templates/e2e/perm/perm-front-page.ts:91-100`:

```typescript
buildMinimal({
  externalIdPrefix, // the constant at :22
  candidates: 2,
  opinionQuestions: 2,
  settingsOverlay,
  customization
})
```

- Inputs a spec compares against are exported constants (:27-89). They then also need `packages/dev-seed/src/index.ts` (docblock :31-33 and exports), and dev-seed must be built before the spec sees them.
- The overlay is merged over `MINIMAL_BASE_APP_SETTINGS` (`perm/shared.ts:45-118`): intros and notifications off, `showCategoryTags: false`, `trackEvents: false`, minimum answers 1. The Intro page scan needs its intro turned on.

**Registration**, `templates/index.ts`, three places: import (:14-49), an entry in `BUILT_IN_TEMPLATES` with a comment naming the prefix (:126-136), re-export (:160-218).

**Prefix guard:** `tests/playwright.config.ts:113-182` parses `const PREFIX = '...'` from each teardown. It must be a top-level literal, unique, and no string prefix of another. Use `e2e-perm-content-`, `e2e-perm-weights-` and `e2e-perm-small-ports-`, after checking them against the existing list.

**Setup:** `perm-front-page.setup.ts:13-19` (`setTimeout(TIMEOUTS.testMax)`, `extraTeardownPrefix: ['test-', 'e2e-perm-']`).

**Teardown:** content pages writes a customization and files, so it needs the three-step `runEveryStep` form of `perm-front-page.teardown.ts:14-23`. Weights and small ports use the plain `runTeardownAsserted(PREFIX, client)`.

**Contract test:** `packages/dev-seed/tests/templates/perm-front-page.test.ts:47-96` (prefix, schema parse, customization, registration).

These suites sweep every built-in template and can fail on a new one: `nominationShapeCensus.builtins`, `assertKnownRowProps.builtins`, `built-in-templates-contestant-app`, `writerVideo` (a video needs captions, or `noSpeech` with a description), `writerSettingsValidation`, `fixedIdNamespace` (no `con_NN` constituency ids), `cli/resolve-template`.

### 5. `perm-small-ports` dataset

**Analog:** `perm-localisation-positive.ts:41-50`: build the topology, then replace what the helper cannot express.

```typescript
const base = buildMinimal({
  externalIdPrefix: P,
  candidates: 0,
  opinionQuestions: 0,
  infoQuestions: 0,
  organizations: 1
});

export const permLocalizationPositiveTemplate: Template = {
  ...base,
  question_categories: { count: 0, fixed: [ /* ... */ ] },
  questions: { count: 0, fixed: [ /* ... */ ] },
```

- **Ranking question:** `e2e/base.ts:107-112` (choices) and :861-869 (`type: 'preferenceOrder'`, `custom_data: { minSelections: 2, maxSelections: 3 }`).
- **Range labels:** `custom_data.rangeLabels: { top: { en }, bottom: { en } }`, as parked test 8 writes them. Leave them unset in the seed, because parked test 1 asserts that nothing shows by default.
- **Second constituency:** `perm-startfromcg.ts` and `perm-not-located-2e2cg.ts` author two in one group. The picker needs two.
- **Hand-authored nominations** must follow the shape `buildSingleOrgNoms` emits; `nominationShapeCensus` checks it.
- **Ids:** references carry the full prefix (`` `${P}qc-opin` ``), a row's own `external_id` is bare.
- **Settings:** turn `showCategoryTags` on. The default candidate answer is the neutral `'3'`; the metric tests need intermediate answers such as 2 and 4.

For `perm-missing-nominations`, spread the helper's output in the same way and add `info` to el-1. An option on the helper would also need a case in `buildMinimal.test.ts`.

### 6. Playwright project entries

**File:** `tests/playwright.config.ts`

- A triad is one `PERM_CHAIN` entry (:325-383), `{ name: 'x' }` with a one-line comment; setup, spec and teardown are derived (:385-387). Do not append it last: `PERM_CHAIN_TAIL` (:390) is what the analytics setup waits for.
- Two files on one dataset use the form at :380:

```typescript
{ name: 'perm-org-matching', specMatch: /[\\/](perm-org-matching|perm-results-preview)\.spec\.ts$/, workers: 1 }
```

- Load-time guards that can stop the config: orphan probes (:31-53), soft-assertion budget (:55-111), prefixes (:113-182), stand-alone projects (:1168-1185). A spec no project matches is an orphan, so commit the spec and its entry together.

### 7. `voter-research-hooks` and the consent-free spec

**Analog project:** `voter-prefs-tracking` (:1021-1029).

- The new project has `dependencies: ['voter-prefs-tracking']`, its own `testMatch` and `workers: 1`.
- Move the dependency of `data-setup-identity-provider` (:549) and `data-setup-admin-auth` (:1042) to `voter-research-hooks`. Both replace the settings row this spec writes.
- Prose calling `voter-prefs-tracking` the chain's last project must follow: :323, :535, :1034 and `tests/IDURA-TEST-RUNBOOK.md:454`. `tests/README.md:747` states the dependency too.
- Stand-alone projects: add the default-mode file to `analytics-default-standalone` (:1206-1213) and the free file to `analytics-consent-free` (:1215-1222). Neither has `workers` today; both need `workers: 1`. The prose at :1189 counts "four spec files".
- CI already runs `analytics-consent-free` (`.github/workflows/main.yaml:637`), so the four free tests join that job, not the full run.

**Spec analog:** `voter-prefs-tracking.spec.ts` with `createRelayCapture`, `flushTrackingBuffer` and `flushUntil` from `fixtures/shared/relayCapture.fixture.ts`. Capture starts before the first navigation, and a batch is waited for with `flushUntil`, never with a timer. The dataset has one question, so the preview's automatic opening needs a reload.

### 8. Test ids

**File:** `tests/tests/utils/testIds.ts`. Structure `testIds.<app>.<page>.<element>`, kebab-case values, a comment above each id whose place is not obvious. Every id must exist in the product.

| Ids (RESEARCH § D-02 lists all) | Group |
|---|---|
| `voter-intro-hero`, `voter-info-hero`, `voter-about-hero`, `voter-about-source-link` | `voter.intro` :521, `voter.info` :643, `voter.about` :636 |
| `voter-results-hero`, `voter-results-few-nominations-warning`, `voter-results-election-name`, `voter-results-election-info` | `voter.results` :578 |
| `voter-questions-weight`, `voter-questions-preview` and its six suffixes, `question-heading-number`, `question-basic-info-arguments` | `voter.questions` :528 |
| `entity-opinion-weight` | `voter.entityDetail` :619 |
| `election-selector-option-row`, `election-selector-option-few-warning` | `voter.elections` :504 |
| `voter-constituencies-few-nominations` and `-warning` | `voter.constituencies` :514 |
| `voter-privacy-test-condition`, `voter-privacy-tracking-id` | `voter.privacy` :650 |
| the four `ranking-*range-*` ids | `shared.ranking` :732 |
| `survey-button` | a shared entry |

Already registered: ingress, match score, home steps, question heading, `header-share`, `header-share-status`, `question-delete`, `category-tag`.

### 9. Accessibility tests (D-04)

**Both schemes.** Either the inline pair of `perm-front-page.spec.ts:340-358`:

```typescript
test('axe accessibility scan — front page, light', async ({ page }, testInfo) => {
  await page.goto(HOME_ROUTE);
  await assertAxeScan(page, FRONT_PAGE_SCAN, testInfo, FRONT_PAGE_SCAN.name);
});

test.describe('the front page in a born-dark context', () => {
  test.use({ colorScheme: 'dark' });
  // ...
    await assertDarkThemeApplied(page);
    await assertAxeScan(page, FRONT_PAGE_SCAN, testInfo, `${FRONT_PAGE_SCAN.name}-dark`);
```

or `declareLightAndDarkScans(entry, on)` (`utils/themedAxeScans.ts:49`), better when one spec has several pages. Rules:
- Pass the spec's **own extended `test`** as `on`. Without it the tests split into separate workers and the hooks run twice.
- Dark is a context created dark, never an `emulateMedia` flip.
- `contentTestId` names an element that exists only when the data arrived, not a heading.
- Only `utils/axeScan.ts` may import the axe package (`scripts/assert-a11y-scan-wiring.mjs`, Check 4a).
- Each entry counts as two tests.

**320 px.** Set the size with `test.use(phoneUse(NARROW_PHONE))` in a describe (`utils/phoneViewports.ts`). For the assertion prefer `createPageGeometry(page)` (`fixtures/shared/pageGeometry.fixture.ts:45`): `expectNoHorizontalOverflow()` names the elements that overflow, and `expectNothingClipped()` finds text an `overflow-hidden` frame cuts, which the width check cannot see. The bare `scrollWidth <= 320` is at `perm-question-video.spec.ts:1651-1667`.

**Keyboard.**
- Share: extend `perm-front-page.spec.ts:260-273` (clipboard permissions, `removeNativeShare`). Focus `testIds.shared.header.share`, press Enter, read `shareStatus`.
- A Tab walk: `perm-question-video.spec.ts:1629-1649`.

**Video.** The scans at `perm-question-video.spec.ts:1380-1404` are light only. Captions at 200 % start from :1249-1290. That spec also runs in `perm-question-video-webkit` (`playwright.config.ts:457-469`), so each added test runs in the CI WebKit job as well.

**Screenshots:** `testInfo.attach(...)` as in `perm-question-video.spec.ts:324`.

### 10. Branding upload over 512 KB

**File:** `tests/tests/specs/perm/perm-branding-editor.spec.ts`. Use `uploadImage(page, slot, { light }, alt)` (:361-383), which waits for the saved notice, and the generated-file form at :845-846:

```typescript
const webp = testInfo.outputPath('preview.webp');
writeFileSync(webp, WEBP_BYTES);
```

- All committed assets are under 87 KB, so generate the file. The server recognises a PNG by its first eight bytes (`apps/frontend/src/lib/server/branding/brandingUpload.ts:113`); a real PNG with padding after its end should pass. Not run: confirm in the first targeted run.
- Use the poster slot (5 MB). Partner logos are limited to 512 KB, so they cannot show this.
- Assert that the file is larger than `BODY_SIZE_CAP`, then that `client.listBrandingPaths()` and `storedBranding()` hold it. `beforeEach` (:644-647) empties the branding.
- Red proof: remove `?/saveImage` from `UNCAPPED_ACTIONS` in `apps/frontend/src/lib/server/http/bodySizeHandle.ts:7-8`; the upload then answers 413.
- Extend "What it pins" in the docblock. Count: +1.

### 11. CI job limit

**File:** `.github/workflows/main.yaml:560-563`

```yaml
  e2e-tests:
    runs-on: ubuntu-latest
    # Slowest observed CI run 43 min 57 s.
    timeout-minutes: 70
```

- The rule at :41 is 1.5 times the slowest observed run, rounded up to a multiple of 5, at least 10. Change comment and value together, from the measurement used.
- RESEARCH proposes 115 minutes; the operator has not answered. The observed 62 minutes gives 95 by the rule, so 115 needs its own reason in the comment, such as the added tests.
- Another job at :743 also has 70. Leave it.
- Gates: `scripts/tests/ciJobTimeoutsGate.test.ts` (a whole number, at job level, at most 180), `mainWorkflowGates.test.ts`, `yarn lint:workflows`.

### 12. Translation sheet (D-10)

**Analog:** `apps/frontend/scripts/translation-review/`, described in `apps/frontend/messages/README.md:74-83`. Earlier output: the `206-review/` folder of `contestant-production` phase 206.

| Reuse | From |
|---|---|
| reading a file at a revision, including one that did not exist there | `readDraftKeys`, `exportReviewSheets.ts:312-348` |
| flattening a catalogue | `collectStrings`, `scripts/i18n/messageCatalog.ts` |
| CSV quoting | `writeCsv`, `csv.ts` |
| columns, including the reviewer's | `COLUMNS`, `exportReviewSheets.ts:123-134` |
| row id `catalogue:<locale>/<file>#<key>` | the same exporter |
| entry point and errors | `runMain` (`cli.ts:18`), `ReviewInputError` |

Not reusable as it is: `REVIEW_LOCALES = ['fi', 'sv']` (`reviewScope.ts:6`), one `--since` revision, the Contestant App's sections, the mail rows.

**Recommendation:** a small script under `229-milestone-close/scripts/` that imports these helpers and runs once after the last string change (precedent for a phase-local script: `227-small-ports-and-settings/scripts/e2e_check.py`). Extending the tool would bring its tests, README and scope into the phase.

A string is on the sheet when its HEAD value differs from **both** 77965c408 and 1fe3f8ec2. Locales da, et, fr, lb. The 49 public strings come before `adminApp.branding.*`. Expect 255 rows per locale and assert it.

### 13. Settings docs (D-11)

**Table:** `developers-guide/configuration/app-settings/+page.md:50-118`, columns `Key path | Default | Type and values`, in the order of `dynamicSettings.type.ts`.

| Row | Default | Place |
|---|---|---|
| `header.showShare` | `true` | after `header.showHelp` (:61) |
| `frontPage.showSteps` | `false` | after the header rows |
| `frontPage.skipIntro` | `false` | next |
| `about.showOrganizationMatching` | `true` | next |
| `about.showSource` | `true` | next |
| `info.showElectionDate` | `true` | next |
| `intro.showSteps` | `true` | next |

Defaults: `dynamicSettings.ts:22-37`. Meanings: `dynamicSettings.type.ts:75-123`. The publishers' wording is at `publishers-guide/app-settings/+page.md:72-101`. No test compares the table with the type, so check it by reading. Prettier pads the columns: `yarn workspace @openvaa/docs format`.

**Test-condition note:** developers' page near :169, publishers' page near :297. Text: a condition's `contestantApp.servedEntityTypes` replaces the stored map whole, so it must name every type to serve. The developers' page already says this of the stored settings (:38, :162); use the same words.

`settings.test.ts:137-141` holds the rule for the stored layer. No test was found for a variant; add that case, since the docs will now state it.

**Follow-up docs:** results page description, generated component pages (`yarn workspace @openvaa/docs generate:docs`), then `validate:links`.

### 14. Components skill (D-11)

**File:** `.claude/skills/components/SKILL.md`. Style: § `Shared components` (:212-260), one bullet per component with bold name, path, what it does and the rule to keep. The new section goes before `## Admin kit`. Follow the skill's "Re-check" section (:291-302); its measured counts are dated.

| Component | Rule to record |
|---|---|
| `Video` (`lib/components/video/Video.svelte`) | captions are drawn by the app, not a live region; the transcript is the text path; `video.waitingLoop`, `video.startMode` |
| `PageHero` (`lib/dynamic-components/pageHero`) | render only when `pageHeroInFigure(hero)`; a video goes through `loadPageHeroVideo` with `retainWithin` |
| `QuestionWeightInput` (`lib/components/questions`) | fieldset with native radios and `handleRadioGroupKeydown`; stores nothing itself, state is in `contexts/voter/questionWeightState.svelte.ts` |
| `ResultsPreview` (`lib/dynamic-components/resultsPreview`) | no live region; opens by itself once; reads matches only while open |

`context-reactivity.md` already covers the preview's accessors; link to it.

## Shared Patterns

### Comment hygiene
**Apply to:** every file under `apps/`, `packages/` and `tests/`. No history, no decision ids, no plan numbers, no `.planning/` paths; at most `see phase N`. The parked specs break this throughout. The gate finds reference forms only, so read every docblock.

### Hard assertions only
**Apply to:** all E2E specs. No `expect.soft`, no `try/catch` around `expect`, no `.catch` fallback; `finally` is for restoring. The ESLint rules in `yarn lint:check` include `no-conditional-in-test`, `no-restricted-locators` and `expect-expect`, which recognises helpers named `assert...` or `expect...`. One test type per file.

### Counts asserted or recorded elsewhere
**Apply to:** every plan that adds a test, setup or teardown.
- RESEARCH's baseline: 1265 now, 1313 after adoption, about 1330 with the accessibility tests. Each plan records its own delta per project.
- `tests/README.md` has the chain twice (:450-461, :592-601) and a table with three rows per triad (:607+).

### Accessible status text
**Apply to:** D-06, D-07. Text present from the first render needs no live region. The share status stays the only announcement of a share; tracking adds none.

## No Analog Found

| Item | Role | Reason |
|---|---|---|
| Kalle's walk checklist | document | Take the form of the 221-15 and 223-15 summaries; the rows are RESEARCH H1-H11 |
| Evidence branch commit (D-05) | git operation | One `git commit-tree` commit on `origin/main` without `.planning/`; the 221-15 and 223-15 summaries record earlier ones |

## Not Verified

- The 46 parked tests have not been run since the merge.
- The padded PNG upload was derived from the server's type check, not tried.
- The proposed `testIds` groups follow the names; check each id's component when registering it.

## Metadata

**Analog search scope:** `apps/frontend/src`, `apps/frontend/scripts`, `apps/docs/src`, `packages/app-shared`, `packages/dev-seed`, `tests/`, `scripts/`, `.github/workflows`, `.claude/skills/components`, the parked specs of phases 224-228
**Pattern extraction date:** 2026-12-22
