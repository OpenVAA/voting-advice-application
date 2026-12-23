# Phase 272: plan check

**Checked:** 2026-12-20, tip `af14e34de` (`feat/multi-tenant-foundations`), 16 plans, against ROADMAP § Phase 272 (SC1 as reworded), REQUIREMENTS INFRA-04, INFRA-05, EDGE-01 (Q8 narrowing), `272-CONTEXT.md`, `272-OPERATOR-ROUND.md`, `272-RESEARCH.md`, `272-VALIDATION.md`, CLAUDE.md. The locked answers (S1 (b), S2 both, S3 fixed here, O-1 272 builds the harness) and the E2E policy of 2026-12-18 are taken as given and not flagged.

## Verdict: ISSUES (2 blockers, 9 warnings, 4 info)

Coverage, task completeness, the security design and the wave/file layout are sound. Two problems stop the phase reaching its goal as written. First, the host-mode bank-ID scratch project depends on the whole perm serial chain, which cannot pass in host mode, so its runs cannot go green; measured below. Second, the close leaves out projects that the phase's changes drive, `bank-auth` among them, which SC4 names.

---

## Blockers

### B1. `scratch-central-bank-id` depends on the whole perm chain, which cannot pass in host mode (272-06 Task 1, affects 06 T2, 07, 16 run 1)

272-06 gives the project `dependencies: ['data-setup-identity-provider']`. That setup is chained after `voter-prefs-tracking`, the tail of the perm serial chain (`tests/playwright.config.ts:554-558`). Measured on this tip, `npx playwright test --list --project contestant-identity-provider` collects **1040 tests in 146 files** through that dependency, including `admin-questions` (101), `admin-contestants` (48), `admin-nomination-review` (48), `admin-a11y-scan` (22), `admin-account-flows` (25) and the mailed-link projects. Under `PLAYWRIGHT_FRONTEND_HOST_MODE`:

- `baseURL` is `http://e2e.localhost:5173` (272-06's `runOriginFromEnv`). Every Admin App project drives `/admin/...` on that tenant host, and `projectResolutionHandle.ts:79` refuses a `central` route on a tenant host with 404. Every Admin project fails.
- The Edge Functions stay in single mode (272-06/07 set only the frontend flag), so mailed links go to `localhost:5173`. Test (0) itself asserts that bare `localhost` answers 404 in host mode, so the mailed-link projects in the chain fail too.
- A failed dependency leaves the scratch tests "did not run". 272-06's green run, 272-07's three runs and 272-16 run 1 therefore cannot meet "0 failed, 0 did not run". Each would also be a near-full-suite run (~40 min at 3 workers on this host), six times over, which goes against the 2026-12-18 policy.

**Fix (272-06 Task 1, and the spec in 06 Task 2 / 07):** give `scratch-central-bank-id` `dependencies: ['data-setup-base']`, the dependency `scratch-central-recovery` already gets. Seed the bank-ID settings inside the spec file, as the scratch README requires: a `test.beforeAll` that calls `setupFromTemplate('perm-identity-provider', { appSettingsOverride: … })` and `removeIdentityProviderUsersAndEntities`, and an `afterAll` that does what `identity-provider.teardown.ts` does. In a scoped run nothing else writes `app_settings`, so the chain's mutual-exclusion reason does not apply. Make test (0)'s authorize POST send `{ intent: 'sign_in' }`: that skips the settings read, so the A1 cookie check does not depend on the seeded modes. Have 272-06 Task 1 record the `--list --project scratch-central-bank-id` total and require it to be under 10 tests, so a chain cannot creep back in.

### B2. The closing runs leave out projects the phase's changes drive, `bank-auth` (named by SC4) among them (272-16 Task 2; VALIDATION; Q18)

CLAUDE.md's E2E rule requires a targeted run of "every project whose spec or fixture the plan adds, renames or changes, and every project whose tests drive a route or helper the plan's source change serves". The 2026-12-18 policy keeps this ("the existing projects the changes drive"). The close skips three such projects:

- **`bank-auth`.** `contestant-bank-auth.spec.ts` imports `tests/tests/support/mockOidcIssuer.ts`, which 272-04 changes, and the mock entry it changes runs in every run. ROADMAP SC4 names `bank-auth`. The plan's reason for skipping it ("`identity-callback` unchanged") does not cover the changed import. Cost: 16 tests (`data-setup-base` only).
- **`invitation-contract` and `invitation-landing`.** 272-09 changes `account-access`'s parse and handler path for every request, and 272-06 changes `tests/tests/utils/mailedLink.ts`. Both projects drive that function through `invitationFlow.fixture.ts`, `emailBucket.fixture.ts` and `authConfirmPage.fixture.ts`. Neither is in the `contestant-identity-provider` chain (measured), so no closing run covers them. Cost: 18 + 13 tests.

The other `account-access` and `mailedLink` consumers (`contestant-email-registration`, `contestant-code-registration`, `candidate-mail`, `admin-contestants`, `contestant-journey`, `perm-localisation-positive`) are inside run 3's chain and are covered.

**Fix:** add three scoped runs to 272-16 Task 2 and to VALIDATION: `272-close-bank-auth`, `272-close-invitation-contract`, `272-close-invitation-landing`. Change the `bank-auth` row from "not run" to run, giving the reason "imports the changed mock issuer; named by SC4".

---

## Warnings

**W1. The scratch specs' sequencing makes the planned red patterns unreachable (272-07 Task 1, 272-10 Task 1).** Both specs say "serial". Under `test.describe.serial`, the first failure skips everything after it. 272-07 R1 expects (0) and (4) green with (1)(2)(3)(5)(6) red, but (4) would be skipped. R2 expects both (4) and (6) red, but (6) would be skipped once (4) fails, so the cookie-binding plant is never seen in a browser. 272-10's red run expects (3) green after (1) and (2) fail. **Fix:** require ordered but independent tests (`fullyParallel: false`, workers 1, default mode, no `describe.serial`). Each test sets up what it needs: (2) and (5) start their own flows, and (6) is independent. Alternatively, split R2 into R2a (host-project check) and R2b (cookie binding) so each red run shows one check.

**W2. One in-suite negative control cannot pass as written (272-02 Task 2, D-07).** The acceptance expects every check, when removed, to make its refusal case relay. Remove `host-lookup` and resolve to `'unavailable'`: the next check, `host-project`, then refuses with 400 because `'unavailable' !== state.p`. The redirect stays closed; only the status moves from 503 to 400. **Fix:** state the expected outcome per check when it is disabled. The four checks that close the redirect (`signature`, `origin-shape`, `not-deployment-host`, `host-project`) must relay, with the fakes chosen so the remaining checks pass. `host-lookup` disabled is asserted as "answered 400 by `host-project` instead of 503".

**W3. An empty secret is not refused (272-01 Task 1, 272-02 Task 2, 272-03).** `constants.IDENTITY_CALLBACK_SERVER_SECRET` falls back to `''` (`lib/server/constants.ts:4`). The start-up rule requires it only when a provider is configured, and dev skips the start-up check. On a host-mode deployment without a provider, the central route would still verify states under an HKDF subkey of the empty string, which anyone can forge. The return-host check still bounds the redirect to a verified tenant of the named project. **Fix:** `signOidcState` throws and `verifyOidcState` answers `{ ok: false }` for an empty or whitespace secret, with a unit case. The central route answers 404 (or 503) when the secret is unset.

**W4. Assumption A2: the proxy is not stated as part of the fix (272-06 Task 1; 272-05).** `NODE_USE_ENV_PROXY=1` is set, and this host's `NO_PROXY` holds `localhost` but not `.localhost` (checked). A lookup override alone does not help a request that goes to the proxy. The plan's primary path works only because a dispatcher installed with `setGlobalDispatcher` *replaces* the env-proxy agent. **Fix:** say this in 272-06's action. Run `localhostResolution.test.ts` with `NODE_USE_ENV_PROXY=1` (the unit runner inherits it from `~/.bashrc`; assert that it is set) so the test proves the bypass. As a second layer, have 272-05 add `.localhost` to `NO_PROXY`/`no_proxy` for the Playwright process under the flag. `undici` is present only as a hoisted root package, so prefer the `Symbol.for('undici.globalDispatcher.1')` route, or record the lint outcome of the import.

**W5. The close's baselines do not exist on this host (272-16 Task 2, VALIDATION).** `tests/e2e-runs/270.1-full-4` and `tests/e2e-runs/270-full-edge-host` are absent here (`ls tests/e2e-runs`). 271's close hit the same gap and compared titles with `--list` instead (271-VERIFICATION). **Fix:** compare titles with `npx playwright test --list --project <p>` on the phase start, `2b0fb8252` (worktree or stash), and on the tip. Use `E2E-EXPECTED.json` for the counts. Name the reference used in the SUMMARY.

**W6. The renamed re-read lines leave `infra/README.md` stale (272-12 Task 2, 272-15).** 272-12 writes `served_build_after_smoke_<n>=` lines. `infra/README.md:496` documents `served_build_after_smoke=`, and no plan lists `infra/README.md`. The must-have "with no `smoke_hosts` … behaviour unchanged" also conflicts with renaming the line the `$DOMAIN` read prints today. **Fix:** keep `served_build_after_smoke=` byte-identical for `$DOMAIN` and add `served_build_after_smoke_host=<h> …` lines for the listed hosts. Add `infra/README.md` (the smoke row and the resolver's output description) to 272-15's files.

**W7. Assumption A3: the load check's local dry run binds the dev server to loopback (272-14 Task 3).** The command starts `PROJECT_RESOLUTION=host … yarn dev` on port 5173. `infra/scripts/load-check/README.md:195-201` says a Linux Docker reaches the host through the bridge gateway only when the dev server listens on `--host 0.0.0.0`. So `--add-host <label>.localhost:host-gateway` fails for a reason unrelated to A3, and the planned fallback (a `Host` header to `host.docker.internal`) fails the same way. **Fix:** start `yarn workspace @openvaa/frontend dev --host 0.0.0.0`, as the README does, with `PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost`. Settle A3 only after that.

**W8. SC4's last sentence is neither reworded nor recorded (272-16 Task 3).** SC4 still says "The phase closes on a green full E2E run, `bank-auth` and `contestant-identity-provider` projects included". The policy moves the full run to Phase 274. SC1 was reworded on the record; SC4 is not. **Fix:** 272-16 Task 3 adds a dated note to ROADMAP SC4 ("full run moved to Phase 274 by the operator's E2E policy of 2026-12-18; closed on scoped runs incl. `bank-auth` and `contestant-identity-provider`"), so the verifier does not read SC4 as unmet.

**W9. The research's Open Questions section is not marked resolved (Dimension 11).** `272-RESEARCH.md` § Open Questions (O-1–O-4) has no `(RESOLVED)` marker. The answers exist (CONTEXT: O-1 answered; O-2 → Q8 ★; O-3 → Q7 ★; O-4 → Q11 ★), so this is clerical. **Fix:** retitle it `## Open Questions (RESOLVED)` and add one `RESOLVED:` line to each item.

## Info

- **I1 (272-05).** Setup is placed "before the readiness poll ends". `E2E_PROJECT_ID_RESOLVED` is computed only *after* the readiness poll (`e2e-run.sh:1535`), so the mapping must come after that and before Playwright. Worth one corrected phrase.
- **I2 (272-05 teardown).** `DELETE … WHERE kind = 'subdomain' AND host LIKE '%.localhost'` is refused with OV104 when a project's subdomain primary has a sibling host (for example a custom host a combined edge-mode run gave it). Teardown failures are warnings and the next run retries, but the restore SQL could delete non-primary rows first.
- **I3 (comment hygiene, 272-06/07/10).** "outside the canonical suite until Phase 274" in config comments and spec headers points to a future phase. The bare form CLAUDE.md admits is `see phase 274`.
- **I4 (security, accepted).** The shared `link-address:` budget of 20 per day can be used up for a victim address through the central path (1 per 60 s), as it already can through the project path. This is an accepted consequence of D-18's shared key; record it in 272-09's SUMMARY.

---

## The planner's open items

| Item | Handled? | How |
|---|---|---|
| A1 Secure `oidc_state` on `http://e2e.localhost` | **Yes** | 272-06 test (0) asserts it by name and hands back if it is false (a product change for the operator). Chromium treats `*.localhost` as potentially trustworthy, so it is expected to hold. Depends on B1's fix (authorize with `intent: 'sign_in'`). |
| A2 Node `*.localhost` with `NODE_USE_ENV_PROXY` | **Partly** | The dispatcher route works because it replaces the env-proxy agent, but the plan never says so and the unit test does not prove it under the proxy (W4). |
| A8 adapter-node `https` default | **Yes** | 272-01 Task 2 reads the source. `infra/modules/frontend-service/main.tf:25` already states "No protocol header is set: every request reaches the task over HTTPS, which is the server's default." |
| Setup chain under host mode | **No: B1** | The chain pulls 1040 tests, among them Admin and mailed-link projects that cannot pass on a tenant `baseURL`. |
| 272-07 plants outside `files_modified` | **Yes** | They are temporary, reverted with `git checkout --`, and the verify checks `git diff --quiet -- apps/frontend/src`. 272-06's plant in `e2e-run.sh` is checked the same way. |
| 272-12 resolver line-count ripple | **Yes, but one doc is missed** | The pins (`resolve-deployment.test.ts`, `deploy-workflow.test.ts` `RESOLVE_OUTPUTS`) are in its files. `destroy.yml` does not expose `smoke`, so it is unaffected. Plan mode is unchanged. Only `infra/README.md` is missed (W6). |

## Dimension summary

| Dimension | Result |
|---|---|
| 1 Requirement coverage | PASS: INFRA-04 (01–07, 15, 16), INFRA-05 (11–14), EDGE-01 (08–10) all in frontmatter. SC1 and SC2 have unit and browser proof. SC3 is shown locally through the mock's fixed URI list (Q19 ★). SC4: smoke (11, 12), probe (13), load check with a multi-project scenario (14). |
| 2 Task completeness | PASS: every task has files, read_first, action, verify, acceptance and done. |
| 3 Dependencies/waves | PASS: no cycles. No two plans in one wave share a file (W1: 01, 04, 08, 11, 13; W2: 02, 03, 05, 09, 12; W3: 06, 14; W4: 07, 10). `depends_on` matches the symbols each plan uses. |
| 4 Key links | PASS: authorize→`signOidcState`/`oidcRedirectUri`; callback→`verifyOidcState`; central route→`hostProjects`; hostRoutes ordering; writer→`account-access`; resolver→`deploy.yml`. |
| 5 Scope | PASS: at most 3 tasks and at most 8 files per plan. |
| 6 must_haves | PASS. |
| 7 Context compliance | PASS: D-01..D-22 implemented, nothing deferred is included, and the four locked answers are honoured. |
| 7b Scope reduction | PASS: none found. |
| 7c Tier compliance | PASS: matches the Architectural Responsibility Map (state and keys on the frontend server, the return-host authority in `project_for_host`, `identity-callback` unchanged). |
| 8 Nyquist | PASS with W1/W2: VALIDATION exists and every task has an automated verify, but two red-run expectations are unreachable as written. |
| 9 Cross-plan data contracts | PASS: the state format is one module and 07's spec-signed state mirrors it. |
| 10 CLAUDE.md | **FAIL: B2** (targeted-run coverage). CLAUDE.md is not edited (272-15 verify). Comment hygiene: I3. |
| 11 Research resolution | W9 (clerical). |
| 12 Patterns | SKIPPED: no PATTERNS.md. |

## Security review (what holds)

- **Open redirect.** Signature first. Then the origin shape: same scheme and port as the request, no credentials, path or query. A deployment host is refused as the return host. `project_for_host(host) == state.p`. The location is rebuilt from parsed parts, and only `code`, `state` and `error` are copied. Each check has an in-suite control (W2 corrects one), and 07 tests (4) and (5) check it in the browser.
- **Login CSRF and browser binding.** The tenant's host-only cookie == state check stays first, before any signature work. Test (6) replays another browser's code and state, and R2 shows that check failing when disabled (W1 needed so R2 can show it).
- **Cross-tenant replay.** `claims.o === url.origin` and `claims.p === locals.projectId` are checked, each with planted controls.
- **Recovery enumeration.** `{ accepted: true }` is sent before any work. Slots are taken only for addresses the function would mail. Every address sees the same page (10 test (3)).
- **Recovery abuse.** `caller:central:` per-caller limit, `link-central:` 1 per 60 s, shared `link-address:` 20 per day; eligibility limited to Admin App grant shapes on live projects; host mode only; `service_role` only, with pgTAP `throws_ok` cases.

---

## § Revision 1 (2026-12-20, planner)

Every finding was checked against the code on `af14e34de` before it was applied. Closures were measured with `npx playwright test --list --project <p>`: `data-setup-base` 2, `edge-host-mode` 6 (with the edge flag), `contestant-password-recovery` 8, `invitation-landing` 13, `bank-auth` 16, `invitation-contract` 18, `admin-account-flows` 27, `contestant-identity-provider` 1040, `contestant-identity-provider-matrix` 1054 (contains the 1040). After the revision all 16 plans pass `gsd-sdk` `frontmatter.validate --schema plan` and `verify.plan-structure` with no errors, and no two plans in one wave share a file.

| Finding | Resolution | Where |
|---|---|---|
| B1 | Confirmed (`data-setup-identity-provider` → `voter-prefs-tracking`; 1040 tests). Both scratch projects now depend on `data-setup-base` alone; `scratch-central-recovery` already did, since that is `admin-account-flows`' dependency. The bank-ID spec seeds in its own `beforeAll`/`afterAll`: `setupFromTemplate('perm-identity-provider', { appSettingsOverride })`, `removeIdentityProviderUsersAndEntities` and `runTeardownAsserted('e2e-bankauth-idp-')`. Both hooks are idempotent because a failure restarts the worker. Test (0) POSTs `{ intent: 'sign_in' }` (confirmed: the authorize route skips the settings read for it). `--list` ceilings are 10 for bank-ID (the spec's 7 + 2) and 8 for recovery, listing only the base setup/teardown and the project, recorded at every run. | 272-06 must-haves, Task 1, Task 2; 272-07 acceptance; 272-10 Task 1; CONTEXT D-13; VALIDATION |
| B2 | `bank-auth`, `invitation-landing` and `invitation-contract` added. The close is now nine runs, cheapest closure first, each with its measured closure and reason. The separate `contestant-identity-provider` run is folded into `contestant-identity-provider-matrix`, whose closure contains it; both are checked by project name in that run's report. Folding it saves one ~40 min near-full run, and the separate run stays a non-★ alternative in Q18. | 272-16 must-haves and Task 2 (table, verify, acceptance); VALIDATION runs table; Q18; CONTEXT D-22; Q6/Q7 change lines; ROADMAP plan list line |
| W1 | No `test.describe.serial` in either scratch spec. Tests run in file order in one worker but are independent: 07 (2) and (5) start their own flows, and 10 gives each test its own admin user. Red runs must show 0 "did not run", and there is a `grep -c describe.serial` = 0 gate. R2 may be split into R2a/R2b if one run cannot show both checks. | 272-07 Task 1; 272-10 Task 1; CONTEXT D-13/D-14; VALIDATION |
| W2 | Expected outcome stated per removed check, with fakes under which the remaining checks pass: `signature`, `origin-shape`, `not-deployment-host` and `host-project` off each relay; `host-lookup` off gets `host-project`'s 400 instead of 503. | 272-02 Task 2 behaviour and acceptance; CONTEXT D-07; VALIDATION |
| W3 | Confirmed (`constants.ts:4` falls back to `''`). An empty or whitespace secret makes `signOidcState` throw and `verifyOidcState` answer `{ ok: false }`, including for a state forged under the empty-string subkey; unit cases cover it. The central route answers 404 when the secret is unset. Authorize sets no cookie (existing 500 path), and the callback answers `invalid_state`. | 272-01 Task 1; 272-02 Task 2; 272-03 Tasks 1–2; new CONTEXT D-06a; VALIDATION |
| W4 | Confirmed (`NO_PROXY` has `localhost`, `127.0.0.1` and `127.0.0.0/8`, not `.localhost`). The action now says the dispatcher replaces the env-proxy agent and delegates other hosts to it. The `Symbol.for('undici.globalDispatcher.1')` route is preferred, and the lint outcome is recorded if `undici` is imported. The unit test asserts `NODE_USE_ENV_PROXY === '1'`, plus a delegation case. The wrapper appends `.localhost` to Playwright's `NO_PROXY`/`no_proxy`. | 272-06 Task 1; 272-05 Task 1; CONTEXT D-12/D-13; VALIDATION A2 |
| W5 | Confirmed: neither directory is on this host. Titles are compared with `--list --project <p>` in a `2b0fb8252` worktree and on the tip; counts are checked against `E2E-EXPECTED.json`; the SUMMARY names the reference. | 272-16 Task 1 step 4, Task 2; VALIDATION; CONTEXT D-22 |
| W6 | `served_build_after_smoke=` stays byte-identical for `$DOMAIN`; listed hosts add `served_build_after_smoke_host=<host> <sha>` lines; a workflow test pins the empty-list output. `infra/README.md` is added to 272-15 Task 2 (the smoke row and the resolver output). | 272-12 Task 2; 272-15 frontmatter and Task 2 |
| W7 | Confirmed (`load-check/README.md` § Running it). The dry run starts `yarn workspace @openvaa/frontend dev --host 0.0.0.0` with `ANALYTICS_PROVIDER=log`, records the bind (`ss -ltnp`), and judges A3 only after that. The fallback gets `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal`. | 272-14 Task 3; VALIDATION A3 |
| W8 | 272-16 Task 3 adds a dated SC4 note to ROADMAP (full run moved to Phase 274 under the 2026-12-18 policy; closed on scoped runs incl. `bank-auth` and `contestant-identity-provider`), with a grep gate. | 272-16 Task 3 |
| W9 | `## Open Questions (RESOLVED)` with one `RESOLVED:` line per item, pointing to the operator answer O-1 / D-12, Q8 / D-12, Q7 / D-10 and Q11 / 272-12. | 272-RESEARCH.md |
| I1 | Mapping placed after `E2E_PROJECT_ID_RESOLVED` (≈ line 1535, after the readiness poll) and before Playwright starts. | 272-05 Task 1; CONTEXT D-12 |
| I2 | Confirmed (OV104 on deleting a primary with siblings). Teardown deletes non-primary `*.localhost` rows first, then primaries, after the edge helper's cleanup. A remaining OV104 is a warning retried at the next run's start. The dry setup adds a two-host case. | 272-05 Task 1; CONTEXT D-12 |
| I3 | Comment and header wording is `see phase 274` only. | 272-06 Tasks 1–2; 272-07 acceptance; 272-10 Task 1 |
| I4 | Recorded as an accepted consequence in 272-09's SUMMARY requirement. | 272-09 Task 2 acceptance |

Nothing was rejected. One deviation from the check's literal fix: under B2 the close does not add a separate `contestant-identity-provider` run, because the matrix run's closure already contains it (measured), and repeating it would be a second near-full-length run. The separate run is offered as a non-★ box in Q18.

---

## § Re-check (iteration 2)

**Checked:** 2026-12-20, tip `0fe1704f5` (revision 1 on top of `af14e34de`). Every claimed resolution was read in the plan text itself, not only in the § Revision 1 table, and the load-bearing ones were checked against the code.

### Verdict: PASS (0 blockers, 1 warning, 1 info)

Both blockers and all nine warnings are resolved in the plans. The four info items are addressed. The revision broke nothing structural:
- Waves and `depends_on` are unchanged.
- The only `files_modified` change is `infra/README.md` added to 272-15, and no other wave-5 plan touches it.
- Every new acceptance criterion is mechanical (a grep, a count or a run-directory check).

### Findings, as resolved

| Finding | Status | Evidence in the plans |
|---|---|---|
| B1 | **Resolved** | 272-06 Task 1: `dependencies: ['data-setup-base']`, with an explicit "not `data-setup-identity-provider`". New must-have: `--list` closure ≤ 10 / ≤ 8, listing only `data-setup-base`, `data-teardown-base` and the project, with a `grep -c "perm\|identity-provider\]"` = 0 gate, re-recorded in 07, 10 and 16. Task 2: the spec's own `beforeAll`/`afterAll` reuse `setupFromTemplate('perm-identity-provider', …)`, `removeIdentityProviderUsersAndEntities` and `runTeardownAsserted('e2e-bankauth-idp-', client)`. All three exist (`tests/setup/contestant/identity-provider.teardown.ts`, `tests/setup/shared/assertTeardown.ts:39`). Test (0) POSTs `{ intent: 'sign_in' }`, which skips the settings read (confirmed in `authorize/+server.ts`). |
| B2 | **Resolved** | 272-16 Task 2 has nine runs, including `bank-auth`, `invitation-contract` and `invitation-landing`, each with its closure and its reason. The verify loop names all nine directories. 272-04 and 272-09 SUMMARY requirements name the deferred projects. |
| B2 deviation (no separate `contestant-identity-provider` run) | **Accepted** | `contestant-identity-provider-matrix` has `dependencies: ['contestant-identity-provider']` (`tests/playwright.config.ts:592`). A `--project` run therefore executes the 1040-test closure in full and reports it, and the plan checks both project names in the run's JSON report with every test passed. A separate run would repeat about 40 minutes of the same tests on the same tip and prove nothing new. |
| W1 | Resolved | 07 and 10: "ordered but independent, never `test.describe.serial`", with each test starting its own flow and using its own identity or admin. Red runs require 0 "did not run", with a `grep -c describe.serial` = 0 gate. The R2a/R2b split is allowed. |
| W2 | Resolved | 272-02 states the outcome per check, with fakes under which the remaining checks pass: four of them relay, and `host-lookup` off gives `host-project`'s 400 instead of 503, asserted by name. |
| W3 | Resolved | 01: signing throws and verifying fails closed on an empty or whitespace secret, including a forgery under `hkdf('')`. 02: the route answers 404 with an empty secret, before the state is read. 03: authorize sets no cookie (existing 500 path), and the callback answers `invalid_state`. |
| W4 | Resolved | 06: the dispatcher replaces the env-proxy agent and delegates non-`.localhost` hosts to it. The `Symbol.for('undici.globalDispatcher.1')` slot is preferred. The unit test asserts `NODE_USE_ENV_PROXY === '1'` and has a delegation case. 05: the wrapper appends `,.localhost` to Playwright's `NO_PROXY`/`no_proxy`. |
| W5 | Resolved, with W10 below | 16 Task 1 step 4 lists the base at `2b0fb8252` and the tip, and checks counts against `E2E-EXPECTED.json`. |
| W6 | Resolved | 12: `served_build_after_smoke=` stays byte-identical, with a gate requiring no removed line in the `git diff`; per-host lines are `served_build_after_smoke_host=`. 15: `infra/README.md` is in its files, with a grep gate. |
| W7 | Resolved | 14 Task 3: `yarn workspace @openvaa/frontend dev --host 0.0.0.0` with `ss -ltnp` recorded, `ANALYTICS_PROVIDER=log`, and the fallback's `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`. |
| W8 | Resolved | 16 Task 3 writes a dated SC4 note, gated by `grep -n "moved to Phase 274"`. |
| W9 | Resolved | RESEARCH now has `## Open Questions (RESOLVED)` with four `RESOLVED:` lines. |
| I1 | Resolved | 05 places the mapping after `E2E_PROJECT_ID_RESOLVED` (≈1535) and before Playwright. |
| I2 | Resolved | 05 teardown deletes non-primary rows first, then primaries, and the dry setup gains a two-host case. |
| I3 | Resolved | 06, 07, 10: `see phase 274` is the only phase reference. |
| I4 | Resolved | 09 records it as an accepted consequence in its SUMMARY. |

### Remaining

**W10 (warning; 272-16 Task 1 step 4): the worktree for the base listing has no dependencies, so the step fails as written.**
- `git worktree add ../vaa-272-base 2b0fb8252` puts a checkout at `/home/user/vaa-272-base`. It has no `node_modules`, and no parent directory has one.
- `npx playwright test --list` there cannot resolve `@playwright/test` or `dotenv`, which `tests/playwright.config.ts` imports, nor the built workspace packages the specs import.
- `yarn install` plus `yarn build` in a second tree would take tens of minutes on this host.
- **Fix, either of:**
  - Extract the base `tests/` inside the repository, so Node resolves the root `node_modules`: `mkdir -p tmp/272-base && git archive 2b0fb8252 tests | tar -x -C tmp/272-base`, then `cd tmp/272-base/tests && npx playwright test --list --project <p>`. `tmp/` is gitignored. Confirm the preflight-free `--list` loads there.
  - Or replace the base listing with `git diff --name-only 2b0fb8252..HEAD -- tests/tests/specs ':!tests/tests/specs/_scratch'` = empty, plus the tip's per-project counts equal to `E2E-EXPECTED.json`. With no canonical spec changed, the titles are then equal by construction.

  Either way, name the method in the SUMMARY.

**I5 (info):** the bank-ID scratch spec's `beforeAll` replaces the suite project's `app_settings` row with the identity-provider template's. Close run 4 is followed by single-mode runs 5–9, and each starts with `data-setup-base`, which re-seeds the base settings. Make sure the spec's `afterAll` and run 5's base setup leave no identity-provider registration modes behind. If run 5 shows a settings-dependent failure, look here first.

### Recommendation

Proceed to execution. Apply W10's one-line fix to 272-16 before the close; it does not affect plans 01–15.
