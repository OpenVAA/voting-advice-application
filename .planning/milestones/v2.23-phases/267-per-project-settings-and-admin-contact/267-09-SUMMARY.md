---
phase: 267-per-project-settings-and-admin-contact
plan: 09
subsystem: e2e-evidence
tags: [e2e, migration-number, phase-close]
requirements-completed: [CFG-02, CFG-03, CFG-04, CFG-05, STATIC-01]
completed: 2026-12-14
---

# Phase 267 Plan 09: the phase-closing proof (orchestrator)

**`267-full` is 1034/1034 on the integrated tip `534fa3e26`, with every per-project count equal to `266-full`; `267-full-consent-free` is 7/7. No commit of this phase changed a spec, fixture or template.**

## Tip and preconditions

- Tip: `534fa3e26b99c03c122498228e289d7e0326bb83` (plans 01 to 08 and the orchestrator's guard fix `00e4c6f38`).
- `yarn build` exit 0; `yarn db:reset` exit 0; the probe printed `t|t|1` (`project_features`, `project_admin_contact`, `deployment_settings.default_features`).
- pgTAP on the reset database, before any E2E run: 98 files, 4650 tests, PASS.
- `yarn assert:migrations-frozen`: 32 migrations match the manifest. `yarn check:schema-equivalence`: EQUAL.

## Migration number

| Ref | Highest three migrations |
|---|---|
| `origin/feat/voter-production-readiness` (v2.20) | 00025, 00026, 00027 |
| `origin/feat/admin-content-editing` (v2.21) | 00034, 00035, 00036 |
| tip | 00030, 00031 (266), 00032 (267) |
| `origin/akita-ship-wip` (`6896a4cbf`) | 00030, 00031, 00032 |

No wave-B migration from Phase 268 is on the tip, so `00032_per_project_settings.sql` follows 266's `00031`. It collides by number with v2.21 and with `akita-ship-wip`, which now reaches `00032` itself; `00029` to `00032` of this workstream are renumbered at the `akita-ship-wip` rebase, as recorded since Phase 262.

## Fixture check (criterion 2)

`git log --format=%H 976329ec6..HEAD --grep='(267-' | xargs -r git show --stat --format= -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates` printed nothing. The unscoped `git diff --stat 976329ec6..HEAD` over the same paths is also empty: no sibling phase changed a fixture on the tip, so the summed delta is 0.

## Targeted runs of plans 01 to 08

Every directory below exists, has exit 0 and no void marker; each was made after its plan's last code commit, delta 0 against `266-full`, titles pinned (per the plan SUMMARYs).

| Plan | Run | Project tests | Run total |
|---|---|---|---|
| 01 | `267-01-voter-journey` | 3 | 5 |
| 01 | `267-01-voter-prefs-tracking-2` | 26 | 854 |
| 02 | `267-02-storage-cleanup` | 3 | 3 |
| 02 | `267-02-admin-access` | 17 | 873 |
| 03 | `267-03-admin-account-flows` | 25 | 27 |
| 04 | `267-04-perm-closed-project` | 22 | 1034 |
| 04 | `267-04-contestant-email-registration` | 17 | 19 |
| 04 | `267-04-contestant-password-recovery` | 6 | 8 |
| 04 | `267-04-admin-contestants` | 47 | 49 |
| 04 | `267-04-candidate-mail` | 3 | 5 |
| 04 | `267-04-invitation-contract` | 16 | 18 |
| 05 | `267-05-voter-pageview-only` | 1 | 3 |
| 05 | `267-05-voter-prefs-tracking` | 26 | 854 |
| 05 | `267-05-perm-closed-project` | 22 | 1034 |
| 06 | `267-06-admin-access` | 17 | 873 |
| 07 | `267-07-voter-pageview-only` | 1 | 3 |
| 07 | `267-07-client-error-reporting` | 5 | 9 |
| 07 | `267-07-analytics-consent-free` | 5 | 7 |
| 07 | `267-07-voter-prefs-tracking` | 26 | 854 |
| 08 | `267-08-voter-journey` | 3 | 5 |
| 08 | `267-08-perm-show-feedback-survey` | 6 | 457 |
| 08 | `267-08-perm-closed-project` | 22 | 1034 |
| 08 | `267-08-contestant-a11y-scan` | 45 | 55 |
| 08 | `267-08-a11y-smoke` | 24 | 26 |

`267-01-voter-prefs-tracking` (exit 143, killed by the executor's tool limit at test 743) is not evidence; `-2` replaces it.

## The phase-closing full run

| Run | Exit | Void | Passed | Failed / did not run / flaky | Baseline | Delta |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/267-full` | 0 | no | 1034 | 0 / 0 / 0 | `266-full` 1034 at `487fa2765` | 0 |
| `tests/e2e-runs/267-full-consent-free` | 0 | no | 7 (5 in `analytics-consent-free`) | 0 / 0 / 0 | `266-full-consent-free` 7 | 0 |

`267-full` ran 57 minutes on a quiet host (load average 2.52 at its start). Its 138 projects each have the same test count as in `266-full`. Both restores started and the wrapper exited 0.

## The orchestrator's fix during the phase

`00e4c6f38` fix(scripts): the env-pair guard (`scripts/assert-env-pair-registry.mjs`) walked `apps/frontend/src` with a recursive `readdirSync`, which threw ENOENT when the frontend's parallel unit run regenerated a directory mid-walk, and the guard failed closed (seen once in 267-06's whole-repo `yarn test:unit`, `deferred-items.md`). The walk now lists one directory at a time: an unreadable scan root still fails closed, a directory below it that vanished is skipped, any other error still fails closed, and a walked file removed before it is read is skipped. Three cases in `assertEnvPairRegistryGate.test.ts` pin it with an injected `readdir`; the vanished-directory case was seen red against the old walk. 267-08's whole-repo unit run did not show the red.

## Operator round as applied

Every item at its ★, except Q2 at the operator's own answer (2026-12-14).

## Narrowings

- **Q1 (★):** the mail sender display name is stored and answered to every mail function's read (`account_access_mail_settings.senderName`), but not yet set on a message; the reply-to (`adminContact`) is answered to the mail functions but not yet set. Both are carried by EDGE-03 in Phase 270.
- **Q2 (operator):** the public contact is the project's explicit `admin.email`, else the static `admin.email`. The middle step ("a project admin user's address, after that admin opts in") no longer publishes an admin, and mail to the contact is not copied to opted-in admins. The opt-in (`set_admin_contact_opt_in`, stored in `private.admin_contact_opt_ins`) marks the admin as a recipient of the project's support-ticket notifications, listed by the definer-only `private.project_contact_recipients` and delivered by Phase 270.1 (Support Tickets).
- **Q5 (★):** criterion 4's "test reading the anon-visible settings and responses" is the pgTAP leak test of plan 03 (file 89) plus the data-provider unit test of plan 08 (the serialized settings carry only the public contact's answer), with no E2E spec.
- **Coverage note:** no fixture stores `analytics.enabled: false` or `admin.email`, so the full run exercises the "nothing stored" paths; the off switch and the answered contact are covered by unit and pgTAP tests (plans 03, 05, 07, 08).
- **CFG-02's fifth bullet** (`instance/` texts) is met by CONFIG-AUDIT § 4's finding that none remain.
