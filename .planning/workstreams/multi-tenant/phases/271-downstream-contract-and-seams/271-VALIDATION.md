---
phase: 271
slug: downstream-contract-and-seams
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-18
updated: 2026-12-18
---

# Phase 271 — Validation Strategy

> Per-phase validation contract. Source: `271-RESEARCH.md`, brought in line with plans 271-01 to 271-10 and `271-OPERATOR-ROUND.md` (every item at ★; the operator was away when the plans were written).

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend: scanner, plugin, dispatcher load/actions, nav, project choices, landing, messages, settings, fixture acceptance; scripts (`@openvaa/repo-gates`): the contract guard's gate test; app-shared: the `ext` settings member), svelte-check, `vite build` with `OPENVAA_INSTANCE_DIR`, Playwright through `tests/scripts/e2e-run.sh` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit` (seconds) |
| **Full unit command** | `yarn test:unit` (five known inherited failures in `contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts`, none other) |
| **Guards** | `yarn lint:check`, now with `assert:downstream-contract` |
| **Database** | none: no migration (next stays `00048`), no pgTAP (next would be `99a-…`, letter suffix as `39a`–`39e`), no Edge Function |
| **Estimated runtime** | quick ~10 s; fixture build ~3 min; full E2E ~45–75 min on this host |

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| SEAM-01 | 1 | the contract page states the surfaces, the file layout, the public modules, the validators' rules, the collision rule and "never patch upstream" | docs + guard | — | 06, 09 |
| SEAM-01 | 1 | `assert:downstream-contract` compares generated shape lines with the page's marked block, and checks the reservations | guard in `lint:check` | six controls in `extensionContractGate.test.ts`; one real-tree plant (an added `$extension` export) seen red and reverted | 06 |
| SEAM-01 | 1 | the constants live once, in `extensionContract.js` | unit | — | 01 |
| SEAM-02 | 2 | an overlay page is served at `/admin/[<project>/]ext/<page>` by the dispatcher; its `load` runs only after the protected layout's admission; named actions behind the admin gate; `default` refused; unknown page 404 | unit (dispatcher) | planted load without admission and action without gate, each seen red | 02 |
| SEAM-02 | 2 | `nav.json` entries appear in `AdminNav` after upstream entries; invalid entries refused at build with the file and field named | unit | invalid fixtures (bad page name, missing page, non-`ext.` label, >12 entries) | 01, 02, 03 |
| SEAM-02 | 2 | `ProjectSelection.svelte` gets `projectChoices` (single: pinned project; host: the caller's admin projects, archived marked) and `hrefFor`; absent component → nothing rendered | unit | — | 02 |
| SEAM-02 | 2 | `ext.` namespaces merged into the generated project, filled from the default locale; an upstream `ext.` namespace refused | unit + guard | planted upstream namespace | 03, 06 |
| SEAM-02 | 2 | `settings.ext` accepted (public JSON object), absent by default; v2.20/v2.21 schemas re-checked for a clash | unit | non-object refused | 04 |
| SEAM-02 | 2 | `instance/static/ext/**` served at `/ext/`; an upstream `static/ext` refused | unit + guard | planted upstream file | 04, 06 |
| SEAM-02 | 2 | landing keeps sub-path and query (WR-08), prefers a live project (IN-04); WR-03, IN-02, IN-03, IN-05 | unit | planted landing that drops the path | 05, 02 |
| SEAM-03 | 3 | fixture shaped as a downstream `instance/`, imports only the public modules, all seven locales | unit (`fixture.test.ts`) | — | 07 |
| SEAM-03 | 3 | fixture builds; `page.server.ts` marker absent from client output, present in server output; normal build restored | build + grep | — | 07, 10 |
| SEAM-03 | 3 | live: nav entry, page, ACC-01 and ACC-04 equal to the RPCs read by the spec, Finnish heading, selection, `ping` and signed-out refusal, 404, asset, axe light/dark | E2E `downstream-fixture` (opt-in) | planted empty registry: red run `271-08-downstream-fixture-red`, then green `271-08-downstream-fixture` | 08 |
| all | close | full suite unchanged; fixture project green; consent-free green | E2E | — | 10 |

## E2E runs (operator ruling 2026-12-17)

No per-plan targeted run. The only new spec is `downstream-fixture.spec.ts`, seen red then green in its own project run (271-08).

| Run | Command | Expected | Baseline |
|---|---|---|---|
| `271-08-downstream-fixture-red` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 … --project downstream-fixture` with the empty-registry plant | red, test (1) by name | — |
| `271-08-downstream-fixture` | same, plant reverted | N green, `instance=fixture` | first of its kind |
| `271-full` | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/271-full --no-db-reset --no-watch` | 1199/1199, delta 0, `edge_mode=single`, `instance=repo` | `tests/e2e-runs/270.1-full-4`, `restack/E2E-EXPECTED.json` (1199) |
| `271-full-downstream` | opt-in fixture project | N green | `271-08-downstream-fixture` |
| `271-full-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free … --project analytics-consent-free` | 7/7 | `270.1-full-consent-free` |
| `edge-host-mode` | not run | — | no Edge Function, mailer or Edge configuration changes |

The opt-in project is not added to `E2E-EXPECTED.json` (as with `edge-host-mode` and `analytics-consent-free`).

## Assumptions to settle in execution

| Id | Assumption | Settled by | Fallback |
|---|---|---|---|
| A1 | Kit alias resolves files outside `apps/frontend` (overlay dir) for Vite and svelte-check | 271-01 Task 2, 271-07 | `server.fs.allow` + tsconfig `paths`; recorded |
| A2 | vite-plugin-svelte compiles `.svelte` outside the app root | 271-01 | include pattern widened |
| A3 | Tailwind needs `@source` for the overlay | 271-01 | `@source` added |
| A4 | `*.server.*` modules refused in the client graph; server virtual module only server-side | 271-01, 271-07 grep | split modules explicitly |
| A5 | Paraglide accepts extra namespaces in the generated project | 271-03 | merge at generation time |
| A6 | The actions object can be built from the registry at module load | 271-02 | a single named dispatcher action with a sub-name field |

## Known inherited failure

`page.svelte.test.ts` of the contestant entity page: 5 failing tests from the v2.21 base (Button `disabledReason` trailing space). Not fixed by this phase; listed by name in each unit run until the next rebase.
