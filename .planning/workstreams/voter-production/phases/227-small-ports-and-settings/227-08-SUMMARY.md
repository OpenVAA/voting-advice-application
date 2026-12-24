---
phase: 227-small-ports-and-settings
plan: 08
subsystem: E2E (voter election picker, missing nominations)
tags: [e2e, nominations, election-picker, few-candidates, throwaway]
requires: [227-06, 227-07]
provides:
  - "perm-missing-nominations dataset: three elections, el-2 without nominations"
  - "canonical perm-missing-nominations spec: two tests (picker with a disabled empty election; deep link to the 'some' modal and results without an election picker)"
  - "testIds.voter.elections.optionUnavailable"
  - "parked throwaway: throwaway/227-elections-nominations.throwaway.spec.ts (auto-skip with one election nominated; few-candidates note on the election picker)"
  - "CONTESTANT_HOME_SHOWN_TIMEOUT in tests/tests/helpers/timeouts.ts"
affects: [227-09, 227-10, 227-11]
key-files:
  created:
    - .planning/workstreams/voter-production/phases/227-small-ports-and-settings/throwaway/227-elections-nominations.throwaway.spec.ts
  modified:
    - packages/dev-seed/src/templates/e2e/perm/perm-missing-nominations.ts
    - packages/dev-seed/src/templates/_helpers/buildMinimal.ts
    - tests/tests/specs/perm/perm-missing-nominations.spec.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/helpers/timeouts.ts
    - tests/tests/helpers/index.ts
    - tests/tests/fixtures/contestant/contestantEntityPages.fixture.ts
decisions:
  - "The disabled option's note is checked through the checkbox's accessible description (`toHaveAccessibleDescription`), which proves the `aria-describedby` relation without reading attributes"
  - "The URL's selected elections are read from both serializations: one value is `electionId=`, several are `electionId[i]=`"
  - "The contestant home's status message waits two server answers (document, then data) instead of one slow page"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 08: perm-missing-nominations rewritten for elections without nominations Summary

The canonical `perm-missing-nominations` dataset now has three elections over one constituency group with one constituency. It has one candidate of one party, nominated in el-1 and el-3, and el-2 has no nominations. The spec proves D-03 in a browser:

- **Test 1:** the picker lists `[EL1]`, `[EL2]` and `[EL3]` in order. el-2 is disabled and unchecked, and its checkbox's accessible description is "No candidates yet". el-1 and el-3 are checked. Axe passes on the picker. Continue reaches the questions with `electionId` holding el-1 and el-3, and no missing-nominations modal opens.
- **Test 2:** a deep link `/results?electionId=<el-1>&electionId=<el-2>&constituencyId=<co>` shows the modal's 'some' variant, with `[EL2]` alone marked "(not available)". After Continue, the results show el-1's list with no election picker.

The throwaway proves two more things on the same dataset. With el-3's nominations unconfirmed, Start goes past the picker with `electionId=<el-1>` alone, and the results show no election picker. With `fewNominationsWarning: { thresholds: { candidate: 2 }, showIn: ['picker'] }`, el-1 and el-3 carry the few-candidates note, el-2 does not, the checkboxes are described by the note, and axe passes. The throwaway was red and then green with the canonical spec. It is parked under the phase's `throwaway/`.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Rewrite the canonical spec and template, write the throwaway, run red against the old behaviour | (red runs only; the rewrite is committed with task 2) |
| 2 | Green on the new behaviour, commit the canonical rewrite, park the throwaway | 02cfafaea, a94540326 |
| - | Fix found in the green run: the contestant home's readiness budget | fc6925984 |

## Red run: what was restored

`BASE=21890188dcfc8af43abb04c2c532e1f85ec669ce`. The full set from the plan was restored into the worktree only, with `git restore --source="$BASE" --worktree`, and nothing was staged (`git diff --cached --quiet` held). The set was:

- `apps/frontend/src/routes/(voters)/elections/`, whose two unit-test files were removed by the restore because they do not exist at BASE
- `apps/frontend/src/lib/components/electionSelector/`, likewise including its test file
- the three results files: the election-tab `+layout.svelte`, the entity-tab `+layout.svelte` and the leaf `+page.svelte`

The dev server compiled the restored files without errors, so the set was not narrowed. Afterwards `git restore --worktree` put back the same paths. Then `git status --short apps` was empty, and nothing was staged.

Failing assertions in `227-pmn-red-2`, the red run of record. All four fail at the designed assertion:

| Test | Failing line |
|------|--------------|
| the empty election is listed disabled with its note and Continue opens no modal | `await expect(options.nth(1)).toBeDisabled();`: el-2 is enabled |
| a deep link with the empty election shows the some-variant modal and no election tabs | `await expect(page.getByTestId(testIds.voter.results.electionAccordion)).toHaveCount(0);`: the count is 1 |
| 227 throwaway: with one election nominated the election picker is skipped | `expectLandedOn(page, /\/questions/)`: the page stayed on `/elections` |
| 227 throwaway: the election picker shows the few-candidates note | `await expect(selector.getByTestId(FEW_WARNING)).toHaveCount(2);`: no warning |

## Run table

Every run was `--project perm-missing-nominations` (the chain anchor and chain entries 1-15, 494 tests with the widening). No run was void, and no database reset was needed.

| Run dir | Tree | Exit | Void | Passed | Failed | Did not run | perm-missing-nominations | Verdict |
|---------|------|------|------|--------|--------|-------------|--------------------------|---------|
| 227-pmn-red | old picker and results (restored) | 1 | no | 490 | 4 | 0 | 0 of 4 | All four designed titles failed (`e2e_check.py red` passes). Two of them failed on a spec defect, not at the designed assertion (deviation 1), so the run was repeated |
| 227-pmn-red-2 | old picker and results (restored) | 1 | no | 490 | 4 | 0 | 0 of 4 | **Red of record.** Exactly the four designed titles, each at its designed assertion. `e2e_check.py red` passes |
| 227-pmn | HEAD | 1 | no | 493 | 1 | 0 | 3 of 4 | Canonical test 1 failed on a spec defect in reading the URL (deviation 2) |
| 227-pmn-2 | HEAD + spec fix | 1 | no | 401 | 1 | 92 | 0 (did not run) | `contestant-entity-selection` failed on a readiness timeout (deviation 3), and the perm chain behind it did not run |
| 227-pmn-3 | HEAD + fc6925984 | 0 | no | 494 | 0 | 0 | 4 of 4 | **Green of record.** `e2e_check.py green … 226-throwaway '{"perm-missing-nominations": 4}'` passes |

### Counts and deltas against `226-throwaway`

In `227-pmn-3`, every project's passed count equals its count in `226-throwaway/results.json` (595 there, including the projects this run does not pull). The exception is `perm-missing-nominations`:

| Project | 227-pmn-3 | Baseline | Delta |
|---------|-----------|----------|-------|
| perm-missing-nominations (canonical) | 2 | 1 | +1 |
| perm-missing-nominations (throwaway, widened in this run only) | 2 | 0 | not counted after parking |
| every other project in the run (34, plus the data setups and teardowns) | = baseline | | 0 |

- **Title pins:** the canonical title `voter selects both elections → missing-nominations modal shows el-2 as not-available` is removed. Two titles replace it: `the empty election is listed disabled with its note and Continue opens no modal` and `a deep link with the empty election shows the some-variant modal and no election tabs`.
- **Net suite delta after parking:** +1 test, in `perm-missing-nominations`.

## Known-red window: closed

The window opened at 140afc002 (227-06), when the elections load began skipping the picker, and the canonical spec still asserted the old behaviour. It is closed by 02cfafaea. In `227-pmn-3`, the rewritten canonical spec passes on HEAD, and every other project in the run passes at its baseline count.

## Deviations from Plan

1. **[Rule 1 - Bug, spec] The picker's container test id.** The first red run found that `elections/+page.svelte` passes `data-testid="voter-elections-list"` to `ElectionSelector`. This replaces the component's own `election-selector` id, both before and after 227-06. Scoped to `testIds.voter.elections.selector`, the label locator found nothing, so canonical test 1 and throwaway (b) failed on the label list instead of their designed assertions. Both specs now scope to `testIds.voter.elections.list`. The red run was repeated as `227-pmn-red-2`.
2. **[Rule 1 - Bug, spec] The URL's selected elections.** The route builder writes one election as `electionId=<id>` and several as `electionId[0]=…&electionId[1]=…`, so `searchParams.getAll('electionId')` read nothing for two elections. The canonical spec reads both forms. The throwaway asserts the single `electionId` entry. The red evidence is unaffected, because canonical test 1 failed at `toBeDisabled()`, which comes before this line.
3. **[Rule 3 - Blocking] `contestant-entity-selection` failed once on a readiness budget.** This happened in `227-pmn-2`. The test is "…a Log out in another tab withdraws the count of a closed tab, so a sign-in after it keeps the session", and it passed in the four other runs. The trace shows the cause. The second tab's document load of the entity home got its document at 1241.2 s. Its first client data request went out at 1250.7 s, 9.5 s later, spent on the browser loading and running the page's modules on a 4-CPU host at three workers (psi cpu some ≈ 80 %). The same load in the first tab took 4.5 s. The status message is rendered only from the client's data, so the single `slowPage` budget (10 s) after the address matched did not hold the chain of the document and then the data. Host pressure in that run matched the other four (median psi 74 % against 69-73 %). The fix adds `CONTESTANT_HOME_SHOWN_TIMEOUT = serverAnswersTimeout(2)`, with its measured reason, beside the other chain budgets in `timeouts.ts`. `expectHomeShownAtAnyAddress` waits with it. No assertion changed. The fix is commit fc6925984, and `227-pmn-3` ran green with it, including `contestant-entity-selection` 48/48.
4. **`buildMinimal.ts` doc comment.** The `nominationsInElectionIndices` comment named `[0]` as the perm-missing-nominations shape. It now names `[0, 2]`. This is in the package commit.
5. The plan asked for STATE.md and ROADMAP.md to be updated by hand. Neither was edited, as the orchestrator instructed.

## Notes for plans 09-11

- **Count change for later runs:** compared with any earlier baseline, `perm-missing-nominations` is now 2 (+1). A chain run that pulls entry 15 is +1 against its earlier count. The research's recommended phase-close run, `perm-org-matching`, is one such run.
- The voter elections page's selector is reached by `testIds.voter.elections.list` (`voter-elections-list`), not `testIds.voter.elections.selector`.
- Several selected elections appear in the URL as `electionId[i]=`. Read both forms.
- **CONTESTANT_HOME_SHOWN_TIMEOUT:** the other `open*` readiness waits in `contestantEntityPages.fixture.ts` (questions list, question input, profile) still use one `slowPage` after a document load. They were not seen failing and were not changed. If one misses in the same way, the same two-answer budget is the measured precedent.
- The throwaway is parked at `.planning/workstreams/voter-production/phases/227-small-ports-and-settings/throwaway/227-elections-nominations.throwaway.spec.ts`. To rerun it:
  - Copy it to `tests/tests/specs/perm/`.
  - Widen the chain entry to `{ name: 'perm-missing-nominations', specMatch: /[\\/](perm-missing-nominations\.spec|227-elections-nominations\.throwaway\.spec)\.ts$/, workers: 1 }`.
  - Expect `perm-missing-nominations` to be 4.
- Plan 09 still has to regenerate the ElectionSelector component docs (from the 227-06 notes).
- The results few-candidates warning and the constituency-picker warning have no browser proof yet. They are the other throwaway's job (`227-small-ports` on `voter-alliance`, per research).

## Self-Check: PASSED

- The parked throwaway, the rewritten spec and the template exist. The throwaway is gone from `tests/`.
- `tests/playwright.config.ts` equals HEAD.
- Commits fc6925984, 02cfafaea and a94540326 are in `git log`.
- `227-pmn-red-2` passes `e2e_check.py red`. `227-pmn-3` passes `e2e_check.py green`.
- The dev-seed unit tests pass: 91 files and 1503 tests.
