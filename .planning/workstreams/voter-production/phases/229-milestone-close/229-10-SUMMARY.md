---
phase: 229-milestone-close
plan: 10
subsystem: gates, visual baselines, voter and contestant questions
tags: [gates, visual, ci, e2e, a11y, CLOSE-01]
requires: [229-03, 229-08, 229-09]
provides:
  - "current screenshot baselines from the pinned container"
  - "scales of more than five answers as a vertical list on phones"
  - "yarn lint:check without a root .env"
affects: [229-11]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/components/questions/QuestionChoices.svelte
    - apps/frontend/src/lib/components/questions/QuestionChoices.svelte.test.ts
    - apps/frontend/src/routes/(voters)/intro/+page.svelte
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte
    - tests/tests/specs/perm/perm-question-weights.spec.ts
    - tests/tests/specs/perm/perm-content-pages.spec.ts
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - tests/tests/fixtures/shared/pageGeometry.fixture.ts
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/*.png
decisions:
  - "The 16 px the results lost were a defect, fixed and not accepted as a baseline"
  - "The contestant preview baselines were replaced too, after tracing their difference"
  - "A long scale turns horizontal at 576 px, the existing match-w-xl breakpoint"
metrics:
  completed: 2026-12-23
  tasks: 3 of 3, and the operator's change
---

# Phase 229 Plan 10: Gates, Baselines and Unrun Projects Summary

The final code commit is **9e0c1e99be**. Every gate, the visual comparison and the targeted runs are green on it. The suite has **1341** tests.

## Commits

| Commit | What |
| --- | --- |
| 100d22cbb2 | test: the accessibility scan's admin client is made inside `beforeAll` |
| 9870327563 | fix: the paragraph gap below the results and intro texts |
| 5d3ebdf7a1 | test: voter results baselines |
| de2e6fbe49 | test: contestant preview baselines |
| eb898db252 | feat: more than five answers are a vertical list on phones |
| 9e0c1e99be | test: its two browser tests, the counts, the walk |

## Defects found

**1. The lost 16 px (9870327563).** cd605eca05 and f8e98dddf6 render the results and intro texts as Markdown in an element of their own. The last paragraph in it is a last child, so `p:last-child` took away the 16 px below it. On the results the sentence on choosing an election ran on from the text above; on the intro the steps touched the text. Red: `229-10-red-intro-gap` (0 px, expected 16) and the two visual comparisons. The `EntityCard` wrap (e0021cc40b) and the header logo (93191c0523) change nothing in these images.

**2. `yarn lint:check` failed without a root `.env` (100d22cbb2).** `admin-a11y-scan.spec.ts` made its admin client while the file loaded, which throws without `SUPABASE_URL`, so the WebKit wiring guard could not list the tests. The CI job has no `.env` at that step. The first CI run stopped before it.

## Visual baselines

All from the pinned container (`sha256:eff16c30…`), which runs here; the desktop results were identical, pixel for pixel, in three runs.

| Image | Difference | Cause |
| --- | --- | --- |
| voter results, both | 16 px shorter | defect 1, fixed; height is again 4611 and 4647 |
| voter results, both | share icon, feedback icon 56 px further left | 4e6edeb148, accepted |
| voter results, both | hero emoji, at most 23 of 255 per pixel, below the threshold | the old baselines came from CI's runner, not from the container; the container's older baseline has the same emoji |
| contestant preview, both | the avatar's border is light, not blue: 192 pixels, under the limit of 200, so the comparison was green | 95c5066481, accepted |

Runs: `229-10-visual-before` (2 red), `-fixed` (only the icons left), `-update`, `-after`, `-after-2`, and `-seven` on the final commit, 8 of 8.

## More than five answers (Decide 1, option c)

- Below 576 px a default horizontal scale of more than five answers is a list with full labels. The breakpoint is in the classes; no width is read in JavaScript and the inputs are rendered once. An explicit `variant` wins at every width. The same holds in display mode.
- 576 px is `match-w-xl`. An answer there has 76.4 px; "JOKSEENKIN" needs 72.3.
- The smaller letters stay for scales of up to five, and for a longer one that `variant` keeps horizontal.
- The joining line of a vertical list began 4 px too low, because its sum left out the gaps. It now joins the middles of the first and the last answer.
- Red: `229-10-red-seven` (old component: in a row at 575 and 320 px), `229-10-red-seven-display` (a row in the opinions), `-labels` (display labels one place off), `-keys` (the arrow key's answer not stored); 2 unit tests.
- At 320x568 the question page is taller than the screen, and everything is reached by scrolling. Without the top matches: importance at 236 to 302 px, the last answer ends near 596, the navigation starts near 615. With them open: importance at 417 to 483 px, two answers visible, the navigation at 797 to 855.

## Gates

On 9e0c1e99be, logs in `tests/e2e-runs/229-10-gates-last/`. Every exit code is 0: `dedupe --check`, `install --immutable`, `audit:deps`, `build`, `format:check`, `lint:check`, `typecheck`, `typecheck:tests`, `test:unit`, frontend `check`, `lint:workflows`, docs `validate:links --check`, `docs:generate` without a diff, frontend `build`, `check:shutdown-exit`, `db:reset`, `db:types` without a diff, `db:lint:sql`, `test:db`, `check:schema-equivalence`.

`lint:check`, `test:unit`, frontend `check` and `build` and `check:shutdown-exit` are green a second time without a root `.env`, without a stack and without the turbo cache, as in the CI job. The set was also green on 5d52018b26 and de2e6fbe49.

## Runs of record, on 9e0c1e99be

Each exits 0 and passes `$CHECK green` (own tests / tests in the run). Directories are `229-10-<project>`.

| Project | Own | Run |
| --- | --- | --- |
| bank-auth | 14 | 16 |
| invitation-contract | 16 | 18 |
| invitation-landing | 11 | 13 |
| auth-service-contract | 2 | 2 |
| storage-cleanup | 3 | 3 |
| performance | 1 | 3 |
| voter-alliance | 1 | 3 |
| voter-dark-mode | 1 | 3 |
| cold-entry-dataroot-contestant | 1 | 5 |
| perm-closed-project | 24 | 26 |
| cold-entry-dataroot | 5 | 7 |
| voter-journey-mobile | 1 | 3 |
| voter-nominations | 2 | 4 |
| voter-results-redraw | 5 | 7 |
| a11y-smoke | 26 | 28 |
| voter-research-hooks, `-2` | 8 | 1155 |

The first ten are the plan's. The other six are owed for the product changes: the last one's chain holds the journeys, every perm project, the contestant question projects and `admin-a11y-scan`. `229-10-voter-research-hooks-stopped` was stopped by hand, with no failure so far, because it would have reached the time limit of the shell that started it; it is no evidence.

`perm-closed-project` ran alone with `--no-deps`: 26 of 26. The project needs data first: on an empty one the login page shows an error, so `data-setup-base` ran before it (`229-10-perm-closed-project-empty-project` is that failed attempt and no evidence).

## CI

Second run, https://github.com/OpenVAA/voting-advice-application/actions/runs/51266397498, on the tree before this plan:

| Job | Result |
| --- | --- |
| e2e-tests | success, 1339 passed and 11 in the consent-free run, 82 min 40 s |
| webkit-video | success, 758 passed, 44 min 53 s |
| dependency-audit, secret-scan, docker-image-build, node-engine-range-negative-control, skill-drift-check, infra-validate, sql-lint, dev-seed-integration | success |
| frontend-and-shared-module-validation | **failure**, defect 2 |
| e2e-visual | **failure**, the two voter results images only |

First run, 51238009370: its four red jobs are in `229-09-FOLLOWUP.md`.

## Deviations from Plan

- Product code changed: defect 1 and the operator's decision. The plan expected images only.
- The two contestant preview baselines changed besides the two of the results.
- The count is 1341, in `229-VALIDATION.md`, `229-expected-overrides.json` and `229-11-PLAN.md`.
- `229-WALK.md`: Decide 1 is settled. Decide 3 no longer names the intro, whose spacing defect 1 restored.

## For the operator

- A project without elections shows "Something went wrong" on the admin login page, so nobody can sign in there to set it up. Not changed: the root layout refuses an empty election list on purpose unless the project is closed to voters.

## Not verified

- CI on these commits, until plan 11's push.
- The layout before hydration: the question pages are not drawn on the server, so it follows from the classes alone.

## Self-Check: PASSED
