# Phase 272: operator round

**Phase:** 272 Central Bank-ID Callback and Multi-Host Probes (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-20, with the plans, by a planning subagent of the main session (no discuss-phase; `272-CONTEXT.md` is in assumptions style).
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**.

Plan 272-01's first task reads this file. It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

**Already answered by the operator on 2026-12-20 (S1, S2, S3, O-1):** recorded below as ticked; they are locked, not open.

**Hard to reverse, and therefore stop items wherever they appear:** zone-scoped flow cookies or a central code exchange (S1's other options), performing any operator touchpoint from this phase (Q20). The ★ answers are reversible with one caveat: Q14 ★ adds the phase's one migration (`00046`), which is append-only once it has been pushed to a hosted database. Before that push it can still be replaced by Q14's alternative; after it, a later migration would have to drop the three functions.

References: `272-RESEARCH.md` (F1–F13, D1–D9, Q-SCOPE, O-1–O-4, A1–A8, P1–P18), `272-CONTEXT.md` (D-01–D-22). Plans: 01 the signed state and the central callback address; 02 the central relay route; 03 the tenant's authorize and callback; 04 the mock issuer's registered-URI mode; 05 the host-mode wrapper; 06 the host-mode Playwright side; 07 the bank-ID scratch proof; 08 the central-recovery migration; 09 `account-access`'s deployment-scope recovery; 10 the projectless writer and the recovery scratch proof; 11 the smoke host list; 12 the deploy wiring; 13 the probe's `--host`; 14 the multi-project load check; 15 docs and skills; 16 orchestrator close.

---

## Answered (locked)

### S1. Where the code is redeemed (INFRA-04; research D1)

- [ ] (a) Zone-scoped flow cookies; the central host does everything. **stop**
- [x] ★ **(b) The code exchange stays on the tenant host; the central host is a stateless signed-state relay.** Answered by the operator 2026-12-20. INFRA-04 bullet 2 and SC1 reworded in `2b0fb8252`. Plans 272-01, 02, 03, 07.
- [ ] (c) The central host redeems and registers, then hands an encrypted, browser-bound token to the tenant. **stop**

### S2. Which "deployed probe" takes the host list (INFRA-05; research D8)

- [x] ★ **Both:** (i) the smoke gate and `deploy.yml`'s served-build re-read, and (ii) `probe-hosted.mjs --host`. Answered by the operator 2026-12-20. Plans 272-11, 12, 13.

### S3. Phase 270's Q8 gap: the Admin App recovery from the central host (research Q-SCOPE)

- [x] ★ **Fix it in Phase 272**, as its own plans. Answered by the operator 2026-12-20. Design: Q14 below. Plans 272-08, 09, 10.

### O-1. Who builds the host-mode E2E harness

- [x] ★ **272 builds it** (an opt-in wrapper mode serving the frontend in `host` mode on `*.localhost:5173`, tenant hosts mapped before the preflight), reusable by Phase 273, which adds the host-mode preflight proof. Answered by the operator 2026-12-20. Plans 272-05, 06.

---

## Open questions

### Q1. The state's form and key (research D2)

- [ ] ★ **A compact JWS, HS256, with `jose`; the key an HKDF-SHA256 subkey of `IDENTITY_CALLBACK_SERVER_SECRET`** (salt `openvaa`, info `oidc-state/v1`). No new secret, variable or CFG row; every server that can start a bank-ID flow already holds the secret (D-01).
- [ ] **A new secret `OIDC_STATE_SECRET`.**
  - Change: 272-01 Task 1 reads it instead; `apps/frontend/src/env.ts`, `lib/server/startup/requiredEnv.ts`, `infra/modules/frontend-service/task-environment.json`, the env-pair registry and the CFG audit row gain it (272-01 Task 1 files widened); 272-05 writes it into the run's frontend env; 272-15 documents the SSM parameter. Not stop; an operator touchpoint per deployment.

### Q2. Which modes sign the state (research D2)

- [ ] ★ **Both modes** (D-02): one code path; the single-mode identity-provider specs exercise it.
- [ ] **`host` mode only.**
  - Change: 272-03 Task 1 keeps a random state in `single` mode and Task 2 skips the claim checks there; the close's `contestant-identity-provider` runs then prove only that nothing changed. Not stop.

### Q3. How the tenant knows the central callback URL (research D3)

- [ ] ★ **Derived**: the request's scheme and port, the **first** `DEPLOYMENT_HOSTS` entry, the route path (D-04). No new variable.
- [ ] **A new variable `CENTRAL_ORIGIN`.**
  - Change: 272-01 Task 2 reads it in `host` mode (required there by the start-up rule); `task-environment.json`, `env.ts`, the CFG row, 272-05's dev-server spawn and 272-15's docs gain it. Not stop.

### Q4. The central route (research D4)

- [ ] ★ **A separate route `/api/oidc/central-callback`, class `central`**, its entry before the `/api/oidc` tenant entry (D-05).
- [ ] **One path `/api/oidc/callback`, class `any`, branching on the host class.**
  - Change: 272-01 Task 2 adds no route constant; 272-02 moves the relay into the callback route behind a `hostClass === 'deployment'` branch and changes the route's class (265's handle tests that pin it change); 272-03 Task 2 shares the file. Not stop; one handler with two security roles.

### Q5. What the central host answers a refused or expired state (research D4, P9)

- [ ] ★ **Bare 400 (503 for an unreadable host lookup), no body, `no-store`; an expired but authentic state is relayed** so the tenant shows `invalid_state` in its locale (D-03, D-06).
- [ ] **Expired states refused on the central host too.**
  - Change: 272-02 Task 2 drops `allowExpired`; a user returning after ten minutes sees a bare 400 on the central host instead of the tenant's localized error screen. Not stop.

### Q6. The mock issuer as a provider that registers one URI (research D5)

- [ ] ★ **Opt-in `MOCK_OIDC_REDIRECT_URIS`**, set only by the host-mode run; default runs unchanged (D-11).
- [ ] **Always on** (the mock registers `http://localhost:<port>/api/oidc/callback` in every run, plus the central URI in host mode).
  - Change: 272-04 Task 1 makes the check unconditional and the wrapper (272-05) sets the list in every run; `bank-auth`, already in the close (Q18 ★), then also guards its direct token calls. Not stop.

### Q7. Comparing the id_token's nonce (research D6)

- [ ] ★ **Not in this phase**; a recorded follow-up with PKCE (D-10).
- [ ] **Here**, as one more plan.
  - Change: a new plan after 272-03: the callback compares `claims.nonce` with the `oidc_nonce` cookie (`invalid_token` when it differs); the mock echoes the JAR's nonce; unit cases and a planted control; `bank-auth` is already in the close (Q18 ★). Not stop.

### Q8. How local tenant hosts are made (research O-2)

- [ ] ★ **A run-local `tenant_zone = 'localhost'`**, recorded and restored in the wrapper's teardown (and by the next run after a crash); real subdomain hosts through `test_project_subdomain_set` (D-12).
- [ ] **Custom verified hosts through the 270 helper** (`test_project_primary_host_set`), no tenant zone.
  - Change: 272-05 Task 1 installs the 270 helper under the new flag instead of a new fixture and writes no `tenant_zone`; 272-07's third project uses a custom host; the "reserved name inside the zone" is then shown by unit tests only. Not stop.

### Q9. The harness flag

- [ ] ★ **`PLAYWRIGHT_FRONTEND_HOST_MODE=1`**, `FRONTEND_PORT=5173` required, combinable with `PLAYWRIGHT_EDGE_HOST_MODE`, refused with `PLAYWRIGHT_DOWNSTREAM_FIXTURE`; the suite project on `e2e.localhost`; central host `admin.localhost` (D-12, D-13).
- [ ] **Another tenant label or central label** (for example `suite.localhost`, `central.localhost`).
  - Change: the constants in 272-05 Task 1 and 272-06 Task 1, the mock's URI list, and the specs' expectations. A central label other than `admin` must be listed in `reserved_subdomains` for the run. Not stop.

### Q10. What the smoke run does on the extra hosts (research D7)

- [ ] ★ **The gate only** (build, origin, served project per host; the central host's health and a voter 404); the voter and contestant specs stay on `baseURL`; "exactly one project" kept (D-15).
- [ ] **One voter run per host.**
  - Change: 272-11 Task 2 makes `assertSmokeProjects` accept one project per host and the voter spec reads its host from the project name; needs the `smoke` dataset seeded in every listed project (an operator data task before the first such deploy). Not stop.

### Q11. Where `deploy.yml` reads the host list (research O-4)

- [ ] ★ **An optional `smoke_hosts` array in the deployment's entry** of `infra/bootstrap/deployments.auto.tfvars.json`, printed by `resolve-deployment.sh` as `smoke_hosts=` (D-16). Reviewable in git, per deployment, like `smoke`.
- [ ] **A GitHub environment variable `SMOKE_HOSTS`** (`vars.SMOKE_HOSTS` of the deployment's environment).
  - Change: 272-12 Task 1 is dropped (no `resolve-deployment.sh` change); Task 2 reads `${{ vars.SMOKE_HOSTS }}`; the guide says where to set it. Not stop.

### Q12. What `probe-hosted.mjs --host` checks (research D8 (ii))

- [ ] ★ **`project_for_host(h)` answers a project, and `rows.read-whole` runs for that project too**; lines name the host and "answers a project/none", never the uuid (D-16a).
- [ ] **Only that the host answers a project.**
  - Change: 272-13 Task 1 drops the per-host `rows.read-whole`. Not stop.

### Q13. The load check's multi-project scenario (research D9)

- [ ] ★ **Repeated `--journey <file>[@<weight>]`, repeated `--base-url`/`--confirm-target`, one k6 scenario per journey tagged `host`, per-host figure lines; one shared Supabase host; `candidate-load-check.sh` unchanged** (D-16b).
- [ ] **Also the candidate load check.**
  - Change: a fourth task in 272-14 for `candidate-load-check.sh` and `candidate-journey.js`. Not stop.

### Q14. The central-host Admin recovery: the design (S3's how)

Today a recovery asked on `https://admin.<zone>/admin/forgot-password` names no project: the projectless writer refuses before any request, and the page shows "email sent" with nothing sent.

- [ ] ★ **R-B: a deployment-scope recovery in `host` mode** (D-17..D-21). The browser calls `request-recovery` with `app: 'admin'` and no project; the function, in `host` mode only, takes a central caller slot, mails a recovery link on `ADMIN_ORIGIN` to an address that holds an Admin App grant anywhere the deployment serves, in the deployment's default texts. One migration (`00046`: `admin_recovery_link_request`, `admin_recovery_link_release`, `access_caller_take_central`), pgTAP `99a-`. Every entry to the Admin App works, a bare bookmark included. Plans 272-08, 09, 10.
- [ ] **R-A: the central host's request names a project** carried from the URL: the Admin App's signed-out redirect keeps the project (`/admin/login?redirectTo=/admin/<id>/…`), the login page passes `project=<id>` to forgot-password, whose writer is built for that project; `account-access` serves it as today (`recovery_link_request` already admits global, account and project grants). No migration.
  - Change: 272-08 and 272-09 are not executed; 272-10 Task 2 is rewritten (the login and forgot-password pages and the admin context carry the project; the scratch spec starts from `/admin/<id>/…`); a bare `/admin/forgot-password` with no project still sends nothing, which 272-16 records as EDGE-01's remaining narrowing. Not stop.

### Q15. Who a deployment-scope recovery mails (Q14 ★ only)

- [ ] ★ **A confirmed address holding an Admin App grant shape**: a `global` or `account` admin grant, or a `project` admin or editor grant on a project not archived (the frontend's `ADMIN_GRANTS`) (D-18).
- [ ] **Any grant** (as `recovery_link_request` admits, candidates included).
  - Change: 272-08 Task 1's eligibility clause and its pgTAP cases; a candidate who asks on the central host then sets a password and meets the Admin App's refusal. Not stop.

### Q16. The texts of a deployment-scope recovery mail (Q14 ★ only)

- [ ] ★ **The deployment's defaults**: the shipped texts in the request's locale (else `en`), From `SMTP_FROM`, Reply-To `MAIL_REPLY_TO` when set, no project name (D-19).
- [ ] **One project's customisation** (for example the oldest active project's), read with `account_access_mail_settings`.
  - Change: 272-09 Task 1 reads that project's settings in the central issuer; the mail then names a project the address may not belong to. Not stop; not recommended.

### Q17. The log line of a project-less request (Q14 ★ only; OBS-01)

- [ ] ★ **`scope: "deployment"` and no `project`** on its `call` and `mail` lines; OBS-01's note gains this one exception (D-20).
- [ ] **No line at all for such requests.**
  - Change: 272-09 Task 1 (the `mail` line) and Task 2 (the `call` line) write nothing; the figures then miss central recoveries. Not stop.

### Q18. The closing runs (272-16)

- [ ] ★ **Nine scoped runs on the tip**, cheapest first: `edge-host-mode`, `contestant-password-recovery`, `scratch-central-recovery`, `scratch-central-bank-id`, `invitation-landing`, `bank-auth`, `invitation-contract`, `admin-account-flows`, `contestant-identity-provider-matrix` (its closure contains `contestant-identity-provider`); no full run (Phase 274, noted on ROADMAP SC4 by 272-16) (D-22). `bank-auth` runs because it imports the changed mock issuer and SC4 names it; the invitation projects because they drive the changed `account-access` and `mailedLink.ts` outside the identity-provider chain.
- [ ] **Also a separate `contestant-identity-provider` run** (1040 tests, a second near-full-length run that repeats what run 9 already contains).
  - Change: 272-16 Task 2 adds the run before the matrix run. Not stop.
- [ ] **Also `contestant-email-registration`, `contestant-code-registration` and `candidate-mail` as their own runs** (already inside run 9's chain).
  - Change: 272-16 Task 2 adds three runs. Not stop.

### Q19. A third subdomain's proof on hosted staging (SC3)

- [ ] ★ **Local proof only in this phase** (the mock's fixed URI list, 272-07 test 3); the hosted proof follows the operator's 264 applies and the Idura registration, described in the guide (272-15) and listed for the operator by 272-16.
- [ ] **Hold the phase open until a hosted bank-ID sign-in on a third subdomain is seen.**
  - Change: 272-16 adds a `checkpoint:human-verify` after the operator's registration and applies. Not stop, but the phase waits on the operator.

### Q20. Operator touchpoints (informational)

- [ ] ★ **Documented, never performed**: the Idura registration of `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback`, the 264 applies, the hosted migration push, `smoke_hosts` per deployment, a hosted multi-project load run (272-15, 272-16).
- [ ] **Perform one of them from this phase.**
  - Change: **stop**. A hosted change; the operator does it.

---

## Answers applied

(Filled by 272-01 Task 1 and each named executor.)
