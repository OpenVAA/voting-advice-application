---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 07
subsystem: tests (scratch E2E, host mode)
tags: [oidc, bank-id, host-mode, central-callback, scratch-spec, INFRA-04]
requires:
  - the central relay and its named checks (272-02)
  - the signed state and the tenant callback's checks (272-03)
  - the mock's registered redirect URI list (272-04)
  - the host-mode wrapper and test_project_subdomain_set (272-05)
  - the host-mode Playwright side and test (0) (272-06)
provides:
  - "tests (1)-(6) of tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts: the round trips through the central callback, a third project with no provider change, and the three refusals, in a browser"
affects: [272-10, 272-15, 272-16, Phase 274]
tech-stack:
  added: []
  patterns:
    - "capture an identity provider's redirect at the provider request itself (route.fetch with maxRedirects 0) and answer the browser's navigation with an empty page: a route does not see redirect hops, and an aborted navigation commits an error page later"
key-files:
  created: []
  modified:
    - tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts
decisions:
  - "The provider's return is captured at the mock's /oauth2/authorize request (route.fetch({ maxRedirects: 0 }), Location read), not by a route on the central callback: Playwright's page.route does not intercept the requests a redirect makes, so the central-callback route let the browser through and redeemed the code (seen in red-2)"
  - "The browser's navigation to the provider is fulfilled with an empty page and awaited (page.waitForURL), not aborted: an aborted navigation commits chrome-error://chromewebdata/ later and interrupted the next page.goto (seen in the first green attempt)"
  - "The third project gets the suite's perm-identity-provider dataset (runPipeline + Writer with its project id) besides a copy of the suite project's settings row: with no election its Contestant App answers 'Error loading election data' (seen in red-1)"
  - "Test (3) stops at the view that asks a new registration for an address (signed in, candidate made): giving an address sends mail through account-access, which serves only PUBLIC_PROJECT_ID in this run's single edge mode"
  - "Test (6) starts a registration in context A, not a sign-in, so a replay accepted under the plant registers the identity and the 'no account' assertion bites; under red-2-final B landed on 'Complete your registration'"
  - "Test (4) also relays a state signed by the same helper and naming e2e.localhost (303 to the tenant), so its 400 is shown to be the host check's and not a malformed signature"
metrics:
  duration: ~40 min
  completed: 2026-12-21
  tasks: 1
  files: 1
---

# Phase 272 Plan 07: Bank ID through the central host, in a browser Summary

In host mode, a bank-ID registration and a sign-in on `http://e2e.localhost:5173` return through `http://admin.localhost:5173/api/oidc/central-callback` and land signed in on the tenant, with the session cookie on the tenant host alone. A third project, given a subdomain mid-run, registers on its own host while the mock's URI list stays unchanged. The central host refuses a validly signed state that names an unmapped host, and a state changed in its payload, each with a bare 400. A code and state replayed in another browser end on `invalid_state` and register nobody. Every test was seen red under its planted control and then green, each in a scoped run with no void marker.

## Answers applied

All answers are ★, and no non-★ box is ticked in `272-OPERATOR-ROUND.md`. This plan applies Q19 ★ (the proof is local only in this phase: test (3) under the mock's fixed URI list; the hosted proof follows the operator's registration) and D-14.

## Tasks

| # | Task | Commits |
|---|------|---------|
| 1 | The round trips and the refusals, red then green | `5e24d1f3e` test(272-07): bank-ID signs in on any tenant host through the one central callback; `712f0486a` fix(272-07): the provider-return capture leaves no navigation pending |

## What was built

The tests were added after test (0) in `tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts`, titled `central bank-id: …`. The file has no `describe.serial`: the tests run in file order in one worker, and each mints its own identity in browser contexts of its own. Helpers in the spec, with nothing added outside the file:
- `signState()`: a compact HS256 JWS made with `node:crypto` (`hkdfSync('sha256', secret, 'openvaa', 'oidc-state/v1', 32)` and `createHmac`). The secret is the run's `IDENTITY_CALLBACK_SERVER_SECRET`.
- `recordNavigations()`: the origin and path of each main-frame navigation request, redirects included. The query is left out, so no code or state reaches a report.
- `expectReturnedThroughCentral()` and `expectSessionOnTenantOnly()`: the session cookie is `^sb-…-auth-token(\.\d+)?$`.
- `selectIdentity()`: the mock's scenario cookie for an already-minted `sub` in a fresh context.
- `captureProviderReturn()`: see the decisions above.
- `createThirdProject()` and `removeThirdProject()`. The third project has the fixed id `00000000-0000-0000-0000-000000272c07` and the label `e2e-272-third`. It is removed at the end of test (3), and also in `beforeAll` and `afterAll`.

| # | Test | Asserts |
|---|------|---------|
| 1 | a registration on the tenant host returns through the central host and is signed in there alone | Lands on its candidate's home on `e2e.localhost` and passed `admin.localhost/api/oidc/central-callback` and then `e2e.localhost/api/oidc/callback`. The session cookie is on the tenant and not on the central host. Every `oidc_*` cookie, read while the browser is at the provider, has the domain `e2e.localhost` (host-only). |
| 2 | an identity that registered signs in through the central host in a fresh browser | Registers with an address, then a fresh context signs in with the same `sub`: home, no gate, through the central callback, session on the tenant only. |
| 3 | a project given a subdomain during the run registers on its own host with no change to the provider | Sets up the project with `ensureProject`, the dataset, the copied settings and `test_project_subdomain_set`. Its host serves it (`data-project-id`). A registration there lands signed in on `e2e-272-third.localhost`, through the central callback, with the session on that host only. The account edits 1 candidate in the third project and 0 in the suite project. |
| 4 | a signed state naming a host no project holds is refused by the central host | The answer is 400, not after a redirect, with no `location` and an empty body. The same signing, naming `e2e.localhost`, is answered 303 and leads to the tenant. |
| 5 | a state changed in its payload is refused by the central host | A real state from a sign-in the test started, with one payload character changed, is answered 400 with no `location` and an empty body. |
| 6 | a code and state opened in another browser end on invalid_state and register nobody | Context A starts a registration and its return is captured. Context B opens it, passes the central host and lands on the tenant's error screen (`retry`, `error=invalid_state`) with no session. No account exists for the `sub`. |

## Runs

The command each time: `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project scratch-central-bank-id`. Every run has `frontend_mode=host`, no `VOID-host-suspend.txt`, preflight 1 success and 0 failures, and `restore: ok`.

| Run dir | Tree | Exit | Result | Reading |
|---|---|---|---|---|
| `272-07-central-bank-id-red-1` | R1 plant (authorize `redirectUri` = `new URL('/api/oidc/callback', url.origin)`) | 1 | 4 passed (setup, teardown, (0), (4)), 5 failed, 0 skipped | **Not evidence for (3):** (3) failed before the flow, on the third project's "Error loading election data". The others failed at the mock. Fixed in the spec, so the run was made again. |
| `272-07-central-bank-id-red-1b` | R1 plant | 1 | 4 passed, 5 failed ((1)(2)(3)(5)(6)) | All five stopped at the mock's authorize page. The JAR's `redirect_uri` decodes to `http://e2e.localhost:5173/api/oidc/callback`, which the mock refuses. Superseded for (5)(6) by red-1-final after the capture changed. |
| `272-07-central-bank-id-red-2` | R2 plants (`enabled.delete('host-project')` in `centralRelay.ts`; the tenant callback's cookie equality reduced to `!returnedState`) | 1 | 6 passed, 3 failed ((4)(5)(6)) | (4) was red for the plant's reason (404 at the unmapped host after the relay). **(5) and (6) were red for a test defect:** the route on the central callback did not see the mock's redirect hop. Context A followed it and redeemed its own code (the devserver log shows two tenant callbacks for one code), and the still-armed route aborted (5)'s next `goto`. Fixed by capturing at the provider request. |
| `272-07-central-bank-id-red-2-final` | R2 plants, spec at `5e24d1f3e` | 1 | 7 passed, **2 failed: (4), (6)**, 0 skipped, 0 did not run | (4): 404 (relayed to `nowhere-….localhost`) instead of 400. (6): B redeemed A's code and landed on "Complete your registration" (registered) instead of `invalid_state`. (0)-(3) and (5) were green. One plant run was enough, with no split into 2a/2b, since the plants do not interact. |
| `272-07-central-bank-id-red-1-final` | R1 plant, spec at `5e24d1f3e` | 1 | 4 passed, **5 failed: (1)(2)(3)(5)(6)**, 0 skipped, 0 did not run | (1)(2)(3) were stuck at `https://127.0.0.1:9443/oauth2/authorize` (the mock refused). (5)(6) failed at `the provider's answer to the authorization request`: received 400, expected 302. (0) and (4) were green. |
| `272-07-central-bank-id` | plants reverted (`git diff --quiet -- apps/frontend/src` held), spec at `5e24d1f3e` | 1 | 8 passed, **1 failed: (5)** | **A test defect, not the product:** the server did answer 400 (devserver line 71), but `page.goto` was "interrupted by another navigation to chrome-error://chromewebdata/", which the aborted provider navigation committed later. The race passed in red-2-final by timing. Fixed in `712f0486a` (an empty page is fulfilled and awaited). Kept as the record; not re-run. |
| **`272-07-central-bank-id-2`** | plants reverted, spec at `712f0486a` | **0** | **9 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run (`observed_expected=9`, 32.6 s) | **The green run.** |

- **The plan's `<verify>`** names `tests/e2e-runs/272-07-central-bank-id`, which holds the failed attempt. The green run is `tests/e2e-runs/272-07-central-bank-id-2`, where the same checks hold: `exit` 0, no void marker, `frontend_mode=host`, and `git diff --quiet -- apps/frontend/src`.
- **N = 9** (7 spec tests plus `data-setup-base` and `data-teardown-base`) for 272-16's `272-close-central-bank-id`. The ceiling is 10.
- **Listings:**
  - `PLAYWRIGHT_FRONTEND_HOST_MODE=1 … --list --project scratch-central-bank-id`: `Total: 9 tests in 3 files`.
  - Default `--list --grep-invert @probe`: `Total: 1199 tests in 167 files`, 0 `scratch-` entries.
- **Stack after the last run:**
  - `tenant_zone` NULL, 0 `*.localhost` rows in `project_domains`, no third project, no `test_project_subdomain_set`.
  - 0 users `e2e-idp-%` / `identity-provider-%`.
  - Migration 00046; port 5173 free.
- **Gates:** `yarn typecheck:tests` exit 0; `yarn eslint tests/tests/specs/_scratch` exit 0; `yarn lint:check` exit 0; `yarn format:check` exit 0. `grep -c describe.serial` = 0. The spec's only phase reference is `see phase 274`. No unit test was run: no unit-tested file changed, and only the scratch spec did.

## Deviations from Plan

**1. [Rule 1 - Bug in the test] The provider's return is captured at the provider's request, not on the central callback**
- **Found during:** red-2.
- **Issue:** the behaviour says to intercept with `page.route` on the central callback URL and `route.abort()`. Playwright does not route the requests a redirect makes, so the mock's 302 to the central callback went through. Context A redeemed its own code, which would have registered the identity in a green (6) and made "no account" fail, and the route stayed armed for (5)'s own `goto`.
- **Fix:** route the mock's `/oauth2/authorize` request (an original request) with `routeUntilEnded`, `route.fetch({ maxRedirects: 0 })`, read `Location` and assert it is the central callback. Commit `5e24d1f3e`.

**2. [Rule 1 - Bug in the test] The browser's provider navigation is fulfilled and awaited, not aborted**
- **Found during:** the first green attempt (`272-07-central-bank-id`).
- **Issue:** the aborted navigation commits `chrome-error://chromewebdata/` asynchronously, and that interrupted (5)'s next `goto`.
- **Fix:** `route.fulfill({ status: 200, contentType: 'text/html', body: '' })`, then `page.waitForURL(<the provider's authorize URL>)` before returning. Commit `712f0486a`. Green in a new run directory, `272-07-central-bank-id-2`.

**3. [Rule 3 - Blocking] The third project is seeded with a dataset**
- **Found during:** red-1.
- **Issue:** the plan names `ensureProject` and the settings alone. With no election the Contestant App fails ("Error loading election data").
- **Fix:** `createThirdProject()` writes the `perm-identity-provider` dataset into the third project with `runPipeline` and `Writer({ projectId })`, as `setupFromTemplate` does for the suite. The rows go with the project. A dry run outside E2E showed 1 election, constituency, candidate and question, and 0 left after the project delete.

**4. Extra red runs.** The plan's two reds became five red-plant runs. red-1 and red-2 were superseded because they caught defects in the tests. red-1b was superseded for (5)(6) after the capture changed. red-1-final and red-2-final are the evidence on the committed spec. The green directory has a `-2` suffix (see Runs).

**5. Test (3) stops at the address view and test (6) starts a registration** (see decisions). Both stay within the plan's wording ("lands signed in there"; "a registration or a sign-in instead of `invalid_state`").

## Decisions for operator review

- Test (3) proves "signed in on its own host" by the new-registration view, the session cookie on that host and the candidate in that project, not by the Contestant App home. Reaching the home needs an address, and so `account-access`, which serves only `PUBLIC_PROJECT_ID` in single edge mode. Combining `PLAYWRIGHT_EDGE_HOST_MODE=1` would let it go to the home, but the edge host mode reads custom primary hosts (`test_project_primary_host_set`), and the run's subdomain hosts would need checking there.
- `tests/e2e-runs/272-07-central-bank-id` is a failed run kept as the record. 272-16's comparison should name `272-07-central-bank-id-2`.

## To be integrated into the canonical suite at milestone close (Phase 274)

- `tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts` (project `scratch-central-bank-id`), 7 tests.

## Canonical projects

None changed: only the scratch spec, which is outside `E2E-EXPECTED.json`. Project test-count deltas against the last full run: **0**, and the default listing stays at 1199. Title pins are unchanged. No canonical project's targeted run is owed by this plan.

## For the next plans

- **272-10 (central recovery):**
  - To read a redirect a provider or the relay answers without following it, route the original request and use `route.fetch({ maxRedirects: 0 })`. `page.route` on the redirect's target is never called.
  - Never abort a page's navigation when the page is used again. Fulfil it and `waitForURL`, or the later error page interrupts the next `goto`.
  - A project made mid-spec needs a dataset with an election before its Contestant App renders.
- **272-15 (docs):**
  - `tests/README.md` § host mode can name this spec's seven tests and the run command.
  - Proposed CLAUDE.md text, for the orchestrator, beside 272-06's: "`scratch-central-bank-id` proves in a browser that bank ID on any tenant subdomain returns through the one central callback `http://admin.localhost:5173/api/oidc/central-callback`, that a project given a subdomain mid-run registers with no provider change, and that the central host refuses an unmapped host's or a changed state with a bare 400."
- **272-16 (close):**
  - `272-close-central-bank-id` compares with `tests/e2e-runs/272-07-central-bank-id-2`, N = 9.
  - The scratch run leaves `tenant_zone` NULL and no `*.localhost` rows (checked).
  - The hosted SC3 proof (Q19 ★) stays with the operator.

## Threat model

- **T-272-21 (a round trip counted green that never used the central URI):** mitigated. Each round trip asserts the central callback among its navigations, and R1 turned all three round trips and both captures red at the mock.
- **T-272-22 (open redirect or login CSRF not caught in the browser):** mitigated. Under R2, (4) followed the relay to the unmapped host and (6) registered through another browser. Both are red in red-2-final and green with the checks in place.
- **T-272-23 (the third project's rows left behind):** mitigated. They are removed at the end of (3) and in `beforeAll`/`afterAll`, and the wrapper's teardown removes the subdomain host. The stack was checked clean after every run.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts
- FOUND: commits 5e24d1f3e, 712f0486a
- FOUND: tests/e2e-runs/272-07-central-bank-id-red-1-final (exit 1, 5 failed as planned), tests/e2e-runs/272-07-central-bank-id-red-2-final (exit 1, (4)(6) failed as planned), tests/e2e-runs/272-07-central-bank-id-2 (exit 0, 9/9)
