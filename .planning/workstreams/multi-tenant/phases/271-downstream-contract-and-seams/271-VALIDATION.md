---
phase: 271
slug: downstream-contract-and-seams
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-18
updated: 2026-12-18 (Revision 2: the operator's E2E policy of 2026-12-18 applied to 271-10 and 271-12)
---

# Phase 271 — Validation Strategy

> Per-phase validation contract. Source: `271-RESEARCH.md`, brought in line with plans 271-01 to 271-12 and `271-OPERATOR-ROUND.md` (every item at ★; Q19 added and answered at ★ by Revision 1). Revision 1 (after `271-PLAN-CHECK-INDEPENDENT.md`) renumbered the plans: the old 271-01 is now 271-01..03 and every later plan moved up by two (`271-CONTEXT.md` § Revision 1 amendments).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend: resolver, scanner, plugin (unit and programmatic client build), dispatcher load/actions, nav, project choices, landing, messages, settings, fixture acceptance; scripts (`@openvaa/repo-gates`): the contract guard's gate test; app-shared: the `ext` settings member), svelte-check, `vite build` with `OPENVAA_INSTANCE_DIR`, Playwright through `tests/scripts/e2e-run.sh` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit` (seconds) |
| **Full unit command** | `yarn test:unit`: fully green, no known or inherited failure (the contestant entity page test passes 78/78 on the rebased tip) |
| **Guards** | `yarn lint:check`, now with `assert:downstream-contract` (surface comparison everywhere; reservations in upstream only) |
| **Database** | none: no migration (next stays `00048`), no pgTAP (next would be `99a-…`, letter suffix as `39a`–`39e`), no Edge Function |
| **Phase start** | `70e97aeac` (`dc04c5a26^`) |
| **Estimated runtime** | quick ~10 s; fixture build ~3 min; each scoped E2E run a few minutes (no full run in this phase) |

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| SEAM-01 | 1 | the contract page states the surfaces, the file layout (shared `admin/lib/`), the public modules, the framework imports, the validators' rules, the server-only rule, the settings write route, the collision rule and "never patch upstream" | docs + guard | — | 08, 11 |
| SEAM-01 | 1 | `assert:downstream-contract` compares generated shape lines (constants, exports, `*Props` members, the two named writer methods) with the page's marked block | guard in `lint:check` | controls in `extensionContractGate.test.ts`: added export, renamed nav field, renamed component prop, changed writer parameter, removed block line; one real-tree plant seen red and reverted | 08 |
| SEAM-01 | 1 | the reservations run in upstream only; a checkout tracking `.github/upstream.conf` skips them | guard + gate test | upstream `static/ext/`, `ext.` namespace, added `instance/` file each red; downstream-shaped copy green, red without the marker | 08 |
| SEAM-01 | 1 | the constants live once, in `extensionContract.js` | unit | — | 02 |
| SEAM-02 | 2 | the overlay directory resolves once; outside the repository refused; Turborepo hashes `instance/admin/**` and the fixture | unit + gate | — | 01 |
| SEAM-02 | 2 | the scanner accepts pages, page-local files and `admin/lib/**`; refuses other entries, other extensions, reserved names, symlinks, bad `nav.json` | unit | refusal fixtures | 02 |
| SEAM-02 | 2 | server-only overlay modules (`*.server.*`, `server/`) and the server virtual module refused in the client build; `AdminNav` imports only the nav module | unit + programmatic client build | refusal disabled → build cases red | 03, 04 |
| SEAM-02 | 2 | an overlay page is served at `/admin/[<project>/]ext/<page>` by the dispatcher; its `load` runs only after the protected layout's admission; named actions behind the admin gate; `default` refused; unknown and prototype names (`constructor`) 404 | unit (dispatcher) | planted load without admission, action without gate, plain-index lookup, each seen red | 04 |
| SEAM-02 | 2 | `nav.json` entries appear in `AdminNav` after upstream entries; invalid entries refused at build with the file and field named | unit | invalid fixtures (bad page name, missing page, non-`ext.` label, >12 entries) | 02, 04, 05 |
| SEAM-02 | 2 | `ProjectSelection.svelte` gets `projectChoices` (single: pinned project; host: the caller's admin projects, archived marked) and `hrefFor`; absent component → nothing rendered | unit | — | 04 |
| SEAM-02 | 2 | `ext.` namespaces by flattened key (nested and dotted equal) merged into the generated project, filled from the default locale; an upstream `ext.` namespace refused | unit + guard | planted upstream namespace | 05, 08 |
| SEAM-02 | 2 | `settings.ext` accepted (public JSON object), absent by default; v2.20/v2.21 schemas re-checked for a clash; write route documented | unit | non-object refused | 06 |
| SEAM-02 | 2 | `instance/static/ext/**` served at `/ext/`; an upstream `static/ext` refused | unit + guard | planted upstream file | 06, 08 |
| SEAM-02 | 2 | landing keeps sub-path and query (WR-08), prefers a live project (IN-04); WR-03, IN-02, IN-03, IN-05 | unit | planted landing that drops the path | 07, 04 |
| SEAM-03 | 3 | fixture shaped as a downstream `instance/` (shared component and server helper in `admin/lib/`), imports only the public modules and allowed framework modules, all seven locales | unit (`fixture.test.ts`) | — | 09 |
| SEAM-03 | 3 | fixture builds; the server marker (in `lib/queue.server.ts`) absent from client output, present in server output; normal build restored | build + grep | — | 09, 12 |
| SEAM-03 | 3 | live: nav entry, page, ACC-01 and ACC-04 equal to the RPCs read by the spec, Finnish heading, selection, `ping` and signed-out refusal, 404, asset, axe light/dark | throwaway scoped E2E `scratch-downstream-fixture` (opt-in, `tests/tests/specs/_scratch/`, outside the canonical suite until Phase 274) | planted empty registry: red run `271-10-downstream-fixture-red`, then green `271-10-downstream-fixture` | 10 |
| all | close | canonical listed counts unchanged (1199); the scratch fixture test, `admin-a11y-scan` and `analytics-consent-free` green on the tip; no full run | E2E (scoped) | — | 12 |

## E2E runs (operator E2E policy, 2026-12-18; supersedes the ruling of 2026-12-17 for this phase)

The full suite runs only at milestone completion (Phase 274), and new features' tests join the canonical suite only there. At this phase's completion: targeted existing specs that fit what the phase changed, or a throwaway tightly scoped test on the existing fixtures. In single plans: only tightly scoped throwaway tests, if needed. Plans 05–09 and 11 make no E2E run; their "271-12's full run" references now read as 271-12's scoped runs plus Phase 274's full run.

The only new spec is the throwaway `tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts` (project `scratch-downstream-fixture`, collected only under `PLAYWRIGHT_DOWNSTREAM_FIXTURE` and refused without `--project`), seen red then green in its own scoped run (271-10). **To be integrated into the canonical suite at milestone close (Phase 274).** It has no `tests/README.md` inventory row and no `E2E-EXPECTED.json` entry until then.

Expected default count: `cd tests && npx playwright test --list --grep-invert @probe` → 1199, every project equal to `restack/E2E-EXPECTED.json`, no `scratch-` project (a bare `--list` prints 1202, the three `_probes` tests included). `E2E-EXPECTED.json` is unchanged by this phase. The last full run stays `tests/e2e-runs/270.1-full-4`.

| Run | Command | Expected | Baseline |
|---|---|---|---|
| `271-10-downstream-fixture-red` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 … --project scratch-downstream-fixture` with the empty-registry plant | red, test (1) by name | — |
| `271-10-downstream-fixture` | same, plant reverted | N green, `instance=fixture` | first of its kind |
| `271-close-downstream` | same, on the tip after 271-11 | N green, `instance=fixture` | `271-10-downstream-fixture` |
| `271-close-admin-a11y` | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/271-close-admin-a11y --no-db-reset --no-watch --project admin-a11y-scan` (existing spec; the Admin nav and protected layout changed) | all green, `instance=repo`, count equal to its `E2E-EXPECTED.json` closure | the project's tests in `270.1-full-4` |
| `271-close-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free … --project analytics-consent-free` (existing spec; `PAGEVIEW_ROUTES` gained an entry) | 7/7 | `270.1-full-consent-free` |
| full suite | not run in this phase | — | Phase 274, judged against `270.1-full-4` with the milestone's summed deltas (271's canonical delta 0) |
| `edge-host-mode` | not run | — | no Edge Function, mailer or Edge configuration changes |

## Assumptions to settle in execution

| Id | Assumption | Settled by | Fallback |
|---|---|---|---|
| A1 | Kit alias resolves files outside `apps/frontend` (overlay dir) for Vite and svelte-check; `$app/*` resolves there too | 271-02 Task 1, 271-09 | `resolve.alias` + tsconfig `paths`; recorded |
| A2 | vite-plugin-svelte compiles `.svelte` outside the app root | 271-02 Task 1 | include pattern widened |
| A3 | Tailwind needs `@source` for the overlay | 271-03 Task 2 | `@source` added (whole `admin/` tree) |
| A4 | ~~SvelteKit refuses `*.server.*` modules in the client graph wherever they live~~ **false** (kit 3.4.0 `is_server_only_path` returns false outside the Vite root) | checked by the independent plan check | the plugin's own client-environment refusal is the plan (271-03 Task 2), tested by a programmatic build; 271-09 greps the fixture's client output |
| A5 | Paraglide accepts extra namespaces in the generated project | 271-05 | merge at generation time |
| A6 | The actions object can be built from the registry at module load | 271-04 | a single named dispatcher action with a sub-name field |
