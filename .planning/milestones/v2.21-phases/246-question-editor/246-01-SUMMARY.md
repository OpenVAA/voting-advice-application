---
phase: 246-question-editor
plan: 01
subsystem: admin-content / i18n, phase tooling
tags: [i18n, catalogue, e2e-baseline, migration-number]
requires: []
provides:
  - "adminApp.questions.editor.* catalogue (126 keys) in seven locales, typed in TranslationKey"
  - "phase scripts e2e-hold.sh, applied-gate.sh, project-pins.mjs, measure.mjs bound to /home/user/voting-advice-application"
  - "E2E baseline 245-full (1088/1088, 140 projects) at tests/e2e-runs/245-full"
  - "Migration: 00037 reserved on evidence"
affects: [246-02 … 246-15]
tech-stack:
  added: []
  patterns: ["inlang declarations/selectors/match plurals, =0/=1/* with final all-* variant"]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/scripts/e2e-hold.sh
    - .planning/workstreams/admin-content/phases/246-question-editor/scripts/applied-gate.sh
    - .planning/workstreams/admin-content/phases/246-question-editor/scripts/project-pins.mjs
    - .planning/workstreams/admin-content/phases/246-question-editor/scripts/measure.mjs
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-baseline.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-numbers.md
  modified:
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.questions.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "Phase 246 takes migration 00037 (free on HEAD, origin/feat/admin-content-editing, origin/akita-ship-wip, origin/feat/voter-production-readiness); no new OV code; pgTAP file 83 is rewritten, not added"
  - "UI-SPEC deviation: editor.errors.rangeEmpty and editor.errors.scaleFlat added; number range is lowest < highest, and an ordinal scale needs two distinct values"
  - "editor.confirm.counts uses the full 3x3 candidates x parties variant grid (=0, =1, * on each), last variant candidates=*, parties=*"
metrics:
  duration: ~25 min
  completed: 2026-12-14
  tasks: 2
  files: 14
---

# Phase 246 Plan 01: Phase scripts, baseline and editor catalogue Summary

This plan sets up the phase. The E2E hold, applied-version gate, project-pins and bundle scripts are now bound to the main checkout. The baseline is `245-full` (1088/1088). Migration `00037` is checked and free on all four refs. The full `adminApp.questions.editor.*` catalogue (126 keys) is in all seven locales and typed in `TranslationKey`.

## Task 1 — Scripts, baseline, number check (`5b4e8487c`)

- **Scripts.** Copied from `P245/scripts/` with only the bound paths changed:
  - `WT=/home/user/voting-advice-application` in `e2e-hold.sh`.
  - `245-applied-versions.txt` became `246-applied-versions.txt`, and the 245 phase path became `246-question-editor`, in `e2e-hold.sh` and `applied-gate.sh`.
  - `DEFAULT_BASELINE='/home/user/voting-advice-application/tests/e2e-runs/245-full'` in `project-pins.mjs`.
  - `measure.mjs` is unchanged.
  - Both shell scripts pass `bash -n`, both mjs files pass `node --check`, and `wt-245` occurs 0 times in each script.
- **Baseline.** `tests/e2e-runs/245-full` was copied with `cp -a` from `/home/user/wt-245` and is git-ignored. Its run HEAD is `fc16f81ce` with wrapper exit 0, and it is not void. `counts`: 1088 total, 1088 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. It has 140 projects, each with its own generated line in `246-baseline.md`. The two projects this phase changes are `admin-questions` (42) and `admin-a11y-scan` (16).
- **Numbers.** All three refs were fetched; none was absent.

  | Ref | Hash | Highest migration | Highest pgTAP file | OV codes |
  |---|---|---|---|---|
  | HEAD | `8d9600367` | 00036 | 83 | OV001…OV013 |
  | origin/feat/admin-content-editing | `8d9600367` | 00036 | 83 | OV001…OV013 |
  | origin/akita-ship-wip | `6896a4cbf` | 00032 | 79 | OV001…OV010 |
  | origin/feat/voter-production-readiness | `161a37952` | 00027 | 77 | OV001…OV010 |

  Phase 247 has not appended a migration yet. `246-numbers.md` carries `Migration: 00037` and the coordination line with Phase 247.

## Task 2 — Editor catalogue (`73ce1d01b`)

- The 126 keys under `editor.*` in da, en, et, fi, fr, lb and sv are:
  - every key of UI-SPEC § New messages;
  - plus `errors.rangeEmpty` ("The lowest and highest value must differ.") and `errors.scaleFlat` ("Give the choices at least two different values.").
- **Plurals:**
  - `typeAnsweredHint` selects on `total`, with variants `=0`, `=1` and `*`.
  - `changes.choiceAdded` selects on `count`, with variants `=0`, `=1` ("A choice is added.") and `*`.
  - `confirm.counts` selects on both `candidates` and `parties`, with 9 variants; the last is `candidates=*, parties=*`.
  - Declarations, selectors and variant keys are identical in every locale.
- The da, et, fi, fr, lb and sv texts are executor drafts and need the project's usual native review.
- No non-en string equals its en string. The only shared string is `{category} ({type})`, which is placeholders only and is exempt by the test's own rule, so no allowlist entries were added.
- **`translationKey.ts`:** the diff adds 126 lines, all `adminApp.questions.editor.*` (0 other lines). `adminApp.common.json` and `adminApp.import.json` were not touched (count 0).
- **Gate exits:**
  - `yarn assert:i18n-catalog-namespaces`: 0 (1476 keys, 0 violations).
  - `npx vitest run src/lib/i18n`: 0 (8 files, 3644 tests).
  - `yarn workspace @openvaa/frontend check`: 0 (0 errors, 0 warnings).
  - `prettier --check` on the seven files and `translationKey.ts`: 0.
  - `paraglide:compile`: 0.
- **No E2E run.** No route, spec or fixture changed, and no key is rendered yet (245-01 precedent). Every project delta against `245-full` is 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Stale `@openvaa/app-shared` build**
- **Found during:** Task 2, the first `paraglide:compile` and i18n test run.
- **Issue:** `paraglide.options.ts` could not import `defaultLocaleCode`, because the checkout's app-shared `dist` was older than its source. As a result, 3 i18n test files failed to load.
- **Fix:** `yarn build --filter=@openvaa/app-shared` (a turbo cache restore); then the compile and all tests passed. No source file changed.

**2. [Rule 1 - Bug] The plan's Task 2 verify one-liner cannot pass as written**
- **Issue:** It reads `.editor` at the file's top level, but the keys live under `adminApp.questions`. Its recursive `keys` also returns a joined string, so `.map` throws on recursion.
- **Fix:** I ran a corrected equivalent. It unwraps the namespace, recurses on arrays and joins once at the end. It also checks plural declarations, selectors and variant keys across locales. Result: parity ok, 126 keys. The plan file was not edited; later plans that copy this one-liner need the same correction.

### Plan precision
- **Plural =0 variants.** The UI-SPEC gives one en text for each plural message. I wrote the `=0` and `=1` texts myself:
  - `typeAnsweredHint=0` is "No answers are stored yet."
  - `changes.choiceAdded=0` is "No choice is added."
  - In `confirm.counts`, "no answers" and "none" fill the zero slots.

## Known Stubs

None. The catalogue is not rendered yet by design; plans 246-02 onwards render it.

## Self-Check: PASSED

- FOUND: all four scripts, `246-baseline.md`, `246-numbers.md`, `tests/e2e-runs/245-full/summary.json`, the seven catalogue files.
- FOUND: commits `5b4e8487c` and `73ce1d01b` on `origin/feat/admin-content-editing`.
