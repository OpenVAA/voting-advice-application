# Phase 269: Plan Check

**Checked:** 2026-12-17, inline (no subagent tool in the planning session), against `269-CONTEXT.md`, `269-OPERATOR-ROUND.md`, ROADMAP § Phase 269 and its standing rules, REQUIREMENTS STATIC-02..06, CLAUDE.md.
**Structure:** `gsd-sdk query verify.plan-structure` valid for 269-01..05, no errors, no warnings.
**Verdict:** **PASSED** after one revision round (iteration 1: 3 findings, all fixed; iteration 2: none).

## Requirement coverage

| Req | Plans | Status |
|---|---|---|
| STATIC-02 | 02 (pins), 04 (docs), 05 (record) | covered |
| STATIC-03 | 01 (constant, parity test, guard/probe), 04 (docs), 05 | covered |
| STATIC-06 | 02 (logo, five keys), 03 (pool check), 04 (overlay docs), 05 | covered |
| STATIC-04 | — | **held** on v2.20 BRAND-01/02 (not in `HEAD`; CONTEXT § Held, operator round Q6) |
| STATIC-05 | — | **held**, as STATIC-04 |

## Success criteria

| # | Criterion | Plan(s) | Status |
|---|---|---|---|
| 1 | exactly five keys; `appVersion` static; `dataAdapter` gone | 01, 02 | covered |
| 2 | page size one constant; unit test vs `config.toml` and hosted settings, seen failing | 01 | covered (in-test mismatch fixture + planted `49999` edit + planted-copy guard run) |
| 3 | per-project theme and font | — | held (STATIC-04/05) |
| 4 | pool refusal; overlay docs; green full run | 03, 04, 05 | covered (refusal in the application tier at Q1 ★; full run `269-full` vs `268-full`) |

## Dimensions

- **Standing rules:** red-first and negative controls in every test task; targeted runs per plan with counts from `E2E-EXPECTED.json`, delta 0, titles pinned against `268-full`; full run in the final plan; comment hygiene restated; no new string (no locale work); no migration; single-project deployments unchanged (`deploy-nuortenvaalikone` overlay sets only `admin.email`, `supportedLocales`).
- **Dependencies and waves:** linear 01 → 02 → 03 → 04 → 05. 02 and 01 share `resolveStaticSettings.ts`; 03 and 01 share `supabaseAdminWriter.ts`; every plan's targeted runs use the one shared stack, so no two plans run concurrently.
- **Scope:** 2–3 tasks per plan; files listed match the tasks.
- **Reversibility:** every ★ undoable by restoring a key or a check; no schema change.

## Revision round 1 findings (fixed)

1. **269-02 Task 2 verify** grepped `publisherLogo` in `AppLogo.svelte` excluding lines with `appCustomization`: the rewritten doc comment names `publisherLogo` on its own line and would have failed a correct tree. Now: no `staticSettings` in the component.
2. **269-04 Task 2 verify** forbade `dataAdapter` anywhere under `apps/docs`, which Task 1's removed-key sentence on the static-settings page requires. Now excludes that page.
3. **269-03** depended only on 269-01 while placed in wave 3; now depends on 269-01 and 269-02 (the shared E2E stack makes the order real).

Also fixed during writing: 269-01's gate-test command (the guard tests run in workspace `@openvaa/repo-gates`), the `config.toml` acceptance line, and planning references removed from product-docs instructions in 269-04.

## Residual risks (accepted)

- A direct RPC call can still store a pool-external locale (never served). Q1's non-★ answer closes it with a migration.
- An upstream deployment, other than `deploy-nuortenvaalikone`, whose overlay sets `publisherLogo` fails its next build with a named message (Q2/Q3).
