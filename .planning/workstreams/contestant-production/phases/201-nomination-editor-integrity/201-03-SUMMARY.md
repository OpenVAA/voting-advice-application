---
phase: 201-nomination-editor-integrity
plan: 03
subsystem: frontend
tags: [nomination-editor, concurrency, e2e, svelte5]
requires: [201-01]
provides: [appearedIdsOf, buildCards appeared input, concurrent.spec.ts, changeNomination state step]
affects: [201-04, 209]
key-files:
  created:
    - tests/tests/specs/perm/perm-contestant-nominations/concurrent.spec.ts
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-03-e2e.md
  modified:
    - tests/tests/fixtures/contestant/perm-contestant-nominations.ts
    - apps/frontend/src/lib/contestant/nominations/nominationDraft.ts
    - apps/frontend/src/lib/contestant/nominations/nominationDraft.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/page.svelte.test.ts
decisions:
  - "D-201-08: appeared nominations are protected by id (buildCards `appeared`), not by adding contests"
  - "D-201-09: the tests live in a new concurrent.spec.ts"
  - "Test 3 runs under the NEW_CANDIDATE_EDITOR session; the admin's South row names a typed party (unconfirmed) because the list election requires a parent and no party is nominated at South"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 03: appeared nominations survive a refused save Summary

After a save refused as `changed`, the details page rebuilds its cards. A nomination an administrator added while the editor was open (named by `appearedIdsOf`) is now shown as `kept` where it is stored: never `removed`, never moved, and no new card beside it. A second press therefore writes nothing and cannot delete it. Three `concurrent:` E2E tests exercise the concurrent add (in an unchosen election, and at another constituency of a chosen election) and the concurrent symbol change.

## Tasks

| Task | Commit | Result |
|---|---|---|
| 1 spec + `changeNomination` step | 5c31ac491 | typecheck:tests, eslint and prettier clean; red runs A/B deferred (commands and the run-B scratch script are in the evidence) |
| 2 `appearedIdsOf`, `buildCards` `appeared`, page wiring | 5467d8c63 | 8 unit cases red then green; 2 component cases red on the unfixed page then green; nominations suites 440/440; typecheck 0 errors |
| 3 targeted green run | deferred | — |

Component cases red before the page change: (i) `keeps a nomination that appeared in an election that is not chosen, ...` and (ii) `keeps a candidate's nomination that appeared at another constituency of the chosen election where it is, ...`. Both failed with the page diff reverse-applied, and both pass on the fix.

## Deviations from Plan

- **[Rule 3] Component harness:** `World` gained `appearing`. The facts' `writableNominationIds` are fixed at mount in the test harness, and an appeared nomination must already be named writable for the re-read to manage it, as the real re-read of page data does.

## Deferred E2E

- Red run A (tree at `5c31ac491`, before the page fix): `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-03-red-tree --no-db-reset --no-watch --project perm-contestant-nominations --grep "concurrent:"'`. Expected: tests 1 and 3 red, test 2 green.
- Red run B (server guard defeated by the scratch script in the evidence): expected all three red.
- Green run: `... --run-dir tests/e2e-runs/201-03-perm-contestant-nominations --project perm-contestant-nominations`. Expected perm-contestant-nominations 106 + 3 = 109.
- Title pins (new): the three `concurrent:` titles listed in the evidence.
- These specs have not run in a browser. Their selectors, the card order and the post-refusal button label were derived from the fixtures and siblings, so the first merged-tree run may need small test-side corrections.
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
