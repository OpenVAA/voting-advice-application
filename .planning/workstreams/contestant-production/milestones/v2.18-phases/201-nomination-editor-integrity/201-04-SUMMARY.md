---
phase: 201-nomination-editor-integrity
plan: 04
subsystem: frontend + e2e
tags: [nomination-editor, e2e, states, a11y]
requires: [201-03]
provides: [states.spec.ts, forwardedOutcome holder, request-stub fixture steps, originated-pending-parents state step]
affects: [201-05, 201-06, 206]
key-files:
  created:
    - tests/tests/specs/perm/perm-contestant-nominations/states.spec.ts
    - apps/frontend/src/lib/contestant/nominations/forwardedOutcome.ts
    - apps/frontend/src/lib/contestant/nominations/forwardedOutcome.test.ts
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-04-states.md
  modified:
    - tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts
    - tests/tests/fixtures/contestant/perm-contestant-nominations.ts
    - tests/tests/utils/supabaseAdminClient.ts
    - tests/tests/utils/testIds.ts
    - apps/frontend/src/lib/contestant/nominations/index.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/page.svelte.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/page.svelte.test.ts
decisions:
  - "D-201-10: BRANCH=a, so the forwarded refusal is told on the election and constituency steps through a one-shot holder written before the re-read"
  - "D-201-11: the view's seventh state is an unreachable stated limit"
  - "D-201-12: request failures use routeUntilEnded behind fixture steps (the suite's lint forbids unroute)"
  - "The holder is a plain module Map (forwardedOutcome.ts), not $state: it is read once on mount"
  - "The kept section is reached by holding the open election over cg-regions for the test (setElectionHeldInGroup); the dataset has only one several-constituency election"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 04: the editor's component-only states, reached in a browser Summary

Seven `states:` E2E tests now reach the states that only component cases held before: the failed save, the pending-parent limit, the options error, the constituency step's kept section, both removal lines, start-from-constituency, and the forwarded refusal. The forwarded refusal used to show no message. The details step now holds a one-shot `changed` outcome before its re-read, and the election or constituency step the user lands on shows it once in a status region.

## Tasks

| Task | Commit | Result |
|---|---|---|
| 2 forwarded outcome (BRANCH=a) | a356084fc | holder unit cases; 5 component cases (3 red with the change reverse-applied, 2 guards); nominations suites 448/448; typecheck 0 errors |
| 1 states.spec.ts and fixture steps | 780a7567d | typecheck:tests, eslint, prettier, a11y-scan-wiring all clean; red run deferred (planted-break script in the evidence, dry-run applies) |
| 3 deferred green hand-over | (evidence) | DEFERRED_GREEN=201-05-perm-contestant-nominations |

Task 2 was done before Task 1 because the branch was decided from the load code: `details/+page.ts` redirects to the editor's entry when the address's election is no longer admissible.

## Deviations from Plan

- **[Rule 3] `supabaseAdminClient.setElectionConstituencyGroup`:** the admin client's `client` is protected, and test 4 needs a second several-constituency election for the kept section to show beside a picker.
- **[Rule 3] Request stubs use `routeUntilEnded`:** the suite's lint (no-restricted-syntax) forbids `unroute`.
- **Test 5:** the page's two removal lines differ by the nomination's confirmation, not by how the card was removed. The test asserts both texts, with a removal of each kind.
- **Holder:** `forwardedOutcome.ts` instead of `.svelte.ts`, because it is read once on mount and needs no rune.

## Limits for 201-06 / Phase 206

- The view's seventh state is unreachable (D-201-11).
- The forwarded refusal is **not** a limit any more (BRANCH=a). The `changed` text reads "They are shown here as they are now", which is slightly off on the election step. Wording review belongs to Phase 206's attended walk.

## Deferred E2E

- Red run `201-04-red` (command and planted breaks in the evidence): all 7 `states:` tests expected red.
- Green run: by D-201-21 this is **201-05's covering run** (`201-05-perm-contestant-nominations`). This plan's green run closes only when that run is green with all seven `states:` titles passed. Hand-over commit `780a7567d`. Delta +7.
- These specs have not run in a browser. The tests at most risk of needing small test-side corrections on the first merged run: 2 (whether a `created_by` written after import counts under the cap trigger), 4 (the picker layout with OPEN over two groups) and 6 (the details load under start-from-constituency).
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
