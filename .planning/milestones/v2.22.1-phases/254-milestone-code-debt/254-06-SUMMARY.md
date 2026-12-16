---
phase: 254-milestone-code-debt
plan: 06
subsystem: dev-seed templates
tags: [dev-seed, templates, dates, external-id, namespace]
requires: [254-05]
provides:
  - "SEED_ELECTION_DATE ('2027-06-15') and seedElectionDate(refDate), derived from SEED_REF_DATE at a fixed 165-day offset, exported from ctx.ts and src/index.ts"
  - "every hand-authored election_date of the built-in templates reads SEED_ELECTION_DATE (28 sites, 18 files)"
  - "generated date answers are an adult's date of birth, 18 to 80 years before the run's refDate"
  - "the default template's constituencies carry semantic ids outside ConstituenciesGenerator's con_NN namespace"
  - "two guard tests over BUILT_IN_TEMPLATES: seedDates and fixedIdNamespace"
affects: [254-07, 254-13]
tech-stack:
  added: []
  patterns: ["a fixed row's date derived from the seed anchor through one exported constant"]
key-files:
  created:
    - packages/dev-seed/tests/templates/seedDates.test.ts
    - packages/dev-seed/tests/templates/fixedIdNamespace.test.ts
  modified:
    - packages/dev-seed/src/ctx.ts
    - packages/dev-seed/src/index.ts
    - packages/dev-seed/src/emitters/answers.ts
    - packages/dev-seed/src/templates/default.ts
    - packages/dev-seed/src/templates/_helpers/buildMinimal.ts
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/src/templates/defaults/alliances-override.ts
    - packages/dev-seed/src/templates/defaults/nominations-override.ts
    - "packages/dev-seed/src/templates/e2e/perm/*.ts (15 files)"
    - packages/dev-seed/tests/emitters/answers.test.ts
    - packages/dev-seed/tests/templates/default.test.ts
    - .planning/todos/pending/2026-08-28-dev-seed-hardcoded-election-date-is-in-the-past.md
    - .planning/todos/pending/2026-08-24-external-id-namespace-collision-con-prefix.md
decisions:
  - "SEED_ELECTION_DATE is fixed at module load; a template with its own refDate does not move its fixed rows and can call seedElectionDate(refDate) itself"
  - "The constituency slugs follow the row names: con_uudenmaa_north, con_uudenmaa_south, con_varsinais_suomi, con_satakunta_east, con_pirkanmaa"
  - "fixedIdNamespace guards the constituency collection only; a hand check over all ten generator typecodes found no other hand-authored id in a generator namespace"
requirements-completed: [SC-2, SC-6]
metrics:
  duration: "~75 min (code ~20 min, the targeted chain 54.6 min)"
  completed: 2026-12-14
---

# Phase 254 Plan 06: dev-seed dates and constituency ids Summary

**Every hand-authored election date now comes from `SEED_ELECTION_DATE`. That constant is `'2027-06-15'`, derived from `SEED_REF_DATE`. A generated date answer is now an adult's date of birth relative to `refDate`. The default template's five constituencies have semantic ids, out of the generator's `con_NN` namespace, in the same order. Both guard tests were red first. The default pipeline's output is byte-identical under the id mapping. The `perm-closed-project` chain is green, 1034/1034, with zero deltas.**

## Tasks

| Task | Commit | Proof |
|------|--------|-------|
| 1 RED | `19b737444` test: anchored election dates and adult birth dates | `seedDates.test.ts`: 3/3 failed. The constant was `undefined`, and 46 fixed election rows were off the anchor (the 28 literal sites, multiplied through `buildMinimal`). The new `answers.test.ts` case failed with 100/100 date answers days before refDate, e.g. `2026-12-31T08:59:19.892Z`. |
| 1 GREEN | `7d4f25b14` feat: anchor election dates and date answers | dev-seed unit: 83 files, 1370 tests passed. `typecheck` exit 0. `grep -rn "election_date: '20" packages/dev-seed/src` returns 0. No determinism or snapshot test changed: none pinned a generated date. |
| 1 todo | `34b1e00e3` docs: the resolution note on the dates todo | |
| 2 RED | `5ccac1937` test: constituency ids in the generator namespace | `fixedIdNamespace.test.ts`: `default: con_01` … `con_05` (1 failed). The order case passed. |
| 2 GREEN | `2c64ca5c5` fix: semantic constituency ids | dev-seed unit: 84 files, 1372 tests passed. `git grep -n "con_0[1-5]" -- ':!.planning'` returns 0. Strand proof below. |
| 2 todo | `86d04d1e6` docs: the resolution note on the `con_` todo | |
| 3 | this SUMMARY | `yarn format:check` 0 and `yarn lint:check` 0 after the last code commit. `yarn build` 0. The chain run is below. |

## Task 1: dates

- `ctx.ts` has a private `ELECTION_DAY_OFFSET = 165`. It exports `seedElectionDate(refDate)`, which returns an ISO date string, the column's shape, and `SEED_ELECTION_DATE = seedElectionDate(SEED_REF_DATE)`. Its TSDoc says a template that sets its own `refDate` does not move its fixed rows.
- Each of the 18 template files changed only the literal on each `election_date` line and gained one import line, `import { SEED_ELECTION_DATE } from '<relative>/ctx'`. ESLint placed the import within the existing import block. There was no reformatting and no reordering.
- `answers.ts`: the `date` branch draws `faker.date.birthdate({ mode: 'age', min: 18, max: 80, refDate }).toISOString()`. The format is unchanged (an ISO timestamp), and the TSDoc is updated. No built-in template emits a generated date answer today, because `e2e/base`'s only date question is pre-answered `'1980-06-15'`. So the seeded data's only visible change is the election date.

## Task 2: constituency ids

- `con_01`..`con_05` became `con_uudenmaa_north`, `con_uudenmaa_south`, `con_varsinais_suomi`, `con_satakunta_east` and `con_pirkanmaa`, in the same rows and the same order.
- The header's idiom paragraph now gives the reason: the generator's counter starts at 0 whatever `fixed[]` rows the collection holds.
- The comments in `alliances-override.ts` (1) and `nominations-override.ts` (3) name the new ids.
- `ALLIANCE_MEMBERSHIP` keys on organizations, so it was unaffected. Before the change, `con_0[1-5]` had 5 by-value hits (the rows) and 4 comment hits. After the change it has 0.
- **Strand proof.** The default template ran through `runPipeline(defaultTemplate, defaultOverrides)` in memory before and after the rename.
  - The output has 1 election, 1 group, 5 constituencies, 8 organizations, 2 alliances, 5 categories, 29 questions, 327 candidates, 377 nominations and 1 settings row.
  - The before-JSON with the five `seed_con_0N` ids text-substituted is byte-identical to the after-JSON (SHA-256 `3e2c7d1a…8655`). The derived nomination ids (`seed_nom_alliance_L_seed_con_…`, `seed_nom_org_…_seed_con_…`) moved with their constituencies, and no row is stranded.
- **Widened by hand** to the other generators' typecodes (`alliance_`, `cand_`, `cg_`, `election_`, `faction_`, `nom_cand_`, `org_`, `cat_`, `q_`): no built-in template authors an id in any of their namespaces. Nothing to record beyond `con_`.

## Rendered date and visual baselines

- **Info page:** checked during the run, while the base project was seeded, through the wrapper's dev server at `http://localhost:5273/info` with headless Chromium. `voter-info-election-list` reads: "[el-reg] Regional Election — The election date is 06/15/2027. [el-mun] Municipal Election — The election date is 06/15/2027." The SSR payload carries `"election_date":"2027-06-15"` for both elections.
- **Visual baselines:** `visual-regression` screenshots the voter results page and the contestant preview. Neither reads an election's date: the only `.date` render of an election in `apps/frontend/src` is `routes/(voters)/info/+page.svelte:48`. The contestant preview shows the base candidate's date-of-birth answer, which is pre-answered and unchanged. So the baselines are unaffected.

## E2E (D-15, D-16, D-16a)

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Duration |
|-----|------|------|-------|--------|--------|-------|---------|-------------|----------|
| `tests/e2e-runs/254-06-perm-closed-project` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 54.6 min (Playwright 3275 s); restore ok |

The plan's D-16a verify loop printed VERIFY-OK.

**Deltas against 253-final, plus the zero deltas of 254-01 to 254-05:**
- 139 projects in each run, and every project's total is equal: **delta 0**.
- Test identities (project, file, suite path, title) from `results.json`: 1034 in each run. None is only in `253-final` and none is only in this run, so **no title pins changed**.
- The running expectation stays at 1034 tests in 139 projects.

## Files shared with other branches (D-14, the restack checklist)

Measured now with `git diff --name-only origin/akita-ship-wip...origin/<branch> -- packages/dev-seed/src packages/dev-seed/tests`. v2.21 and multi-tenant share no file with this plan. v2.20 (`feat/voter-production-readiness`) shares six:
- `packages/dev-seed/src/templates/default.ts`: the `election_date` line, the import, the five constituency ids and the idiom paragraph. v2.20's hunks are the question and category counts and the info category.
- `packages/dev-seed/src/templates/_helpers/buildMinimal.ts`: the `election_date` line and the import.
- `packages/dev-seed/src/templates/e2e/base.ts`: two `election_date` lines and the import.
- `packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts`: the `election_date` line and the import.
- `packages/dev-seed/src/emitters/answers.ts`: the `date` branch and its TSDoc line. v2.20's three-dot diff shows the ranking and `getCustomDataBounds` hunks, which this branch already holds.
- `packages/dev-seed/tests/emitters/answers.test.ts`: the appended date-of-birth `describe`.

v2.20 also adds `e2e/perm/perm-branding.ts`. It is built by `buildMinimal`, so it takes the anchored date with no edit, and `seedDates.test.ts` covers it once it is registered. On a restack, re-run `grep -rn "election_date: '20" packages/dev-seed/src` and `git grep -n "con_0[1-5]" -- packages` to catch any literal a branch adds.

## Deviations from Plan

**1. [Rule 1 - Bug] `default.test.ts` Test 31 pinned the colliding form**
- **Found during:** Task 2 GREEN.
- **Issue:** Test 31 asserted `^seed_con_\d{2}$`, which is the generator's form and the defect this plan removes.
- **Fix:** It now asserts the `con_` typecode with a semantic discriminator (`^seed_con_[a-z]+(_[a-z]+)*$`), and it keeps its `c_0N` negative.
- **Commit:** `2c64ca5c5`.

**2. [Plan detail] `seedElectionDate(refDate)` is exported beside the constant**
- The derivation is a function, so the test can show that the date moves with the anchor by the same offset. It also gives a template that sets its own `refDate` a way to follow it. The constant is still the one value every template reads.

**3. [Plan detail] The default template's election name still says "2026"**
- `'OpenVAA Demo Parliamentary Election 2026'` / `'Demo 2026'` now sits beside a 2027 date. It was left as it is, under D-14's minimal touch, since the plan changes only the date literal on each line. Renaming the display string is a one-line follow-up if wanted.

No Rule 4 decision was needed, and there were no auth gates.

## Known Stubs

None.

## Threat model

- T-254-13 is mitigated by `fixedIdNamespace.test.ts`.
- T-254-14 is mitigated by the determinism tests (unchanged, green) and the strand proof.

No new surface.

## Self-Check: PASSED

- `packages/dev-seed/tests/templates/seedDates.test.ts`, `fixedIdNamespace.test.ts` and this SUMMARY exist.
- Commits `19b737444`, `7d4f25b14`, `34b1e00e3`, `5ccac1937`, `2c64ca5c5` and `86d04d1e6` are in `git log`.
- `tests/e2e-runs/254-06-perm-closed-project` passes the D-16a check. The directory is git-ignored and kept on disk.
