# Roadmap: OpenVAA

This file is the roadmap of the `test-speed-debt` workstream (branch `feat/test-speed-and-debt`). Phase numbers are shared across the workstreams and the downstream repository; this workstream's last phase is 253, and the next milestone continues from the highest phase number in any workstream.

## Milestones

- 🚧 **v2.22.1 Milestone Debt Follow-up** — Phases 254-255 (plans complete, awaiting verification)
- ✅ **v2.22 Faster Tests, CI Tooling and Low-Attention Debt** — Phases 250-253 (shipped 2026-12-14; Phase 251's CI-only proofs owed by the first CI runs)

## Phases

<details>
<summary>✅ v2.22 Faster Tests, CI Tooling and Low-Attention Debt (Phases 250-253) — SHIPPED 2026-12-14</summary>

Full details: `.planning/milestones/v2.22-ROADMAP.md` · audit: `.planning/milestones/v2.22-MILESTONE-AUDIT.md` · phase directories: `.planning/milestones/v2.22-phases/`. There is no requirements archive: the success criteria are in the roadmap.

- [x] Phase 250: Test Speed — Measure, Then Cut (6/6 plans) — completed 2026-12-13
- [x] Phase 251: CI Speed and Tooling (8/8 plans) — completed 2026-12-13; SC6 by override, four CI-only proofs owed
- [x] Phase 252: Low-Attention Bug Fixes (6/6 plans) — completed 2026-12-14
- [x] Phase 253: Tech Debt, Test Hardening and Milestone Close (6/6 plans) — completed 2026-12-14

</details>

### 🚧 v2.22.1 Milestone Debt Follow-up (Phases 254-255)

The tech debt and todos v2.22 deferred or filed, taken up on the operator's request of 2026-12-14 with these rulings: the dev-seed dates anchor to `SEED_REF_DATE` (option B); the server awaits the session in `handle` before `resolve` (WR-02, option 1); the pre-commit ESLint hook is re-measured under ESLint 10 and aligned with the workspaces' own lint if they still disagree; the planning-reference comment sweep (chain-d-n1) is in scope; parallel perm projects (D1/D2) stay deferred, with the option of generating several test projects to run in parallel added, to be evaluated after the multi-tenant milestone completes. `voter-app-embeddable` stays pending (needs a decision not asked).

- [x] **Phase 254: Milestone Code Debt** — the deferred and filed code, tooling and test items of v2.22
- [x] **Phase 255: Planning-Reference Comment Sweep and Close** — chain-d-n1, then the follow-up's full run

### Phase 254: Milestone Code Debt
**Goal**: Every v2.22 tech-debt item and todo that needs no further decision is fixed, verified and its todo closed
**Depends on**: Phase 253
**Success Criteria** (what must be TRUE):
  1. The 253 review info items (IN-01..IN-04), the lint-schema `DATABASE_URL` default, the edge-runtime log CI step, the typecheck of `examples/` and `tools/` in data and matching, and the stale Turbo paraglide cache entry are fixed, each with a test or a recorded measurement
  2. The dev-seed hardcoded dates derive from `SEED_REF_DATE`, the hand-authored `con_` ids cannot collide with the generator's, and `e2e/base`'s external-id prefix is no longer a literal; seeding stays deterministic
  3. `getLinkText` uses a public-suffix-aware parser and shows IDNs in Unicode; the override formatter uses the parser's `TYPE` enum; the `no-useless-assignment` disables are gone after a parser bump that obeys the dependency-age rule; the prospective task state is built once
  4. A late session refresh always lands on the response (WR-02), proven by a test; the pre-commit hook and the repo-wide lint agree on `.mjs` and `apps/docs` files, or the measurement shows they already do
  5. The cause of the full run's slowdown from about 49 to 61 minutes is diagnosed (or ruled the host's with evidence), and the `voter-journey` category-intro red under load is diagnosed and fixed or reproduced-and-ruled with evidence
  6. Targeted E2E runs of every touched project are green, and the phase's full run is green against `253-final` with the summed deltas
**Plans**: 13 plans (sequential: one checkout, one stack)

Plans:
- [x] 254-01-PLAN.md — diagnose the full run's slowdown (A/B on today's host); fix it if it is in the tree
- [x] 254-02-PLAN.md — voter-journey category-intro red: loaded cold-server runs, fix or rule with evidence
- [x] 254-03-PLAN.md — lint-schema names its database; examples/tools typechecked; CI prints the run's functions log
- [x] 254-04-PLAN.md — the 253 review info items IN-01..IN-04
- [x] 254-05-PLAN.md — Turbo paraglide entry: reproduce the empty catalogue, guard the build and compile
- [x] 254-06-PLAN.md — dev-seed dates anchored to SEED_REF_DATE (with date of birth); semantic constituency ids
- [x] 254-07-PLAN.md — e2e/base declares its prefix, emitted rows byte-identical
- [x] 254-08-PLAN.md — getLinkText through tldts with Unicode IDNs; ICU TYPE enum
- [x] 254-09-PLAN.md — svelte-eslint-parser bump; the no-useless-assignment disables removed
- [x] 254-10-PLAN.md — the prospective task state built once (taskStateWith)
- [x] 254-11-PLAN.md — WR-02: the handle awaits the session; unit and cold-entry E2E red first
- [x] 254-12-PLAN.md — pre-commit ESLint re-measured; the hook follows the workspaces' lint scopes if needed
- [x] 254-13-PLAN.md — records, D1/D2 todo, CI check, gates, the full run against 253-final, ledger

### Phase 255: Planning-Reference Comment Sweep and Close
**Goal**: No comment under `apps/`, `packages/`, `tests/` or `infra/` cites a planning path, plan number, decision id or milestone tag beyond the bare `see phase N` / `see spike N` form
**Depends on**: Phase 254
**Success Criteria** (what must be TRUE):
  1. `hygiene-grep-report.sh --assert-clean` (or the chain-d-n1 scan) reports zero planning references beyond the bare form
  2. Only comments change: build, typecheck and unit gates are green, and the follow-up's full E2E run is green against phase 254's
**Plans**: 10 plans (sequential: one checkout, one stack)

Plans:
- [x] 255-01-PLAN.md — the comment-scoped census and the comments-only proof (TS printer, Svelte compile, comment-stripped text, directives)
- [x] 255-02-PLAN.md — the rewrite ledger: extract, replay, resolve, simulate, verify, for the parallel branches' restack
- [x] 255-03-PLAN.md — sweep the frontend's lib/_guards and lib/api (14 files: 76 gate-row references and 66 escape-row lines)
- [x] 255-04-PLAN.md — sweep the rest of the frontend (30 files: 35 gate-row references, 26 escape-row lines and a milestone tag)
- [x] 255-05-PLAN.md — sweep the Supabase functions, lint-schema.mjs and config.toml (7 files: 50 gate-row references and 20 escape-row lines)
- [x] 255-06-PLAN.md — sweep the pgTAP comments (13 files: 87 gate-row references and 7 escape-row lines), pgTAP totals equal before and after
- [x] 255-07-PLAN.md — sweep packages/ (23 files: 74 gate-row references and 14 escape-row lines)
- [x] 255-08-PLAN.md — sweep tests/ and infra/ (21 files: 39 gate-row references and 29 escape-row lines), test list unchanged
- [x] 255-09-PLAN.md — rule 3, the comments-only planning-reference check (the ten gate rows plus four escape rows of the canonical table), report-only and unchained, red first
- [x] 255-10-PLAN.md — ledger verification, replay dry runs on the parallel branches, restack recipe, gates, the full run 255-final (or its newest rerun) against 254-final, todos, SC1 recorded by the completeness standard, akita fast-forward

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 250. Test Speed — Measure, Then Cut | v2.22 | 6/6 | Complete | 2026-12-13 |
| 251. CI Speed and Tooling | v2.22 | 8/8 | Complete (SC6 by override; CI-only proofs owed) | 2026-12-13 |
| 252. Low-Attention Bug Fixes | v2.22 | 6/6 | Complete | 2026-12-14 |
| 253. Tech Debt, Test Hardening and Milestone Close | v2.22 | 6/6 | Complete | 2026-12-14 |
| 254. Milestone Code Debt | v2.22.1 | 13/13 | Complete | 2026-12-15 |
| 255. Planning-Reference Comment Sweep and Close | v2.22.1 | 10/10 | Complete | 2026-12-15 |
