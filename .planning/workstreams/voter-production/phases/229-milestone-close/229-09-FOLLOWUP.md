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

Runs are under `tests/e2e-runs/`. Runs named "red", "iso", "delayed" and "natural" are isolated (R2); the runs of record (R3) are listed last.

**1. The notice of the login page: a product race, fixed.** Commits f71785fd12 (product, unit tests, docs) and 06f15b7070 (two browser tests).

- Cause: after the sign-out the app opens the login page with the reason in its address. While that page's data was still on its way, a link pressed just before, or the browser's Back, could overtake the navigation. The server answered it with the login page without a reason, and `leaveTo` took any changed address for success. In CI the link was pressed under the logout notice, and SvelteKit starts such a navigation up to 100 ms after the press. A person meets it with Back on a slow connection.
- Fix, in both apps: `leaveTo` accepts only the address it asked for, and otherwise loads it in full; a link of the page that was left no longer navigates.
- Ruled out: the periodic refresh of the session, in 56 timings; the test's held clock; the login page dropping its notice; the full page load.
- Red: `229-09b-red-logout-existing` (the CI test with only the delay added), `-red-logout-overtaken` (the two new tests) and `-red-logout-late-link`, each at `contestantLoginPage.fixture.ts:303`, the assertion that failed in CI; 4 unit tests, and 2 more with the calls in the two apps removed.
- Green: `-delayed-x10` 10 of 10 with the delay, `-natural-x10` 30 of 30 without it.
- The other tests that end a session after `clickHomeProfileEntry` leave through the app's own logout, keep the session, or already wait for the page. None needed a change.
- Left: when another tab logs out, a page request that the server answers before this tab learns of it still shows the login page without a reason.

**2. Lockfile.** 2bda146a16. `yarn dedupe --check` and `yarn install --immutable` pass.

**3. Advisories.** bc1acd1ecb. `cheerio` is gone; `linksInHtml.ts`, `parse5` and `plist` are as in `ci-evidence/274-ci-deps`. `yarn audit:deps`: 4 new advisories before, 0 now, no baseline entry. The helpers of `candidate-mail` and `perm-branding-mail` now read the mail through `tests/tests/utils/htmlElements.ts`; each was shown to fail on altered copies of really rendered mails. `@guidepup/guidepup` loads on Linux with the new `plist`, and a write and read of a file keeps its values.

**5. Answer labels.** 52a88321c5, test 7ca849c930.

- Measured: a fifth of the page is 67.0 px at 375 and 68.8 px at 384. "SOMEWHAT" needs 67.7 px and the Finnish "JOKSEENKIN" 72.3 px, which fits from 412. Below 410 px a five-point scale now has the small letters (54.8 and 59.3 px).
- No word of the English and Swedish scales splits at any of the nine widths. "Jokseenkin" still splits at 320 px alone. The shipped templates have English labels only; the Finnish and Swedish ones measured are the usual wordings.
- The contestant's question page and the entity drawer give the same widths. Scales with another number of answers are unchanged.
- Red: `229-09b-red-labels` at 360 px, and `-red-labels-375` at 375 px with the threshold just below it: `the words split over two lines`, "Somewhat" twice.

**6. Image boxes.** 6c166df4c6, test 410bd74f08.

- Cause: `app.css` gives the built-in palette to every element with a `data-theme`, and the rules of the project's theme matched the root of the page alone.
- Fix: the light and the dark rule of `projectThemeCss.ts` match such elements too, so it covers every box, now and later. The three branding components are the only users.
- Red: `229-09b-red-boxes`, every box with the built-in colours; 4 unit tests. The test reads all boxes, the partner logo's form included, in a light and in a dark page with a saved palette, and runs axe there: no violation.

**7. Privacy page.** 691964b565. The error stood in the English text alone.

**8.** No change.

The CI job `frontend-and-shared-module-validation`: every command after `dedupe` passes here (`build`, `format:check`, `typecheck`, `lint:check`, `validate:links --check`, `test:unit`, frontend `check` and `build`, `check:shutdown-exit`).

**Counts.** `contestant-entity-selection` 48 to 50, total 1337 to 1339; `229-VALIDATION.md` and `229-expected-overrides.json` changed with the tests. `229-11-PLAN.md` was corrected after it.

**Runs of record.** On 410bd74f08, the last code commit; `$CHECK green` exits 0 for both.

- `229-09b-question-weights`: 774 of 774. Its chain holds the entity selection, both mail specs, the three branding projects, the journeys and every question project whose choices changed.
- `229-09b-a11y-smoke`: 28 of 28, outside that chain.
- Isolated besides, because their chains are nearly the whole suite: `229-09b-iso-nominations` 63 of 63 (the scans file) and `229-09b-iso-closed-4` 25 of 25. `229-09b-iso-closed` to `-closed-3` are no evidence: the stored admin session was missing there.

**Not verified:** VoiceOver's settings through the new `plist`, which only a Mac can show; the CI run itself, until plan 10's push.
