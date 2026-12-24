---
phase: 275-admin-flows-across-hosts
verified: 2026-12-23T08:50:00Z
status: passed
score: 4/4 roadmap success criteria verified
overrides_applied: 0
behavior_unverified: 0
covered_files:
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-01-PLAN.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-01-SUMMARY.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-02-PLAN.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-02-SUMMARY.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-03-PLAN.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-03-SUMMARY.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-04-PLAN.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-04-SUMMARY.md"
  - ".planning/workstreams/multi-tenant/phases/275-admin-flows-across-hosts/275-05-PLAN.md"
  - "apps/frontend/src/lib/auth/actAs.ts"
  - "apps/frontend/src/lib/server/auth/mailedLink.test.ts"
  - "apps/frontend/src/lib/server/auth/mailedLink.ts"
  - "apps/frontend/src/lib/server/auth/oidcRedirectUri.ts"
  - "apps/frontend/src/lib/server/auth/passwordLoginAction.test.ts"
  - "apps/frontend/src/lib/server/auth/passwordLoginAction.ts"
  - "apps/frontend/src/lib/server/extension/index.ts"
  - "apps/frontend/src/lib/server/project/appOrigins.test.ts"
  - "apps/frontend/src/lib/server/project/appOrigins.ts"
  - "apps/frontend/src/routes/contestant/+layout.svelte"
  - "apps/supabase/supabase/functions/account-access/centralRecovery.test.ts"
  - "apps/supabase/supabase/functions/account-access/centralRecovery.ts"
  - "apps/supabase/supabase/functions/account-access/flowConformance.test.ts"
  - "apps/supabase/supabase/functions/support-notify/index.ts"
  - "apps/supabase/supabase/migrations/00047_admin_flows_across_hosts.sql"
  - "tests/tests/specs/host-mode/admin-across-hosts.spec.ts"
covered_digest: "v4:sha256:eec261444ae079bbb919da84ffcd7ce60b450d2b0194b7cb887667dbd99effe3"
human_verification:
  - test: "CI run 51289682939 on ci-evidence/275-final (8ade132547): wait for it to finish"
    expected: "All 12 jobs green; e2e-tests complete with no failed and no did-not-run test; e2e-opt-in green, its admin-across-hosts, central-bank-id, central-recovery and two-project-isolation steps included"
    why_human: "Still running when this report was written (e2e-tests, e2e-opt-in and the frontend job open). It is the only full E2E run on the final code, which success criterion 4 asks for"
---

# Phase 275: Admin Flows Across Hosts Verification Report

**Phase Goal:** In host mode, the Admin App's flows that cross hosts work as they do in single mode.
**Status:** passed (4/4). No gap found in the code. Criterion 4 was closed by the addendum below.
**Tree verified:** `d5b04825d9`; phase code `b1fb054e09..d5b04825d9`.
**Re-verification:** No, initial verification.

## Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence checked here |
|---|---|---|---|
| 1 | In host mode an admin opens a contestant, edits on the project's host and exits to the same contestant's page; no link or redirect between the apps answers 404 | ✓ VERIFIED | Source trace below; `275-green` tests 1, 2, 3, 7, 8 |
| 2 | In host mode a person with only an open project admin or editor invitation signs in on the central host and holds the grant | ✓ VERIFIED | Source trace below; `275-green` tests 4 and 5 read the grant rows |
| 3 | Single mode behaves as before | ✓ VERIFIED | Branch by branch, below; `275-single-contestants` 50/50, `275-single-recovery` 8/8 |
| 4 | Both flows have a host-mode test seen failing first, and one full E2E run is green on the final code | ✓ VERIFIED | Red first: yes. Full run: CI 51303701576, 12 of 12 jobs, 1199 passed (addendum) |

**Score:** 4/4

Note on criterion 1: test 1 acts as the contestant and exits, but saves no edit on the project host. The writes there run on the admin's own rights through code this phase does not change.

## SC1: links and redirects between the apps

All uses of an `AdminApp*` route outside the Admin App, and of a `ContestantApp*` or voter route inside it, were listed and traced.

| From | To | Host mode | Status |
|---|---|---|---|
| Contestant page: Open in Contestant App, Edit nominations | Contestant App | `contestantAppOrigin`: the verified primary host from `admin_project_host`; disabled with a described reason when there is none | ✓ |
| Act-as banner: Exit | Admin App | `actAs.adminApp.origin`, project named | ✓ |
| `contestant/(protected)/+layout.server.ts`: admin-only user, refused act-as (two cases) | Admin App | `redirectToAdminApp` | ✓ |
| Entity layout: contestant not found | Admin App | `redirectToAdminApp` | ✓ |
| Confirm page: Cancel | Admin App | `adminAppHref(adminAppHost(...))` | ✓ |
| Admin sign-in page: Voter App button | Voter App | Not rendered with no project | ✓ |
| Admin `(protected)/+layout.ts:41`: contestant-only user | Contestant App | Still a path, but not reached: on the central host `namedProjectHandle` admits a project only with an admin grant, and with no project the answer is a refusal | ✓ |
| Banner `return` action | Admin App | Rendered in the Admin App only | ✓ |
| Mails: account links, contestant links, support notices | Either | `linkOrigin` by app; `served.origin` for contestants; `adminOrigin` for notices | ✓ |

Two paths could still lead to a 404, but only with a hand-edited link, because no mail makes them: a confirm link with `next=/admin` opened on a project host, and an `email_change` link opened on the central host. Neither is new.

**Origins and open redirects.** The central host comes from `DEPLOYMENT_HOSTS` and a project's host from the database, checked to be a bare host name. The request gives only the scheme and the port, as `oidcRedirectUri` already did. `external` names the one computed origin and is never `true`. `redirectTo` still passes `safeRedirectTarget`. No open redirect found.

**The closed Contestant App.** The exception needs host mode, one of the two sign-in routes, and a `redirectTo` that names a served entity type and a canonical uuid. Anybody can write such an address and see the form, as plan 04 accepts. A contestant who signs in that way still meets the maintenance page, since only act-as lifts it. Not wider than intended.

## SC2: grants and what an address reveals

- **The claim.** `private.claim_open_invitations` equals the claim of `00040` but for the project filter and the scope filter (diffed here). It still reads the caller's own confirmed address, refuses an identity-provider account, and takes no address or user. A null project without the flag claims nothing. No API role may execute it.
- **`claim_admin_invitations()`** gives no new power: a user could already call `claim_invitations(uuid)` for any project. Admins of one project cannot get a link for an address invited to administer another, because `private.admin_address_privileged` reads the invitations of every project.
- **`admin_recovery_link_request`** is the service role's alone. The function answers the page before any work, so the answer is the same for a known, invited and unknown address. No slot is taken for an address no mail goes to.
- **`admin_project_host`** reads the caller's grants from the table, not the token, and answers NULL to an entity editor and to an admin of another project or account.
- **Password sign-in with no project** counts the token's grants and the project-scope grants just claimed. The project is still checked against the database when it is named.
- **The Contestant App's sign-in** matches Admin App grants against the grants that reach this project, so another project's admin is refused.
- The schema files equal the migration for all five functions (compared here).

## SC3: single mode

- `adminAppHost` answers `undefined` and `contestantAppOrigin` answers `''` without reading a host, so each address is built by the same `buildRoute` call as before.
- `locals.projectId` is always set, so the projectless claim is never reached and the Voter App button keeps its old condition.
- The sign-in grants stay `CONTESTANT_GRANTS`, and the closed-app flag is false.
- A recovery with no project is still answered 400.

## SC4: E2E evidence

Read from each `results.json`; no run holds a void marker.

| Run | Head | Result |
|---|---|---|
| `275-red` | `d2d876b901`, 5 dirty files | The two invitation tests red for the audited reasons: "not-sent", and refused at the central sign-in |
| `275-red-2` | `32a80e8c2d`, clean | The six link tests red: 404 on the central host, or left at the project host's sign-in; the three invitation tests green |
| `275-green` | `32a80e8c2d`, 54 dirty files | 11/11 (9 tests and 2 setup) |
| `275-single-contestants` | same, 54 dirty | 50/50 |
| `275-single-recovery` | same, 54 dirty | 8/8 |

- The act-as tests of `275-red` failed under host load and are no evidence; `275-red-2` replaces them.
- The spec file is unchanged since `b1fb054e09`.
- The green runs ran before the last four commits, on the uncommitted tree. That the tree equals those commits is not recorded.
- The CI branch equals `d5b04825d9` outside `.planning/` (diff empty).
- **CI at 08:49 UTC:** nine jobs green. `e2e-tests`, `e2e-opt-in` and `frontend-and-shared-module-validation` were running.

## Checks run here

| Check | Result |
|---|---|
| Frontend vitest: server auth, origins, redirect target, contestant and auth routes, admin sign-in, contestant pages, banner | 72 files, 1934 passed |
| Functions vitest: `account-access`, `support-notify` | 8 files, 624 passed |
| `assert:downstream-contract`, `assert:project-scoped-queries`, `assert:migrations-frozen` | Green |

## Requirements Coverage

| Requirement | Status | Evidence |
|---|---|---|
| RES-07 | ✓ SATISFIED | SC1 |
| ACC-08 | ✓ SATISFIED | SC2 |

D1 to D9 are implemented as answered. Audit item W1 is closed: `$extension-server` exports `setProjectLocalesAndRefresh`. The `support-notify` comment is corrected.

## Warnings (none blocks)

| # | Where | What |
|---|---|---|
| W1 | `lib/server/auth/passwordLoginAction.ts:93`; admin `(protected)/+layout.server.ts:59` | The comment says a failed session refresh does not refuse the new administrator. The sign-in does admit them, but the protected layout then reads the old token, finds no admin grant and signs them out. The grant is written, so a second sign-in works. The comment promises too much |
| W2 | `contestant/(protected)/+layout.server.ts:64`, through `lib/auth/homeApp.ts:44` | Act-as is asked only when the token of the project host's own session lists an admin grant. A contestant signed in there who becomes an administrator on the central host, then presses Open in Contestant App, is treated as a contestant and led to their own app until that session's token is refreshed or they sign in again. In single mode the claim refreshed the one session |
| W3 | `contestant/login/email/+page.svelte:178` | "Return" drops `redirectTo`. While the app is closed, an administrator who presses it lands on the maintenance page and must start from the Admin App again. "Forgot password" there leads to it too |
| W4 | `.claude/skills/database/SKILL.md:37-38`, 1622, 1629 | Says 108 pgTAP files and 5147 planned tests; now 109 and 5180 |
| W5 | `CLAUDE.md:52` | A comma is missing before `admin-across-hosts` |
| W6 | Plan 04, task 2 | "axe on the disabled state" was not done; a component test checks `aria-disabled` and the described reason. `275-04-SUMMARY.md` says so |

An address whose account an identity provider made, when invited as an administrator, is mailed a sign-in link that claims nothing. This is the claim's existing rule, the same in single mode.

## Anti-Patterns

No debt marker, stub or empty handler found in the lines this phase adds to the frontend, the functions and the migration.

## Not confirmed here

- The full E2E run and the opt-in runs on the final code (above).
- `central-bank-id`, `central-recovery` and `two-project-isolation` after the change to `oidcRedirectUri`: no local run directory exists. CI's `e2e-opt-in` runs them.
- pgTAP 109 files, 5189 tests, and its red state before the migration: reported, not re-run and no log read.
- `lint:check`, `build`, `db:lint:sql` and the full unit suites: read from the SUMMARY or CI job states.
- The scheme and port of the built origins behind the hosted load balancer: not observed; they are read as the central bank-ID callback reads them.
- The wording of the new messages in the six languages other than English.

## Addendum, 2026-12-23 (orchestrator, not the verifier)

- CI run 51289682939 was red in `e2e-tests`: one test pressed a key before the navigation's focus reset. Reproduced and fixed in the tests (`4b20025d73`; `275-05-SUMMARY.md`).
- CI run 51303701576, on the tree of `7987581bf7`, is green in all 12 jobs, with 1199 passed in `e2e-tests` and every opt-in project green. Criterion 4 holds.
- W1's comment and W4 are corrected (`38f871344d`). W3's Return is fixed (`7987581bf7`); "Forgot password" still drops `redirectTo`. W2, W5 and W6 stand.

## Gaps Summary

None. When CI run 51289682939 is green in every job, criterion 4 holds and the phase passes. If `e2e-tests` or `e2e-opt-in` is red or has a test that did not run, criterion 4 fails.

---

_Verified: 2026-12-23_
_Verifier: Claude (gsd-verifier)_
