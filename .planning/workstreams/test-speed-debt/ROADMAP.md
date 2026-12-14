# Roadmap: OpenVAA

This file is the roadmap of the `test-speed-debt` workstream (branch `feat/test-speed-and-debt`). The roadmap at the top of `.planning/` holds milestone v2.16, and the other workstreams hold their own milestones; this file repeats none of them. Phase numbers are shared across the workstreams and the downstream repository: v2.19 used 211-216, v2.20 holds 217-229 and v2.21 holds 240-248, so this milestone starts at 250.

## v2.22 Faster Tests, CI Tooling and Low-Attention Debt

**Milestone goal:** the full E2E run and the unit suites take measurably less wall-clock time, CI stops paying for work it repeats, and the bug-fix, tech-debt and CI-tooling todos that need no operator decision and can be proven by the existing E2E and unit tests (or small changes to them) are closed.

**Base.** Cut from `akita-ship-wip` at `b300f161f` (2026-12-13), which holds `feat/v2.18-contestant-production` at `c70cfd001`, v2.19 (preference order) and the deployment workstream. When `akita-ship-wip` moves, rebase with `git rebase --onto <new-base> <old-base>` and record the old base tip in STATE.md.

**Sources.** The prioritisation table of all pending todos (type, app, package, size, production risk, needs-decision, staleness and overlap with the parallel work) is the Sheet "OpenVAA pending todos — prioritisation". A todo enters this milestone only if its type is bug, tech-debt, ci-tooling, perf or test, it needs no decision, its size is XS to M, and no parallel workstream claims it. A todo marked possibly stale is checked first and closed as done, not reworked.

**Standing rules, inherited by every phase below.**
- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, a void run is not evidence, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run per affected project after the plan's last code commit) and record their per-project test-count deltas and title pins. Every phase that changes product or test code ends on one complete full-suite run, judged against the last full run with the summed deltas (operator ruling of 2026-11-09).
- **Coordination with the parallel work.** Before each plan is written, its files are checked against `feat/voter-production-readiness` (v2.20), `feat/admin-content-editing` (v2.21) and `akita-ship-wip` (the base-code review in `.planning/reviews/akita-ship-wip-OPENVAA-REVIEW.md`, whose fixes are scheduled there). A todo whose files those branches change is left to them or deferred. Out of scope here: the header, banner and theme files (v2.20 phases 217-219), the voter question weights and live results (v2.20 225-226), the Admin App components and question management (v2.21), and the seven todos the akita review claims or partly covers.
- **No schema change is planned.** If one becomes necessary, its migration number is re-checked against all three branches before the plan closes, as v2.21 does.
- **Low operator attention.** A todo that turns out to need a product decision, a manual walk or a hosted-environment action is put back with a note, not resolved by judgement.

## Phases

- [x] **Phase 250: Test Speed — Measure, Then Cut** - Where the full E2E run (~42 min at 3 workers under `E2E_SLOW_HOST`) and the unit suites spend their time is measured per project and per test, and the speed-ups that keep every test meaning what it meant are made
- [x] **Phase 251: CI Speed and Tooling** - CI's Yarn cache works, the Supabase-hosting jobs stop each paying for their own start where that is safe, and the small lint, format, typecheck and repository-hygiene gaps are closed
- [x] **Phase 252: Low-Attention Bug Fixes** - The dev-seed, Edge Function, frontend and E2E-helper bugs that existing or slightly extended tests can prove are fixed
- [x] **Phase 253: Tech Debt, Test Hardening and Milestone Close** - Small tech-debt and test-hardening todos are closed, the todo files are moved, and the milestone closes on one green full run

## Phase Details

### Phase 250: Test Speed — Measure, Then Cut

**Goal**: The full E2E run and the unit suites are faster on this host and in CI, with no test weakened, skipped or retried into green.
**Depends on**: Nothing
**Success criteria**:
  1. A measurement of a full E2E run attributes its wall-clock time to setup projects, per-project and per-test durations, seeding and teardown, dev-server cold compilation, worker idle time and the wrapper's start and restore, and a measurement of the unit suites (`yarn test:unit`, pgTAP) does the same per workspace. The measurement is recorded in the phase directory with the commands that produced it.
  2. Every speed-up the measurement points to is either made or recorded with why not: candidates include the setup-project dependency graph and worker utilisation, repeated seeding or teardown that could be shared, waits on fixed timeouts where a condition can be awaited, dev-server warm-up before the first spec, and the wrapper's closing restart of the stack.
  3. A full E2E run after the changes is green, holds the same test count and titles as the last full run (plus any deltas the phase records), and is faster than the measured baseline. The saving is stated in minutes.
  4. `env-posture.txt`'s `expected_workers` honours `--workers` and `E2E_SLOW_HOST` (todo `env-posture-expected-workers-ignores-override`).
  5. The test-speed todos that fit are closed: `select-election-walk-path-nondeterministic`, `e2e-steps-that-work-around-a-missing-shared-step` (the hydration wait), `local-storage-volume-holds-gigabytes-no-row-accounts-for`.
**Plans**: 6 plans

Plans:
- [ ] 250-01-PLAN.md — Schedule analysis in e2e-timing.mjs (phases, stragglers, utilisation) and the baseline measurement with candidate dispositions (wave 1)
- [ ] 250-02-PLAN.md — Unit-suite and pgTAP measurement; frontend Vitest jsdom/node split if measurably faster (wave 1)
- [ ] 250-03-PLAN.md — expected_workers honours --workers and E2E_SLOW_HOST; longest-first queue order in phases 2 and 3 (wave 2)
- [ ] 250-04-PLAN.md — Deterministic results landing in the walk, the shared results-card step, the hydration wait in uploadPortrait (wave 3)
- [ ] 250-05-PLAN.md — Admin session reuse in the two admin stragglers, only if measured to save at least 30 s (wave 4)
- [ ] 250-06-PLAN.md — Identity-provider tail split if audited safe; the final full run judged against 250-baseline; todos closed (wave 5)

### Phase 251: CI Speed and Tooling

**Goal**: CI does less repeated work, and the small tooling gaps the todos record are closed.
**Depends on**: Phase 250 (its measurement says which CI jobs dominate)
**Success criteria**:
  1. The Yarn cache of `main.yaml`'s installing jobs restores and saves (todo `yarn-cache-of-main-yaml-neither-restores-nor-saves`), shown by two consecutive CI runs.
  2. The Supabase-hosting CI jobs are consolidated where the jobs do not depend on a fresh stack, or the todo records why each stays separate (`consolidate-supabase-hosting-ci-jobs`).
  3. Markdown-only changes that a unit test reads trigger the tests that read them (`markdown-only-changes-can-break-tests-but-never-trigger-ci`), and the e2e-visual timeout line runs in CI (`e2e-visual-timeout-line-not-yet-in-ci-or-staging`, the CI half).
  4. The small gates are added or fixed: `yarn dedupe --check` in CI, `.sql` in the lint-staged Prettier glob, the frontend lint covering its root config files, the `svelte/store` guard covering `require()`, the project-scoped query guard fixtures typechecked, linted and formatted, the docs scripts typechecked, `validate:links --check` on pull requests, and the infra-validate glob reaching deeper roots.
  5. Repository hygiene: `.bg-shell/manifest.json` untracked and ignored, the unused root `glob` devDependency and the docs app's dead Vitest browser config removed, and `tsBuildInfoFile` set in the three workspaces lacking it.
  6. The possibly-stale CI todos (`chain-d-n1-planning-reference-scan`, `pre-commit-eslint-red-on-mjs-and-apps-docs`, `package-tests-outside-tsconfig-include`) are checked and either closed as done or fixed.
**Plans**: 8 plans

Plans:
- [x] 251-01-PLAN.md — Hygiene (.bg-shell, tsBuildInfoFile, root glob, docs browser project), lockfile dedupe with the CI dedupe gate, cross-spawn waiver closed (wave 1)
- [x] 251-02-PLAN.md — Lint reach: apps/frontend and ten packages lint the whole workspace; store guard proves the require() boundary (wave 2)
- [x] 251-03-PLAN.md — Package spec files type-checked through per-package tsconfig.test.json (wave 3)
- [x] 251-04-PLAN.md — Docs scripts typecheck, guard fixtures typechecked/linted/formatted, .sql in lint-staged, stale todos re-measured (wave 4)
- [x] 251-05-PLAN.md — Markdown triggers CI, docs link check on pull requests, terraform root discovery at any depth (wave 5)
- [x] 251-06-PLAN.md — Yarn-install reach held by a test; Supabase job verdicts and conditional consolidation (wave 6)
- [x] 251-07-PLAN.md — e2e-run.sh --no-restore, admin-access queued first, CI wiring, back-to-back targeted runs (wave 7)
- [x] 251-08-PLAN.md — All gates at the tip, the full E2E run against 250-rebased-ref, todo ledger (wave 8)

### Phase 252: Low-Attention Bug Fixes

**Goal**: The bugs that need no decision and that the existing or slightly extended tests can prove are fixed.
**Depends on**: Phase 250
**Success criteria**:
  1. dev-seed: the templates' election date is no longer in the past, a whitespace-only `external_id` is refused, the hand-authored `con_` ids no longer collide with the generator's, unset `SUPABASE_URL` spellings fail loudly instead of defaulting to loopback, and the emitter respects a multiple-choice question's selection bounds. Each with a unit test.
  2. `account-access` names the unset variable in its log (todo `account-access-log-does-not-name-an-unset-variable`), with a Deno test.
  3. Frontend: `ConstituencySelector` respects `sort_order`, `Drawer` opens on mount only when `isOpen`, `getLinkText` handles public suffixes and IDNs, an unformattable translation override is logged at warn and the override formatter uses the ICU parser's type enum. Each with a unit test.
  4. The cold direct navigation to `/results` is reproduced first; it is fixed with an E2E test if it still crashes, else its todo is closed as done.
  5. The intro step list renders its count only when the data is ready, and a Continue press before hydration on the confirm page cannot spend the link, each proven by an E2E test that was red first.
  6. Every bug the phase takes on is first checked against the three parallel branches; a todo whose files they change is deferred with a note.
**Plans**: 6 plans

Plans:
- [x] 252-01-PLAN.md — dev-seed: whitespace external_id refused, unset SUPABASE_URL throws, multi-choice emitters honour their bounds (wave 1)
- [x] 252-02-PLAN.md — account-access names the unset variable and checks SMTP before issuing; pgTAP 79 scoped to its project (wave 2)
- [x] 252-03-PLAN.md — Frontend: constituency sort_order, Drawer opens only when isOpen, broken override logged at warn (wave 3)
- [x] 252-04-PLAN.md — Cold /results reproduced on dev and production builds; fixed red-first or closed as done (wave 4)
- [x] 252-05-PLAN.md — Intro step list gated on data; confirm-page Continue disabled before hydration; two red-first E2E tests (wave 5)
- [x] 252-06-PLAN.md — All gates, the phase's full E2E run against 251-final, todo ledger (wave 6)

Deferred by the branch check (SC6): election date and con_ ids (v2.20 changes the templates), getLinkText and the ICU TYPE enum (apps/frontend/package.json, changed by v2.20), the lint-schema DATABASE_URL site (v2.21).

### Phase 253: Tech Debt, Test Hardening and Milestone Close

**Goal**: The small tech-debt and test-hardening todos are closed, and the milestone closes on a green full run.
**Depends on**: Phase 251, Phase 252
**Success criteria**:
  1. Test hardening: the a11y reach proof matches the login pathname, the soft `/required/i` assertion is made exact, `e2e/base` carries a non-empty external-id prefix, and the anon RLS integration guard scopes its counts and surfaces query errors.
  2. Tech debt: `dataWriter` keeps the RPC's nullability, the rules and helpers Phase 176 wrote twice are written once, and the three `no-useless-assignment` disables are removed if the upstream fix has shipped, else left with the upstream issue cited.
  3. Every todo the milestone closed is moved to `.planning/todos/completed/` with `resolves_phase:`; every todo it looked at and put back carries the reason.
  4. The milestone ends on one complete full E2E run, green and judged against the last full run with the summed deltas, on a branch rebased onto the then-current `akita-ship-wip`.
**Plans**: 6 plans

Plans:
- [x] 253-01-PLAN.md — Reach proof on the pathname, exact required-badge assertion, start-from-group helpers written once (wave 1)
- [x] 253-02-PLAN.md — Portraits only for the candidates a write wrote; anon RLS guard scoped and error-checked (wave 2)
- [x] 253-03-PLAN.md — Entity read keeps the RPC's nullability; the closed-entry reason rule and the catalogue reader written once (wave 3)
- [x] 253-04-PLAN.md — Edge Functions tree lint-clean and inside lint:check (wave 4)
- [x] 253-05-PLAN.md — Voter context selectable flags after a document load: measured red first, fixed at the cause (wave 5)
- [x] 253-06-PLAN.md — akita merged if moved, all gates, the milestone's full E2E run, milestone todo ledger (wave 6)

Deferred by the branch check: the `no-useless-assignment` disables (fixed upstream in svelte-eslint-parser 1.10.1, installed 1.8.1; the bump touches `yarn.lock`, and two of the files are v2.20's), the 176 todo's prospective task state (v2.20 changes the question page and `taskState.ts`), and the literal non-empty prefix on `e2e/base` (v2.20 changes `base.ts`; its portrait hazard is closed in the writer).

## Progress

**Execution order:** 250 → 251 and 252 (in either order or in parallel) → 253.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 250. Test Speed — Measure, Then Cut | 6/6 | Complete | 2026-12-13 |
| 251. CI Speed and Tooling | 8/8 | Complete | 2026-12-13 |
| 252. Low-Attention Bug Fixes | 6/6 | Complete | 2026-12-14 |
| 253. Tech Debt, Test Hardening and Milestone Close | 6/6 | Complete | 2026-12-14 |
