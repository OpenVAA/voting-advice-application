---
phase: 227
slug: small-ports-and-settings
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-21
---

# Phase 227 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 227-RESEARCH.md § Validation Architecture, with the operator's rulings of 2026-12-21 (A1, A2, A3 accepted; standing E2E rule of 2026-12-18).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared and dev-seed: node; frontend: jsdom with `mount`, `expectNoAxeViolations`); Playwright for the rewritten canonical spec, the two throwaways and targeted runs |
| **Config file** | the workspace `vitest.config.ts` files; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <ws> vitest run <path>` |
| **Full suite command** | `yarn test:unit` (the full E2E suite is Phase 229's, standing rule 2026-12-18) |
| **Estimated runtime** | quick < 60 s; `yarn test:unit` about 10 min; a `--project perm-missing-nominations` run about 15 min; the `perm-org-matching` chain run about 25 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest files, red first, then green
- **After every plan:** the workspace's vitest and, for frontend plans, `yarn workspace @openvaa/frontend check`; `layout.tracking.test.ts` in every plan that touches voter routes or the voter context (03, 06, 07)
- **Phase gate:** plan 10's build, lint, format, check, asserts and `test:unit`; plan 08's canonical red → green on `perm-missing-nominations`; plan 11's throwaway red → green on `voter-alliance` and nine targeted runs at their baselines (chain +1); every red and green run is judged from `results.json` by `scripts/e2e_check.py` (exact failing titles for a red run, per-project passed counts against the baseline runs for a green run)
- **Max feedback latency:** 60 s per task (E2E only at plan 08 and plan 11)
- **Execution:** waves run sequentially in one working tree, as in phases 223-226. From plan 06 to plan 08 the canonical `perm-missing-nominations` spec is known red (no E2E runs in that window); plan 08 runs right after plan 07 and closes it

---

## Per-Requirement Verification Map

| Requirement | Behaviour | Test type | Automated command | Plan | File exists |
|-------------|-----------|-----------|-------------------|------|-------------|
| PORT-01 | Stored `distanceMetric` accepted; `'directional'`/`'Euclidean'`/`1` parse as absent, siblings survive; default `'manhattan'` | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedSettings.schema.test.ts` | 01 | ✅ extend |
| PORT-01 | `toDistanceMetric` mapping; Manhattan 50/50 vs Euclidean 29/50; a metric switch recomputes the same cell, an equal metric does not | unit | `yarn workspace @openvaa/frontend vitest run src/lib/utils/matching/distanceMetric.test.ts src/lib/contexts/voter/` | 03 | ✅ extend / ❌ W-new |
| PORT-01 | Different card percentage under Euclidean; `'directional'` gives Manhattan | throwaway E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/227-throwaway --no-db-reset --no-watch --project voter-alliance` (widened) | 11 | ❌ throwaway |
| PORT-02 | `isFewNominations`, `fewNominationTypes`, `fewNominationsWarningOn`; stored member accept/reject; default off; merge keeps `showIn` | unit | `yarn workspace @openvaa/app-shared vitest run src/settings/fewNominationsWarning.test.ts src/data/schemas/storedSettings.schema.test.ts` | 01 | ❌ W-new / ✅ extend |
| PORT-02 | `getNominationCounts` aggregation, `confirmed` filter, paging | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` | 02 | ✅ extend |
| PORT-02 | Election-picker few note where the constituency is known; describedby; axe | unit + component | `yarn workspace @openvaa/frontend vitest run src/lib/routes/electionsOnOffer.test.ts "src/routes/(voters)/elections/" src/lib/components/electionSelector/` | 06 | ❌ W-new |
| PORT-02 | Constituency-picker status region and lines; results warning shown/hidden by threshold, `showIn`, count 0; no remount; no transition name; axe | component | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/constituencies/" "src/routes/(voters)/(located)/results/"` | 07 | ✅ extend / ❌ W-new |
| PORT-02 | Results line, constituency line, `showIn` variants, axe in a browser; election-picker note in a browser | throwaway E2E | `--project voter-alliance` (widened, plan 11); `--project perm-missing-nominations` (widened, plan 08) | 08, 11 | ❌ throwaway |
| PORT-03 | Offer rule (held vs empty, whole election vs constituency, all-empty and failed-read fallbacks) | unit | `yarn workspace @openvaa/frontend vitest run src/lib/routes/electionsOnOffer.test.ts` | 06 | ❌ W-new |
| PORT-03 | Load: one offered → 307 past the picker; three with one empty → disabled id returned; read failure degrades | unit | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/elections/"` | 06 | ❌ W-new |
| PORT-03 | Disabled option, note outside the label, selectable-count rules, byte-identical default, axe | component | `yarn workspace @openvaa/frontend vitest run src/lib/components/electionSelector/` | 06 | ❌ W-new |
| PORT-03 | `nominationCounts`, `electionsWithNominations`, `currentResultsElection` rule 2; results tabs leave out empty elections; accordion gate (`dataRoot.elections.length > 1 && electionsWithNominations.length > 1`) | unit + component | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter/ "src/routes/(voters)/(located)/results/"` | 03, 07 | ❌ W-new / ✅ extend |
| PORT-03 | `(located)` load still reads no URL tracked | unit (guard) | `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/(located)/layout.tracking.test.ts"` | 03, 06, 07, 10 | ✅ must stay green |
| PORT-03 | Canonical: empty election disabled with note, axe, no modal after Continue; deep link keeps the 'some' modal and shows no tabs — red against the old picker and results files, then green | canonical E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/227-pmn --no-db-reset --no-watch --project perm-missing-nominations` | 08 | ✅ rewritten |
| PORT-03 | Auto-skip when one election has nominations | throwaway E2E | same run, widened | 08 | ❌ throwaway |
| PORT-04 | Tag × setting matrix (tags-off markup equals today's apart from the number span's test id), axe | component | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/questionHeading/` | 04 | ❌ W-new |
| PORT-04 | Number beside the tag in a browser | throwaway E2E | `--project voter-alliance` (widened) | 11 | ❌ throwaway |
| PORT-05 | Basic info with/without question and arguments, byte-identical default, axe | component | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions/` | 04 | ❌ W-new |
| PORT-05 | Arguments inside Read more in a browser | throwaway E2E | `--project voter-alliance` (widened) | 11 | ❌ throwaway |
| PORT-06 | `localizeRangeLabels` per locale, blanks and non-strings dropped; provider applies it to ranking rows | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/utils/localizeRangeLabels.test.ts` | 02 | ❌ W-new |
| PORT-06 | Labels in Input/Display/Compare, order, describedby, locked mode once, absent → identical markup, literal text, axe; threaded from `OpinionQuestionInput` | component | `yarn workspace @openvaa/frontend vitest run src/lib/components/ranking/ src/lib/components/questions/OpinionQuestionInput.svelte.test.ts` | 05 | ✅ extend |
| PORT-06 | Labels in answer mode and the drawer comparison in a browser | throwaway E2E | `--project voter-alliance` (widened) | 11 | ❌ throwaway |
| all | No regression in the projects the phase serves | targeted E2E | `--project` `a11y-smoke`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-journey-mobile`, `voter-nominations`, `performance`, `analytics-default-standalone`, `analytics-consent-free`, `perm-contestant-nominations` (chain), each checked with `scripts/e2e_check.py green` | 11 | ✅ existing |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

Every new test file is created red-first by the task that needs it (W-new above): `fewNominationsWarning.test.ts` (01), `localizeRangeLabels.test.ts` (02), `distanceMetric.test.ts` and the voter-context nominations test (03), `QuestionHeading.svelte.test.ts` and `QuestionBasicInfo.svelte.test.ts` (04), `electionsOnOffer.test.ts`, `elections/page.load.test.ts` and `ElectionSelector.svelte.test.ts` (06), `constituencies/page.load.test.ts` and the entity-tab `layout.svelte.test.ts` (07). No separate scaffold plan is needed.

---

## Manual-Only Verifications

| Behaviour | Requirement | Why manual | Test instructions |
|-----------|-------------|------------|-------------------|
| Native review of the da, et, fr and lb copy | PORT-02, PORT-03 | Translation quality | A native speaker reads the eight new keys in each catalogue |
| Screen-reader pass of a disabled election option and the constituency status region | PORT-02, PORT-03 | Axe does not hear announcements | With VoiceOver or NVDA: the disabled option is announced unavailable with "No candidates yet"; picking a constituency with few candidates announces the warning politely |
| Range labels at 320 px and in dark mode | PORT-06 | Visual judgement | Seed `default`, open the ranking question and the drawer comparison at 320 px in both schemes |

---

## Validation Sign-Off

- [x] All tasks have an `<automated>` verify
- [x] Sampling continuity: no 3 consecutive tasks without an automated verify
- [x] No watch-mode flags
- [x] Every requirement PORT-01..06 has at least one automated unit or component check and a browser proof
- [x] `nyquist_compliant: true` set in the frontmatter

**Approval:** planner sign-off 2026-12-21 (every task of 227-01..11 has an automated verify)
