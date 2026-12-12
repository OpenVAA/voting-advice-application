# Phase 199 — deferred items

## dev-seed seed-CLI locality-guard tests time out under load (found by 199-07)

- File: `packages/dev-seed/tests/cli/localityGuard.test.ts`, `describe('seed CLI locality guard')`.
- Symptom: under load average ~23 on the 4-CPU box, `yarn test:unit` fails 3 tests with `Test timed out in 5000ms`:
  - `refuses a remote host by name without leaking the key`
  - `gets past the guard with --allow-remote and --project-id`
  - `refuses DEV_SEED_ALLOW_REMOTE=1 without --project-id before connecting`
- They pass 22/22 when the file runs alone.
- Cause: these cases spawn the seed CLI synchronously (tsx startup plus template load) under vitest's default 5 s timeout. The teardown describe already passes `{ timeout: 30000 }` (`PAST_TEARDOWN_GUARD`), and the seed describe has no equivalent. The passing cases in the same describe also took 3-4 s on that box.
- Out of scope for Phase 199, which touches no dev-seed file. A per-test timeout on the seed describe, like the teardown one, is the likely fix. It blocks 199-07's closing `yarn test:unit` whenever that runs on a loaded box.
- Resolved: orchestrator commit `ffe330b0e` gives the seed describe a 60 s timeout. `TURBO_ENV_MODE=loose yarn test:unit` at `ffe330b0e` exits 0 with 27/27 tasks, as recorded in `evidence/199-07-full-run.md`.
  status: acknowledged
