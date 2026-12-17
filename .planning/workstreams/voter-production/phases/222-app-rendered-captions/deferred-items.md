# Phase 222: Deferred items

Issues found during the phase's plans, outside the plan that found them.

## 1. `account-access` request dropped by a retiring edge-runtime worker (found by 222-12)

- **Run:** `tests/e2e-runs/222-12-perm-question-video` (head a0db7d03b), exit 1, no VOID marker: 401 passed, 1 failed, 154 did not run. The failure was `[admin-account-flows] admin-account-flows.spec.ts:193` "an account admin who forgot the password gets a recovery mail on the Admin App's login and resets it there", at `awaitLinkWitness`: the witness read neither `sent` nor `not-sent` within 30 000 ms (test start 11:20:56Z). Every other admin-account-flows test was skipped after it, and perm-question-video, which depends on it, did not run.
- **Diagnosis:** the run's `idp-functions.log` shows, at 11:21:00.857Z, an `account-access` request served by isolate 41655af7, whose `wall clock duration warning` and `early termination has been triggered` follow within 80 ms. The next `account-access` request, at 11:21:01.450Z, went to isolate 6f36bbc5, which logged a wall clock warning and then `user worker failed to respond: request cannot be handled because the worker has already retired` (`WorkerAlreadyRetired`). The request whose background work closes the witness was lost, so the witness stayed open. Nothing in plan 222-12 touches the Edge Functions, the admin routes or the mail path.
- **Same tree, other runs:** `222-12-perm-question-video-red` (the test commit's tree) and `222-12-perm-question-video-2` (the same head as the failed run) both passed this test.
- **Why deferred:** a fix belongs to the edge runtime's worker lifecycle (`[edge_runtime] policy = "per_worker"` in `apps/supabase/supabase/config.toml`) or to how the frontend treats a request the runtime refuses, which is outside this plan and a decision for the operator (Rule 4). Under the E2E hard rule this is a defect, not an accepted flake.
