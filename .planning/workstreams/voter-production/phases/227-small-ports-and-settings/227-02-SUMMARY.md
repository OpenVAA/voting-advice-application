---
phase: 227-small-ports-and-settings
plan: 02
subsystem: frontend data provider and catalogues
tags: [data-provider, nominations, customData, i18n]
requires: [227-01]
provides:
  - "DataProvider.getNominationCounts() -> Array<NominationCount> ({ electionId, constituencyId, entityType, electionRound, count })"
  - "localizeRangeLabels(customData, locale, defaultLocale), applied to preferenceOrder rows"
  - "Eight message keys: results/elections/constituencies.fewNominations.{candidate,organization}, elections.noNominations.{candidate,organization}"
affects: [227-04, 227-05, 227-06, 227-07]
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRangeLabels.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRangeLabels.test.ts
  modified:
    - apps/frontend/src/lib/api/base/dataProvider.type.ts
    - apps/frontend/src/lib/api/base/dataTypes.ts
    - apps/frontend/src/lib/api/base/getDataOptions.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/{elections,constituencies,results}.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "A nominations row with a null election_round counts as round 1, as the data model's Nomination.electionRound reads it"
  - "Only preferenceOrder rows get rangeLabels resolved; on any other type the key passes through unresolved, as other unknown keys always have (pinned by a test)"
metrics:
  completed: 2026-12-21
  tasks: 3
---

# Phase 227 Plan 02: Nomination counts, range-label localization and the warning copy Summary

The new `getNominationCounts` read gives the pickers per-election, per-constituency, per-type and per-round counts of confirmed nominations. It is one paged, project-scoped select of four non-identifying columns, counted client-side. Ranking range labels are now resolved from stored `LocalizedString` values (or plain strings) to the voter's locale. The eight few-candidates and no-candidates strings are in all seven catalogues. No migration was added.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | getNominationCounts, red tests first | 6f9eacc2b |
| 2 | localizeRangeLabels and its provider call | 1be68fe4c |
| 3 | The eight strings in seven catalogues and the regenerated key type | 5246259ae |

## TDD record

- **Task 1:** red came first, with 6 new tests failing (`provider.getNominationCounts is not a function`). After the change the provider file passes 156/156. The cases cover: the four-way aggregation from the plan's fixture, a null round counted as 1, the select/`eq('confirmed', true)`/project filter/`order('id')`/`range(0, 49999)`, a full first page followed by a second ranged request with both pages counted, an empty result giving `[]`, and an error rejecting with `getNominationCounts: boom`.
- **Task 2:** red came first. The utility test failed on its missing import, and the provider `preferenceOrder` case failed. The `singleChoiceOrdinal` case passed while red, as intended: it pins today's behaviour, in which a stored `rangeLabels` passes through unresolved. After the change, the utility (7 tests) and the provider (158 tests) both pass.
- **Task 3:** after the change the translations completeness test passes 633/633. Regenerating `translationKey.ts` adds exactly the eight keys, and regenerating it a second time leaves it unchanged.

## Verification

- `yarn workspace @openvaa/frontend check`: 0 errors and 0 warnings.
- The whole frontend unit suite: 533 files, with 14273 tests passed and 33 skipped.
- ESLint is clean on `apps/frontend/src/lib/api`.
- `git diff --stat -- apps/supabase` is empty, so no migration and no schema change.

## Translations flagged for native review

The **da, et, fr and lb** copy is machine-quality and needs native review. The fi and sv copy follows the existing catalogue nouns but still benefits from the usual review sheets. Each locale uses its own `common.candidate.plural` / `common.organization.plural` nouns (fr `candidat·es`/`partis`, lb `Kandidat*inne`/`Parteien`). `{election}` and `{constituency}` are identical in every locale.

## Notes for later plans

- `getNominationCounts(options?)` returns only combinations that have at least one nomination. A type, constituency or election that is absent therefore has a count of 0. It rejects on a query error, and the picker loads should catch that and degrade to "no counts".
- `NominationCount` is exported from `#lib/api/base/dataTypes.ts`. `entityType` is the DB enum value, which is the same string as `ENTITY_TYPE`, so it can include `alliance`/`faction` rows. Callers filter to the types they need.
- The counts are over all rounds. A caller that cares about the round filters on `electionRound`.
- `customData.rangeLabels` reaches the data model as `{ top?: string; bottom?: string }` on `preferenceOrder` questions only, or not at all. Components can trust that the values are non-blank strings. A stored label that is blank in the picked locale is dropped and does not fall back to another locale.
- The structural `createDataProvider` mocks in the `(located)` tests needed no change.

## Deviations from Plan

- A test case was added in Task 1: a null `election_round` is counted as round 1. The column is nullable (`DEFAULT 1`), and the data model's `Nomination.electionRound` reads `?? 1`. The plan's behaviour list did not cover this case. [Rule 2]
- STATE.md and ROADMAP.md were not edited, as the orchestrator instructed, although the plan's verification asked for it.

Otherwise the plan was executed as written.

## E2E

No E2E run, delta 0. No route or component consumes the new read, utility or keys yet.

## Self-Check: PASSED

- `localizeRangeLabels.ts` and its test exist. Commits 6f9eacc2b, 1be68fe4c and 5246259ae are in `git log`.
