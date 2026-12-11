---
phase: 215-ranking-questions-in-the-voter-app
plan: 01
subsystem: frontend
tags: [voter-app, ranking, base-components, a11y, axe, i18n]
requires:
  - "Phase 213: RankNumber and RankingInput's locked-list markup in lib/components/ranking"
provides:
  - "RankingDisplay: a ranking read-only, an ordered list with its unranked choices"
  - "RankingCompare: the entity's and the voter's rankings as a captioned table"
  - "lib/testing/axe.ts expectNoAxeViolations(element) for jsdom component tests"
  - "components.ranking.rankHeader and components.ranking.notRankedList in seven locales"
  - "contestantQuestionsOverviewPage.readProgress(): the header progress bar read once its animation settles"
affects:
  - "Plan 215-02 wires both components into EntityOpinions, InfoAnswer and EntityInfo"
tech-stack:
  added: ["axe-core ~4.13.0 (frontend devDependency, existing lock entry)"]
  patterns: ["jsdom axe gate in component tests, color-contrast off"]
key-files:
  created:
    - apps/frontend/src/lib/testing/axe.ts
    - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte
    - apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts
    - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/RankingCompare.svelte
    - apps/frontend/src/lib/components/ranking/RankingCompare.type.ts
    - apps/frontend/src/lib/components/ranking/RankingCompare.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/ranking/index.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/package.json
    - yarn.lock
    - .claude/skills/components/SKILL.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/** (two new pages and the index)
    - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
decisions:
  - "215-01: the display and the compare share no card snippet: the card class string is repeated once (Claude's discretion, 215-RESEARCH Finding 1)"
  - "215-01: both components also skip a repeated id (a keyed each would throw on one), not only ids missing from the options"
  - "215-01: the compare keeps the spike's <colgroup> ch width for the rank column, and RankNumber's max = options.length"
  - "215-01: fr notRankedList uses a plain space before the colon, as every other fr message does"
  - "215-01 (deviation, E2E hard rule): contestant-journey step 18.8 (Phase 214's spec) read the animated progress bar once and was red in this plan's first targeted run; fixed at the source with a settled read in the overview fixture"
metrics:
  completed: 2026-12-11
  duration: 28min
  tasks: 3
  files: 24
requirements-completed: [VOTER-03, VOTER-04]
---

# Phase 215 Plan 01: The read-only ranking displays — Summary

`RankingDisplay` (an ordered list of the ranked choices with their rank numbers, then the unranked ones on one line) and `RankingCompare` (spike 044's round-3 table: a visually hidden caption, a hidden rank header, the entity left and the voter right under the Likert display's headings, row-header ranks, a shared rank as one `colspan="2"` cell named by both sides, each side's unranked choices in a last row) are base components in `lib/components/ranking/`, exported from the barrel, with their two strings in seven locales. A jsdom axe helper, the first in the frontend, gates both in their component tests.

**Plan base:** `1edc35096777c2e0f29ae5a7bb5a554a5a84b775`

## E2E baseline (plan base)

| Project | `--list` Total at plan base |
|---|---|
| voter-journey | 4 |
| contestant-journey | 7 |

Listings in `tests/e2e-runs/215-01-base/`.

## Commits

| Commit | What |
|---|---|
| `95608dce1` | feat: `RankingDisplay`, its type and test, the axe helper, the `axe-core` devDependency, the two strings in seven locales, the regenerated key union |
| `78832ee6e` | feat: `RankingCompare`, its type and test |
| `be2cd45fc` | docs: the two generated component pages and the components-skill note |
| `404e6b44e` | style: the barrel's export order and a function declaration (the first `yarn lint:check` was red on both) |
| `c097c6d4a` | test: contestant-journey 18.8 reads the progress bar once its animation settles |

## Red first

- **RankingDisplay tests** at HEAD before the component: the file failed to resolve `./RankingDisplay.svelte` (0 tests ran).
- **RankingDisplay axe mutation:** each `<li>` rendered as a `<div>` inside the `<ol>` → `expectNoAxeViolations` red with `aria-required-children` (1 node; the explicit `role="list"` makes axe report that rule rather than `list`). Reverted; 6/6 green.
- **RankingCompare tests** before the component: failed to resolve `./RankingCompare.svelte`.
- **RankingCompare axe mutation:** the shared cell's `headers` named `missing-id` in place of the voter heading's id → red with `td-headers-attr`. Reverted; 9/9 green (68 under `src/lib/components/ranking`).

## axe-core

`"axe-core": "~4.13.0"` declared in `apps/frontend/package.json`; `git diff yarn.lock` showed only the line `axe-core: "npm:~4.13.0"` added to `@openvaa/frontend`'s dependency block (no new resolution, nothing downloaded). `import axe from 'axe-core'` resolved under vitest as is.

## Gates

At `404e6b44e`: `yarn build` 0, `yarn test:unit` 0, `yarn lint:check` 0 (first run at `be2cd45fc` red: `simple-import-sort/exports` in the barrel and `func-style` in the compare test, fixed in `404e6b44e`), `yarn format:check` 0. `yarn workspace @openvaa/docs validate:links`: 0 findings. Key parity: prints nothing. `yarn typecheck`: 0 errors.

## Targeted E2E

| Run | HEAD | Wrapper exit | Counts |
|---|---|---|---|
| `tests/e2e-runs/215-01-voter-journey` | `404e6b44e` | 0 | 4/4 passed |
| `tests/e2e-runs/215-01-contestant-journey` | `404e6b44e` | 1 | 7 total, 4 passed, **1 failed**, 2 did not run |
| `tests/e2e-runs/215-01-contestant-journey-r2` | `c097c6d4a` | 0 | 7/7 passed |
| `tests/e2e-runs/215-01-voter-journey-r2` | `c097c6d4a` | 0 | 4/4 passed |

Neither run was void. Deltas: voter-journey +0 (4), contestant-journey +0 (7); titles pinned (the `--list` at HEAD equals the plan-base listing, line numbers aside).

**The red run's root cause.** Step 18.8 ("ranking opinion — cleared on the overview", Phase 214) read `answered` straight from the header's `<progress>` right after the overview loaded. The bar's value is a 400 ms `Tween` from 0 (`layoutContext.svelte.ts`) restarted by every page load, so the read caught 4.886 and the next assertion expected 3.886 against the settled 4. It passed in `214-full` because the read happened to land after the tween. Fixed at the source: `contestantQuestionsOverviewPage.readProgress()` polls the value every 600 ms (longer than the tween) and returns it once two reads agree on a whole number; the step uses it. No other spec reads the bar directly.

## Deviations

1. **Repeated ids skipped** in both components (Rule 2: a keyed `{#each}` over a ranking that repeats an id would throw).
2. **contestant-journey.spec.ts and the overview fixture edited** (E2E hard rule): Phase 214's file, outside this plan's list; a red test blocks the plan and was fixed at its cause, not retried.

## Untouched

`git diff 1edc35096 --stat -- apps/frontend/src/routes packages/dev-seed/src/templates/e2e/base.ts apps/frontend/src/lib/components/ranking/RankingInput.svelte apps/frontend/src/lib/components/ranking/RankNumber.svelte .planning/spikes/044-preference-order-demo` is empty.

## Self-Check: PASSED
