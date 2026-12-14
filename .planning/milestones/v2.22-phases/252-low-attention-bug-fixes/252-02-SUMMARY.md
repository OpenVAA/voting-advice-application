---
phase: 252-low-attention-bug-fixes
plan: 02
subsystem: edge-functions, pgtap
tags: [account-access, failureDetail, envConfig, smtp, pgtap, admin-audit-log]

requires:
  - phase: 252-01
    provides: the dev-seed fixes; tests/e2e-runs/251-final as the reference full run (1029/1029)
provides:
  - describeFailure carries `variable` for an ERR_ENV_UNCONFIGURED failure whose variable is a safe token
  - requireSmtpEnv(read) in _shared/envConfig.ts (SMTP_HOST, SMTP_PORT, SMTP_FROM, first missing named)
  - account-access checks the mail transport in linkIssueDeps and addressConfirmationDeps before they return, so an incomplete deployment makes no account and mints no token
  - pgTAP 67 test 79 and 66 test 56 independent of other projects' audit rows
affects: [252-06 todo closure]

tech-stack:
  added: []
  patterns:
    - "a mailing flow's dependency builder checks SMTP through mailer.ts smtpEnv (still the one reader of SMTP_*), so index.ts reads no SMTP variable itself"

key-files:
  created: []
  modified:
    - apps/supabase/supabase/functions/_shared/failureDetail.ts
    - apps/supabase/supabase/functions/_shared/failureDetail.test.ts
    - apps/supabase/supabase/functions/_shared/envConfig.ts
    - apps/supabase/supabase/functions/_shared/envConfig.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
    - apps/supabase/supabase/tests/database/67-admin-contestant-reads.test.sql
    - apps/supabase/supabase/tests/database/66-admin-entity-writes.test.sql

key-decisions:
  - "index.ts calls requireSmtpEnv with a reader over mailer.ts smtpEnv() rather than Deno.env.get(name): the conformance test pins index.ts's literal env reads to PUBLIC_PROJECT_ID, SITE_URL, SUPABASE_URL, and mailer.ts stays the one SMTP reader"
  - "addressConfirmation mails too, so addressConfirmationDeps gets the same check (it now refuses before any slot, link or verify)"
  - "66 test 56 scoped to project_a and project_b (the file's own projects, including its refused project_b write) instead of project_a alone"

requirements-completed: [SC-2, SC-6]

duration: about 3 h wall clock (incl. a container restart)
completed: 2026-12-14
---

# Phase 252 Plan 02: account-access names the unset variable; pgTAP link count scoped Summary

**`describeFailure` now names the variable of an `ERR_ENV_UNCONFIGURED` failure, account-access refuses a link issue or address confirmation on an incomplete SMTP configuration before it makes any account or token, and the pgTAP audit-row checks no longer read other projects' rows.**

## Branch check (SC6)

After `git fetch`, `git diff $(git merge-base HEAD origin/<b>) origin/<b>` over `functions/_shared`, `functions/account-access`, `67-admin-contestant-reads.test.sql` and `66-admin-entity-writes.test.sql` is empty for `feat/voter-production-readiness`, `feat/admin-content-editing`, `akita-ship-wip` and `feat/v2.18-contestant-production`.

## Task Commits

1. **Task 1: log names the variable; SMTP checked first**: `ed55e7685`
2. **Task 2: pgTAP 79 scoped to its project**: `8001257c1`; deviation for 66 test 56: `59ebe17ae`
3. **Task 3: targeted E2E**: no code commit (evidence below)

## Red, then green

- **D-07 (vitest).** At HEAD, `yarn workspace @openvaa/supabase test:unit supabase/functions/_shared` gave 10 failed / 809 passed: `names the unset variable of an environment error` (received no `variable`) and 9 `requireSmtpEnv` cases (function absent). The "keeps a variable only for an environment error, and only when it is a short token" case (`code: 'OTHER'`, no code, `'a@b c'`, a number) passed at HEAD as it should: it pins that nothing else leaks. A new conformance case, `refuses an incomplete mail transport before any effect`, plus the mailer import pin, were 2 red in `flowConformance.test.ts`. After the change: 43 files, 1806/1806 green; `deno check` (typecheck) exit 0. linkIssue.test.ts's no-address-in-a-log guarantee is unchanged and green.
- **D-08 (pgTAP).** With the seeded `link.copy` row of `project_b` inside the file's transaction, test 79 failed `have: 9, want: 0` (the local database also held 8 `link.%` rows of the E2E project `...0000e2`). With `project_id = test_id ('project_a')` it passes. The row is rolled back (0 `project_b` link rows afterwards). Full `test:db`: 87 files, 3934 tests, PASS. `yarn db:lint:sql` exit 0.

## Targeted E2E (against tests/e2e-runs/251-final)

The grep of `tests/tests` for account-access helpers maps to these projects: invitation-landing, invitation-contract, contestant-email-registration, contestant-password-recovery, contestant-code-registration, contestant-journey, contestant-entry-scan, contestant-entry-phone, contestant-a11y-scan (via data-setup-passwordless-session), contestant-identity-provider (+ -matrix, same spec), candidate-mail, admin-account-flows, admin-contestants, perm-localisation-positive. `translation-review-shots` is opt-in (not a default project) and was not run. `contestant-identity-provider-matrix`'s dependency chain (119 projects) contains every listed project except invitation-landing and invitation-contract, so three runs cover all of them.

| Run dir | Project | wrapper-exit | Result | Delta | Title pins |
|---|---|---|---|---|---|
| 252-02-invitation-contract | invitation-contract (+setup, teardown) | 0 | 18/18 expected (16 in the project) | 0 per project | identical |
| 252-02-invitation-landing | invitation-landing (+setup, teardown) | 0 | 10/10 expected (8 in the project) | 0 per project | identical |
| x-252-02-idp-matrix-container-restart | contestant-identity-provider-matrix | none (143) | killed by a container restart, not evidence | – | – |
| 252-02-contestant-identity-provider-matrix | contestant-identity-provider-matrix (119 projects) | 0 | 903/903 expected, 44.5 min, restore ok | 0 for all 119 projects | identical for all 119 |

Per target project in the matrix run (all expected, delta 0): admin-account-flows 25, admin-contestants 46, candidate-mail 3, perm-localisation-positive 2, contestant-a11y-scan 46, contestant-code-registration 6, contestant-email-registration 17, contestant-entry-phone 67, contestant-entry-scan 45, contestant-identity-provider 34, contestant-identity-provider-matrix 14, contestant-journey 3, contestant-password-recovery 6. The function server's log shows account-access served from the working tree (`serving the request with supabase/functions/account-access`), and no `could not start` line in any run.

`yarn lint:check` exit 0; `yarn format:check` clean.

## Deviations from Plan

**1. [Rule 3 - Blocking] pgTAP 66 test 56 had the same cross-project defect**
- **Found during:** Task 2, full `test:db`
- **Issue:** `ADMIN-WRITES: every audit field is a column name and none is a value written` read every project's `admin_audit_log`, and failed on the E2E project's `answers.write` / `nomination.*` rows (their `fields` hold ids). It blocked the plan's `test:db` verify. Red evidence is that failure against the current database.
- **Fix:** restricted to `project_id IN (test_id ('project_a'), test_id ('project_b'))`, with the OR now parenthesised. D-08's "no other assertion changes" is about the 67 file; this is noted for the operator.
- **Commit:** `59ebe17ae`

**2. [Rule 3] Mailer import pin in flowConformance.test.ts**
- The test pinned the exact line `import { sendMail } from '../_shared/mailer.ts';`. index.ts now also imports `smtpEnv`, so the pin reads `{ sendMail, smtpEnv }`. Reading SMTP through `smtpEnv()` (rather than `Deno.env.get(name)` as the plan sketched) keeps the conformance test's literal env-read set unchanged.

**3. Three E2E runs instead of one per project.** The matrix run's dependency chain runs every other listed project in full, so each was run once green in it.

**4. Pre-existing lint findings.** `npx eslint` on `account-access/index.ts` reports 3 errors (import sort, inline type specifier, `func-style` on `const admin = () =>`) that are identical at HEAD; the repo's `yarn lint:check` does not cover the file. Left alone.

## Known Stubs

None.

## Self-Check: PASSED
