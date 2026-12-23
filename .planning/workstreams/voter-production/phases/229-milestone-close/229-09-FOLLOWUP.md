# Fixes before plan 10

The early CI run 51238009370 (`ci-evidence/229-early`, de0d65bd60) ended with four red jobs, and the preparation of the walk found product defects. All are settled before the final evidence.

| # | Finding | Decision |
| --- | --- | --- |
| 1 | `e2e-tests`: `contestant-entity-selection.spec.ts:1977` ended on the login page without its notice; 695 tests did not run | Reproduce, find the cause, fix it. A product race is fixed in the product |
| 2 | `frontend-and-shared-module-validation`: `yarn dedupe --check`, `fflate` twice since the merge. The steps after it did not run | Deduplicate |
| 3 | `dependency-audit`: new advisories for `domutils` and `parse5` through `cheerio`, `parse5` through `jsdom`, `plist` through `@guidepup/guidepup`; development packages only | As in `ci-evidence/274-ci-deps`: drop `cheerio`, take its `linksInHtml.ts`, `parse5` and `plist` lines unchanged |
| 4 | `e2e-visual`: the two results baselines | Expected; plan 10 |
| 5 | Five-point answer labels split inside words at 360 and 375 px, since 8c0ffcf941 | Smaller letters up to the width where the normal ones fit. The seven-point scale waits for Kalle |
| 6 | The branding page's image boxes ignore the saved colours | Fix |
| 7 | "We would like to collected usage data" on the privacy page | Fix |
| 8 | "Choose another file" in the import dialog, removed in phase 248 | No defect: the review of PR #966 (finding BEH-1) brought it back, because an error message tells the user to choose the file again |

## Outcome

pending
