---
phase: 227-small-ports-and-settings
verified: 2026-12-21T17:45:00Z
status: human_needed
score: 9/9 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Native review of the da, et, fr and lb copy of the eight new keys (elections.fewNominations.{candidate,organization}, elections.noNominations.{candidate,organization}, constituencies.fewNominations.{candidate,organization}, results.fewNominations.{candidate,organization}); fi and sv through the usual review sheets"
    expected: "Natural, correct copy; {election} and {constituency} placeholders kept; entity nouns match each catalogue's common.candidate/organization plural"
    why_human: "Translation quality; 227-02-SUMMARY flags da/et/fr/lb as machine-quality"
  - test: "Screen-reader pass (VoiceOver or NVDA) of the election picker with an election without nominations, and of the constituency picker with elections.fewNominationsWarning { thresholds.candidate set, showIn: ['picker'] }"
    expected: "The disabled election is announced unavailable with the description 'No candidates yet'; choosing a constituency with few candidates politely announces the warning line from the pre-rendered role=status region"
    why_human: "Axe and toHaveAccessibleDescription prove the relations, not what an assistive technology announces"
  - test: "Range labels at 320 px, light and dark scheme: seed `default`, open the complete opinion ranking question (question index 27, en 'Most important' / 'Least important') in answer mode and the entity drawer's opinion comparison"
    expected: "Labels sit at the top and bottom of the ranked list in small-label style, do not crowd or overflow, readable in both schemes; the compare table's colspan rows look intentional"
    why_human: "Visual judgement"
  - test: "Confirm the results accordion rule for a voter who selected ONE of several elections (all with nominations)"
    expected: "Operator accepts that the one-option election AccordionSelect, and with it the election's `info` line under it, is no longer shown (gate is now dataRoot.elections.length > 1 && electionsWithNominations.length > 1); this changes the default results page of every multi-election deployment, not only those with empty elections"
    why_human: "Planned and recorded in 227-07 (plan line 113, SUMMARY decisions) and research, but it goes slightly beyond D-03's literal 'leave out the empty ones' and removes the election name/info from that page; a product decision, not a code defect"
---

# Phase 227: Small Ports and Settings Verification Report

**Phase Goal:** The remaining field-proven DUF and Luxembourg behaviours are per-project settings any deployment can turn on
**Verified:** 2026-12-21T17:45:00Z
**Status:** human_needed
**Re-verification:** No — initial verification
**Tree:** HEAD 888920ba6, phase base 21890188d. No product commit after a92f06025 (the head of every `227-close-*` run); the only code commit after `227-pmn-3` (fc6925984) is the spec fix 5ddb38bca, covered by `227-10-pmn` and the chain run.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1 / PORT-01 / D-01: a project choosing Euclidean by setting gets Euclidean scores; default Manhattan; bad stored value falls back to Manhattan; lazy cells and results preview use the same metric | VERIFIED | `matching.distanceMetric: 'manhattan'` default (`dynamicSettings.ts:54`); stored member `z.enum(DISTANCE_METRIC_NAMES).optional().catch(undefined)` (`storedSettings.schema.ts:159`); `toDistanceMetric` maps only `'euclidean'` to Euclidean (`utils/matching/distanceMetric.ts`); `voterContext.svelte.ts:99-106` derives the algorithm from the primitive metric name and passes `algorithm: () => this.#algorithm` (`:134`); `matchState.svelte.ts:146` calls `deps.algorithm()` inside each cell. The voter context is the only `new MatchingAlgorithm` outside test utils; `ResultsPreview` reads `voterCtx.getMatches`. Unit: Manhattan 50/50 vs Euclidean 29/50, switch recomputes. Browser: throwaway tests 2-3 (Manhattan 51 %, Euclidean 41 %, stored `'directional'` 51 %), red in `227-throwaway-red-2`, green in `227-throwaway-2` |
| 2 | SC2 / PORT-02 / D-02: a voter who picks an election with fewer candidates than the project's threshold sees a warning; thresholds per entity type; placement `showIn` (`results`, `picker`); default warns nowhere | VERIFIED | `elections.fewNominationsWarning { thresholds: {}, showIn: ['results','picker'] }` default; strict stored member caught to absent; pure rule `isFewNominations` / `fewNominationTypes` / `fewNominationsWarningOn` (`app-shared/src/settings/fewNominationsWarning.ts`). Results: entity-tab `+layout.svelte` `fewNominationsType` + `Warning` sibling before the list (`voter-results-few-nominations-warning`). Constituency picker: `role="status"` region pre-rendered while on (`constituencies/+page.svelte`), counts from `getNominationCounts` (`constituencies/+page.ts`). Election picker: `fewTypesByElection` from `elections/+page.ts` into `ElectionSelector.optionNotes` (Warning with id in `aria-describedby`). Copy in all 7 catalogues (text + icon via `Warning`). Browser: throwaway tests 4-5 (results, constituency picker, axe) and `227-elections-nominations` (election picker), each red then green |
| 3 | SC3 / PORT-03 / D-03: when only one election has nominations it is selected automatically (picker skipped) | VERIFIED | `elections/+page.ts` reads `getNominationCounts` when `dataRoot.elections.length > 1`, offers `electionsOnOfferByNominations(...)` to `electionsStepOutcome`, redirects 307 when one is implied (naming `electionId` when the offer was narrowed). Unit: `electionsOnOffer.test.ts` (15), `elections/page.load.test.ts` (11). Browser: `227-elections-nominations` "with one election nominated the election picker is skipped" red in `227-pmn-red-2` (stayed on /elections), green in `227-pmn-3` |
| 4 | D-03: empty elections are listed disabled with a "No candidates yet" note and cannot be selected; results tabs/accordion leave them out | VERIFIED | `ElectionSelector` `disabledIds` + `optionNotes.unavailable` (note outside the label, `aria-describedby`); page passes `data.unavailableElectionIds`. Results: three levels fall back to `electionsWithNominations.length === 1`; accordion options = `electionsWithNominations`. Canonical `perm-missing-nominations` (2 tests) red in `227-pmn-red-2` at `toBeDisabled()` and the accordion count, green in `227-pmn-3`, `227-10-pmn` and the chain run `227-close-perm-contestant-nominations` |
| 5 | SC4a / PORT-04 / D-04: a project can always show the overall question number n/N (beside the tag, replacing the in-category suffix) | VERIFIED | `questions.showQuestionNumber: false` default; `QuestionHeading.svelte` drops the tag suffix and renders "Question n/N" (`question-heading-number`) when on with tags; tags-off unchanged. Unit matrix with axe; throwaway test 6 red then green |
| 6 | SC4b / PORT-05 / D-05: a project can show pros and cons in the basic question info as well | VERIFIED | `questions.showArgumentsInBasicInfo: false` default; `questions/+layout.svelte` passes `question` to `QuestionBasicInfo` only when on and shows the expander for a question with arguments; `QuestionBasicInfo` renders `QuestionArguments` (`question-basic-info-arguments`). Voter-only (contestant call sites pass no `question`, as D-05 allows). Throwaway test 7 red then green |
| 7 | SC5 / PORT-06 / D-06: range labels shown in the voter's locale, small-label style, top and bottom of the ranked list; without them as before | VERIFIED | `CustomData['Question'].rangeLabels` typed; provider resolves via `localizeRangeLabels` for `preferenceOrder` rows only (`supabaseDataProvider.ts:883`), blank/non-string dropped; `RankingInput` / `RankingDisplay` / `RankingCompare` render trimmed labels as text (no `{@html}`); threaded from `OpinionQuestionInput` (3 branches) and `InfoAnswer`. 88 ranking unit cases incl. absent-label markup identity and axe; seed example in `default` template. Throwaway test 8 (answer mode, drawer comparison, axe) red then green; test 1 proves nothing shows by default |
| 8 | Every new setting is off / unchanged by default: a project that sets nothing sees no change | VERIFIED | Defaults above; throwaway test 1 "nothing changes by default" green; nine targeted projects plus the 121-project chain run at baseline counts (only planned delta: `perm-missing-nominations` +1). D-03 is behaviour, not a setting, by decision; all-empty or failed counts read fall back to today's offer |
| 9 | CLAUDE.md invariants: the `(located)` load reads no URL tracked; no `view-transition-name` on new elements; no destructured reactive accessors | VERIFIED | `git diff 21890188d..HEAD` of `(located)/+layout.ts` and `results/[[electionTab]]/+layout.ts` is empty; `layout.tracking.test.ts` passes (run here in the 71-file batch); new accessors read as `voterCtx.X` or value-replacing `$derived` aliases; the only added `view-transition-name` text is a test's absence assertion |

**Score:** 9/9 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/app-shared/src/settings/fewNominationsWarning.ts` | pure few-candidates rule | VERIFIED | used by results layout, `electionsOnOffer.ts`, both picker loads |
| `packages/app-shared/src/settings/dynamicSettings{,.type}.ts`, `data/schemas/storedSettings.schema.ts` | four settings, defaults, strict stored members | VERIFIED | `.catch(undefined)` on `distanceMetric` and `fewNominationsWarning` |
| `packages/app-shared/src/data/customData.type.ts` | `rangeLabels` | VERIFIED | |
| `apps/frontend/src/lib/utils/matching/distanceMetric.ts` | name to metric | VERIFIED | wired in voter context |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` `getNominationCounts` | paged, project-scoped, `confirmed` | VERIFIED | `scopedFrom('nominations')`, four columns, `fetchAllRows`; called from both picker loads |
| `apps/frontend/src/lib/api/adapters/supabase/utils/localizeRangeLabels.ts` | locale resolution | VERIFIED | wired in provider; listed in the project-scoping guard |
| `apps/frontend/src/lib/routes/electionsOnOffer.ts` | offer / scope / few rules | VERIFIED | used by elections load and constituency page |
| `apps/frontend/src/lib/components/electionSelector/ElectionSelector.svelte` | disabled ids, notes | VERIFIED | |
| `apps/frontend/src/routes/(voters)/elections/+page.{ts,svelte}`, `constituencies/+page.{ts,svelte}` | offer, redirect, notes, status region | VERIFIED | |
| results election-tab / entity-tab layouts and `[[id]]/+page.svelte` | fallback over `electionsWithNominations`, results warning | VERIFIED | |
| `QuestionHeading.svelte`, `QuestionBasicInfo.svelte`, `questions/+layout.svelte` | PORT-04/05 | VERIFIED | |
| `components/ranking/*`, `OpinionQuestionInput.svelte`, `InfoAnswer.svelte` | PORT-06 | VERIFIED | |
| `tests/tests/specs/perm/perm-missing-nominations.spec.ts` + template | canonical D-03 proof | VERIFIED | through `assertAxeScan` |
| parked throwaways under `throwaway/` | browser proof, adopted in Phase 229 | VERIFIED (parked) | not in the suite by design |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `appSettings.matching.distanceMetric` | every match cell | `#distanceMetricName` → `#algorithm` → `deps.algorithm()` | WIRED |
| picker loads | `getNominationCounts` | `createDataProvider({ fetch, client })` | WIRED (errors logged, degrade) |
| `elections/+page.ts` | `ElectionSelector` | `data.unavailableElectionIds`, `data.fewTypesByElection` → `disabledIds`, `optionNotes` | WIRED |
| `constituencies/+page.ts` | status region | `data.nominationCounts` → `fewNominationTypesOf` | WIRED |
| voter context `nominationCounts` / `electionsWithNominations` | results layouts | `voterCtx.X` reads | WIRED |
| stored `custom_data.rangeLabels` | ranking views | `localizeRangeLabels` → `getCustomData(question).rangeLabels` | WIRED |
| `questions.showArgumentsInBasicInfo` | `QuestionBasicInfo` | `question={showArgs ? question : undefined}` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| results few warning | `voterCtx.nominationCounts` | `nominationCountsOf(#nominationsAndQuestions.value)` (the streamed nomination tree) | yes | FLOWING (browser test 4) |
| election / constituency picker notes | `getNominationCounts()` rows | `nominations` select under anon RLS | yes | FLOWING (browser tests) |
| ranking labels | `customData.rangeLabels` | question row `custom_data` | yes | FLOWING (browser test 8) |
| match scores | `#algorithm` | settings | yes | FLOWING (51 % vs 41 %) |

### Behavioral Spot-Checks (run by the verifier)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| app-shared settings, rule and merge tests | `yarn workspace @openvaa/app-shared vitest run src/settings/fewNominationsWarning.test.ts src/data/schemas/storedSettings.schema.test.ts src/utils/mergeSettings.test.ts` | 3 files, 143 passed | PASS |
| every touched frontend area | `yarn workspace @openvaa/frontend vitest run` over `utils/matching`, `contexts/voter`, `routes/electionsOnOffer`, `(voters)/elections`, `(voters)/constituencies`, `(voters)/(located)`, `electionSelector`, `ranking`, `questions`, `infoAnswer`, `questionHeading`, `utils/questions`, `api/adapters/supabase` | 70 files passed (1 skipped), 1405 passed / 33 skipped | PASS |

### E2E Evidence (re-judged by the verifier from `results.json` with `scripts/e2e_check.py`; no new runs)

| Run | Head | Exit / void | Verifier judgment |
|-----|------|-------------|-------------------|
| `227-pmn-red-2` (red of record) | old picker/results restored | 1 / no | Exactly 4 failures, each at the designed assertion: `toBeDisabled` (canonical 1), accordion `toHaveCount(0)` (canonical 2), `toHaveURL(/questions/)` (throwaway auto-skip), few-warning count (throwaway) |
| `227-throwaway-red-2` (red of record) | f46584161 + red edits | 1 / no | Exactly tests 2, 4, 5, 6, 7, 8 failed at designed assertions (51 stays 51; warning, region, number, arguments, compare label absent) |
| `227-pmn-3` | fc6925984 | 0 / no | `green … 226-throwaway '{"perm-missing-nominations": 4}'` exit 0, 494 passed |
| `227-10-pmn` | 5ddb38bca | 0 / no | `green … 226-throwaway,227-pmn-3 '{"perm-missing-nominations": 2}'` exit 0, 492 passed |
| `227-throwaway-2` | f46584161 | 0 / no | `green … 226-close-voter-alliance '{"voter-alliance": 9}'` exit 0 |
| `227-close-perm-contestant-nominations` | a92f06025 | 0 / no | `green … 220-09-full-1,226-throwaway '{"perm-org-matching": 3, "perm-missing-nominations": 2}'` exit 0, 878 passed (perm-contestant-nominations 164) |
| `227-close-{a11y-smoke, voter-results-redraw, cold-entry-dataroot, voter-journey-mobile, voter-nominations, performance, analytics-consent-free}` | a92f06025 | 0 / no | each `green` against its `226-close-*` baseline exit 0 |
| `227-close-analytics-default-standalone` | a92f06025 | 0 / no | `green` against `226-close-analytics-default-standalone-2` exit 0 |

Net suite delta for the Phase 229 full run: +1 in `perm-missing-nominations` (title `voter selects both elections → missing-nominations modal shows el-2 as not-available` replaced by two titles). The full suite is Phase 229's by the standing rule.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| PORT-01 | 227-01, 03, 11 | Euclidean metric by setting | SATISFIED | Truth 1 |
| PORT-02 | 227-01, 02, 06, 07, 08, 11 | few-candidates warning | SATISFIED | Truth 2 |
| PORT-03 | 227-02, 03, 06, 07, 08 | one election with nominations auto-selected | SATISFIED | Truths 3-4 |
| PORT-04 | 227-01, 04, 11 | overall n/N by setting | SATISFIED | Truth 5 |
| PORT-05 | 227-01, 04, 11 | pros and cons in basic info by setting | SATISFIED | Truth 6 |
| PORT-06 | 227-01, 02, 05, 11 | ranking range labels | SATISFIED | Truth 7 |

No orphaned requirement: REQUIREMENTS.md maps exactly PORT-01..06 to Phase 227.

### Deviations Judged

| Deviation | Judgment |
|-----------|----------|
| `results/[[electionTab]]/+layout.ts` stays URL-only instead of D-03's literal "elections with nominations" | ACCEPTED. The load runs before nominations stream; awaiting them would block the results load and risk the `(located)` invariants (research Q3, raised as D-03 asked). The intent holds through the three client fallbacks and `currentResultsElectionOf`; canonical test 2 proves a URL naming an empty election still renders el-1's list with no picker |
| Accordion gate `dataRoot.elections.length > 1 && electionsWithNominations.length > 1` | ACCEPTED as planned (227-07 plan, VALIDATION row, research table), but it also hides the one-option accordion and its `activeElection.info` line for a voter who selected one of several non-empty elections, a default-experience change for multi-election deployments. Listed for operator confirmation (human item 4). The `dynamic.results.multipleElections` line following the same count is a correct consequential fix |
| `CONTESTANT_HOME_SHOWN_TIMEOUT = serverAnswersTimeout(2)` (fc6925984) | ACCEPTED. Not a retry or a flaky exemption: the trace located the cause (9.5 s module load between document and first data request under three workers on 4 CPUs) and the budget now models the two-answer chain, recorded with a measured `reason:` as `timeouts.ts` requires; no assertion relaxed; `contestant-entity-selection` 48/48 in `227-pmn-3` and the chain run. Other single-`slowPage` waits in that fixture are unchanged and noted for follow-up if they miss |
| Axe-scan fix 5ddb38bca (spec built its own `AxeBuilder`) | ACCEPTED. Now `assertAxeScan` with a `RawAxeRoute` anchored on the unavailable note; same WCAG tags plus the raw-i18n gate; green in `227-10-pmn` and the chain run |
| Constituency-picker warning as a status region below the selector rather than "beside the constituency" | ACCEPTED. The native `<select>` options cannot carry an icon; UI-SPEC § 1c / research chose a pre-rendered `role="status"` region naming election and constituency |
| Election picker warns only where the constituency is known (Claude's discretion) | ACCEPTED |
| Few-warning ids keyed by index, markup identity "element-and-attribute" not byte-identical (Svelte `<!---->` anchors) | ACCEPTED, no rendered difference |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase diff, added lines) | — | TBD / FIXME / XXX / TODO / HACK | none found | — |
| (phase diff) | — | planning references beyond `see phase 227` | none found | — |
| `227-10-SUMMARY.md` checklist row "Solves the issue" | — | PORT-04 and PORT-06 labels swapped (range labels called PORT-04, question number PORT-06) | Info | Planning-record wording only; code and 227-11 evidence table use the correct ids |
| `storedSettings.schema.ts` `questions.showQuestionNumber` / `showArgumentsInBasicInfo` | 183-184 | plain `z.boolean().optional()` without `.catch` | Info | Consistent with the sibling booleans: an invalid value drops the stored `questions` root to shipped defaults, as for other `questions` booleans |

### Human Verification Required

### 1. Native copy review (da, et, fr, lb; fi/sv sheets)
**Test:** Read the eight new keys in each catalogue.
**Expected:** Natural, correct copy with placeholders intact.
**Why human:** Translation quality.

### 2. Screen-reader pass
**Test:** VoiceOver or NVDA on the election picker with an empty election and on the constituency picker with the warning on.
**Expected:** Disabled option announced unavailable with "No candidates yet"; the few-candidates line announced politely after a pick.
**Why human:** Axe does not hear announcements.

### 3. Range labels at 320 px, light and dark
**Test:** Seed `default`, open the labelled ranking question and the drawer comparison.
**Expected:** Labels readable, not crowded, in both schemes.
**Why human:** Visual judgement.

### 4. Results accordion for one selected election of several
**Test:** In a multi-election deployment, select one election and open the results.
**Expected:** Operator confirms that hiding the one-option election accordion and its election `info` line is wanted.
**Why human:** Product decision beyond D-03's literal text.

### Gaps Summary

No gaps. Every roadmap success criterion and PORT-01..06 is delivered in code, wired, covered by unit tests the verifier re-ran (1548 passing in the touched areas) and by red-then-green browser proof whose `results.json` the verifier re-judged. Default behaviour is unchanged for a project that sets nothing (D-03 is behaviour by decision), and the targeted runs plus the 121-project chain are at their baselines with the single planned +1. Status is `human_needed` for the four items above; none blocks Phase 228. Phase 229 should adopt or discard the two parked throwaways (they are the only browser proof of the results / picker warnings, PORT-01, 04, 05, 06 and the auto-skip) and expect `perm-missing-nominations` +1 in its full run.

---

_Verified: 2026-12-21T17:45:00Z_
_Verifier: Claude (gsd-verifier)_
