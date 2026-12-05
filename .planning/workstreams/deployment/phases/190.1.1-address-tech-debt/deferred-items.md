# Deferred items — phase 190.1.1

## From plan 09

- **`infra/scripts/relay-refusals.test.ts` red once under heavy load (out of plan 09's scope).** In one of 49 runs of
  the whole infra unit suite on a HEAD snapshot (2026-12-02, beside one busy process per core and a host load average
  of about 130–290 from the wave's other executors), the case "relay-refusals.sh > passes every case of its
  self-test" failed with `self_test rules-envelope_destination FAIL` (`expected [ Array(1) ] to deeply equal []`, at
  `scripts/relay-refusals.test.ts:45`); the other 48 runs passed it. The self-test case `envelope_destination` of
  `infra/scripts/relay-refusals.sh` expects status 400. Root cause UNCONFIRMED: not diagnosed here, because the file is
  not this plan's. Under the project's gate rule it is an intermittent gate test, a defect to diagnose, not to rerun.
  - **Resolved by plan 29 (cause confirmed, caught in the act).** The self-test looked each case line up with
    `printf '%s\n' "$out" | grep -qxF …` under `pipefail`. Bash writes the output line by line; when grep has matched
    and exited before printf has written the lines after it, printf fails on the closed pipe and `pipefail` fails the
    lookup, so one case reads FAIL beside a clean inner run. An instrumented copy recorded `PIPESTATUS` `1 0` (printf
    failed, grep matched) on all 59 failed lookups of 1 200 runs under concurrent load; the unchanged test file went
    red 11 times in 300 concurrent runs, each with one FAIL line, `rules-envelope_destination` among them. Fix
    `867135a32`: the lookup matches whole lines in the shell, no pipe; `load-check.sh`'s two docker-argument checks
    had the same pipe and now grep the file. Proof: 600/600 under the conditions that gave 11/300, 50/50 alone, the
    whole `yarn test:unit:infra` exit 0 (930 tests). Evidence: `evidence/190.1.1-29-relay-refusals.md`.

## From plan 29

- **The same `| grep -q` under `pipefail`, outside the infra unit gate, not changed.** `tests/scripts/e2e-run.sh`
  reads `docker ps --format '{{.Names}}' | grep -q -x "$EDGE_CONTAINER"`: if docker writes the names in more than one
  write and the edge container is not the last, the check can read a running container as absent. Not measured.
  `infra/scripts/posthog-read.sh` `st_posts_well_formed` reads `! grep '^POST ' "$log" | grep -qvE …`: there the race
  can only turn a failing self-test check into a pass, never a pass into a failure. Not measured.
  - **Resolved by `1f45afcc8`** (`fix(190.1.1-29)`): both places read the output without an early-exit grep on a pipe. Neither was
    observed red; they were fixed on the mechanism plan 29 measured.
