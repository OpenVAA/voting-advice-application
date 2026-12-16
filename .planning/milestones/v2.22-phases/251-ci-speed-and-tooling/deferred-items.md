# Phase 251 deferred items

## From plan 07

- **e2e-tests "Print the edge runtime's log" prints a container that holds none of the run's log.** The step runs `docker logs supabase_edge_runtime_openvaa-local` after the main E2E run, on failure. By then the wrapper has stopped `supabase functions serve` (which removes the edge-runtime container; measured after run 251-07-a, `docker ps -a` lists no edge container) and restored the stack, which creates a fresh container. The functions' log of the run is in the run directory as `idp-functions.log`, which the job uploads. Pre-existing, and outside plan 07's scope; `infra/scripts/main-e2e-workflow.test.ts` (edge-log-on-failure) pins the step as it is. A fix would print `tests/e2e-runs/ci/idp-functions.log` instead and change that test.
