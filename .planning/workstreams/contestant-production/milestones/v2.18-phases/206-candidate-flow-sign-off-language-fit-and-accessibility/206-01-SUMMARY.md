---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 01
subsystem: e2e-tests
tags: [e2e, i18n, phone-width, geometry, I18N-11]
requires: []
provides:
  - "pageGeometry.expectNothingClipped(): the shared clipped-text step for every 320 px test of the phase"
  - "evidence/206-run-check.py: the run checker every later 206 plan's verify calls"
  - "tests/e2e-runs/206-db-check.sh (git-ignored)"
affects: [206-03, 206-04, contestant-entry-phone, contestant-identity-provider]
tech-stack:
  added: []
  patterns:
    - "clip step: scope = open dialog, else main, else body; (a) scrollWidth > clientWidth + 1, (b) text-node line rects (Range.getClientRects) beyond the viewport or the nearest ancestor with overflow-x not visible; first h1 within the viewport"
    - "clip plant applied inside the measuring step, after the page-width step has passed"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-run-check.py
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-01-runs.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-01-red.sh
  modified:
    - tests/tests/fixtures/shared/pageGeometry.fixture.ts
    - tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts
    - tests/tests/specs/perm/perm-contestant-nominations/phone.spec.ts
decisions:
  - "206-01: the clip step compares text lines with a clipping ancestor horizontally only (overflow-x); vertical clipping is not judged, so a scroll container's off-screen rows and collapsed panels are no false positives"
  - "206-01: the viewport width the clip step measures against is min(innerWidth, documentElement.clientWidth), because under a mobile descriptor innerWidth grows with the content"
  - "206-01: offenders are named `tag[data-testid=…]: <60 chars> (<reason>)`, the reason being `wider than its box`, `beyond the viewport` or `cut by <tag>`"
  - "206-01: the nominations-view phone tests also call the clip step (they measured only through contestantNominationsPage.expectFitsViewport), so all fifteen phone tests assert it"
metrics:
  duration: "about 2 h 25 min (three E2E runs of 41-47 min each)"
  completed: 2026-12-05
  tasks: 2
  files: 6
---

# Phase 206 Plan 01: The shared clipped-text step Summary

`pageGeometry.expectNothingClipped()` fails on any visible text in the open dialog or `main` that is wider than its box, or whose lines reach beyond the viewport or a horizontally clipping ancestor, naming each offender; the nomination editor delegates to it, all fifteen nominations phone tests (30 at two widths) assert it, a planted clip turned 35 of 36 selected tests red at that step, and `perm-contestant-nominations` is green at 164 (delta 0).

## What was done

- **Task 1** (`68501d02f`, `5bbe2e175`): the shared step in `pageGeometry.fixture.ts`, with TSDoc and a Surface line; `contestantNominationEditor.expectNothingClipped()` now calls `createPageGeometry(page).expectNothingClipped()` (name, TSDoc and Surface line kept); `phone.spec.ts` calls it after every page-width step: after each `pageGeometry.expectNoHorizontalOverflow()` (16) and each `contestantNominationsPage.expectFitsViewport()` (6). Every one of the 15 tests calls it. Titles unchanged (`--list` diff with line numbers stripped: empty). `yarn typecheck:tests`, eslint on the three files, prettier and `yarn assert:comment-hygiene` green.
- **Task 2** (`e485f321e`): `evidence/206-run-check.py` (standard library; generates `summary.json` through `e2e-evidence.mjs` when missing), tried on `209-full-2` (`--green` exit 0, `--red` exit 1) and on a scratch copy of `208.1-07-red` without `summary.json` (generated, then read; `--red` refused it for its 380 did-not-run tests). `tests/e2e-runs/206-db-check.sh` created from `209-db-check.sh`. The red script and the runs are recorded in `evidence/206-01-runs.md`.

## E2E

| Run | Command | Result |
|---|---|---|
| `tests/e2e-runs/206-01-red` (superseded) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/206-01-red.sh'` (run-dir `206-01-red`) | exit 1, 25 of 36 red at the clip step; 10 passes were the nominations-view tests that never reached the step (see Deviations) |
| `tests/e2e-runs/206-01-red-2` (`run-dir red`) | the same script, run-dir `206-01-red-2`: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-01-red-2 --no-db-reset --no-watch --project perm-contestant-nominations --grep "locales:|phone"` | exit 1, non-void; closure 613, 35 failed, 0 did not run; project 36 selected, 35 red at `pageGeometry.fixture.ts:185`, 1 legitimate pass (390 px constituency step: no line wider than 390 px under `nowrap`) |
| `tests/e2e-runs/206-01-perm-contestant-nominations` (`run-dir green`) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-01-perm-contestant-nominations --no-db-reset --no-watch --project perm-contestant-nominations'` | exit 0, non-void, restore ok; 741/741 in the closure; `perm-contestant-nominations` 164/164 |

`node tests/scripts/e2e-evidence.mjs <run-dir>` was run after each. The tree was clean (`git status --porcelain -- apps packages tests` empty) after each red run and at the start of the green run.

**Deltas against `209-full-2`:** `perm-contestant-nominations` 164 → 164 (0); every other project in the closure equal (0). Phase total so far +0. **Title pins:** none added, renamed or removed.

No clip was found on any nomination screen in en, fi, sv, da, et, fr or lb, so no layout fix was needed (the plan's note on a da/et/fr/lb defect did not arise). `admin-account-flows.spec.ts:161` did not recur (`admin-account-flows` 25/25 in the green closure).

## Contestant-dir check

Not applicable: this plan touches no file under `apps/frontend/src/routes/contestant/`, `lib/contexts/contestant/`, `lib/contestant/` or `lib/components/`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing coverage] Five nominations-view phone tests did not reach the clip step**
- **Found during:** Task 2, first red run (`206-01-red`)
- **Issue:** the plan's instruction "after each `expectNoHorizontalOverflow()` call" covered 10 of the 15 `phone.spec.ts` tests. The other five measure the page through `contestantNominationsPage.expectFitsViewport()`, so they never called the clip step and passed under the plant; the must-have says all fifteen assert nothing clipped.
- **Fix:** those tests take the `pageGeometry` fixture and call `pageGeometry.expectNothingClipped()` after `expectFitsViewport()` (also once in the "limits" test, which calls both). Titles unchanged. The red run was made again as `206-01-red-2`, where all ten turned red at the clip step.
- **Files modified:** `tests/tests/specs/perm/perm-contestant-nominations/phone.spec.ts`
- **Commit:** `5bbe2e175`

**2. [Plan wording] "fifteen phone tests" are 30 test instances**
- Each of the 15 `test()` calls runs at 320 and 390 px, so the project selects 30 `phone` tests plus 6 `locales:` tests (36) in the red run. Recorded as such; no change.

**3. [Design detail] Viewport width and vertical clipping**
- The step measures against `min(innerWidth, documentElement.clientWidth)` (the page-width step's own measure under a mobile descriptor) rather than `innerWidth` alone, and judges clipping ancestors horizontally only. A fixed-position element is kept although its `offsetParent` is `null`. Recorded as decisions above.

## Operator decisions

None. `206-OPERATOR-DECISIONS.md` was not created.

## Notes for later plans

- The checker is `python3 $P/evidence/206-run-check.py <evidence.md> <label> --green|--red [--project <name>=<count>]`. `--red` requires `didNotRun` 0, so a red step must not cascade (no serial describe broken mid-way, no failing setup).
- A targeted `--project perm-contestant-nominations` run takes 41-47 min here (closure 613 with `--grep`, 741 without); `--grep` does not shrink the dependency closure.
- Apply the plant only inside `expectNothingClipped` (as `206-01-red.sh` does), so the page-width step on the line before runs unplanted and the failure lands on the clip step.
- A test that measures through a page fixture's own fit step (like `contestantNominationsPage.expectFitsViewport()`) needs its own `pageGeometry.expectNothingClipped()` call; plans 03 and 04 should check every fit test reaches the step.
- Offender text for the nominations view's description paragraphs is long under `nowrap`; any real clip will be named `… (beyond the viewport)` or `… (cut by <tag>)`.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/fixtures/shared/pageGeometry.fixture.ts (expectNothingClipped ×2, getClientRects ×1, overflowX ×2)
- FOUND: tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts (delegates; old body gone)
- FOUND: evidence/206-run-check.py, evidence/206-01-runs.md, evidence/206-01-red.sh
- FOUND commits: 68501d02f, 5bbe2e175, e485f321e
- `206-run-check.py … red --red`: PASS; `… green --green --project perm-contestant-nominations=164`: PASS
