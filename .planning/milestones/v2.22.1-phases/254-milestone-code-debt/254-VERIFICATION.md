---
phase: 254-milestone-code-debt
verified: 2026-12-15T08:00:00Z
status: passed
score: 6/6 must-haves verified
overrides_applied: 0
---

# Phase 254: Milestone Code Debt Verification Report

**Phase Goal:** Every v2.22 tech-debt item and todo that needs no further decision is fixed, verified and its todo closed
**Verified:** 2026-12-15
**Status:** passed
**Re-verification:** No (initial verification)

Verified at HEAD `771b99c18`. The code diff examined is `01b252c07..HEAD` outside `.planning/`: 84 files. The phase's full run `254-final` ran at `885457405`. That commit is an ancestor of HEAD, the code is identical between the two (`git diff 885457405 HEAD -- . ':!.planning'` is empty), and the run's `worktree-status.txt` is empty.

## Goal Achievement

### Observable Truths

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|--------------------|--------|----------|
| 1 | IN-01..IN-04, the lint-schema `DATABASE_URL` default, the edge-runtime log CI step, the `examples/`/`tools/` typecheck in data and matching, and the stale Turbo paraglide entry are fixed, each with a test or a recorded measurement | VERIFIED | **IN-01:** `closedReason.ts` types its keys through `ServedEntityType`, and the unused `ClosedReasonKey`/`ClosedReasonEntityType` are removed. **IN-02:** `supabaseDataWriter.ts` names its columns through `COLUMN_MAP`, with a pin case in `supabaseDataWriter.test.ts`. **IN-03:** the predicates in `tests/tests/utils/contestantReachUrl.ts` are anchored, with negative cases in `contestantReachUrl.test.ts` (599/599 pass). **IN-04:** a new `selectionOrder.test.ts` case. **lint-schema:** `apps/supabase/scripts/lib/databaseUrl.mjs` is used by `lint-schema.mjs`. In a spot-check, an unset variable gives a notice naming `127.0.0.1:54322/postgres`, a set value gives a notice naming host, port and database without the password, and a blank value throws. `databaseUrl.test.ts` covers the same cases. **CI:** `.github/workflows/main.yaml` now prints `tests/e2e-runs/ci/idp-functions.log` on failure, pinned in `infra/scripts/main-e2e-workflow.test.ts` (infra suite 1050/1050). **Typecheck:** `tsconfig.test.json` includes `examples/**` and `tools/**` for data and `examples/**` for matching, which has no `tools/` directory. Both typechecks exit 0. **Paraglide:** `assertCompiledMessages.ts` is wired into the Vite build (a `buildStart` `post`/`sequential` plugin) and into `compile-paraglide.ts`, with `assertCompiledMessages.test.ts` |
| 2 | dev-seed dates derive from `SEED_REF_DATE`, hand-authored `con_` ids cannot collide, `e2e/base`'s prefix is not a literal, and seeding stays deterministic | VERIFIED | `ctx.ts` exports `seedElectionDate` and `SEED_ELECTION_DATE` (2027-06-15, which is `SEED_REF_DATE` plus 165 days). `default.ts`, `e2e/base.ts`, `buildMinimal.ts` and the perm templates import it, and no literal `election_date` remains in the templates. The date answers use `faker.date.birthdate(... refDate)`. The default constituencies use semantic slugs, and no `con_0N` reference remains. `fixedIdNamespace.test.ts` guards every built-in template. `e2e/base` declares `externalIdPrefix: P` with bare row ids, and `basePrefixEquivalence.test.ts` pins the SHA-256 digest of the emitted rows (`66342fc5…6deb`). dev-seed suite: 1376/1376 pass |
| 3 | `getLinkText` uses a public-suffix-aware parser with Unicode IDNs; the override formatter uses `TYPE`; the `no-useless-assignment` disables are gone after a parser bump that obeys the age rule; the prospective task state is built once | VERIFIED | **getLinkText:** the new `linkText.ts` (`tldts` `getDomainWithoutSuffix` with `allowPrivateDomains`, plus `punycode.toUnicode`) is lazy-loaded by `InfoAnswer.svelte` through `{#await import(...)}`, and the old copy in `links.ts` is removed. Tests: `linkText.test.ts` and the updated `InfoAnswer.svelte.test.ts`. **ICU:** `overrides.ts` builds `ARGUMENT_TYPES` and `REQUIRED_TYPES` from `TYPE`, and `@formatjs/icu-messageformat-parser` is pinned as a direct dependency. **Lint disables:** `svelte-eslint-parser` is `^1.10.1` and resolves to 1.13.0 in the lockfile, which has one entry for it. A grep of `apps`, `packages`, `tests` and `scripts` finds zero `no-useless-assignment` disables. **Task state:** `#taskStateInput` is one `$derived.by`, `#taskState = $derived(taskStateOf(...))`, and `taskStateWith(overrides)` reuses the same input. The profile and question pages call `contestantCtx.taskStateWith`, and `contestantContext.svelte.test.ts` covers it |
| 4 | WR-02: a late session refresh always lands on the response, proven by a test; the pre-commit hook and the repo-wide lint agree | VERIFIED | `hooks.server.ts` `supabaseHandle` awaits `supabase.auth.getSession()` before `resolve`, logs a failure at `warn`, and keeps the `server.ts` swallow as a backstop. Unit test: `hooks.server.test.ts`. E2E red, then green: `254-11-cold-entry-red` failed only "a data request carrying an expired session…", on the `set-cookie` assertion (I read this in results.json), and `254-11-cold-entry-green` is 7/7. **Pre-commit:** `.lintstagedrc.json` runs `scripts/lint-staged-eslint.mjs`, which derives the lint scopes from the workspaces' `lint` scripts and the root `lint:check`. Test: `scripts/tests/lintStagedEslint.test.ts` (repo-gates 375 passed). In a spot-check on a source file, a `.planning` file and the script itself, it exited 0 and left the tree clean |
| 5 | The 49 → 61 min slowdown is diagnosed or ruled the host's with evidence; the voter-journey category-intro red is diagnosed and fixed, or reproduced and ruled with evidence | VERIFIED | **Slowdown:** plan 01 ran A-B-A comparisons. The nine run directories `254-01-{A1,B,A2}-*` all pass D-16a. The old tree `6b3445e76` runs within 10 % of the head on every comparison project, and 1.09-1.19x slower per test than in `252-final-2`, so the verdict is "host" and backed by the runs. **voter-journey:** five loaded cold-server runs, `254-02-load-1..5`, are green with 0 socket losses. The red is ruled not reproducible, the operator's questions are split into a new todo, and the original todo is closed |
| 6 | Targeted E2E runs of every touched project are green, and the phase's full run is green against `253-final` with the summed deltas | VERIFIED | Every `254-*` run directory except the intentional red `254-11-cold-entry-red` has `wrapper-exit` 0 and failed, flaky, skipped and didNotRun all 0, and none holds a VOID marker. `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/254-final` reports total 1034, passed 1034, failed 0, flaky 0, skipped 0 and didNotRun 0. Comparing test identities between `254-final` and `253-final` in results.json (project > file > suite path > title) gives 1034 = 1034, no identity in only one run, every test `expected`, 0 retried and 139 projects. The summed deltas are 0, which matches |

**Score:** 6/6 truths verified

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/src/hooks.server.ts` | VERIFIED | `supabaseHandle` is exported and awaits the session before `resolve` |
| `apps/frontend/src/lib/utils/linkText.ts` | VERIFIED | Wired: imported dynamically by `InfoAnswer.svelte` |
| `apps/frontend/scripts/i18n/assertCompiledMessages.ts` | VERIFIED | Wired into `vite.config.ts` and `compile-paraglide.ts` |
| `apps/supabase/scripts/lib/databaseUrl.mjs` | VERIFIED | Wired into `lint-schema.mjs` |
| `scripts/lint-staged-eslint.mjs` | VERIFIED | Wired through `.lintstagedrc.json` |
| `packages/dev-seed/src/ctx.ts` (`SEED_ELECTION_DATE`) | VERIFIED | Imported by every template that has fixed election rows |
| `contestantContext` `taskStateWith` | VERIFIED | Used by the profile and question `+page.svelte` |
| New tests (seedDates, fixedIdNamespace, basePrefixEquivalence, linkText, assertCompiledMessages, databaseUrl, lintStagedEslint, hooks.server cases) | VERIFIED | All exist and all pass |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `InfoAnswer.svelte` | `linkText.ts` | `{#await import('#lib/utils/linkText.ts')}` | WIRED |
| `vite.config.ts` | `assertCompiledMessages` | build-only `buildStart` plugin | WIRED |
| `lint-schema.mjs` | `resolveDatabaseUrl` | import; `DB_TARGET` in the error message | WIRED |
| `.lintstagedrc.json` | `lint-staged-eslint.mjs` | the `node scripts/...` command | WIRED |
| profile/question pages | `taskStateWith` | `contestantCtx.taskStateWith({...})` | WIRED |
| `supabaseHandle` | the refreshed cookie on the response | `await supabase.auth.getSession()` before `resolve` | WIRED (E2E red, then green) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Build | `yarn build` | exit 0 | PASS |
| All unit suites (the frontend, dev-seed, supabase, data, matching and repo-gates workspaces, plus tests and infra) | `yarn test:unit` | exit 0. 27/27 turbo tasks pass: frontend 12259 passed, dev-seed 1376, supabase 1802, data 341, matching 67 and repo-gates 375. The tests suite passes 599 and infra 1050 | PASS |
| scripts tests | `cd scripts && npx vitest run` | 375 passed, 1 skipped | PASS |
| data and matching typecheck | `yarn workspace @openvaa/{data,matching} typecheck` | both exit 0 | PASS |
| frontend check | `yarn workspace @openvaa/frontend check` | 3942 files, 0 errors, 0 warnings | PASS |
| databaseUrl behaviour | node import with an unset, a set and a blank value | local notice; target without the password; throw | PASS |
| lint-staged wrapper | `node scripts/lint-staged-eslint.mjs <3 files>` | exit 0, tree clean | PASS |

### Probe Execution

None declared. E2E was not run, as instructed. The runs already recorded were checked against D-16a (table above).

### Requirements Coverage

| Requirement | Source plans | Status |
|-------------|--------------|--------|
| SC-1 | 03, 04, 05 | SATISFIED |
| SC-2 | 06, 07 | SATISFIED |
| SC-3 | 08, 09, 10 | SATISFIED |
| SC-4 | 11, 12 | SATISFIED |
| SC-5 | 01, 02 | SATISFIED |
| SC-6 | 04-13 (targeted runs), 13 (full run) | SATISFIED |

Todo ledger: 11 todos are in `.planning/todos/completed/` with `resolves_phase: 254`. Following D-04 and D-06, D1/D2 and `voter-app-embeddable` stay pending.

### Anti-Patterns Found

The added lines of the code diff contain no `TBD`, `FIXME`, `XXX`, `TODO` or `HACK`, and no planning references (`D-NN`, `.planning/`, plan numbers or milestone tags). The only match is `.planning/x.mjs`, a fixture path in `lintStagedEslint.test.ts`. Not this phase's work, and listed only for completeness:

| Item | Severity | Note |
|------|----------|------|
| `lint-schema.mjs` interpolates `DB_URL` unquoted into `execSync` | Info | Recorded in `deferred-items.md`; the value comes from the operator's own environment |
| `lint-schema.mjs`: 21 ESLint errors that predate the phase, outside every lint scope | Info | Recorded in `deferred-items.md`; the count is unchanged |

### Known, Not Gaps of This Phase (per the brief)

- `hygiene-grep-report.sh --assert-clean`: 9 rows that predate the phase. Phase 255 (chain-d-n1) fixes them.
- Four CI-only proofs from phase 251 are owed. The branch has no GitHub Actions runs (`gh api`, recorded by plan 13).
- The pre-commit hook is not installed in this checkout. The wrapper itself was exercised directly (spot-check above).

### Human Verification Required

None. The manual items in VALIDATION.md (the info page's rendered election date, and the slowdown verdict) were recorded by plans 06 and 01 with their evidence. The CI-only proofs are a known item and outside this verification's scope.

### Gaps Summary

None. Every success criterion is supported by code that is wired, by passing unit tests that I ran myself, and by E2E evidence I read from the run directories. The phase's full run matches `253-final` test for test.

---

_Verified: 2026-12-15_
_Verifier: Claude (gsd-verifier)_
