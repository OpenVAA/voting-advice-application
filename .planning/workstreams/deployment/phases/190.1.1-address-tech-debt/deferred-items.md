# Deferred items — phase 190.1.1

## From plan 09

- **`infra/scripts/relay-refusals.test.ts` red once under heavy load (out of plan 09's scope).** In one of 49 runs of
  the whole infra unit suite on a HEAD snapshot (2026-12-02, beside one busy process per core and a host load average
  of about 130–290 from the wave's other executors), the case "relay-refusals.sh > passes every case of its
  self-test" failed with `self_test rules-envelope_destination FAIL` (`expected [ Array(1) ] to deeply equal []`, at
  `scripts/relay-refusals.test.ts:45`); the other 48 runs passed it. The self-test case `envelope_destination` of
  `infra/scripts/relay-refusals.sh` expects status 400. Root cause UNCONFIRMED: not diagnosed here, because the file is
  not this plan's. Under the project's gate rule it is an intermittent gate test, a defect to diagnose, not to rerun.
