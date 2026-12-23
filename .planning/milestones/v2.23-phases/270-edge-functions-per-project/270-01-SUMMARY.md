---
phase: 270-edge-functions-per-project
plan: 01
subsystem: supabase Edge Functions (_shared, account-access, contestant-admin)
tags: [edge-functions, multi-tenant, served-project, link-origin, host-mode]
requires: []
provides:
  - functions/_shared/servedProject.ts — readFunctionMode, projectOrigin, resolveServedProject (injected primary-host lookup), linkOrigin
  - every link builder (confirmPageUrl, buildSignInLink, mintAccountLink) takes `origin` as a value
  - LinkIssueDeps { origin, adminOrigin }; AddressConfirmationDeps and ContestantAdminDeps { origin }
affects: [270-04, 270-05, 270-07, 270-08]
tech-stack:
  added: []
  patterns:
    - "a pure served-project decision with the database lookup injected, so both modes and every refusal are vitest cases without Deno or a database"
key-files:
  created:
    - apps/supabase/supabase/functions/_shared/servedProject.ts
    - apps/supabase/supabase/functions/_shared/servedProject.test.ts
  modified:
    - apps/supabase/supabase/functions/_shared/deploymentProject.ts
    - apps/supabase/supabase/functions/_shared/signInLink.ts
    - apps/supabase/supabase/functions/_shared/signInLink.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
    - apps/supabase/supabase/functions/contestant-admin/deps.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
decisions:
  - "Operator round read before any edit: no box ticked, so every item is at its star; Q8 at star (a), pending operator confirmation. No stop box ticked."
  - "resolveServedProject trims and lower-cases a string projectId before the uuid check in host mode too, the same normalisation as the single-mode rule, so a padded or upper-case uuid is served in both modes."
  - "In single mode resolveServedProject throws when SITE_URL is not a bare origin (the same rule as projectOrigin), rather than answering an origin a link builder would refuse later."
  - "servedProject.ts keeps its own bare-origin parse instead of importing signInLink's private assertOrigin, whose errors name the link origin; both apply the same checks."
metrics:
  duration: ~20 min of code; E2E time outside it
  completed: 2026-12-17
---

# Phase 270 Plan 01: Served-project and origin core Summary

One pure module, `_shared/servedProject.ts`, decides for both single and host mode whether an Edge Function serves a request's project and which two origins it uses. Contestant App links start with the project's own origin. Admin App links start with the central `ADMIN_ORIGIN` in host mode. In single mode both start with `SITE_URL`'s origin. Every link builder now takes that origin as a value. Until 270-04/05 wire in the decision, the origin is still filled from `SITE_URL`.

## Operator round

No box in `270-OPERATOR-ROUND.md` is ticked, so every item stays at its ★. This plan applies three of them:

- **Q1 ★:** a host-mode origin uses `SITE_URL`'s scheme and port with the stored host.
- **Q3 ★:** single mode keeps `SITE_URL`'s origin.
- **Q8 ★ (a):** Admin App links start with `ADMIN_ORIGIN` in host mode, and `APP_NEXT` is unchanged. The orchestrator chose this while the operator was away, so it is **pending operator confirmation**.

No stop item applies.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The served-project and origin core | `00a4a133d` | `_shared/servedProject.ts`, `_shared/servedProject.test.ts`, `_shared/deploymentProject.ts` |
| 2 | Every link builder takes the origin as a value | `5aafd647b` | `_shared/signInLink.ts` (+ test), `account-access/{index,linkIssue,addressConfirmation}.ts` (+ tests), `contestant-admin/{deps,operations}.ts` (+ test) |

Both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## Red first

- **Task 1:** `servedProject.test.ts` was written before the module existed, and the suite failed with `Error: Cannot find module './servedProject.ts'`.
- **Task 1 planted control:** `resolveServedProject` was changed to apply the single rule in every mode. Five host-mode cases went red: "serves a project with a primary host from that host, and its Admin App from the central origin", "rejects when the lookup rejects", and three cases of "rejects when the stored host … is not of the host shape". The file was untracked, so the change was reverted by hand. 48/48 tests passed afterwards, and the control was not committed.
- **Task 2:** `signInLink.test.ts` was rewritten to use `origin` and gained these cases:
  - "points at a project host's confirm page"
  - "starts a link with the origin it is given, a project host's included"
  - four cases of "names the link origin when … cannot carry a link"

  Every case that takes `origin` went red against the old builders.
- **Task 2:** `linkIssue.test.ts` was changed to use `origin`/`adminOrigin` and gained four cases under "the origin a link starts with, by its app". The first is "starts an Admin App recovery link with the Admin App's origin and asks about that origin's confirm page". The other three cover the sign-in link, the Contestant App recovery link and the link request. The whole file was red before `linkIssue.ts` changed.

## Verification

- `yarn test:unit` (with `DENO_CERT`) exited 0 at plan start and again after Task 2. The supabase workspace ran 44 files and 1886 tests, all green.
- These were green before each commit: `yarn workspace @openvaa/supabase typecheck` (`deno check .`), `yarn typecheck`, `yarn lint:check` and `yarn format:check`.
- The three guards report 0 violations: `yarn assert:edge-env-defaults` (with check 2 live), `assert:comment-hygiene` and `assert:edge-function-env`.
- `grep -c "Deno\.\|from 'npm:\|from 'https:" servedProject.ts` prints `0`, and the four exports are present.
- `git grep -n "SITE_URL is not admitted\|SITE_URL cannot carry" -- apps/supabase/supabase/functions` prints nothing.

## E2E

**Targeted runs skipped per operator ruling 2026-12-17.** The phase gets one full run at its end instead. Two runs finished before the ruling arrived, and one run was stopped:

| Run dir | Exit | VOID | no_deps | expected / unexpected / skipped / flaky | Target (269-full baseline, delta) | Titles vs 269-full |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/270-01-invitation-contract` | 0 | absent | 0 | 18 / 0 / 0 / 0 | invitation-contract 16 (16, 0); data-setup-base 1, data-teardown-base 1 | equal (all three projects) |
| `tests/e2e-runs/270-01-admin-contestants` | 0 | absent | 0 | 49 / 0 / 0 / 0 | admin-contestants 47 (47, 0); data-setup-base 1, data-teardown-base 1 | equal (all three projects) |
| `tests/e2e-runs/270-01-contestant-identity-provider` | 130 (stopped) | absent | 0 | — | — | — |

The `contestant-identity-provider` run pulls in 984 tests through its dependencies. It was at 573/984 when the ruling came, so I stopped it with SIGINT to its own wrapper pid. The wrapper's restore reported `restore: ok`. **This run is not evidence:** the phase-end full run has to cover this project.

## Deviations from Plan

### Pending operator review

1. **[Rule 3 - plan conflict] `siteUrl` kept in `servedProject.ts`.**
   - Task 2's acceptance says `git grep -n "siteUrl" -- apps/supabase/supabase/functions` prints nothing.
   - The plan's own interfaces block, which 270-04/05 are written against, names `projectOrigin({ siteUrl, primaryHost })` and `resolveServedProject(…, { siteUrl, … })`.
   - I kept the interface, because those parameters really are `SITE_URL`.
   - No link builder or deps object uses `siteUrl`: the grep prints nothing when `servedProject*` is excluded.
   - If the literal grep should hold, rename the two parameters in 270-01 and at 270-04/05's call sites.
2. **Error texts.**
   - `projectOrigin` and single-mode `resolveServedProject` throw "SITE_URL is not a bare http or https origin."
   - `signInLink`'s `assertOrigin` throws "The link origin is not …", as the interfaces block says.
   - PATTERNS said "the project origin" for these errors. I followed the interfaces block.
3. **Q8 ★ (a) applied, pending the operator's confirmation.** It adds `adminOrigin`, `linkOrigin`, and `ADMIN_ORIGIN` as a required variable in host mode. If the operator picks (b), remove those three, plus `readFunctionMode`'s `ADMIN_ORIGIN` branch and `LinkIssueDeps.adminOrigin`.
4. **The orchestrator's instructions overrode the plan's execution constraints.**
   - The plan says not to push. Each commit was pushed fast-forward.
   - The plan says not to edit STATE/ROADMAP. The orchestrator gave a state-update procedure, but its final message said to return without starting anything else, so those updates were left to the orchestrator.
   - The plan asks for targeted E2E runs. They were skipped per the operator ruling of 2026-12-17.
5. **Two listed files were left unchanged.** `account-access/flowConformance.test.ts` and `contestant-admin/flowConformance.test.ts` pin neither `siteUrl` nor the renamed log texts, and both stayed green.
6. **One test title reworded.** An `addressConfirmation` test title now says "the project origin" instead of "the configured site origin", to match the renamed log text.

## Known Stubs

None. In `account-access/index.ts`, `LinkIssueDeps.adminOrigin` is deliberately filled with `SITE_URL`'s origin until 270-04 wires in `resolveServedProject`.

## Threat Flags

None. There is no new endpoint, read or trust boundary. `servedProject.ts` mitigates three threats:

- **T-270-01:** no request value is an input.
- **T-270-02:** the stored host is checked against the `project_domains` host shape again before use.
- **T-270-01b:** `adminOrigin` comes only from configuration.

## Self-Check: PASSED

- The two created files exist, and both commits (`00a4a133d`, `5aafd647b`) are on `origin/feat/multi-tenant-foundations`.
