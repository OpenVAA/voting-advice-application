---
phase: 212-ranking-questions-in-the-database-and-bulk-import
plan: 02
subsystem: data-layer
tags: [supabase-data-provider, app-shared, zod, dev-seed, preferenceOrder, e2e]
requires:
  - Phase 211's PreferenceOrderQuestion, its effectiveMin/effectiveMax/requiresCompleteRanking getters and getEffectiveRankingBounds
  - 212-01's migration 00026 and rankingBoundsOf
provides:
  - provider lift of custom_data.min/max for number and preferenceOrder rows
  - live preferenceOrder members of QuestionTypeSettings and AnswerValue
  - StoredAnswersSchema ranking pin
  - dev-seed rankingBoundsOf delegating to getEffectiveRankingBounds (@openvaa/data now a dev-seed dependency)
  - 212-full, the new last full run on record (1018/1018)
affects:
  - 213-216 (every consumer of a ranking question loaded from Supabase reads its stored bounds)
tech-stack:
  added: []
  patterns:
    - "provider-to-DataRoot tracer test: load the provider output with provideQuestionData and read the getters through getQuestion, compared by type, not instanceof"
key-files:
  created:
    - .planning/workstreams/preference-order/phases/212-ranking-questions-in-the-database-and-bulk-import/evidence/212-02-full-run.md
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - packages/app-shared/src/data/customData.type.ts
    - packages/app-shared/src/data/extendedData.type.ts
    - packages/app-shared/src/data/schemas/storedAnswers.schema.ts
    - packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts
    - packages/dev-seed/package.json
    - packages/dev-seed/src/emitters/answers.ts
    - yarn.lock
key-decisions:
  - "The provider's lifted object is named `bounds` and covers number and preferenceOrder rows; the number-only test is retitled to name the text control it carries"
  - "rankingBoundsOf keeps its custom_data reading (numbers only) and returns getEffectiveRankingBounds(choiceCount, min, max); the 212-01 parity tests passed unchanged, so the database's rule and the class's agree"
  - "212-full (1018/1018 at 5b694689f) is the new last full run on record"
requirements-completed: [DB-03]
metrics:
  duration: ~85 min
  completed: 2026-12-10
  tasks: 3
  files: 10
---

# Phase 212 Plan 02: Ranking Questions in the Data Layer and the Phase's Full Run Summary

The Supabase data provider now lifts a ranking question's numeric `custom_data.min` and `custom_data.max` onto its question data, so a `PreferenceOrderQuestion` loaded from the database reports the stored bounds. `app-shared` documents, types and pins the ranking shape. dev-seed reads its ranking bounds from `getEffectiveRankingBounds` in `@openvaa/data`. The phase closes on `212-full`, which passed 1018 of 1018.

## What was built

- **Provider:** in `_getQuestionData`, the bounds lift applies to `row.type === 'number' || row.type === 'preferenceOrder'`. The lifted object is renamed from `numberRange` to `bounds`, and its comment now describes both question types.
- **Provider tests:** a new `describe('ranking question bounds')` sits inside `getQuestionData via the get_questions RPC`. It has three cases:
  - **Numeric bounds:** a ranking with bounds 1 and 2 is lifted and reports `effectiveMin` 1, `effectiveMax` 2 and `requiresCompleteRanking` false. The case reads these through `DataRoot.provideQuestionData` and `getQuestion`.
  - **Non-numeric bounds:** a ranking with `min: '1', max: true` gets no top-level bounds and reports 3, 3 and true.
  - **Control:** a `singleChoiceCategorical` question with a `custom_data` min gets no top-level `min`.

  The existing "number questions only" case is retitled "for number questions but not for text questions".
- **`customData.type.ts`:** the TSDoc of `max` and `min` now covers ranking questions. It names the most and the fewest choices a ranking holds, the "neither set means rank every choice" rule, the database's refusals and the provider bridge.
- **`extendedData.type.ts`:**
  - `QuestionTypeSettings` gains a live `QUESTION_TYPE.PreferenceOrder` member with `choices`, `min?` and `max?`.
  - `AnswerValue` gains `[QUESTION_TYPE.PreferenceOrder]: Array<Choice['id']>`.
  - The commented stubs and the "Not supported yet" line are gone.
- **`storedAnswers.schema.ts` and its test:**
  - A new case accepts `{ q1: ['c','a','b'], q2: [3,1] }` and keeps the order.
  - The header's list of value shapes now names `preferenceOrder`.
  - Every `validate_answer_value:NNN` and `:NNN` line citation is replaced with a content anchor: the `info` check, the null-value early return, the `multipleText` branch and the multiple-choice branch.
- **dev-seed:** `@openvaa/data: workspace:^` is a new dependency. The `yarn.lock` change is that one line in dev-seed's entry. `rankingBoundsOf` now delegates to `getEffectiveRankingBounds`. No tsconfig reference was needed, because typecheck resolved the import.

## TDD evidence

| Step | Result |
|---|---|
| Phase 211 precondition (`yarn build --filter=@openvaa/data` + export probe) | "Phase 211 names present" |
| Provider tests, red (before widening) | `Tests 1 failed / 129 passed (130)`. The lift case failed with "expected undefined to be 1". The non-numeric ranking case and the `singleChoiceCategorical` control were green. The non-numeric case is green before the change because nothing is lifted then. |
| Provider tests, green | `130 passed (130)`, with the control green in both runs |
| Stored answers, with the array member of `StoredAnswerValueSchema` removed | `4 failed / 7 passed (11)`. The new `preferenceOrder` case was red, alongside the three existing array cases. |
| Stored answers, with the member restored from a byte copy | `11 passed (11)` |
| dev-seed 212-01 ranking tests after the delegation (unchanged) | `31 passed (31)`, so the database's rule and the class's agree |

## Gates

| Gate | Result |
|---|---|
| `yarn workspace @openvaa/frontend lint` | exit 0 (1 pre-existing warning in `IdentityProviderGate.svelte.test.ts`) |
| `yarn assert:adapter-casts` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0 (after Task 1 and after Task 2) |
| `yarn workspace @openvaa/frontend typecheck` | exit 0, 0 errors. It ran twice: after Task 1, and after the full `yarn build` with the new `app-shared` types. |
| `yarn workspace @openvaa/app-shared test:unit` / `typecheck` / `lint` | 276 passed / exit 0 / exit 0 |
| `yarn workspace @openvaa/dev-seed test:unit` (stack up) | 77 files, 1280 tests passed |
| `yarn workspace @openvaa/dev-seed typecheck` / `lint` | exit 0 / exit 0 (15 pre-existing warnings) |
| `yarn assert:declared-imports` | exit 0, 0 violations |
| prettier `--check` on the touched files | clean |
| `yarn build` (all packages) | exit 0 |

## Targeted E2E (after the last code commit, HEAD `5b694689f`)

| Project | Run dir | Wrapper exit | Run totals | Project total | `211-full` | Delta |
|---|---|---|---|---|---|---|
| voter-journey | `tests/e2e-runs/212-02-voter-journey` | 0 | 4/4, failed 0, flaky 0, didNotRun 0 | 2 | 2 | 0 |
| contestant-journey | `tests/e2e-runs/212-02-contestant-journey` | 0 | 7/7, failed 0, flaky 0, didNotRun 0 | 3 | 3 | 0 |
| cold-entry-dataroot | `tests/e2e-runs/212-02-cold-entry-dataroot` | 0 | 5/5, failed 0, flaky 0, didNotRun 0 | 3 | 3 | 0 |

## The phase's full run, `212-full`

The run used `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/212-full --no-db-reset --no-watch` at HEAD `5b694689f`.

- **Wrapper:** exit 0, no void marker, preflight 1 success and 0 failures, restore ok.
- **Expected:** 1018, computed before the run. That is `211-full`'s 1018 plus 0 for Phase 211's post-run commits, 0 for 212-01 and 0 for 212-02; `git diff --stat c858ae1cd..HEAD -- tests/` is empty.
- **Actual:** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0.
- **Per project:** all 138 projects have the same totals as in `211-full`.
- **Record:** the details are in `evidence/212-02-full-run.md`.

**`212-full` is the new last full run on record** (1018/1018).

## Deviations from Plan

### Auto-fixed Issues

None. The only command that changed a file was `eslint --fix` on `answers.ts`, and it changed no import order.

### Notes

- The plan's Task 2 acceptance list does not name the frontend typecheck. I re-ran it after `yarn build` because `QuestionTypeSettings` gained a union member, and it exited 0.
- The full run and the targeted runs used `--no-watch` (packages built), as the cloud-environment instructions prescribe.

## Known Stubs

None.

## Threat Flags

None. T-212-08 is mitigated: only JSON numbers are lifted, and only for number and ranking rows. T-212-10 is mitigated: the dependency is a workspace one, the lockfile change is one line, and `assert:declared-imports` is green.

## Commits

- `326bc0c78` feat(212-02): lift ranking question bounds from custom_data onto question data
- `5b694689f` feat(212-02): ranking settings and stored answers in app-shared; dev-seed bounds from the data package [package]
- `f80f50ad6` docs(212-02): record the targeted runs and the phase's full run 212-full

## Self-Check: PASSED

The three task commits, the evidence record and `tests/e2e-runs/212-full/summary.json` were all found.
