---
phase: 254-milestone-code-debt
plan: 09
subsystem: frontend
tags: [lint, eslint, svelte-eslint-parser, no-useless-assignment, bindable, dependencies]
requires:
  - phase: 254-08
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0) and the yarn.lock this plan bumps
provides:
  - svelte-eslint-parser 1.13.0 (both ranges, one lock entry), holding the write-only $bindable fix
  - no no-useless-assignment disable left outside .planning, with the rule on and the lint findings unchanged
affects: [254-12, 254-13, v2.20 restack]
tech-stack:
  added: []
  patterns: [a lint-only dependency bump proven by the unused-directive signal, a findings-list diff and a compiled-output comparison]
key-files:
  created: []
  modified:
    - apps/frontend/package.json
    - yarn.lock
    - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/dynamic-components/entityList/EntityList.svelte
    - .planning/todos/pending/2026-10-03-remove-bindable-no-useless-assignment-disables.md
key-decisions:
  - "The frontend asks svelte-eslint-parser ^1.10.1 (the fixing release); yarn up -R picked 1.13.0, the newest release the 7-day gate admits (2026-11-28)"
  - "No E2E run: the four components compile (client and server) to output equal to the old output minus the removed comment line, and the parser is lint-only, so no route, helper, spec or fixture changed (D-16)"
requirements-completed: [SC-3]
metrics:
  started: 2026-12-15
  completed: 2026-12-15
---

# Phase 254 Plan 09: svelte-eslint-parser bump and the no-useless-assignment disables Summary

**`svelte-eslint-parser` now resolves to 1.13.0 (released 2026-11-28, admitted by the 7-day gate). The frontend asks `^1.10.1`, the release that fixed the write-only `$bindable` false positive. Both ranges share one lock entry, and `yarn dedupe --check` is clean. All four `// eslint-disable-next-line no-useless-assignment` lines are gone. ESLint had already reported each of them as an unused directive. The repo-wide lint exits 0 with the rule still at error level, and its findings list matches the baseline exactly (17 warnings). The compiled components differ only by the removed comment, so no served code changed and no E2E run was made.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | bump the parser and remove the disables | `c8c2f2d5a` (bump), `77d053e90` (removals) |
| 2 | served-code comparison and the todo | `8eb1fd9f9` (todo resolution) |

## Task 1: the bump and the removals

**Baseline:** `TURBO_FORCE=true yarn lint:check` at `ec3fea0e2` exited 0. The findings, normalised to file, line, column, severity and rule, were 17 warnings:
- 15 `unused-imports/no-unused-vars` in `packages/dev-seed`
- 1 `unused-imports/no-unused-vars` in `IdentityProviderGate.svelte.test.ts`
- 1 `playwright/no-force-option` in `tests/tests/fixtures/shared/headerLogout.fixture.ts`

None came from `no-useless-assignment`, because the four directives suppressed it. Parser 1.8.1 left no directive unused.

**Bump (`c8c2f2d5a`):**
- `apps/frontend/package.json`: `"svelte-eslint-parser": "^1.6.0"` became `"^1.10.1"`.
- `yarn up -R svelte-eslint-parser` rewrote the one lock entry as `"svelte-eslint-parser@npm:^1.10.1, svelte-eslint-parser@npm:^1.7.0"`, version 1.13.0. Only the key, version, resolution and checksum changed. The dependency list (which already held `postcss-selector-parser` and `semver`) and the peer `svelte ^3.37.0 || ^4.0.0 || ^5.0.0` are unchanged.
- The frontend workspace entry now reads `svelte-eslint-parser: "npm:^1.10.1"`.
- `eslint-plugin-svelte` stays at 3.23.0 (catalog) and its `^1.7.0` now resolves to 1.13.0.

**Release dates (npm `time`):**

| Version | Released |
|---------|----------|
| 1.10.1 | 2026-11-03 |
| 1.11.0 | 2026-11-22 |
| 1.12.0 | 2026-11-23 |
| 1.13.0 | 2026-11-28 |

All of these are more than 7 days old on 2026-12-15.

**Lock checks:**
- `yarn dedupe --check` reports "No packages can be deduped", exit 0.
- A repeat `yarn install` changes nothing.
- The install's peer warning (`playwright-core` for `@axe-core/playwright`) was already there.

**Unused-directive signal:** after the bump, with the directives still present, `yarn workspace @openvaa/frontend lint` warned `Unused eslint-disable directive (no problems were reported from 'no-useless-assignment')` at `MultiConstituencySelector.svelte:51`, `OpinionQuestionInput.svelte:64`, `Video.svelte:138` and `EntityList.svelte:45`.

**Removals (`77d053e90`):**
1. `MultiConstituencySelector.svelte` went first. The frontend lint then showed no finding on that file and still showed the other three unused directives.
2. The other three were removed next:
   - `valid = $bindable(true)` in `OpinionQuestionInput.svelte`
   - `mode = $bindable(undefined)` in `Video.svelte`
   - `itemsShown = $bindable(0)` in `EntityList.svelte`

**Lint proof:**
- `git grep -n 'eslint-disable-next-line no-useless-assignment' -- ':!.planning'` finds 0 lines.
- `TURBO_FORCE=true yarn lint:check` exits 0, and its normalised findings list is byte-equal to the baseline's 17 lines.
- `eslint --print-config` on a frontend `.svelte` path gives `no-useless-assignment: [2]` under `svelte-eslint-parser@1.13.0`, so the rule stays on.
- The newer parser reported no new finding, so there was no source fix to make.

## Task 2: served code

Each component was compiled with `svelte/compiler` (`generate: 'client'` and `'server'`, runes, production mode) before and after the change. All eight outputs differ only by the one removed comment line. With that line filtered from the old output, the old and new outputs are string-equal.

Plain `diff` showed exactly one deleted line per file. The parser itself is a lint-time devDependency and never reaches the bundle.

So no route, helper, spec or fixture changed, and no E2E run was made (D-16).

**Other gates:**
- `yarn workspace @openvaa/frontend test:unit`: 459 files passed, 1 skipped; 12251 tests passed, 33 skipped. These are the same counts as 254-08.
- `yarn workspace @openvaa/frontend check`: 2736 files, 0 errors, 0 warnings.
- `yarn build`: 14 of 14 tasks.
- `yarn format:check`: clean.

The todo `2026-10-03-remove-bindable-no-useless-assignment-disables.md` now ends with `## Resolution (phase 254, 2026-12-15)`.

## E2E (D-15, D-16, D-16a)

**No run.** The change serves no route, helper, spec or fixture (Task 2).

**Deltas against `253-final` plus the zero deltas of 254-01 to 254-08:**
- 0 in every project, by construction.
- No title pins changed.
- The running expectation stays at 1034 tests in 139 projects.

## Deviations from Plan

None. The plan ran as written. The plan mentioned only the client output. The server output was compared as well, because SSR renders these components, and it gave the same result.

## Files shared with other branches (D-14, the restack checklist)

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>`. v2.21 (`feat/admin-content-editing`) and `feat/multi-tenant-foundations` share none of this plan's files.

v2.20 (`feat/voter-production-readiness`) shares four:
- `apps/frontend/package.json` and `yarn.lock`: v2.20 still asks `^1.6.0` and locks 1.8.1. On the restack:
  - keep `^1.10.1` and the 1.13.0 entry
  - rerun `yarn install` and `yarn dedupe --check`
- `OpinionQuestionInput.svelte` and `Video.svelte`: v2.20 still carries the directive in each. Drop it on the restack. If v2.20's player split moves `mode = $bindable(...)`, drop it wherever the prop lands. If the lint reports it as unused, it must go.

## Known Stubs

None.

## Self-Check: PASSED

- Commits `c8c2f2d5a`, `77d053e90` and `8eb1fd9f9` are on `feat/test-speed-and-debt`.
- The modified files exist, and the plan's automated verify passes: zero disables, dedupe clean, lint exit 0.
