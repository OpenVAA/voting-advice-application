---
phase: 265-request-scoped-project-resolution
plan: 08
subsystem: repo-gates
tags: [multi-tenant, project-resolution, guard, lint-check, RES-02]
requires:
  - "no PUBLIC_PROJECT_ID read in apps/frontend/src outside env.ts and resolution.ts (265-02 to 265-07)"
provides:
  - "`yarn assert:project-id-reads` (scripts/assert-project-id-reads.mjs), a token of `lint:check`"
  - "the planted-read gate spec scripts/tests/projectIdReadsGate.test.ts"
affects: [265-11]
tech-stack:
  added: []
  patterns: ["assert:* guard with corpus floor + anchors, comment mask, per-run fixture self-test, chain membership", "gate spec running the guard against a temporary copy of the tree"]
key-files:
  created:
    - scripts/assert-project-id-reads.mjs
    - scripts/fixtures/assert-project-id-reads.input.ts
    - scripts/fixtures/assert-project-id-reads.expected.ts.violations
    - scripts/tests/projectIdReadsGate.test.ts
  modified:
    - package.json
decisions:
  - "Token match is identifier-bounded (`(?<![\\w$])PUBLIC_PROJECT_ID(?![\\w$])`), so `E2E_PROJECT_ID` or a longer name is not a hit"
  - "Test files are excluded by `*.test.*` / `*.spec.*` (covers `.test.svelte.ts` etc.), plus `__mocks__`, `src/lib/testing/**`, `src/lib/paraglide/**`"
  - "CORPUS_FLOOR = 880 (about 80% of the 1103 files measured)"
  - "The guard resolves every path from its own location, so the gate spec runs it unchanged inside a temporary copy"
metrics:
  duration: "~25 min"
  completed: 2026-12-15
---

# Phase 265 Plan 08: The PUBLIC_PROJECT_ID reads guard Summary

`yarn assert:project-id-reads` fails `lint:check`, naming `path:line`, on any code mention of `PUBLIC_PROJECT_ID` in `apps/frontend/src` outside `src/env.ts` and `src/lib/server/project/resolution.ts`. Before scanning it checks that the corpus is real (floor and anchors), it runs its fixture self-test on every invocation, and it asserts that it is still a member of the chain.

## What was built

- **`scripts/assert-project-id-reads.mjs`**: the guard runs four checks.
  - Check 0: the corpus walk over `.ts/.svelte/.js/.mjs` meets the floor of 880 and contains all four anchors: `hooks.server.ts`, `lib/api/dataProvider.ts`, `lib/server/project/resolution.ts` and `env.ts`.
  - Check 1: it masks comments with the shared `scripts/lib/comment-spans.mjs` and flags the token in code, which includes identifiers and string or template literal contents.
  - Check 2: it compares its findings on the fixture against the expected list.
  - Check 3: it requires the `assert:project-id-reads` entry and its `lint:check` token, checking membership only and never position.
  - It prints `corpus: 1103 files` on every run. The output on the tree is 1103 files scanned, 0 violations, and the self-test flagged 4 lines, matching the expected list.
- **Fixture**: it covers `constants.PUBLIC_PROJECT_ID`, `env.PUBLIC_PROJECT_ID`, `process.env['PUBLIC_PROJECT_ID']` and a template literal, which are flagged at lines 18–21. The JSDoc, the line comment and the block comment that name the variable are not flagged. `scripts/fixtures/` is already prettier-ignored.
- **`package.json`**: adds `"assert:project-id-reads": "node scripts/assert-project-id-reads.mjs"` and appends `&& yarn assert:project-id-reads` to `lint:check`.
- **Gate spec** (10 cases). Each case copies `apps/frontend/src`, the guard, the comment classifier, the fixture pair and `package.json` into a fresh temp directory, plants one change and runs the guard.

## Planted-read controls (seen red)

| Case | Plant | Result |
|------|-------|--------|
| clean copy | none | exit 0, corpus size printed |
| route | `export const p = constants.PUBLIC_PROJECT_ID;` appended to `src/routes/+layout.server.ts` | exit 1, `apps/frontend/src/routes/+layout.server.ts:<line> reads PUBLIC_PROJECT_ID` |
| server module | new `src/lib/server/planted.ts` with `env['PUBLIC_PROJECT_ID']` | exit 1, `…/planted.ts:1 reads PUBLIC_PROJECT_ID` |
| `.svelte` | `<p>{constants.PUBLIC_PROJECT_ID}</p>` appended to `src/routes/+layout.svelte` | exit 1, `…/+layout.svelte:<line> reads PUBLIC_PROJECT_ID` |
| comment | `// PUBLIC_PROJECT_ID is resolved per request.` in a route | exit 0 |
| test file | read in `src/lib/foo.test.ts` | exit 0 |
| anchor | `resolution.ts` deleted | exit 1, `CHECK 0 FAILED` naming the anchor |
| floor | `src/lib/components` and `src/lib/admin` deleted | exit 1, below the floor |
| chain token | `yarn assert:project-id-reads` removed from `lint:check` | exit 1 |
| entry | `assert:project-id-reads` removed from scripts | exit 1 |

The spec was also checked against the scanner. With the guard temporarily blinded to everything outside the fixture, the three plant cases (route, server module, `.svelte`) went red and the other seven stayed green. The guard was then restored byte for byte. In Task 1 the guard was also seen red on a wrong expected list, where it reported `expected …:23, observed …:21`.

## Residuals (for the phase verifier)

- **Computed names** such as `env['PUBLIC_' + 'PROJECT_ID']` have no token, so the guard does not see them. They are left to code review (T-265-38, accepted).
- **`apps/frontend/vite.projectIdEnv.ts`**: copies `PUBLIC_PROJECT_ID` and `E2E_PROJECT_ID` from the root `.env` into the Vite process environment before SvelteKit loads it. It is a build-time bridge that feeds `src/env.ts`, and request code reads it only through `#lib/server/project/resolution.ts`. It is out of scope on purpose because it is outside `src`.
- **`apps/frontend/kit.config.js`**: names the variable only in a comment about that bridge.
- **`tests/` and the Edge Functions** are out of scope on purpose. The suite seeds its own project, and the Edge Functions run in their own runtime and environment.

The guard's header states all of these.

## Verification

- `yarn assert:project-id-reads` exited 0.
- The gate spec passed 10/10 (`vitest run --config scripts/vitest.config.ts tests/projectIdReadsGate.test.ts` from `scripts/`).
- `yarn lint:check` exited 0, with the new guard as its last link.
- `yarn test:unit` exited 0, with 27/27 turbo tasks; repo-gates ran 14 files including the new spec.
- `yarn format:check` passed.
- **No E2E run.** No file the application serves changed. The only files touched are `scripts/assert-project-id-reads.mjs`, `scripts/fixtures/assert-project-id-reads.{input.ts,expected.ts.violations}`, `scripts/tests/projectIdReadsGate.test.ts` and `package.json` (the `scripts` block only).

## Deviations from Plan

1. **[Rule 2 - Coverage] Added two gate cases beyond the eight listed:** the corpus falling below its floor, and the script entry removed. The must-haves name both failures, but the behavior list did not have a case for either.
2. **[Rule 3 - Blocking] Set a 30 s per-test timeout on the gate spec's describe.** Each case copies about 1100 files, and during the full `yarn test:unit` run the file took about 14 s under parallel load. The 5 s default would have been at risk of timing out under load.
3. **Verify command path.** The plan's `yarn vitest run --config scripts/vitest.config.ts scripts/tests/...` from the repo root finds no file, because the config includes `tests/**` relative to `scripts/`. I ran it from `scripts/` as `tests/projectIdReadsGate.test.ts` instead.

Note: `scripts/` is not in the eslint chain (`lint:check` lints `tests` and the workspaces). The sibling guards also fail a direct eslint run, so the new script follows prettier and the house style only.

## Known Stubs

None.

## Commits

- `89d974e81` feat(265-08): guard against PUBLIC_PROJECT_ID reads outside the resolution module
- `c652ee948` test(265-08): plant project-id reads in a copy of the tree and see the guard fail

## Self-Check: PASSED

- FOUND: scripts/assert-project-id-reads.mjs, scripts/fixtures/assert-project-id-reads.input.ts, scripts/fixtures/assert-project-id-reads.expected.ts.violations, scripts/tests/projectIdReadsGate.test.ts
- FOUND: 89d974e81, c652ee948
