---
phase: 253-tech-debt-test-hardening-and-close
plan: 01
subsystem: tests (E2E harness helpers)
tags: [e2e, reach-proof, a11y, required-badge, perm-fixtures]
requires: []
provides:
  - pathname-based contestant reach predicates (tests/tests/utils/contestantReachUrl.ts)
  - hard, exact required-badge assertion
  - one copy of the constituency-group-first setting steps (permStateSteps.ts)
affects: [contestant-a11y-scan, contestant-entry-scan, contestant-identity-provider, voter-prefs-tracking, perm-*, contestant-journey, admin-account-flows]
tech-stack:
  added: []
  patterns: [pure predicate module with no Playwright import, unit-tested by tests/vitest.config.ts]
key-files:
  created:
    - tests/tests/utils/contestantReachUrl.ts
    - tests/tests/utils/contestantReachUrl.test.ts
  modified:
    - tests/tests/utils/contestantAxeScan.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
    - tests/tests/utils/permStateSteps.ts
    - tests/tests/fixtures/contestant/perm-startfromcg.ts
    - tests/tests/fixtures/contestant/perm-contestant-nominations.ts
    - tests/tests/specs/perm/perm-startfromcg.spec.ts
decisions:
  - The reach proof judges new URL(settledUrl).pathname; the attachment and messages keep the full URL
  - The required badge is located structurally (.text-warning > .sr-only, with a reason comment) and asserted with toHaveText('Required'); getByText is lint-forbidden and the badge has no testid or role
  - The group-first setting steps live once in permStateSteps.ts under the nominations fixture's names; perm-startfromcg passes FIRST_GROUP_EXTERNAL_ID
metrics:
  completed: 2026-12-14
  tasks: 3
  commits: 4
requirements-completed: [SC-1, SC-2]
---

# Phase 253 Plan 01: E2E helper hardening Summary

The contestant reach proof now reads the settled URL's pathname. The required-badge assertion is hard and matches the exact text `Required`. The constituency-group-first state steps are written once, in `permStateSteps.ts`.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 (RED) | `a77c9cabc` | `contestantReachUrl.test.ts`, 8 cases, run against a stub that matches the full URL |
| 1 (GREEN) | `75dcea5f9` | Pathname predicates. `assertContestantReach` calls them, and both regex constants are removed |
| 2 | `931cccaee` | `expectRequiredBadge` changes from a soft `/required/i` over the item to a hard `toHaveText('Required')` on the badge's sr-only span |
| 2 | `773219904` | `chooseConstituencyFirst` and `restoreConstituencyFirst` move into `permStateSteps.ts`, and both perm fixtures re-export them |

## Task 1: the reach proof on the pathname

- **RED:** `yarn test:unit:tests contestantReachUrl` gave 3 failed and 5 passed against the full-string stub. The failing cases were `/contestant/profile?redirect=/contestant/login` (counted as login), `/results?from=/contestant` and `/results#/contestant/login` (counted as inside the app).
- **GREEN:** `yarn test:unit:tests` gave 29 files and 592 passed (584 before, plus 8). `contestantAxeScan.ts` holds no URL regex.

## Task 2: the required badge and the helpers written twice

**Required badge, negative control.** The English `common.required` was set to `Not required` in the working tree only, and both runs used `--project contestant-journey`:
- `tests/e2e-runs/253-01-required-nc` (new assertion): wrapper-exit 1. The full journey failed at step 12: `expect(locator).toHaveText` expected "Required" and received "Not required", at `contestantProfilePage.fixture.ts:901`. The two serial follow-on tests were skipped. That cascade is expected in a control run.
- `tests/e2e-runs/253-01-required-nc-old` (old `expect.soft(q).toContainText(/required/i)` restored in the tree): wrapper-exit 0, 7/7 passed on the same catalogue value.
- Both edits were reverted. `git status` is clean, and `common.json` holds `"required": "Required"`.
- The sibling `/edit/i` site: `grep -rn "/edit/i" tests/tests` returns nothing at HEAD, so there was nothing to change.

**Twice-written helpers (D-09 item 8), diffed at HEAD:**
- `clearWrittenNominations` and `setNominationShape`: both bodies were already in `utils/permStateSteps.ts`. Each fixture keeps a one-line wrapper that binds its own dataset: `[CANDIDATE_EDITOR.grant]` or `NOMINATION_ENTITIES`, and the keys of its own `SEEDED_NOMINATION_SHAPES`. These are the per-dataset difference held as a parameter, not copies. Importing the nominations fixture's wrappers would have pointed startfromcg at the wrong dataset, so they stay.
- `chooseConstituencyGroupFirst()`/`restoreConstituencyGroupFirst` in startfromcg and `chooseConstituencyFirst(groupExternalId)`/`restoreConstituencyFirst` in nominations had identical bodies, except that startfromcg hard-coded `FIRST_GROUP_EXTERNAL_ID` and the step names differed. They now exist once in `permStateSteps.ts` under the nominations names, and both fixtures re-export them.
- `candidateNominationRows` (startfromcg, private) differs from the nominations fixture's `entityRowOf` and `nominationRowsOf`. It returns `[]` when the candidate is gone, while `entityRowOf` throws and checks dataset membership. Both behaviours are intentional, so they were not folded.
- `setElectionType`, which the todo named, no longer exists at HEAD.

`yarn lint:check`, `yarn format:check` and `yarn typecheck:tests` are clean.

## Task 3: targeted E2E after the last code commit (`773219904`)

| Run | Result | Covers |
|---|---|---|
| `253-01-contestant-identity-provider-matrix` | wrapper-exit 0, restore ok, 903/903 expected, one result each, 0 skipped and 0 did-not-run | 119 projects, including every listed one except perm-closed-project |
| `253-01-perm-closed-project-2` | wrapper-exit 0, restore ok, no void marker, 1034/1034 expected, one result each, 0 skipped and 0 did-not-run | perm-closed-project; its dependency chain is all 139 projects |

Counts and titles against `252-final-2`, in the matrix run: 0 delta in all 119 projects, and the (file, title) multisets are identical. Per project: contestant-a11y-scan 46, contestant-entry-scan 45, contestant-identity-provider 34, contestant-identity-provider-matrix 14, voter-prefs-tracking 26, perm-contestant-nominations 164, perm-candidate-editing 37, perm-unnominated-entities 76, perm-organization-editing 47, perm-startfromcg 6, contestant-journey 3, admin-account-flows 25. All equal 252-final-2. The a11y reach proofs held: contestant-a11y-scan is 46, as in 252-final-2.

In the perm-closed-project run, against `252-final-2`: perm-closed-project has 22 tests (delta 0). Across all 139 projects the only delta is the known +1 in invitation-landing (`a mailed link on the confirm page > when the page scripts fail to load, Continue posts the form itself and signs in`, from the 252 review fixes), so 1034 = 1033 + 1. Every other title is identical. Because that run's chain is the whole suite, it also re-proves every project in the matrix run.

This plan adds no E2E test, so its delta for the phase's final run is 0. The running sum stays at +1 (invitation-landing, from the 252 review fixes).

## Deviations from Plan

1. **[Rule 3] The required badge is located structurally, not with `getByText`.** `playwright/no-restricted-locators` forbids `getByText`, and the badge has no testid or role. The locator is `.text-warning > .sr-only`, with a `// reason:` comment and the lint disable, as in `voter-journey.spec.ts:1357`.
2. **[Rule 3] Two files outside the plan's list.** `tests/tests/utils/permStateSteps.ts` now holds the shared setting steps. `tests/tests/specs/perm/perm-startfromcg.spec.ts` changed in its import and its two calls only (`chooseConstituencyFirst(FIRST_GROUP_EXTERNAL_ID)`, `restoreConstituencyFirst`), so that each step keeps throwing under the name the test called. Both files were branch-checked against the four branches: no branch-side commits.
3. **A killed run.** A container restart (host uptime 0 min at 08:24Z) killed the first perm-closed-project run. Its directory is kept as `x-253-01-perm-closed-project-container-restart`. `openvaa-stack-up` was run, and the run was repeated as `253-01-perm-closed-project-2`.

## Branch check

`git log --cherry-pick --right-only HEAD...origin/<b>` was empty for every touched file on feat/voter-production-readiness, feat/admin-content-editing, akita-ship-wip and feat/v2.18-contestant-production.

## Self-Check: PASSED

The created files exist. Commits a77c9cabc, 75dcea5f9, 931cccaee and 773219904 are in `git log`. Both targeted runs have wrapper-exit 0.
