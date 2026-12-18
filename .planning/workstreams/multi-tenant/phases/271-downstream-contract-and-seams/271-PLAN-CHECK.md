# Phase 271 — plan check

Checked 2026-12-18 by the planner acting as plan checker (no subagent tool in the planning session), against ROADMAP § Phase 271 (criteria 1–3), REQUIREMENTS SEAM-01..03, `271-CONTEXT.md`, `271-OPERATOR-ROUND.md` (plans written at every ★), the downstream repository's allowlist (read only) and the CLAUDE.md rules. A self-check has missed blockers before (Phase 270); an independent check before execution is advisable.

**Verdict: PASS** — 10 plans, no blocker. Two findings fixed before this check closed; four warnings carried to execution.

## Structure

`gsd-sdk query verify.plan-structure` on each of `271-01` … `271-10`: `valid: true`, no errors, no warnings; every task has files, action, verify and done.

## Requirement coverage

| Requirement | Plans |
|---|---|
| SEAM-01 (documented contract; guard seen failing on a plant) | 01 (single definition of constants), 06 (page, guard, controls, real-tree plant), 09 (guides, skill), 10 |
| SEAM-02 (routes, navigation, project selection without editing upstream files) | 01 (overlay dir, scanner, plugin, aliases, types), 02 (dispatcher, nav, selection, WR-03), 03 (messages), 04 (settings, static), 05 (landing and 265 deferrals), 08 (live), 10 |
| SEAM-03 (fixture adds page, nav entry, namespace, calls ACC-01/ACC-04, builds, own E2E project; full run green) | 07 (fixture, build), 08 (project, red then green), 10 (closing runs) |

## Success criteria

1. Contract and guard → 06 (six negative controls in the gate test, one real-tree plant recorded), 09.
2. Registration without upstream edits → 01–04: every surface read from the overlay directory; the fixture (07) is a directory the app never names, selected only by `OPENVAA_INSTANCE_DIR`.
3. Fixture → 07 (shape, imports, build, server marker grep), 08 (E2E), 10 (`271-full`, `271-full-downstream`, `271-full-consent-free`).

## Dependencies and waves

Linear 01 → 10, one plan per wave; 10 lists every earlier plan. No cycle. 06 depends on 01–05 having fixed the surfaces it documents; 07 follows the contract page; 08 needs the fixture.

## Scope

- No requirement beyond the roadmap. Stop alternatives (reserved upstream dir, npm package, merged route tree, projectless chooser, settings table, open import surface, overlay in every run, Voter App `/ext/`) are not planned.
- Numbers: no migration (`00048` stays next), no pgTAP (`99a-` would be next, recorded), no Edge Function. 10 re-checks against `origin/feat/admin-content-editing` and `origin/feat/voter-production-readiness`.
- The collision rule is enforced: the gate test is `scripts/tests/extensionContractGate.test.ts`, not `downstream*.ts`; nothing is added under `instance/` but README edits; no new workflow; `.claude/rules/` untouched.
- `/home/user/deploy-nuortenvaalikone` is read only and no plan touches it.
- Only planning files change in this commit; CLAUDE.md is not edited by any plan (09 puts the proposed text in its SUMMARY).

## E2E rule (operator ruling 2026-12-17)

No per-plan targeted runs. The one new spec is seen red then green in its own project run (08). 10 judges `271-full` against `tests/e2e-runs/270.1-full-4` / `restack/E2E-EXPECTED.json` (1199) with delta 0, and runs `downstream-fixture` and `analytics-consent-free` (the pageview route list changes in 02). `edge-host-mode` is not run (no Edge change), with the reason recorded.

## Findings fixed before this check closed

1. 271-06 named `scripts/generate-navigation-config.ts`; corrected to `apps/docs/scripts/generate-navigation-config.ts`.
2. 271-06's verify used a non-existent workspace name; corrected to `cd scripts && yarn vitest run …` (`@openvaa/repo-gates`).

## Warnings carried to execution

1. A1–A4 (aliases, Svelte compile and Tailwind outside the app root, server-module separation) are settled only by 271-01's spikes; each has a recorded fallback, and 271-07's build grep re-checks A4.
2. The default `--list` must stay 1199 after 02 adds a route and 08 adds an opt-in project; 08 records it, 10 re-checks.
3. 08 test (4) assumes the suite project offers `fi`; the plan names the substitute rule.
4. The protected-layout change (02, `projectChoices`) runs on every admin page; the full run is its only browser proof outside the fixture project.
