# Phase 254: Milestone Code Debt - Context

**Gathered:** 2026-12-14
**Status:** Ready for planning
**Source:** the operator's rulings of 2026-12-14 (ROADMAP § v2.22.1, STATE.md) and the planning brief. No discuss-phase was run; the rulings below are locked.

<domain>
## Phase Boundary

Fix, verify and close every v2.22 tech-debt item and todo that needs no further decision: the 253 review info items, the lint-schema `DATABASE_URL` default, the CI edge-runtime log step, the typecheck of `examples/` and `tools/` in data and matching, the stale Turbo paraglide cache entry, the dev-seed dates, the `con_` namespace, the literal `e2e/base` prefix, `getLinkText`, the ICU `TYPE` enum, the `no-useless-assignment` disables, the prospective task state, the late session refresh (WR-02), the pre-commit ESLint hook, the full run's slowdown, the `voter-journey` category-intro red, the D1/D2 deferred item, the archive's planning-record fixes and the owed CI proofs. End on one green full E2E run judged against `253-final` (1034/1034).

Base: `feat/test-speed-and-debt` at `01b252c07`, rebased on `akita-ship-wip` `cf200e601`. The code tree equals `253-final`'s head `bf51269ff` (only planning files changed since).
</domain>

<decisions>
## Implementation Decisions (locked)

### Operator rulings (2026-12-14)
- **D-01** dev-seed dates: option B. Every hand-authored `election_date` derives from `SEED_REF_DATE` (`packages/dev-seed/src/ctx.ts`), and the date-of-birth wrinkle is folded into the same pass.
- **D-02** WR-02: option 1. `supabaseHandle` in `apps/frontend/src/hooks.server.ts` awaits the session before `resolve`, so a refresh's `setAll` always lands on the response. The narrow write-after-response swallow in `createSupabaseCookieAdapter` stays as a backstop. Proven by a unit test and, where feasible, by the cold-entry E2E.
- **D-03** Pre-commit ESLint: re-measure under ESLint 10. If the hook and the repo-wide lint (`turbo run lint` + `eslint tests`) still disagree, the hook runs the workspaces' own lint configuration on the staged files.
- **D-04** D1/D2 (parallel perm projects) stay deferred. The deferred item gains the operator's option: generate several test projects and run them in parallel. It is evaluated after the multi-tenant milestone (`feat/multi-tenant-foundations`, phases 260-267) completes.
- **D-05** The planning-reference comment sweep (chain-d-n1) is phase 255, not this phase.
- **D-06** `2026-11-28-voter-app-embeddable` stays pending (needs a decision not asked).

### Brief rulings (2026-12-14)
- **D-07** `getLinkText`: a public-suffix-aware parser chosen by the repository's dependency-age rule (`.yarnrc.yml` `npmMinimalAgeGate: 7d`), weighing bundle size between `tldts` and `psl`. Resolved in RESEARCH: `tldts` at the version already in `yarn.lock`.
- **D-08** `no-useless-assignment`: bump `svelte-eslint-parser` to `>=1.10.1` (allowed by the age rule on 2026-12-14) and remove all four disables.
- **D-09** Slowdown (49 → 61 min) and the `voter-journey` category-intro red: diagnose; fix if the cause is in the tree, otherwise record the evidence (slowdown) or reproduce-and-rule with evidence (voter-journey). No flaky exemption (CLAUDE.md E2E Hard Rule).
- **D-10** Turbo paraglide entry: find the cause and fix it with a test, or record why it cannot recur.
- **D-11** Planning-record fixes in the archive: `requirements-completed` on the 250, 251 and 253 SUMMARYs where the criteria are known; 250-VERIFICATION.md's stale gap frontmatter and status corrected.
- **D-12** CI-only proofs (phase 251): check with `gh api` (REST only) whether any GitHub Actions run exists for the branch and record it; otherwise they stay owed. Low priority.

### Coordination
- **D-13** No migration. If one becomes necessary, check its number against `origin/feat/voter-production-readiness` (v2.20: 00026-00027), `origin/feat/admin-content-editing` (v2.21: 00033-00036) and `origin/feat/multi-tenant-foundations` (00027-00032) first.
- **D-14** Keep the touch on dev-seed templates minimal. Each plan lists the files it shares with those branches (measured in RESEARCH with `git diff --name-only origin/akita-ship-wip...origin/<branch>`) in its SUMMARY, so the restacks know where to look.

### E2E proof (CLAUDE.md operator ruling 2026-11-09)
- **D-15** Within plans, only targeted runs: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-NN-<project> --no-db-reset --no-watch --project <p>`, started with Bash `run_in_background` and a 7200000 ms timeout, after `openvaa-stack-up` if Docker is down. Each new or rewritten test goes red first, then green. After each run, `node tests/scripts/e2e-evidence.mjs <dir>`. A run counts only when `wrapper-exit` is 0, there is no `VOID-host-suspend.txt`, and unexpected, flaky, skipped and did-not-run are all 0. A void run is repeated under a new name and kept. Nothing is written under `apps/supabase/supabase/functions` while a run is going.
- **D-16** Each plan records its per-project test-count deltas and title pins against `tests/e2e-runs/253-final` (1034/1034; per-project counts in its `summary.json` `byProject`) plus the deltas the earlier 254 plans recorded in their SUMMARYs: a run is compared with that running expectation, never with a fixed 1034. A plan whose change serves no route, helper, spec or fixture says so with the reason and makes no run.
- **D-16a** The run check every E2E verify uses: the run directory exists; a directory holding `VOID-host-suspend.txt` is skipped and not counted; every counted directory has `wrapper-exit` 0 and `summary.json` (from `e2e-evidence.mjs`) with `counts.failed`, `counts.flaky`, `counts.skipped` and `counts.didNotRun` all 0; and at least one counted directory exists. Written once as a shell loop in each verify, so no verify passes on an empty glob.
- **D-17** The phase's last plan makes one full run (no `--project`, all 139 projects) and judges it against `253-final` with the summed deltas, then closes the todos with a ledger.

### Execution
- **D-18** Plans run one at a time in the main checkout: one stack, one dev-server port, no worktrees. Every plan depends on the one before it.
- **D-19** Todo closure: each plan appends `## Resolution (phase 254, <date>)` to its todo in `.planning/todos/pending/` (plan, commits, red-then-green or measurement). The last plan moves the resolved todos to `.planning/todos/completed/` with `resolves_phase: 254` after its full run is green, and writes the ledger.
- **D-20** Commits: one per logical change, each ending with the two attribution trailers (`Co-Authored-By:` and `Claude-Session:`) exactly as the orchestrator's brief gives them. No model names in files. CLAUDE.md § Comment Hygiene applies to every comment added or changed under `apps/`, `packages/`, `tests/` and `infra/`.

### Claude's Discretion
- D-01's shape: one exported constant `SEED_ELECTION_DATE` in `ctx.ts`, derived from `SEED_REF_DATE` at a fixed offset (giving `2027-06-15`), imported by every template row; date answers drawn as an adult's date of birth relative to the run's `refDate`.
- lint-schema: an unset `DATABASE_URL` keeps the local default and says so on stderr, naming the target (CLAUDE.md documents the default); a set but blank one throws naming the variable. CLAUDE.md's line stays true, so it is not edited.
- `con_` namespace: semantic slugs for the five hand-authored constituencies (the todo's preferred option 1), guarded by a test over every built-in template.
- `e2e/base` prefix: the perm templates' discipline (`externalIdPrefix: P`, row ids bare, refs prefixed), applied by a codemod whose emitted rows are byte-identical before and after.
- Turbo paraglide: a guard that fails a compile which yields no messages, applied to the build and the compile script, so a failed task is never cached.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/test-speed-debt/ROADMAP.md` § Phase 254 (SC1-SC6)
- `.planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/254-RESEARCH.md`
- `.planning/milestones/v2.22-MILESTONE-AUDIT.md` (tech_debt)
- `.planning/milestones/v2.22-phases/250-test-speed-measure-then-cut/deferred-items.md`, `250-MEASUREMENT.md` (D1, D2)
- `.planning/milestones/v2.22-phases/251-ci-speed-and-tooling/deferred-items.md`, `251-REVIEW.md` (IN-02)
- `.planning/milestones/v2.22-phases/253-tech-debt-test-hardening-and-close/253-REVIEW.md` (IN-01..IN-04), `253-06-PLAN.md` (the full-run and ledger shape)
- CLAUDE.md § E2E Hard Rule, § Comment Hygiene; `.agents/code-review-checklist.md`
</canonical_refs>

<deferred>
## Deferred Ideas (not in this phase)

- The chain-d-n1 planning-reference comment sweep: phase 255.
- Implementing D1/D2 or the several-projects option: after the multi-tenant milestone.
- `voter-app-embeddable`.
- The `voter-journey` todo's operator questions (a void marker for a closed lid, serving the suite without Vite's socket, keeping the category selection across a reload), if plan 02 rules the red not reproducible: they move to a new pending todo with `needs_decision: yes`.
</deferred>
