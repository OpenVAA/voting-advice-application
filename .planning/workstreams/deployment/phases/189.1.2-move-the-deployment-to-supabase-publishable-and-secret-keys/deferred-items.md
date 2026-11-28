## Deferred Items

- contestant-identity-provider's one-project run is red on 189.1.2-01's E2E head (ff5bfb82a), three attempts out of three
  status: open
  **What:** The run executes 629 tests, because the project follows the whole perm chain. Each attempt failed in different upstream projects, and each of those projects is green in its own one-project run on the same head: perm-localisation-positive EFLOW-06 (an empty match score on the first result card); contestant-entry-scan entry-email-entry and contestant-journey step 18.6; then contestant-a11y-scan, the email, code, password-recovery and admin recovery flows (the confirm page did not leave within 10 s), and contestant-journey. The 44 tests of contestant-identity-provider itself never ran.
  **Evidence:** evidence/189.1.2-01-functions.md, section "contestant-identity-provider". The run directories are tests/e2e-runs/189.1.2-01-contestant-identity-provider-*.
  **Diagnosis:** UNCONFIRMED. Timing defects in the long dependency graph, exposed by host load (load average 20 to 39 on 14 cores, another repository's tests running), are suspected. A cause in plan 01's change is not excluded by measurement.
  **Blocks:** plan 189.1.2-01 Task 3. Under CLAUDE.md's E2E rule, a red run cannot be retried until it is green.
