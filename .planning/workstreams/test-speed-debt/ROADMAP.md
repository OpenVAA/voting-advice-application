# Roadmap: OpenVAA

This file is the roadmap of the `test-speed-debt` workstream (branch `feat/test-speed-and-debt`). Phase numbers are shared across the workstreams and the downstream repository; this workstream's last phase is 256, and the next milestone continues from the highest phase number in any workstream.

## Milestones

- 🚧 **v2.22.2 Operator Rulings Follow-ups** — Phase 256 (complete 2026-12-15; milestone audit and archive pending)
- ✅ **v2.22.1 Milestone Code Debt and Planning-Reference Sweep** — Phases 254-255 (shipped 2026-12-15)
- ✅ **v2.22 Faster Tests, CI Tooling and Low-Attention Debt** — Phases 250-253 (shipped 2026-12-14; Phase 251's CI-only proofs owed by the first CI runs)

## Phases

## v2.22.2 Operator Rulings Follow-ups (Phase 256)

The four operator rulings of 2026-12-15, each written up as a todo with its exact shape: the inlang plugins are vendored as two hash-pinned bundles beside `project.inlang/` (the operator's ruling D-01c, which replaced the devDependency option); `getLinkText` drops `tldts` for a heuristic with a short two-part suffix list and is imported eagerly again; the default template's demo election name takes its year from `SEED_ELECTION_DATE`; and a spike measures what the Voter App keeps inside a third-party iframe, so the operator can choose between iframe and script embedding. Phase numbers 260-267 belong to `feat/multi-tenant-foundations`; 257-259 stay free.

- [x] **Phase 256: Operator Rulings Follow-ups** — the three rulings implemented, the embedding spike, then the follow-up's full run (5/5 plans) — completed 2026-12-15

### Phase 256: Operator Rulings Follow-ups
**Goal**: The inlang plugins, the link labels and the demo election name follow the operator's rulings of 2026-12-15, and the operator has measured evidence to decide how the Voter App is embedded
**Depends on**: Phase 255
**Success Criteria** (what must be TRUE):
  1. Per D-01c, `project.inlang/settings.json` loads both inlang plugins from vendored, git-tracked bundles in `apps/frontend/i18n-plugins/` beside `project.inlang/` (D-18) — `@inlang/plugin-message-format` 4.6.4 and `@inlang/plugin-m-function-matcher` 2.4.6, byte-identical to the CDN's files — with a provenance record `i18n-plugins/PROVENANCE.json` giving each bundle's jsDelivr URL, npm tarball URL, version, size and SHA-256 (D-19), and a guard test that fails on any non-local, untracked or hash-mismatched entry; no `package.json`, `resolutions` or `yarn.lock` change; a compile and a build with the CDN unreachable (proved by a failing control) and no `project.inlang/cache` produce output byte-identical to the online compile; `turboBuildInputsGate` asserts the bundles are frontend build inputs
  2. `getLinkText` labels links by the heuristic with an in-code two-part suffix list and `punycode`, `tldts` is no frontend dependency, `InfoAnswer` imports it eagerly so a link list is in the SSR HTML, and the client bundle sizes are checked against the 254-08 figures
  3. The default template's election `name` and `short_name` end with the year of `SEED_ELECTION_DATE`, pinned by a unit test that was red first
  4. A spike note records, measured in Chromium with a cross-site iframe harness, what the Voter App keeps in a third-party iframe (localStorage, the auth cookies with SameSite and CHIPS, a `frame-ancestors` allowlist), records Firefox and Safari from their documented policies marked not measured with the operator's measurement list, and recommends iframe or script embedding; the todo stays `needs_decision: yes` and no product file changes
  5. Every new or rewritten test was red first; targeted E2E runs of every project a plan's served change touches are green; the full run `256-final` is green against `255-final` with the summed deltas; the three resolved todos are closed
  6. Each plan records its overlap with v2.20, v2.21 and `feat/multi-tenant-foundations` and a restack note
**Plans**: 5 plans (sequential: one checkout, one stack)

Plans:
- [x] 256-01-PLAN.md — inlang plugins vendored per D-01c into apps/frontend/i18n-plugins/ with PROVENANCE.json and a hash guard; instance rebasing; tool exclusions; offline compile and build proofs; Turbo inputs
- [x] 256-02-PLAN.md — getLinkText by heuristic without tldts; InfoAnswer eager and in the SSR HTML; bundle against 254-08
- [x] 256-03-PLAN.md — the demo election name and short name take the year of SEED_ELECTION_DATE
- [x] 256-04-PLAN.md — embedding spike: Chromium cross-site iframe measurements, documented Firefox/Safari, recommendation
- [x] 256-05-PLAN.md — gates, the full run 256-final against 255-final, todo ledger, records, akita fast-forward

<details>
<summary>✅ v2.22.1 Milestone Code Debt and Planning-Reference Sweep (Phases 254-255) — SHIPPED 2026-12-15</summary>

Full details: `.planning/milestones/v2.22.1-ROADMAP.md` · audit: `.planning/milestones/v2.22.1-MILESTONE-AUDIT.md` · phase directories: `.planning/milestones/v2.22.1-phases/`. There is no requirements archive: the success criteria are in the roadmap.

- [x] Phase 254: Milestone Code Debt (13/13 plans) — completed 2026-12-15
- [x] Phase 255: Planning-Reference Comment Sweep and Close (10/10 plans) — completed 2026-12-15

</details>

<details>
<summary>✅ v2.22 Faster Tests, CI Tooling and Low-Attention Debt (Phases 250-253) — SHIPPED 2026-12-14</summary>

Full details: `.planning/milestones/v2.22-ROADMAP.md` · audit: `.planning/milestones/v2.22-MILESTONE-AUDIT.md` · phase directories: `.planning/milestones/v2.22-phases/`. There is no requirements archive: the success criteria are in the roadmap.

- [x] Phase 250: Test Speed — Measure, Then Cut (6/6 plans) — completed 2026-12-13
- [x] Phase 251: CI Speed and Tooling (8/8 plans) — completed 2026-12-13; SC6 by override, four CI-only proofs owed
- [x] Phase 252: Low-Attention Bug Fixes (6/6 plans) — completed 2026-12-14
- [x] Phase 253: Tech Debt, Test Hardening and Milestone Close (6/6 plans) — completed 2026-12-14

</details>

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 250. Test Speed — Measure, Then Cut | v2.22 | 6/6 | Complete | 2026-12-13 |
| 251. CI Speed and Tooling | v2.22 | 8/8 | Complete (SC6 by override; CI-only proofs owed) | 2026-12-13 |
| 252. Low-Attention Bug Fixes | v2.22 | 6/6 | Complete | 2026-12-14 |
| 253. Tech Debt, Test Hardening and Milestone Close | v2.22 | 6/6 | Complete | 2026-12-14 |
| 254. Milestone Code Debt | v2.22.1 | 13/13 | Complete | 2026-12-15 |
| 255. Planning-Reference Comment Sweep and Close | v2.22.1 | 10/10 | Complete | 2026-12-15 |
| 256. Operator Rulings Follow-ups | v2.22.2 | 5/5 | Complete | 2026-12-15 |
