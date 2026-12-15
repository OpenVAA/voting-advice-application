---
phase: 255-planning-reference-sweep
plan: 08
subsystem: E2E harness and infra comments (tests/, infra/)
tags: [comment-hygiene, sweep, ledger, comments-only, playwright-list]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
  - phase: 255
    plan: 07
    provides: "the rewrite patterns and the simulate recording shape"
provides:
  - "zero canonical-row comment references under tests/ and infra/, and so over all four trees"
  - "ledger/255-08.json: 91 entries in 25 files, verified against 43b285d39^..HEAD"
  - "artefacts/255-08-list-base.txt: the Playwright --list base (1037 tests), identical after the batch"
affects: [255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "every rewrite keeps the block's line count (100 lines in, 100 out), so no line citation moved, and e2e-run.sh keeps its 1632 lines"
    - "a review-finding id (WR-, IN-, CR-) or requirement id (NAVA11Y-) becomes the contract it named, or is dropped when the sentence already states it"
    - "past-tense defect narrative becomes the conditional ('would make', 'would satisfy') or the present-tense property"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-08.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-08-list-base.txt
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-08-reading.txt
  modified:
    - 25 files under tests/ and infra/ (comments only)
key-decisions:
  - "`GSD_145_HALF` in the probe spec stays: it is the environment variable the code reads (line 53), so the comment naming it names code"
  - "Local labels stay: the setup steps `1a`/`1b`, the eperm07 hypotheses `H2`/`H3` (with the first one now named `H1`), the `Base-1`..`Base-3` question names"
  - "Four files outside the plan's list were edited for references found by reading, so N = 21 + 4 = 25"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 40 min"
  completed: 2026-12-15
---

# Phase 255 Plan 08: tests/ and infra/ Summary

**The 69 canonical-row comment hits in the batch's 21 files are gone: 39 gate-row occurrences and 30 escape-row hits on 29 lines in 14 files, as the plan measured. Review-finding ids, `NAVA11Y-` requirement ids, the probe's `145-05`/`145-08`, `169-02`, `162.1 D-14`, `spike 029 F4`, `T-122-01`, `158-ADMIN-BASELINE.md`, `criterion 6`, `finding F2`/`F9`, `Pitfall 1`/`3` and `RESEARCH A2 / Open-Q3` became the contracts they named or were dropped. Reading found 4 more files (`DEF-133-01`, `NAVA11Y-02`, `F2-BOGUS-RED`/`F3-BOGUS-GREEN`, a `per —` remnant) and several stale claims. All 25 changed files compare equal under `comments-only.mjs`, the census over all four trees is zero, the Playwright `--list` output is identical before and after (1037 tests), the ledger verifies and every gate is green. No served file changed, so no E2E run was needed.**

- **Base:** `26113bba1` (`BASE`, `43b285d39^`)
- **Head of the sweep:** `43b285d39`

## Tasks

| # | Task | Commits | Evidence |
|---|------|---------|----------|
| 1 | Rewrite the batch's comments | `43b285d39` | `comments-only.mjs --base 43b285d39^ --nonempty --expect-files 25 -- tests infra`: 25 equal. `census.mjs --assert-zero -- apps packages tests infra`: 0. `e2e-run.sh` 1632 lines before and after; `bash -n` on both shell files: 0. `--citations --check 43b285d39^`: 7 citations into changed files, 0 broken |
| 2 | Test list, gates, ledger and overlap | the docs commit | See below |

## The work queue and the result

At the base, `census.mjs --list -- tests infra` returned 69 genuine comment hits in exactly the plan's 21 files. No file was added and none dropped out. After the sweep: 0, and 0 over `apps packages tests infra`.

| File | Hits before | After | Overlap |
|---|---|---|---|
| `tests/tests/setup/shared/assertTeardown.ts` | 19 (G8 ×11, E5 ×8) | 0 | |
| `tests/tests/helpers/navigation.ts` | 12 (G8 ×6, E5 ×6) | 0 | |
| `tests/tests/setup/shared/setupFromTemplate.ts` | 6 (G8 ×3, E5 ×3) | 0 | V |
| `tests/tests/specs/a11y/a11y-smoke.spec.ts` | 4 (G8 `CR-01`) | 0 | V |
| `tests/tests/support/preflight.ts` | 4 (G8 ×2, E5 ×2) | 0 | |
| `tests/tests/specs/voter/eperm07-term-trigger.spec.ts` | 3 (E5 `criterion-2`, G8 ×2) | 0 | |
| `tests/tests/setup/shared/base.teardown.ts` | 2 | 0 | |
| `tests/tests/specs/_probes/defaultTemplateResults.probe.spec.ts` | 2 (G10) | 0 | |
| `tests/tests/specs/perm/perm-hide-category-tags.spec.ts` | 2 (E5 `finding F9`, G8) | 0 | |
| `tests/tests/specs/perm/perm-hide-election-tags.spec.ts` | 2 (E5 `finding F9`, G8) | 0 | |
| `tests/tests/specs/storage/storage-cleanup.spec.ts` | 2 (G4 `D-14`, G2 `spike 029`) | 0 | |
| `tests/tests/utils/axeScan.ts` | 2 (E5 `criterion 6`) | 0 | |
| `infra/scripts/build-push-image.sh` | 1 (G6) | 0 | |
| `tests/scripts/e2e-run.sh` | 1 (G5) | 0 | |
| `tests/tests/fixtures/contestant/perm-l10n.ts` | 1 (E5 `Pitfall 3`) | 0 | |
| `tests/tests/fixtures/shared/popupNotice.fixture.ts` | 1 (G8) | 0 | |
| `tests/tests/fixtures/shared/theme.fixture.ts` | 1 (E5 `Pitfall 1`) | 0 | |
| `tests/tests/specs/admin/admin-access.spec.ts` | 1 (E1 `158-ADMIN-BASELINE.md`) | 0 | |
| `tests/tests/specs/voter/voter-journey.spec.ts` | 1 (G10 `169-02`) | 0 | V |
| `tests/tests/utils/rawKeyScan.ts` | 1 (E5 `finding F2`) | 0 | |
| `tests/tests/utils/testKeys.ts` | 1 (E4 `T-122-01`) | 0 | |
| **Total** | **69** | **0** | |

25 files changed: 100 lines in, 100 out.

Left as written (D-02, D-24):
- `QUESTIONS q1` in `perm-question-video.spec.ts` is allowlisted.
- Strings and titles: the probe's `console.log('[145-03] ...')`, `describe('admin-access (D10-C11 / D10-C08 / D10-C12)')`, the `'ASSERT-05 positive control: ...'` messages in both perm-hide specs, `'... measured in phase 189.1.1'` in `voter-prefs-tracking.spec.ts`, `'See tests/README.md § Deployed smoke run.'` in `deployedTarget.ts`, and the runtime refusal strings at `build-push-image.sh:148-149`.
- The file name `eperm07-term-trigger.spec.ts` and the environment variable `GSD_145_HALF` (code).

## Rewrite patterns

1. **A review-finding id becomes nothing when the sentence already states the contract.**
   - `navigation.ts:160`: `reason (review finding WR-01): the baseline MUST be read ...` became `reason: the baseline MUST be read ...`.
   - `assertTeardown.ts:40`: `// Review findings WR-07 / IN-02: re-check runTeardown's mass-delete guard here ... (IN-02).` became `// Re-check runTeardown's mass-delete guard here ...`.
   - `a11y-smoke.spec.ts`: `(CR-01 / NAVA11Y-01)`, `NAVA11Y-02 —` and `// CR-01:` were dropped; each sentence states the property.
2. **Defect narrative becomes the conditional or the present-tense property.**
   - Before (`navigation.ts:38`): `(a) a null BASELINE made the whole predicate a tautology ... so the settle silently collapsed ... the diagnosis records headingCount: 0 ... It is now REJECTED`
   - After: `(a) a null BASELINE would make the whole predicate a tautology ... so the settle would silently collapse ... headingCount: 0 is the observed shape ... It is REJECTED`
   - Before (`preflight.ts:87`): `the wrappers' "preflight-confirmed" verdict was an ABSENCE check ... All three were recorded identically, and the determinism ledger's evidentiary claim ... rested on it. Success was previously silent ...`
   - After: `an ABSENCE check alone ... cannot confirm the preflight. Three different states produce that zero ... A POSITIVE confirmation needs output on the happy path, so this headline is emitted, and the wrappers require successes >= 1 && failures == 0.`
3. **A planning document or criterion becomes what it measured.** `admin-access.spec.ts:18`: `The measured arm in the phase record 158-ADMIN-BASELINE.md is GREEN: at the HEAD it was taken against, an authenticated admin already got 200 ...` became `The measured baseline is GREEN: an authenticated admin gets 200 ...`. `axeScan.ts`: `Criterion 6 requires the two to be identical in strictness` became `The two must be identical in strictness`.
4. **A `§` pointer into a README keeps pointing there (D-03 i).** `e2e-run.sh:41`: `described in full in the section The identity provider's environment of tests/README.md.`, still one line.
5. **The planning directory as an object (D-03 j).** `build-push-image.sh:10`: `holds the planning directory (`.planning`).` The refusal strings at 148-149 are unchanged and `test:unit:infra` (its refusal tests) is green.

## Citations handled (D-04, D-26)

- `census.mjs --citations --check 43b285d39^`: 7 citations into changed files, 0 broken. They include `navigation.ts`'s citations of `timeouts.ts:12` and `voterIntro.ts:71,77`, `eperm07`'s citations of `voter-journey.spec.ts:186, 255-265, 267`, `forensicCapture.fixture.ts`'s `popupNotice.fixture.ts:6`, and `voterIntro.ts`'s self-citation at line 28. That self-citation was removed with its sentence ("the observed ... at `voterIntro.ts:28`"), so it cannot go stale.
- Every block kept its line count. `e2e-run.sh` has 1632 lines before and after.

## Found by reading (D-35)

`artefacts/255-08-reading.txt` lists 4 files. N = 21 + 4 = 25.

- **Files edited only because reading found something:**
  - `tests/tests/utils/voterIntro.ts:8,23`: `DEF-133-01` (a letter-digit id the rows miss), cited from the `navigation.ts:232` block I read. Also `the old code encoded` and `Fix: use` narrative in the same docblock.
  - `tests/tests/utils/selectElection.ts:54`: `it is NAVA11Y-02` (G8 misses a digit inside the letters).
  - `tests/tests/specs/visual/visual-regression.spec.ts:59`: `the F2-BOGUS-RED and F3-BOGUS-GREEN control rows`, which are row ids of a planning ledger.
  - `tests/tests/specs/voter/voter-nominations.spec.ts:7`: `a DEDICATED spec per —` (a stripped-reference remnant) and `The old commented journey step (since removed)`.
- **Inside batch files, beyond the flagged tokens:**
  - `navigation.ts`: `the link the diagnosed ordering defect broke`, `the shape the diagnosis calls link 4`, `"The settle was fixed"`, `The predecessor helper ended in`, `measured during this phase` ×2, `the discarded block`, `the pre-fix no-op the phase named`, `DEF-133-01`, `re-introduce ... that design removed`.
  - `assertTeardown.ts`: `the F3 assertion`, `the F10 failure mode`, `research shape C`, `previously lived inline at 27 call sites`, `Not a regression (matches prior behaviour)`.
  - `setupFromTemplate.ts:150`: `ROOT-CAUSE FIX` became `WHY A REPLACE`. Line 121 pointed at a `RATIONALE docblock` that does not hold the claim; it now points at the `NOT covered` paragraph.
  - `defaultTemplateResults.probe.spec.ts`: `a deliberate decision ... That decision explicitly REJECTED`, `the nominating decision names`, `filed as a standing todo`, `pre-fix`/`post-fix`. Also the stale `⚠ This is now the LAST probe. A validation audit (2026-08-25) deleted the five siblings`. `_probes/coldStartBurst.probe.spec.ts` exists, so the claim was false; the paragraph now states why this file is a probe.
  - `eperm07-term-trigger.spec.ts`: `run U-1`, `discriminator A`, the `CARVE-OUT, now DISCHARGED` history (`operator authorised`, `RUN 1 of the negative control`), `pre-fix tree`/`post-fix tree`, `(review WR-03)`, `(review WR-01)`, and the knob docblock's past tense.
  - `storage-cleanup.spec.ts:10`: the commit hash, date, `spike 029 F4` and `before the fix landed` became the present-tense failure mode.
  - `admin-access.spec.ts:10-14`: `first end-to-end coverage` and `Zero specs touched the admin surface before this one`.
  - `axeScan.ts:4,10,12`: `Extracted ... as a pure MOVE ... what it used to declare` and `What deliberately did NOT move`.
  - `rawKeyScan.ts:7,9`: `The 2026-08-11 fake-guard sweep` and `It would have caught`.
  - `testKeys.ts:11`: `mirrors the prior in-spec generateTestKeys`.
  - `theme.fixture.ts:2,6,8`: `(CORRECTED mechanism)`, `Mechanism correction`, `The CONTEXT.md / CLAUDE.md premise ... is WRONG`.
  - `popupNotice.fixture.ts:19`: `a follow-up should add ... (out of scope for this fix pass)` was addressed to a reviewer.
  - Both perm-hide specs: `the hand-roll skipped the intro page and timed out` became conditional.
- **Stale claims restated:**
  - `perm-l10n.ts:20,26`: `Inbucket` became `Mailpit`. The same file's line 65 already says Mailpit.
  - `base.teardown.ts:8`: `all 19 perm setups` became `every perm setup`. `git grep "'test-', 'e2e-perm-'"` finds 29 setup files.
  - The probe's `LAST probe` claim (above).
- **Seen and left:**
  - `tests/tests/specs/voter/cold-entry-dataroot.spec.ts:6` (`they FAIL against the pre-fix (aliased) source`) lies outside every block I read. It is recorded for plan 10's found-after-close todo.
  - `EPERM` in `questionInfo.fixture.ts:4` names the `eperm*` spec family, not a planning id.

## The test list (D-31)

- **Base:** `npx playwright test -c tests/playwright.config.ts --list`, with `:line:col` removed and the lines sorted, was saved as `artefacts/255-08-list-base.txt` (1040 lines). The output reports `Total: 1037 tests in 159 files` (1034 plus the 3 `@probe`), matching the plan.
- **After:** the same command at `43b285d39` and again at the records commit, diffed with the artefact: **identical** (`diff` exit 0). No title changed, and no test was renamed or dropped.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (7 of 14 cached) |
| `yarn typecheck:tests` | exit 0 |
| `yarn eslint tests` (as `lint:check` runs it) | exit 0, 0 errors. There is 1 warning, pre-existing, in `headerLogout.fixture.ts:348`, which is not in the batch |
| `yarn test:unit:tests` | exit 0: 29 files, 599 tests |
| `yarn test:unit:infra` | exit 0: 29 files, 1050 tests (the `build-push-image` refusal tests included) |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations |
| `yarn assert:a11y-scan-wiring` (the `axeScan.ts` key link) | exit 0, 0 violations |
| `bash -n` on `e2e-run.sh` and `build-push-image.sh` | 0 / 0 |
| `census.mjs --assert-zero -- apps packages tests infra` | 0 |
| `comments-only.mjs --base 43b285d39^ --nonempty --expect-files 25 -- tests infra` | 25 equal |
| `ledger.mjs verify --ledger ledger/255-08.json --base 43b285d39^ --head HEAD` | `verify: OK`: 91 applied, 25 identical |

## E2E position

Every spec, fixture, helper, setup and support file compares equal under the comment-free TypeScript printer. `e2e-run.sh` compares equal under the hash-family whole-line rule. The test list is identical. Under D-06, D-13 and D-15, no targeted run was needed and none was made. Against `254-final` the expectations are per-project deltas 0, 1034 tests in 139 projects, and title pins unchanged. Plan 10's full run covers these files.

## Overlap (simulate)

I ran `git fetch` for the three branches. The voter tip has moved since plan 07:
- V: `2d697541e` (was `f34976390`)
- A: `309ebcf62`
- M: `4a95dcd7c`

`ledger.mjs simulate --ledger ledger/255-08.json --branch ...` ran at `43b285d39`. "Pre-sweep raw" is the same `git merge-file` count with `43b285d39^`, this plan's base, as the HEAD side.

| Branch | Path | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| V | `tests/tests/setup/shared/setupFromTemplate.ts` | 0 | 0 | 0 |
| V | `tests/tests/specs/a11y/a11y-smoke.spec.ts` | 4 | 4 | 4 |
| V | `tests/tests/specs/voter/voter-journey.spec.ts` | 0 | 0 | 0 |

The totals per branch are:
- V: 3 of the 25 ledger paths, raw 4, normalised 4, pre-sweep 4.
- A: 0 paths changed by the branch.
- M: 0 paths changed by the branch.

**The sweep adds no conflict hunk.** The 4 hunks in `a11y-smoke.spec.ts` predate the sweep: they come from this branch's earlier phases against the voter branch's own edits.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references and narrative rewritten in 4 files outside the plan's list**
- **Found during:** Task 1, while reading the flagged blocks (the `bypassIntroThen` link from `navigation.ts`) and searching for the shapes the brief named (letter-digit ids, `NNN-NNx`, `per —` remnants)
- **Fix:** See "Found by reading". The files are listed in `artefacts/255-08-reading.txt`, so `--expect-files` is 25.
- **Commit:** `43b285d39`

**2. [Rule 1 - Bug] Stale or false claims in swept blocks**
- **Issue:** Four claims were wrong:
  - the probe called itself the last probe, but `coldStartBurst.probe.spec.ts` exists;
  - `perm-l10n.ts` named Inbucket, but the stack runs Mailpit;
  - `base.teardown.ts` counted 19 perm setups, but there are 29;
  - `setupFromTemplate.ts:121` pointed at the wrong paragraph of `assertTeardown.ts`.
- **Fix:** Each claim was restated as the code stands.
- **Commit:** `43b285d39`

### Notes

- No census allowlist entry was needed.
- `yarn -s` was not used.
- The stack was not touched, no E2E run was made, and `clean-raw.sh` was not used.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-08.json (91 entries), artefacts/255-08-list-base.txt (1040 lines), artefacts/255-08-reading.txt (4 paths)
- FOUND: commit `43b285d39`
