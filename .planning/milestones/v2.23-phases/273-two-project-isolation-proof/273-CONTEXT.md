# Phase 273: Two-Project Isolation Proof — Context

**Gathered:** 2026-12-21, in assumptions mode (no discuss-phase; planned by a subagent of the main session)
**Status:** Ready for execution. The operator answered the research's three stop items on 2026-12-21 (S1, S2, S3; recorded below as locked). Every other choice is an item of `273-OPERATOR-ROUND.md`, and the plans are written at its ★ answers.
**Tip at planning:** `94e4919e2` (`feat/multi-tenant-foundations`; the research commit). The phase start for the close's diff checks is `94e4919e2`; after any rebase, 273-06 re-derives it as the parent of the rebased planning commit.
**Source research:** `273-RESEARCH.md` (findings F1–F13, decision options D1–D8, pitfalls P1–P16, assumptions A1–A6, open questions Q1–Q7, the module-state inventory M1–M15, the five planted leaks, Validation Architecture). Below, research pitfalls are cited as "pitfall P<n>" and planted leaks as "plant P<n>", because the research uses `P` for both.

<domain>
## Phase Boundary

It is proven, not assumed, that one frontend process serving two projects at once never shows one project's anything to the other. This phase delivers **RES-05** and its three success criteria:

- **SC1, the preflight in both modes.** In `host` mode global setup proves that the run's tenant host resolves to the seeded project, both in the database and in what the server serves, and that the server resolves projects by host at all (a host no project holds, and the central host's `/`, answer 404). It aborts naming both ids when any of that fails. In `single` mode the preflight is byte-identical in behaviour to today's. Today a dev server started in `single` mode by mistake passes a host-mode run's preflight (measured by 272-06's planted run, research F2); this phase closes that gap.
- **SC2, the two-project spec.** One scratch spec in `host` mode (both host-mode flags), with two projects of its own on two tenant hosts, shows under concurrent requests that data, settings, translation overrides, the default locale, the locale subset and the Admin App gates never cross, and that a support ticket filed on one project's host lands in that project, is invisible in the other's queue and notifies only its own admins, with links on the central origin (the 270.1 hand-over).
- **SC3, the spec has teeth.** Five planted leaks, each applied as a patch file for one run and reverted, each turn their target tests red; the spec is green without them. SC3's closing full `single`-mode run moves to Phase 274 by a dated ROADMAP note (operator S1); 273 closes on scoped runs.

The research found no live cross-project leak (module-state inventory, research F13): every server memo is keyed, the project-dependent i18n state is request-scoped, and settings, overrides, election data and Admin admission are read per request. The spec is therefore a regression proof whose teeth come from the plants, not a bug hunt.

No migration, no pgTAP file, no product source change (research F12): every change is to the E2E harness, its unit tests, one frontend unit test file, test fixtures and docs. The plants touch `apps/frontend/src` only while one run is in flight and are reverted with `git diff --quiet` asserted.

Not in this phase: the full E2E run (Phase 274, S1); moving the scratch spec into the canonical suite (Phase 274); the per-project analytics switch, which has no SSR observable and is unit-proven by 263/267 (Q6 ★); production (`adapter-node`) multi-project load, covered by 272's k6 scenario; custom domains per project; any multi-project UI (milestone boundary); lifting the wrapper's refusal of the downstream fixture with a host-mode flag (S3's alternative (a)); any operator touchpoint.
</domain>

<decisions>
## Implementation Decisions

### Locked by the operator (2026-12-21)

- **S1 / D7 = ★, the closing full run moves to Phase 274.** SC3's "The phase closes on a green full E2E run in `single` mode with the two-project spec green" is met at 274. 273-06 appends a dated note to ROADMAP SC3 in the form 272 used, and adds the new spec to Phase 274's "Canonical suite" paragraph. 273 closes on scoped runs: the new project, `scratch-central-bank-id`, `scratch-central-recovery` and the single-mode `invitation-contract` (D-14).
- **S2 / D6 = ★, all five plants**, each seen red in one run of its own, each applied as a patch file from `plants/` in this phase directory and reverted with `git diff --quiet` verified. There is no product environment flag and no test-only module (research D5 (c) rejected): the leak exists only in the working tree, only for one run.
  - **Plant P1**, an unkeyed module cache in the root universal load (`routes/+layout.ts`): the first request's customization, settings and election data are reused for every later request. The roadmap's own example. 273-03.
  - **Plant P2**, the locale memo keyed by a constant (`lib/server/i18n/projectLocales.ts`, `entryOf(reader.projectId)` → `entryOf('')`). 273-03.
  - **Plant P3**, one i18n scope object shared by concurrent requests (`lib/server/i18n/requestScope.ts`): crosses only when requests interleave. 273-03.
  - **Plant P4**, Admin App admission cached per user rather than per (user, project) (`lib/server/project/namedProjectHandle.ts`). 273-04.
  - **Plant P5**, the root server load's `projectId` taken from an unkeyed module cache (`routes/+layout.server.ts`), which files a ticket into the wrong project. 273-05.
- **S3 / D8 = ★ (b).** `projectChoices` (271's hand-over) is proven by a unit test of the protected layout's choices in `host` mode for three admins (α admin of A, β admin of B, γ admin of both), red under a planted control, plus browser checks of the Admin App's landing and cross-project 404s on the central host in the spec's test (6). The downstream fixture stays refused with the host-mode flags.

### The host-mode preflight (D1, D2; Q1, Q2, Q3)

- **D-01** In `tests/global-setup.ts`, after `assertServedApp` and only when `process.env.E2E_FRONTEND_HOST_MODE` is set (the predicate `runOrigin.ts` uses; the wrapper sets it only under `PLAYWRIGHT_FRONTEND_HOST_MODE` and unsets it otherwise), `assertServedProjectByHost` runs **instead of** `assertServedProject`. Without the variable the call, its arguments, its order and every string are today's (Q2 ★: no new single-mode check). Three checks, in order, each a named check:
  - **H1, `database-mapping`:** `project_for_host(<baseURL hostname>)`, called anonymously with the publishable key, equals the suite project.
  - **H2, `served-project`:** `GET baseURL` serves `data-project-id` equal to the suite project (absent, placeholder, another id and a 404 are each a failure).
  - **H3, `resolution-by-host`:** `GET http://preflight-<8 random hex>.localhost:<port>/` and `GET <centralOriginFromEnv()>/` each answer 404 with no `data-project-id`. A fresh random label per run (pitfall P2); never a fixed label.
- **D-02** Every failure reuses `FAILURE_HEADLINE` (`tests/tests/support/preflight.ts`), so the wrapper's exit 6 and its literal drift guard are unchanged. The block names, field by field: the check, the reason, the host asked, the observed project (or `(no project)`, `(attribute absent)`, the placeholder, or the status), the expected project, the database's answer, the port and base URL, and remedies that name the host mapping (`test_project_subdomain_set`, the wrapper's step 5a) and `PROJECT_RESOLUTION=host` / `DEPLOYMENT_HOSTS`, never `PUBLIC_PROJECT_ID`. A host-mode success prints one line, `E2E SERVED PROJECT OK <id> (host <hostname>)`.
- **D-03** Q1 ★: the logic is a pure function with its I/O injected (`getHtml`, `projectForHost`, `freshLabel`), exported from `tests/tests/support/servedProject.ts` beside `describeServedProject`; `assertServedProject` moves there **unchanged** (only the `export` keyword added), so both are unit-testable; global setup stays a thin adapter that builds the real `getHtml` (Node `fetch`, `redirect: 'manual'` for H3 and `'follow'` for H2) and `projectForHost` (`POST <supabaseUrl()>/rest/v1/rpc/project_for_host` with `{ p_host }` and the publishable key as `apikey` and bearer). Unit tests in `tests/tests/utils/servedProject.test.ts`, the `preflight.test.ts` form, red first on the missing exports.
- **D-04** Q3 ★: each abort is seen red twice. (i) Unit: one case per abort, each asserting both ids in the message, plus a planted control (H3 skipped → the single-mode-server and central-page cases go red). (ii) E2E: three planted wrapper runs, each a patch file under `plants/` applied to `tests/scripts/e2e-run.sh` for one run, each expected to end with the wrapper's status **6** (`wrapper-exit` = 6; `exit`, Playwright's own status, = 1), `preflight-failures` ≥ 1, `preflight-successes` 1 (the checkout clause passes before the served-project check), no `E2E SERVED PROJECT OK` line and no spec body run:
  - **W1** the dev server spawned with `PROJECT_RESOLUTION=single` (272-06's plant): H3 aborts;
  - **W2** step 5a maps `e2e` to the default project `00000000-0000-0000-0000-000000000001`, the wrapper's own equality check disabled (pitfall P3): H1 and H2 abort, naming `…0001` and `…00e2`;
  - **W3** step 5a skips the mapping and its check: H1 ("no project") and H2 (404) abort.
  Then one green host-mode run (`scratch-central-bank-id`) and one green single-mode run (`invitation-contract`), because global setup is on every run's path.

### The scratch project (D3)

- **D-05** One spec `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts`, project `scratch-two-project-isolation`, collected only under `PLAYWRIGHT_FRONTEND_HOST_MODE` (in `SCRATCH_FRONTEND_HOST_MODE_PROJECTS`) and run with **both** `PLAYWRIGHT_FRONTEND_HOST_MODE=1` and `PLAYWRIGHT_EDGE_HOST_MODE=1` (the `scratch-central-recovery` precedent). `fullyParallel: false`, `workers: 1`, `Desktop Chrome`, empty storage state. ★ no dependency (the spec creates everything it reads); if the projects need the suite project's settings row to render (the 272-07 copy), the project depends on `data-setup-base` and the listing ceiling rises by that closure (recorded). The frontend-host-mode guard's message and the edge-host-mode guard's message name it; the scratch README gets its row and run command; `tests/README.md` § The frontend in host mode lists it. Default `--list --grep-invert @probe` stays **1199** with no `scratch-` project (pitfall P12).
- **D-06** Tests are ordered but independent, titles `two-project isolation: …`, never `test.describe.serial` (a planted red in one test must never hide the next).

### The two projects (D4)

- **D-07** Fixed ids `00000000-0000-0000-0000-000000273a01` (A) and `00000000-0000-0000-0000-000000273b01` (B), tenant labels `e2e-273-a` and `e2e-273-b` under the run's `tenant_zone = 'localhost'`, created in `beforeAll` with the 272-07 recipe (`SupabaseAdminClient(…, id).ensureProject()`, dev-seed `runPipeline` + `fanOutLocales` + `Writer({ projectId })`, settings, `test_project_subdomain_set`) and removed by a `projects` delete (cascading) at the start of `beforeAll` and in `afterAll`, which asserts no leftovers. Distinct by construction, with three separate tokens per project so that one leak class cannot trip another class's check (revision 1):
  - data: each election's name carries the data tag `TWOPROJ-A-273` / `TWOPROJ-B-273` **in every locale** the template's rows carry and the pool offers, so it is in the served document whatever locale a request is served in;
  - settings: an explicit published contact per project, its address holding the contact token `contact-a-273` / `contact-b-273`;
  - translation overrides: `dynamic.appName` per project and locale, `APPNAME-A-273 <locale>` / `APPNAME-B-273 <locale>`, read only by the override tests;
  - default locale: A `en`, B `fi`; locale subset: A `[en, fi]`, B `[fi, sv]`;
  - admins (address prefix `e2e-273-`): α admin of A, β admin of B, γ admin of both through **two project-scope admin grant rows** (`forceRegisterAdmin` on A's client, then a spec-local service-role insert into `public.grants` of `{ scope: 'project', target_type: null, target_id: B, role: 'admin' }`); `grantAccount` and `grantGlobal` are forbidden here, because A and B sit under the default account `…0001` with the default project, and an account grant would change γ's landing and choices; α opted in as A's notification recipient and β as B's (Claude's discretion: separate contact admins instead).
- **D-08** Every served value is written in `beforeAll` before any request reaches a tenant host, and nothing writes a served value afterwards. The wrapper starts a fresh dev server per run, so the memos hold nothing for A or B and the first read is fresh (pitfall P5); no fixed wait. The suite project is not used as A (global setup rewrites its locales; the other host-mode scratch specs use it). Neither project gets a custom host (the wrapper's teardown deletes every `*.localhost` subdomain host).

### Concurrency (F10)

- **D-09** "Concurrent" means bursts inside one test. Server-rendered HTML: Node `fetch` through 272's `localhostResolution` dispatcher (installed in every worker under the flags), `Promise.all` over both hosts, after one sequential warm-up request per host (pitfall P6); ★ 3 rounds × 8 requests per host per path (A2; raised if plant P3's red run shows 0 crossed answers). Every answer is asserted on its own, and a failure reports how many of how many answers crossed. Hydrated view: two browser contexts navigating in parallel (`Promise.all` of `page.goto`). Playwright's `request` fixture is never used against `*.localhost` (it bypasses Node's dispatcher); redirects are read with `fetch(url, { redirect: 'manual' })`.

### The tests (research § Test strategy)

- **D-10** In file order:
  - **(0)** both modes are served (central `/` answers 404; a project-less `account-access` call answers the host-mode signature, as `central-recovery.scratch.spec.ts` test (0)); `project_for_host` and the served `data-project-id` of `e2e-273-a.localhost` and `e2e-273-b.localhost` are A and B. 273-02.
  - **(1)** data and settings under bursts: every answer's `data-project-id`, data tag and contact token are its own and never the other's (override tokens are not read here). 273-03.
  - **(2)** translation overrides under bursts: the `APPNAME-` token per project and locale (A `/` en and `/fi`; B `/` fi and `/sv`); plant P3's real target. 273-03.
  - **(3)** default locale under bursts: `/` answers `lang` and `data-default-locale` A `en`, B `fi`. 273-03.
  - **(4)** locale subset under bursts: `data-locales` A `en,fi`, B `fi,sv` (pool order); `/sv` on A → 307 to `/`; `/sv` on B → 200 `lang="sv"`; `/en` on A (its default's prefix) → 307; `/en` on B (not offered) → 307; `/fi` on B (its default's prefix) → 307. 273-03.
  - **(5)** hydrated view in two parallel contexts: the document title (`dynamic.appName`), `lang`, and the language switcher offering only the project's subset. 273-03.
  - **(6)** Admin App gates on the central host, α, β and γ in parallel contexts: `/admin` lands α on A, β on B, γ on the first by name (A); γ reaches both; α at `/admin/<B>` and β at `/admin/<A>` answer **exactly** a bare 404 (status 404, empty body, no `location`; pitfall P10), and so does `/api/admin/<foreign>/jobs`; a tenant host's `/admin` is 404. The own project is visited before the foreign one in the same context, the realistic order, which is also what lets plant P4 bite. 273-04.
  - **(7)** support in host mode: one ticket filed through the support form on each tenant host concurrently, in two contexts; each lands in its own project; α's queue shows only A's and β's only B's; Mailpit: A's opted-in admin receives exactly A's notice with a link starting `http://admin.localhost:5173/admin/<A>/support?ticket=`, B's admin none for A's ticket, and vice versa, asserted only after the expected notice arrived and `notify_state` reached its final value (the witness pattern, pitfall P14), never by a fixed wait. 273-05.
  Listing ceiling with both flags: 8 tests (10 with the `data-setup-base` fallback of D-05).

### Plants (D5)

- **D-11** Each plant is one hunk in one file, written as a unified diff under `.planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/` (`P1-root-load-cache.patch`, `P2-locale-memo-unkeyed.patch`, `P3-shared-i18n-scope.patch`, `P4-admission-per-user.patch`, `P5-page-project-cache.patch`; the wrapper plants `W1-single-mode-spawn.patch`, `W2-other-project.patch`, `W3-unmapped.patch`). It is made by editing the file, `git diff -- <file> > plants/<name>.patch`, `git checkout -- <file>`, and checked with `git apply --check`. A run: `git apply plants/<name>.patch`; one wrapper run under `tests/e2e-runs/273-NN-<name>-red` (the wrapper starts the dev server after the patch is applied, so no HMR half-state arises, pitfall P11); after the wrapper has exited, `git apply -R plants/<name>.patch` and `git diff --quiet -- apps/frontend/src tests/scripts` asserted. The patch files are committed (planning artefacts, exempt from comment hygiene), so 274 can re-run any plant. The host-memo plant is not a spec plant: the new preflight catches it (pitfall P8).
- **D-12** Plant P3 is probabilistic (pitfall P7): its red run records the number of crossed answers. A red run with 0 crossed is no evidence of anything: raise rounds or burst size in the spec (a new commit) and run again. Q4 ★: the sequential control (the same reads without a burst, expected green under P3) is optional, recorded as a `test.step` of a burst test if cheap; it is never a test of its own.
- **D-13** S3 ★ (b): a `describe` added to `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts`: with a project selection registered and a `host` config, three callers (α admin of A and a candidate editor in B, β admin of B, γ admin of both) each receive only their admin-shaped projects, ordered by name then id, `current` marking the request's project. Red under a planted control (the admin-shape filter in `projectChoicesFor` dropped: α then sees B), reverted.

### Closing (273-06)

- **D-14** Orchestrator-owned like 272-16: gates; `yarn db:reset` before the `--no-db-reset` runs; the default `--list --grep-invert @probe` = 1199 with every project equal to `.planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json` (unchanged) and no `scratch-` project; each plant patch still applies (`git apply --check`); four scoped runs on the tip, one `--project` each, sequentially: `invitation-contract` (single mode; global setup's unchanged branch), `scratch-central-recovery` (both flags), `scratch-central-bank-id` (frontend flag), `scratch-two-project-isolation` (both flags) — Q5 ★ for the two 272 projects, whose preflight branch changed. Titles compared with `--list` at the phase start `94e4919e2` (the last full-run directories are not on this host). No full run (S1). Records by hand (never `gsd-sdk state.*`): RES-05 `[x]`, ROADMAP ticks, progress row, SC3's dated note, 274's canonical-suite paragraph, STATE, SUMMARY.

### Plan structure

- **D-15** Six plans in six waves, one after another: 01 preflight; 02 the project and test (0); 03 tests (1)–(5) and plants P1–P3; 04 the `projectChoices` unit test, test (6) and plant P4; 05 test (7) and plant P5; 06 close. The research proposed five waves with 04 and 05 side by side; they both append to the same spec file (same-wave plans must not share a file) and every E2E run serializes on one stack and port 5173, so a shared wave would gain nothing.
- **D-16** Docs land with the change they describe: `tests/README.md` § Preflight and § The frontend in host mode and the docs site's testing page in 273-01; the scratch README and the host-mode section's project list in 273-02. No plan edits `CLAUDE.md`; 273-01's SUMMARY carries the proposed sentence for § E2E preflight, handed back.

### Claude's Discretion

- Internal names inside `servedProject.ts`; the exact wording of failure reasons (each naming both ids and the database's answer); the tag strings, contact addresses and override texts; how α, β and γ sign in (the Admin login page, or a session for the central host made as 272-10 does); whether the contact recipients are α and β or separate admins; burst sizes above the minimum; whether the support form is opened from the voter home's dialog or the help page (whichever the canonical support specs drive); the order of assertions inside a test.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/multi-tenant/ROADMAP.md` § Phase 273 (SC1–SC3), standing rules (negative controls; "the two-project leak spec (RES-05)" named; wave note: 273 owns the preflight), § Phase 272 SC4's dated note (the model for SC3's), § Phase 274 (canonical suite, SC2)
- `.planning/workstreams/multi-tenant/REQUIREMENTS.md` RES-05; RES-04 (keyed module state); SUP-01..10 (tickets)
- `273-RESEARCH.md`: F1–F13, D1–D8, P1–P16, A1–A6, Q1–Q7, M1–M15, § Test strategy, § Validation Architecture
- Hand-overs in `STATE.md`: from 272 (the host-mode harness, the working central Admin link), 271 (`projectChoices` in host mode; deep links keep sub-paths), 270.1 (tickets per project in edge host mode), 268 (the locale memo keyed by project), 265 (host mode proven by unit tests only so far)
- `phases/272-central-bank-id-callback-and-multi-host-probes/272-05-SUMMARY.md`, `272-06-SUMMARY.md` (the red single-mode-spawn run `272-06-host-mode-red`, Node-side resolution), `272-07-SUMMARY.md` (third project recipe), `272-10-SUMMARY.md` (both flags, central host fixtures, the witness pattern), `272-16-PLAN.md` (the close's method)
- Harness: `tests/global-setup.ts`, `tests/tests/support/{preflight,servedProject,localhostResolution}.ts`, `tests/tests/utils/{runOrigin,servedLocales,supabaseAdminClient,supabasePublishableKey,supabaseUrl}.ts`, `tests/playwright.config.ts` (guards, `SCRATCH_FRONTEND_HOST_MODE_PROJECTS`), `tests/scripts/e2e-run.sh` (step 5a mapping, the dev-server spawn, the preflight verdict and exit 6), `tests/scripts/fixtures/support-throttle-clear.psql`, `tests/tests/specs/_scratch/{README.md,central-bank-id.scratch.spec.ts,central-recovery.scratch.spec.ts}`, `tests/tests/fixtures/support/{supportForm,supportNotify,supportQueue}.fixture.ts`, `tests/tests/specs/support/{support-tickets,support-notify}.spec.ts`
- Frontend (read; changed only by plants, never committed): `apps/frontend/src/routes/+layout.ts`, `routes/+layout.server.ts`, `routes/admin/[[project=uuid]]/(protected)/+layout.server.ts` and its `layout.server.test.ts`, `lib/server/project/{projectResolutionHandle,hostProjectMemo,namedProjectHandle}.ts`, `lib/server/i18n/{projectLocales,requestScope}.ts`, `lib/i18n/{scope,overrides}.ts`, `lib/dynamic-components/support/SupportForm.svelte`, `app.html`, `hooks.server.ts` (`renderHtmlRoot`)
- Database (read only): `apps/supabase/supabase/schema/306-project-domains.sql` (`project_for_host`, anon; `project_primary_host`), `apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql` (`test_project_subdomain_set`)
</canonical_refs>

<specifics>
## Specific notes

- **Baselines at planning** (research, measured on `4792e2b0c`): default `--list --grep-invert @probe` 1199 tests in 167 files; `scratch-central-bank-id` lists 9 (`272-close-central-bank-id` 9 green), `scratch-central-recovery` 6 (`272-close-central-recovery`), `invitation-contract` 18 (`272-close-invitation-contract`); `tests/` vitest over `preflight`, `servedLocales`, `localhostResolution`, `e2eRunFrontendHostMode`: 4 files, 31 tests, green.
- **Last full run:** `tests/e2e-runs/270.1-full-4`, 1199/1199 (not on this host). 273's canonical delta is 0: no canonical spec is added, renamed or changed; `E2E-EXPECTED.json` unchanged.
- **Unit suite.** `yarn test:unit` is fully green at the planning tip; no plan accepts a unit failure as known or inherited.
- **Throttles** (pitfall P9). The per-caller support window is 3 per 10 minutes per project and outlives a run; 273-02 adds A's and B's keys to `support-throttle-clear.psql`, and every run of the new project is preceded by applying it.
- **Run cost** (A5, pitfall P16). About 4–6 minutes per host-mode wrapper run, less for a preflight abort; about 19 wrapper runs over the phase. One run at a time: one stack, fixed port 5173.
- **`servedProject.ts` importers.** `tests/tests/utils/deployedTarget.ts` and `central-bank-id.scratch.spec.ts` import it; after D-03 it imports `FAILURE_HEADLINE` from `./preflight`, which `deployedTarget.ts` then loads transitively (Node only; `deployedTarget.test.ts` covers it).
- **CLAUDE.md** is not edited by any plan (D-16).
- **Downstream.** Nothing a deployment sets changes: the preflight is the harness's, and no product file changes.
</specifics>

<deferred>
## Deferred

- The full E2E run in `single` mode, and the two-project spec green there (Phase 274 SC2; S1).
- The scratch spec's integration into the canonical suite (moved out of `_scratch/`, inventory row, `E2E-EXPECTED.json` decision: opt-in, since it needs both host-mode flags) — Phase 274.
- The downstream fixture's project selection read in a host-mode browser run (S3 alternative (a)).
- The per-project analytics switch in a browser (Q6; unit-proven by 263/267).
- Multi-project load on `adapter-node` (272's k6 scenario; the operator's hosted run).
- Custom domains per project; any multi-project UI.
</deferred>

## Revision 1

2026-12-21, after `273-PLAN-CHECK.md` (REVISE: 2 blockers, 6 warnings, 6 info). Edits in place; no decision of the operator changed.

- **B1 (273-01 Task 3, VALIDATION).** A W1–W3 abort is read from `wrapper-exit` = 6 and `exit` = 1: the wrapper writes Playwright's status to `exit` before its preflight verdict and its own status to `wrapper-exit`. `preflight-failures` ≥ 1 and no `E2E SERVED PROJECT OK` line in `stdout.log`. **Recorded deviation from the check's fix:** `preflight-successes` is 1, not 0, in such an abort, because `assertServedApp` prints `E2E PREFLIGHT OK` (the string the wrapper counts as a success) before the served-project check runs; the plan and VALIDATION state it so. D-04 reworded.
- **B2 (273-01 Task 1).** The body-diff `sed` ranges are anchored on `assertServedProject(`, so they no longer also capture `assertServedProjectByHost`.
- **W1 (D-07, D-10, 273-02, 273-03).** Three separate tokens per project: the data tag `TWOPROJ-<P>-273` in election names in every locale; the contact token `contact-<p>-273`; the override token `APPNAME-<P>-273 <locale>`. Test (1) reads only the first two, so it stays green under P2 and P3 for the right reason. Each plant's expected red and green sets are stated per test.
- **W2 (D-07, 273-02).** γ's grant on B is a project-scope admin row inserted by the spec with the service role (the columns `forceRegisterAdmin` writes); `grantAccount`/`grantGlobal` forbidden; `beforeAll` asserts γ's two rows.
- **W3 (273-02..05, VALIDATION).** Every red run's verify is `tests/scripts/e2e-spec-verdict.mjs` with `--failed-test`/`--failure-contains` (`answers crossed`, `bare 404`, `lands in its own project`, the host name for test (0)) and `--passed-test`; the test titles carry the matched parts.
- **W4 (273-01..06).** Every green run's verify adds `wrapper-exit` = 0, `observed_expected`, `observed_unexpected=0`, `observed_skipped=0` from `env-posture.txt`, and a bare `e2e-spec-verdict.mjs` (or `--passed <spec>`).
- **W5 (273-03, 04, 05).** The clean green run comes before the plants in each plan; a test change afterwards repeats it (`…-2`).
- **W6.** `273-RESEARCH.md`'s "Open Questions" heading reads "(RESOLVED)", each question marked with the CONTEXT decision that adopts its ★.
- **Info.** VALIDATION names test (2) as P3's real target (P3 cannot change `data-default-locale`/`data-locales`, rendered from `event.locals`). 273-04 Task 1 extends `makeEvent` with an optional project argument for γ's request-project-B case. 273-01's `getHtml` takes the redirect mode, `'follow'` for H2 and `'manual'` for H3, as D-03 says. "Answers applied" is written into `273-OPERATOR-ROUND.md` (now in 273-01's `files_modified`), and the SUMMARY references it. The fragile `grep -c PUBLIC_PROJECT_ID = 1` acceptance is replaced by a check over the host-mode function's body only (= 0). Under P5 the tickets land in the suite project (global setup's request primes the cache), which is expected and recorded; P5's expected red set is (7), (1), (2), (5).

---

*Phase: 273-two-project-isolation-proof*

## Revision 2 (orchestrator, after the plan re-check)

- Under plant P1, test (5) (the hydrated pages) moves from the must-be-red set to the must-be-green set: the browser's universal load refetches B's own customization, and Svelte's hydration repairs the server-rendered `<title>`; P1 does not cache `lang` or the switcher. (5) stays red under P2 and P5. `273-03-PLAN.md` Task 2 row 2 and its verify, and `273-VALIDATION.md`, updated.
- P1's reds in (1) and (2) are because each project's own token is missing (global setup primes the cache with the suite project), not because the other's appears; recorded in the row.
- Under P5, test (6)'s γ check on project B's home asserts status and URL only, not project-specific content (273-04/05 executors apply this).
