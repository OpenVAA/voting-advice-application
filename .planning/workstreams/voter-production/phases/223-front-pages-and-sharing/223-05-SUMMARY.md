---
phase: 223-front-pages-and-sharing
plan: 05
subsystem: voter-front-page
tags: [voter-app, front-page, intro, settings, svelte5]
requires: [223-01, 223-03]
provides:
  - introContinueRoute({ appSettings, constituencyGroups }) -> 'Constituencies' | 'Elections' (selectionOrder.ts, exported from #lib/routes/index.ts)
  - IntroSteps dynamic component (HTMLOlAttributes props; renders nothing until the data root holds elections)
  - front page `voter-home-steps` with frontPage.showSteps; Start past /intro with frontPage.skipIntro
affects: [223-06 partner strip on the same page, 223-12 perm-front-page E2E (steps and skip)]
tech-stack:
  added: []
  patterns: [fake voter context with a $state version bumped by DataRoot.subscribe for cold-entry reactivity tests]
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte
    - apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.type.ts
    - apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/introSteps/index.ts
    - apps/frontend/src/routes/(voters)/page.svelte.test.ts
  modified:
    - apps/frontend/src/lib/routes/selectionOrder.ts
    - apps/frontend/src/lib/routes/selectionOrder.test.ts
    - apps/frontend/src/routes/(voters)/intro/+page.svelte
    - apps/frontend/src/routes/(voters)/+page.svelte
    - apps/frontend/src/lib/dynamic-components/README.md
key-decisions:
  - "The front page now reads the voter context (it renders inside the (voters) layout, which inits it); the app context is no longer imported there"
  - "Start's href is a $derived over route names only ('Intro', 'Elections', 'Constituencies'), never a stored string (T-223-05b)"
metrics:
  duration: ~30min
  completed: 2026-12-18
  tasks: 2
  files: 10
---

# Phase 223 Plan 05: Front page steps and the skip-intro Start Summary

One `IntroSteps` component and one `introContinueRoute` helper now drive both `/intro` (unchanged for the voter) and the front page, which lists the steps after its ingress with `frontPage.showSteps` and sends Start where `/intro`'s Continue goes with `frontPage.skipIntro`, keeping every `voter-home*` test id, the title and the ingress.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | The continue-route helper and the shared steps component | cc0d8ec8b (RED), cb8e74d04 (GREEN) |
| 2 | The front page shows the steps and skips intro by setting | 6099e8bcc (RED), 1d5980123 (GREEN) |

No refactor commits were needed.

## Verification

- RED runs: task 1 failed the 3 helper tests and the missing component module; task 2 failed 3 of its 4 page tests (the default case already held).
- `selectionOrder.test.ts`, `introSteps`, voter route tests: 26 files, 457 tests green. `IntroSteps` covers election-first order, constituency-first order, nothing selectable, cold entry (no `<ol>` until `provideElectionData`, then the list after a flush), class merge, test-id pass-through and axe.
- `grep -c "<IntroSteps" intro/+page.svelte` = 1 and no `dynamic.intro.list.` left there; `grep -c 'data-testid="voter-home' +page.svelte` = 5.
- svelte-check 0 errors, 0 warnings. Lint chain: `turbo run lint` 14/14, `eslint tests` 0, `typecheck:tests` 0, `turbo run typecheck` without supabase 24/24, supabase typecheck 0, all 24 asserts pass. `yarn test:unit` 27/27 tasks green; frontend 507 files, 13652 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: both settings default off, so `voter-journey` and every voter spec keep Start -> `/intro` and `/intro`'s ids; plan 12 adds the front-page triad.

## Deviations from Plan

**1. [Rule 2 - Docs] dynamic-components README** gained an `IntroSteps` row, as the folder's table lists its components (cb8e74d04).

Otherwise none - plan executed as written.

## Threat mitigations

- T-223-05b (accept): Start's href comes from route names only, via `introContinueRoute`.

## Self-Check: PASSED

- The four `introSteps/` files and `(voters)/page.svelte.test.ts` exist; commits cc0d8ec8b, cb8e74d04, 6099e8bcc, 1d5980123 are on the branch.
