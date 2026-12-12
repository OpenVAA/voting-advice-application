---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 07
subsystem: password-validation
tags: [a11y, password, browser-suggestions, A11Y-13, tdd]
requires:
  - "apps/frontend/src/lib/utils/password-validation/passwordValidation.ts (validatePasswordDetails, the rule list)"
provides:
  - "passwordSuggestionShapes.ts: CharacterShape, SuggestionShape, SittingOutcome, Sitting, RECORDED_SHAPES (empty), SITTING (null), PublicDescribedShape, PUBLIC_DESCRIBED_SHAPES, witnessOf"
  - "passwordSuggestions.test.ts: faithful-witness grid, pinned verdicts on the public shapes, the recorded-shapes test, the sitting guard proven on synthetic sittings"
affects: [206-10, 206-11]
tech-stack:
  added: []
  patterns:
    - "shape witness: a deterministic password cycling through the present classes from alphabets of letters absent from the address, so a witness never contains two consecutive characters of it"
    - "the completeness guard is a pure function in the test, run on the real record and on synthetic complete and broken sittings"
key-files:
  created:
    - apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts
    - apps/frontend/src/lib/utils/password-validation/passwordSuggestions.test.ts
  modified: []
decisions:
  - "206-07: witnessOf refuses a symbol-only shape with a single symbol character (its only witness is one run of four), so the grid gives the symbol-only subset the symbols '-_'"
  - "206-07: the sitting guard matches the required browsers by the start of `source` (`Chrome …`, `Firefox …`, `Safari …`, kind 'browser'); every manager named in the sitting must have an outcome on both surfaces, and at least one manager must be named"
metrics:
  duration: "about 15 min"
  completed: 2026-12-05
  tasks: 2
  files: 2
---

# Phase 206 Plan 07: Browser-suggested password shape harness Summary

A data module of browser- and manager-suggested password shapes (length, classes, symbol set, source; never a password) with a faithful witness generator, pinned verdicts on the three publicly described shapes (Safari 20 with `-` passes, Chrome 15 without a symbol fails `symbol` only, Firefox 15 with all classes passes), the recorded-shapes test, and a guard that is red once `SITTING` is set incompletely.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `cb6050d77` | test(206-07): browser-suggested password shapes and their witness |
| 1 (hygiene) | `dbf07137f` | style(206-07): one line per comment paragraph in the shapes module |
| 2 | `b87325efc` | test(206-07): the rule list over browser-suggested shapes, with the sitting guard |

## TDD record

**Task 1 RED** (test file before the module), `yarn workspace @openvaa/frontend vitest run src/lib/utils/password-validation`, exit 1:

```
 FAIL  src/lib/utils/password-validation/passwordSuggestions.test.ts [ src/lib/utils/password-validation/passwordSuggestions.test.ts ]
Error: Failed to resolve import "./passwordSuggestionShapes" from "src/lib/utils/password-validation/passwordSuggestions.test.ts". Does the file exist?
 Test Files  1 failed | 1 passed (2)
      Tests  16 passed (16)
```

**Task 1 GREEN**, same command, exit 0:

```
 Test Files  2 passed (2)
      Tests  137 passed (137)
```

(121 new: 115 grid shapes over lengths 8, 12, 15, 20, 64 and all 15 class subsets, symbol subsets twice with default/`-_` and `_.~` symbols; grid coverage, determinism and four refusal tests.)

**Task 2 RED** (assertions written before `failingEnforcedRules`, `sittingProblems`, `completeSitting`, `completeShapes`), exit 1:

```
     × Safari / iCloud Keychain, 20 characters
     × Chrome, 15 characters
     × Firefox, 15 characters
     × a complete sitting has no problems
     … (9 in all)
ReferenceError: failingEnforcedRules is not defined
ReferenceError: sittingProblems is not defined
ReferenceError: completeSitting is not defined
ReferenceError: completeShapes is not defined
 FAIL  … > every recorded browser suggestion passes the rule list
Error: No test found in suite every recorded browser suggestion passes the rule list
      Tests  9 failed | 138 passed (147)
```

**Task 2 GREEN**, `yarn workspace @openvaa/frontend vitest run src/lib/utils/password-validation src/lib/components/passwordSetter`, exit 0:

```
 Test Files  3 passed (3)
      Tests  184 passed (184)
```

**Mutation check** (Chrome's `expectedToday` set to `true` in `passwordSuggestionShapes.ts`, run, file restored from a copy; `git diff --quiet` on the file afterwards):

```
     × Chrome, 15 characters 6ms
 FAIL  src/lib/utils/password-validation/passwordSuggestions.test.ts > verdicts on the publicly described shapes > Chrome, 15 characters
AssertionError: expected false to be true // Object.is equality
      Tests  1 failed | 147 passed (148)
```

## Checks

- `vitest run src/lib/utils/password-validation src/lib/components/passwordSetter`: 184 passed.
- `yarn workspace @openvaa/frontend typecheck`: 2638 files, 0 errors, 0 warnings.
- `eslint src/lib/utils/password-validation/` clean; `prettier --check` clean.
- `yarn assert:comment-hygiene`: 0 violations (after `dbf07137f`, see deviations).
- Acceptance greps: `export const RECORDED_SHAPES` 1, `export function witnessOf` 1, `export const SITTING` 1; `describe(` 4; `password: '|suggested: '` 0; no non-test importer of `passwordSuggestionShapes`.
- `git status --porcelain -- apps packages tests`: empty.

## E2E

None. The module is imported only by its unit test, so no served route or helper changes (the plan's objective states no E2E run). Per-project deltas against `209-full-2`: all 0; the phase reference stays 1016 (+43). No title added, renamed or removed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Empty `test.each` fails the suite in vitest 5**
- **Found during:** Task 2 RED.
- **Issue:** `describe('every recorded browser suggestion passes the rule list')` with only `test.each(RECORDED_SHAPES)` over an empty array errors "No test found in suite", so the harness is not a no-op while empty.
- **Fix:** the describe also holds `every recorded shape has a witness` (each row must be buildable), which always runs.
- **Commit:** `b87325efc`.

**2. [Rule 3 - Blocking] Comment hygiene on wrapped TSDoc**
- **Found during:** Task 2 verify. Task 1's verify ran the guard before the new file was tracked, so it scanned 2806 files and passed; once tracked, the module's wrapped TSDoc lines broke rule 2 (forced line break).
- **Fix:** each comment paragraph on one line; separate commit `dbf07137f`, since task 1's commit was already made.

**3. [Rule 1 - Design] Symbol-only shape with one symbol character**
- A symbol-only witness from `-` alone is a run of four for any length of 4 or more, so the plan's grid with default `-` for that subset is unsatisfiable. `witnessOf` refuses it (tested), and the grid gives the symbol-only subset `-_`; every other subset uses the default `-`. Added an explicit `CharacterShape` type (length, classes, symbols) that `SuggestionShape` and `PublicDescribedShape` extend, so `witnessOf` takes the character part only.

## Operator decisions

None.

## Bookkeeping

- A11Y-13 stays Pending in REQUIREMENTS.md: `requirements.mark-complete` was run and reverted, since the requirement is met only once the sitting (206-10) records the shapes.
- `roadmap.update-plan-progress` overwrote the 206 coverage row; restored. `state.update-progress` dropped `completed_phases` to 13 and the percent to 81; restored to 14 and 87 (92 of 106 plans). The plan counter now reads 6 done (01-05, 07), with 206-06 next.

## Notes for later plans

- **206-10 (sitting):** record per source and surface: `source` with version and OS (`Chrome 131 (macOS 15)`), `length`, `classes`, `symbols` (the symbol characters seen), `recordedOn`. Fill `SITTING` with one `SittingOutcome` per browser (Chrome, Firefox, Safari; `source` must start with the browser name) and per manager on both surfaces. A manager not used gets `{ finding: 'F-nn' }`. Every `'passes'` outcome needs exactly one `RECORDED_SHAPES` row with the identical `source` string and the sitting's date.
- **Gap round:** a failing shape stays a finding; it becomes a `RECORDED_SHAPES` row together with the rule change, red first. A rule change also changes `PUBLIC_DESCRIBED_SHAPES` verdicts (the Chrome row pins `symbol` failing today), and `PasswordSetter`'s `passwordrules` follows the rule keys.

## Known Stubs

`RECORDED_SHAPES = []` and `SITTING = null` are intentional: the sitting (206-10) fills them, and the guard keeps the array empty until `SITTING` is set.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts
- FOUND: apps/frontend/src/lib/utils/password-validation/passwordSuggestions.test.ts
- FOUND: cb6050d77, dbf07137f, b87325efc
