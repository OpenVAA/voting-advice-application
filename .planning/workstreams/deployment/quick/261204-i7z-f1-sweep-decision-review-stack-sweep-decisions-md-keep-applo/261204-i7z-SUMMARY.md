---
phase: quick-261204-i7z
plan: 01
status: complete
subsystem: frontend/dynamic-components
tags: [docs, applogo, sweep-decision, unit-test]
requires: []
provides:
  - "AppLogo docstring and generated docs page that match the component's behaviour for a logo with no dark version"
  - "Two unit cases pinning that behaviour"
affects:
  - apps/frontend/src/lib/dynamic-components/appLogo
  - apps/docs generated component pages
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
    - "apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/appLogo/AppLogo/+page.md"
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts
decisions:
  - "F1 (operator, recommended option): keep `inverseSrc = logo?.urlDark ?? logo?.url`; correct the documentation. The unreachable-in-practice invert branches are kept byte-identical, since an empty `urlDark` from the local adapter still reaches them"
metrics:
  duration: "~5 min"
  completed: 2026-12-04
actuals:
  tokens: 1623
  tasks: 2
  commits: 2
plan_head_before: b68c6b6c123b4aed35e63b254cc7fc8f0b1ee1a4
plan_head_after: bac80663334f98bfd810e4dd73c2c8e74c5034bd
---

# Quick 261204-i7z Plan 01: AppLogo no-dark-version documentation (sweep decision F1) Summary

AppLogo's docstring, the docs page generated from it, and its inline comments now say that a logo with no dark version is shown as it is, with no filter. Two new unit cases pin this. The script's non-comment lines are byte-identical to 38e47d8fc.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (tracer) | Correct the AppLogo docstring and inline comments, regenerate its docs page | 1ac22af0d | AppLogo.svelte, generated AppLogo `+page.md` |
| 2 (auto, tdd) | Pin the display of a logo with no dark version in the unit spec | bac806633 | AppLogo.svelte.test.ts |

## Task 1

- Docstring: removed the sentence saying the logo colour always changes with the mode. Replaced the invert-filter promise with the text specified in the plan.
- Inline comments: one new line above `inverseSrc`, plus rewrites of the else-branch comment (it named a variable that does not exist, `normalSrc`) and of the comment above the class line. Each comment is on its own line.
- `yarn workspace @openvaa/docs generate:docs` exited 0.
- **Pre/post `git status` comparison** (`comm -13 i7z-pre.txt i7z-post.txt`) showed one new entry, as expected: ` M apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/appLogo/AppLogo/+page.md`.
- **Generator drift not owned by this item:** none.
- Gate: all grep counts were as expected, and the diff of the script with comments stripped against 38e47d8fc was empty (exit 0). Prettier, eslint and `assert:comment-hygiene` (0 violations) each exited 0.
- Tracer feedback gate: the full `<verify>` chain ran green on the tree that was then committed, so the plan continued to Task 2.

## Task 2

- Added "shows a logo with no dark version as it is in dark mode" (publisher `{ url: '/db.png' }`, dark) and "shows a logo with no dark version as it is with inverse" (static `{ url: '/static.png' }`, `inverse: true`, light mode). Each test asserts the `<img>` src and that the wrapper class does not match `/invert/`.
- Widened the module docblock, and the describe title to "AppLogo — the logo tier, its dark version and its alt text".
- **Mutation check** (`inverseSrc = $derived(logo?.urlDark)`): the spec failed with exit 1, 2 failed and 10 passed. Only the two new tests failed, both on the class assertion:
  - in dark mode: `AssertionError: expected 'h-24 dark:invert' not to match /invert/`
  - with inverse: `AssertionError: expected 'h-24 invert dark:invert-0' not to match /invert/`
  - The component was restored with `git checkout -- <file>`, and `git diff --quiet` then exited 0. The mutation was never committed.
- Gate: 12 `it(` cases, all 12 passing. Prettier and eslint each exited 0.
- **Frontend typecheck:** `yarn workspace @openvaa/frontend typecheck` ran in the background, and its exit status was read directly: **TYPECHECK_EXIT=0**. Result: 3247 files, 0 errors, 0 warnings.

## Verification

- `git show --stat`: 1ac22af0d touches only the two declared paths, and bac806633 only the spec. No commit deletes a file.
- E2E: none run. As the plan's verification section explains, no rendered output changes: the script's non-comment lines are byte-identical, and the Svelte compiler drops the `@component` comment.

## Deviations from Plan

None. The plan was executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
- FOUND: the generated AppLogo `+page.md`
- FOUND: apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts
- FOUND: 1ac22af0d and bac806633, both ancestors of HEAD
