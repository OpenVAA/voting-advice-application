---
phase: 251-ci-speed-and-tooling
plan: 03
subsystem: tooling / typecheck
tags: [typecheck, tsconfig, test-files, packages]
requires: [251-02]
provides:
  - "tsconfig.test.json (noEmit) in eight packages, chained into each `typecheck` script"
  - "69+ spec files of app-shared, argument-condensation, core, data, filters, llm, matching and question-info under the repo typecheck gate"
affects: [packages/*]
tech-stack:
  added: []
  patterns: ["a second noEmit tsconfig for specs, so the declaration build keeps excluding them"]
key-files:
  created:
    - packages/{app-shared,argument-condensation,core,data,filters,llm,matching,question-info}/tsconfig.test.json
  modified:
    - packages/{app-shared,argument-condensation,core,data,filters,llm,matching,question-info}/package.json
    - packages/argument-condensation/tests/condensation/condenseQuestions.test.ts
    - packages/argument-condensation/tests/condensation/condenserIntegration.test.ts
    - packages/core/src/id/compareIds.test.ts
    - packages/matching/tests/preferenceOrder.test.ts
    - packages/data/src/ (8 spec files, testUtils/testData.ts)
decisions:
  - "tsconfig.test.json also turns off declaration, declarationMap and emitDeclarationOnly (as app-shared's tsconfig.config.json does): noEmit cannot be combined with the inherited emitDeclarationOnly"
  - "The nomination-count tables in data testUtils are typed with a new exported NominationCountTable type rather than cast at each lookup"
  - "dataRoot.test.ts reads getters by computed name through Reflect.get: the test checks that getters with derived names exist, so there is no static key type to use"
metrics:
  duration: ~35 min
  completed: 2026-12-13
  tasks: 2
  commits: 6
requirements-completed: [SC-6]
---

# Phase 251 Plan 03: Package specs under the typecheck gate Summary

Each of the eight packages now has a `tsconfig.test.json`: `noEmit`, `composite: false`, `rootDir: "."`, `include` of `src` (plus `tests` where the package has one) and `exclude: []`. Each package's `typecheck` script now ends with `&& tsc -p tsconfig.test.json`. The 22 type errors this exposed are fixed in test code. The build output is unchanged.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | 529bc05a4 | argument-condensation: config, script, 7 fixes |
| 1 | c1ca0e494 | core: config, script, 1 fix |
| 1 | 001db5c9e | matching: config, script, 1 fix |
| 1 | e25cd7cb9 | app-shared, filters, llm, question-info: config and script (0 errors) |
| 2 | 77e4051c0 | data: config, script, 13 fixes |
| 2 | d52cab6c5 | todo moved to completed with `resolves_phase: 251` |

## Proofs

- **Red counts, through each workspace `typecheck` with the new config and before any fix:** argument-condensation 7 (exit 2), core 1 (exit 2), matching 1 (exit 2), data 13. app-shared, filters, llm and question-info had 0. These match the planner's measurement error for error.
- **Planted error:** `const planted: number = 'x';` was appended to `packages/filters/tests/filter.test.ts`. The old check (`tsc --noEmit --composite false`) exited 0. The new `yarn workspace @openvaa/filters typecheck` exited 2 with `TS2322` at 699:7. After reverting the plant, it exits 0.
- **Fixes:**
  - argument-condensation: in `condenseQuestions.test.ts`, the `.ts` import suffixes are dropped. In `condenserIntegration.test.ts`, the mock `usage` gains `inputTokenDetails` and `outputTokenDetails`, the fields the `ai` package's `LanguageModelUsage` requires.
  - core: `.toSorted` is replaced by `.sort` on the fresh array literal. The lib stays at es2022.
  - matching: an explicit guard is added after the existing `toHaveLength(1)` assertion.
  - data:
    - Three mock classes declare `objectType`: `OBJECT_TYPE.QuestionCategory` for the question/category mock, and `OBJECT_TYPE.Election` for the two plain `DataObject` mocks. No code under test reads it there.
    - `NOMINATION_COUNTS` and `NOMINATION_COUNTS_ROUND_2` are typed `NominationCountTable`. `groupIds` is annotated `Record<string, Array<string>>`. The `ENTITY_NOMINATIONS` loop iterates `Object.entries`.
    - In `dataRoot.test.ts`, computed getter names are read through `Reflect.get`.
    - In `allianceNomination.test.ts`, an explicit guard on `organizations` throws a setup error. In alliance and organization, `?? []` defaults the optional `organizations` inside a map/filter.
- `git diff` of the fixes adds no `any`, `@ts-ignore`, `@ts-expect-error` or `as unknown as`. No assertion and no test title was removed.
- **Build:** all eight `dist/` directories were deleted and `yarn build` was re-run. Its exit code was 0. Each package's `dist/` file list is identical to the list taken before the plan (75/101/51/183/61/41/61/29 files). `find packages/*/dist -name '*.test.d.ts'` prints nothing, and the test configs write no `.tsbuildinfo`.
- **Gates:** `yarn typecheck` (25/25 tasks), `yarn lint:check` and `yarn format:check` exit 0.
- **Unit tests:** counts are identical before and after in all eight packages: app-shared 22/353, argument-condensation 6/31, core 7/33, data 46/341, filters 1/25, llm 2/49, matching 6/67, question-info 2/22.

## Coordination check

I checked the changed files against the four branches with `git diff merge-base..origin/<br>` and `git merge-tree`:
- **feat/voter-production-readiness:**
  - It touches `data/src/root/dataRoot.test.ts`, `data/src/testUtils/testData.ts` and `matching/tests/preferenceOrder.test.ts`.
  - dataRoot.test.ts and testData.ts auto-merge, because that branch's hunks are elsewhere (lines 98+ and 320+ of dataRoot, and 407-680 of testData against 1254+).
  - `preferenceOrder.test.ts` becomes a **new add/add conflict**: the file is byte-identical on both sides at 0ec859f0e, and the one-line guard makes them differ. The merge-tree conflict count goes from 101 to 102.
- **feat/admin-content-editing, akita-ship-wip, feat/v2.18-contestant-production:** none of the files this plan touched.

**Restack note:**
- Resolve the `preferenceOrder.test.ts` add/add conflict by keeping this branch's guard line.
- After restacking voter-production-readiness, run `yarn typecheck`. That branch's data and matching specs (`preferenceOrderQuestion.test.ts`, `algorithms.test.ts` and the variant tests) are now type-checked and may surface new errors.
- admin-content-editing's dev-seed work does not affect these packages.

## Deviations from Plan

1. **[Rule 3] Extra compiler options in tsconfig.test.json.** The plan specified `noEmit`, `composite: false` and `rootDir`. The base config sets `emitDeclarationOnly: true`, which TypeScript rejects alongside `noEmit`. So `declaration`, `declarationMap` and `emitDeclarationOnly` are also set to false, matching the precedent in app-shared's `tsconfig.config.json`.
2. **Shared test data typed at its source.** The TS7053 errors in election.test.ts on `NOMINATION_COUNTS*` were fixed by typing the two constants in `testUtils/testData.ts`, not at each lookup. `testUtils` is excluded from the build, so `dist/` is unaffected.
3. **`Reflect.get` in dataRoot.test.ts.** It returns `any`, but the values go straight into `Array.isArray` and `typeof`, which is exactly what the test checks for names computed at runtime. No type mismatch is hidden.

## Known Stubs

None.

## Self-Check: PASSED

The eight `tsconfig.test.json` files exist. Commits 529bc05a4, c1ca0e494, 001db5c9e, e25cd7cb9, 77e4051c0 and d52cab6c5 are in `git log`. The todo is at `.planning/todos/completed/2026-08-23-package-tests-outside-tsconfig-include.md`.
