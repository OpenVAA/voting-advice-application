## Deferred Items

- contestant-identity-provider's one-project run is red on 189.1.2-01's E2E head (ff5bfb82a), three attempts out of three
  status: resolved
  **Resolution:** The operator chose "rerun now". After `yarn db:reset` from this checkout, the fourth run, tests/e2e-runs/189.1.2-01-cip-r4, was green: 629 of 629, contestant-identity-provider 44 of 44, no void marker. Load averages were 9.99/14.93/15.39 before it and 7.00/9.47/11.99 after. The cause of the three red attempts remains UNCONFIRMED, and the phase-end full run judges the chain again.
  **What:** The run executes 629 tests, because the project follows the whole perm chain. Each attempt failed in different upstream projects, and each of those projects is green in its own one-project run on the same head: perm-localisation-positive EFLOW-06 (an empty match score on the first result card); contestant-entry-scan entry-email-entry and contestant-journey step 18.6; then contestant-a11y-scan, the email, code, password-recovery and admin recovery flows (the confirm page did not leave within 10 s), and contestant-journey. The 44 tests of contestant-identity-provider itself never ran.
  **Evidence:** evidence/189.1.2-01-functions.md, section "contestant-identity-provider". The run directories are tests/e2e-runs/189.1.2-01-contestant-identity-provider-*.
  **Diagnosis:** UNCONFIRMED. Timing defects in the long dependency graph, exposed by host load (load average 20 to 39 on 14 cores, another repository's tests running), are suspected. A cause in plan 01's change is not excluded by measurement.
  **Blocks:** plan 189.1.2-01 Task 3. Under CLAUDE.md's E2E rule, a red run cannot be retried until it is green.

- The sittings of plans 08 and 09 run their traps with a log as the output when an interrupt arrives inside a function called with its output redirected
  status: open
  **What:** in bash, a function call with a redirection (`other_lines "$ENV_FILE" > "$L/s2-other.txt"` in 189.1.2-12-local-env-sitting.sh, `scrub ... > ...` in 189.1.2-14-switch-keys-sitting.sh) redirects the shell itself, so an INT or TERM handled during it writes "Interrupted.", the printed reply and "Saved to" into that file, which the clean-up then removes. The reply file itself is still saved under tmp/189.1.2/. Found in plan 10, whose script B calls Terraform through such a function and keeps its output on descriptors 4 and 5 for the traps (the interrupt-after-apply scenario).
  **Risk:** low: the redirected calls in those two scripts are text helpers that finish in milliseconds.
  **Fix when touched:** `exec 4>&1 5>&2` after the terminal is opened, and `exec 1>&4 2>&5` first in both traps, as script B does.
  **Progress:** fixed in 189.1.2-12-local-env-sitting.sh by plan 12 Task 1, with the self-test scenario interrupt-in-redirected-helper (a grep that forwards to the real one sends TERM inside step 2's redirected other_lines; red on the old script with 13 failed checks, green after). Still open for 189.1.2-14-switch-keys-sitting.sh, which plan 14 fixes when it touches the script.

- The Edge Functions read only the `default` entry of the platform's key dictionaries, so the key named `default` cannot be rotated by the create-switch-delete procedure
  status: open
  **What:** `apps/supabase/supabase/functions/_shared/apiKeyResolution.ts` resolves each kind of key from the `default` entry of `SUPABASE_PUBLISHABLE_KEYS` / `SUPABASE_SECRET_KEYS` and falls back to `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` only. Deleting the key named `default` (the third step of a rotation) leaves the functions on the legacy key, and once the legacy keys are disabled with none. Found in plan 11 while writing the operations page's rotation, which now says so and gives no procedure for a leaked `default` key.
  **Risk:** medium, only on a rotation of a leaked `default` key after the legacy keys are disabled. Whether the dashboard can give a new key the name `default`, or names keys otherwise, was not read.
  **Fix when touched:** decide how a function picks its key when `default` is gone (for example, the first secret key of the dictionary, or a named key set as a function secret), then extend the operations page's procedure.

- The local `.env` sitting rewrites only the root `.env`, but its step 4 (`yarn check:env-local`) also gates on `apps/supabase/supabase/functions/.env`
  status: open
  **What:** in plan 12's sitting the root file was renamed in the first attempt, and the sitting then stopped twice at step 4 because the functions' `.env` still held `SUPABASE_SERVICE_ROLE_KEY` (line 66) and then `SUPABASE_ANON_KEY` (line 34). The operator fixed both by hand, the second after reading the guard's own listing; the third attempt finished. Evidence: evidence/189.1.2-12-local-gates.md, `LOCAL_ATTEMPTS=` and `LOCAL_FUNCTIONS_ENV_HAND_EDITS=`.
  **Risk:** low: the guard names each line and what to do, so a developer is not left guessing, but the sitting promises one command and a developer meets two hand edits.
  **Fix when touched:** either say in the developer documents' rename table (quick-start, environmental-variables) that the functions' `.env` takes the same renames, or let the sitting rename that file too, behind the same confirmation and backup.

- `dependency-audit` is red on plan 19's CI evidence run (run 46174963200, `ci-evidence/189.1.2-final` at `3524e5aec`), deferred to the phase-end CI evidence run
  status: open (deferred)
  **What:** step 6 `Run yarn audit:deps` failed with `[NEW] 15 finding(s)` and `Summary: 15 new advisory(ies) at high+, 0 accepted`. Every row is a row of the todo `2026-11-15-dependency-audit-third-party-advisories`, the same 15 rows phase 189.1.1's run 45479328374 printed. Every other job of the run (12 of 13) concluded `success`, e2e-tests included (747 passed).
  **Evidence:** evidence/189.1.2-19-ci-evidence.md, Task 3 (`DEPENDENCY_AUDIT=failure`, `DEPENDENCY_AUDIT_ROWS_ARE_KNOWN=yes`).
  **Cause:** not this phase's changes. `yarn.lock` is byte-identical between 189.1.1's run commit `cf6326b08` and `3524e5aec`, and the root `package.json` changed only in scripts; the rows are third-party advisories on unchanged dependencies. Shown by the row comparison and the lock-file diff, not diagnosed further.
  **Deferred by:** the operator's standing ruling relayed 2026-11-28: defer as many CI checks as possible to the end of the phase; plans run only targeted, fast local checks. It does not block plan 13.
  **Note for plan 16 (or the phase verification, if plan 16 makes no CI run):** the phase-end CI evidence run must be green job by job, `e2e-tests` and `dependency-audit` included. Plan 16 as written makes no CI run of its own; it reads plan 19's `ALL_JOBS_GREEN_EXCEPT_DEPENDENCY_AUDIT=yes`. A green `dependency-audit` needs the advisories cleared or accepted through a reviewed `--update-baseline` run, and the todo is targeted at "after the stream merges", so the phase-end run will be red on this job unless that work, or a decision about it, comes first. That choice belongs to the operator.
