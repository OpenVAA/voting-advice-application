---
phase: 250-test-speed-measure-then-cut
plan: 02
subsystem: unit-test-harness
tags: [vitest, unit, measurement, pgtap, frontend]
requires: [250-01]
provides:
  - "250-MEASUREMENT-UNIT.md: per-workspace Turbo test:unit seconds, frontend Vitest breakdown, root harness suites, pgTAP; before/after and verdict of the environment split"
  - "apps/frontend/vitest.config.ts: jsdom and node Vitest projects (NODE_TEST_GLOBS, 46 directory globs)"
affects: [250-03, 250-04, 250-05, 250-06]
tech-stack:
  added: []
  patterns: ["Vitest test.projects with extends: true; node globs end in !(*.svelte).test.ts so component tests stay in jsdom"]
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/250-test-speed-measure-then-cut/250-MEASUREMENT-UNIT.md
    - .planning/workstreams/test-speed-debt/phases/250-test-speed-measure-then-cut/deferred-items.md
  modified:
    - apps/frontend/vitest.config.ts
decisions:
  - "C5 kept: the frontend unit suite's lower duration fell 12.6 % (133.26 s -> 116.44 s) with identical files and totals; Turbo test:unit fell 158.9 s -> 144.3 s"
  - "The no-DOM token rule is matched on word boundaries; a directory joins the node project only when every plain test file in it is token-free or already declares @vitest-environment node"
metrics:
  duration: "about 75 min"
  completed: 2026-12-13
requirements-completed: [SC-1, SC-2]
---

# Phase 250 Plan 02: Unit-suite Measurement and Frontend Environment Split Summary

The unit suites and pgTAP are measured per workspace, and the frontend Vitest run is now two projects: 123 DOM-free test files run under node, the other 327 under jsdom. The test files and totals are identical, and the suite runs 12.6 % faster (133.26 s -> 116.44 s).

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1: measure the unit suites and pgTAP | 9c0de74ac | 250-MEASUREMENT-UNIT.md, deferred-items.md |
| 2: jsdom/node project split | 42aa4473c | apps/frontend/vitest.config.ts |
| 2: after and verdict | 3039a461c | 250-MEASUREMENT-UNIT.md |

## Measurements (details in 250-MEASUREMENT-UNIT.md)

- Turbo `test:unit` before: 158.9 s run. The frontend task took 153.9 s and is the whole critical path; next were dev-seed 47.3, data 16.9, supabase 16.3 and repo-gates 12.8; the rest took 12 s or less.
- Root suites: test:unit:tests took 5.6 s (563 tests) and test:unit:infra 21.5 s (1044 tests). pgTAP took 24.6 s (85 files, 3894 tests, 1 failure that comes from database state, see below). Before the split, the whole `yarn test:unit` took 176.2 s.
- Frontend alone, before: 133.26 / 133.44 s (environment 59 %). After: 122.99 / 116.44 s (environment 50-53 %). Turbo run after: 144.3 s, with the frontend task at 140.0 s.
- `yarn test:unit` after: 174.7 s and 162.8 s. The host's run-to-run noise is above 10 s, so the saving on the composite script has a loose bound.

## Verification

- `diff` of the `vitest list --filesOnly` file set from before against the jsdom and node lists combined is empty: 450 files, and no file is in both projects. No `*.svelte.test.ts` is in the node project.
- Before and after: 450 files passed, 1 skipped; 12245 tests passed, 33 skipped.
- `yarn test:unit` exits 0 after the change. `yarn eslint` and `yarn prettier --check` on the config both exit 0. `yarn assert:comment-hygiene` finds 0 violations.
- A probe of three throwaway files (deleted afterwards) showed that a `@vitest-environment` docblock overrides the project environment in both directions.
- Branch check: none of the 4 open branches touches `apps/frontend/vitest.config.ts`. Two files that voter-production-readiness adds, `countAnswers.test.ts` and `borda.test.ts`, are token-free and land in node. The rest stay in jsdom.

## Deviations from Plan

1. **[Rule 3 - Blocking] A stale Turbo cache entry broke the baseline.** Replaying the cached `@openvaa/frontend#build` wrote a 95-byte `src/lib/paraglide/messages/_index.js`, which failed `compiledMessages.test.ts` and `logoutModalMessages.test.ts` (2425 tests). `yarn turbo run build --filter=@openvaa/frontend --force` wrote a sound entry, and every measurement was taken after that. The local cache was the only thing that changed. The cause is logged in deferred-items.md.
2. **A transient registry fetch failure.** In the first Turbo run, `apps/supabase` `edgeFunctionPins.test.ts` failed because Deno could not fetch from the npm registry. It passed alone and in every later run. Turbo runs use `--continue` so that one failed task does not cancel the frontend task.
3. **Interpreting the classification rule.** Tokens are matched on word boundaries (`\bwindow\b`), so names such as `windowSize` do not match. Test files that already declare `@vitest-environment node` count as eligible, as the must-have truth states. A directory glob may be non-recursive (`dir/!(*.svelte).test.ts`) when only the files directly in that directory qualify. Each node glob ends in `!(*.svelte).test.ts`, so the jsdom project can exclude the same constant. Route paths escape `(group)` and `[param]`.
4. **`src/routes/*.test.ts` stays in jsdom.** `layout.load.test.ts` tests `+layout.ts`, which reads `browser` from `$app/env`. The test alias makes that read a constant in both environments, but the plan's rule excludes the directory, so it was excluded.
5. **57 node-docblock files, not 45.** The inventory found 57 files with a `@vitest-environment node` docblock, against the plan's interface note of 45.

## Deferred Issues

- pgTAP `67-admin-contestant-reads.test.sql` test 79 counts `link.%` audit rows in every project. It fails after an E2E run, which leaves two `link.copy` rows in the E2E project. This failure predates the plan and is out of scope; it is logged in deferred-items.md.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/vitest.config.ts (contains `projects`, `environment: 'node'`)
- FOUND: 250-MEASUREMENT-UNIT.md (Before, After, Verdict, commands), deferred-items.md
- FOUND commits: 9c0de74ac, 42aa4473c, 3039a461c
