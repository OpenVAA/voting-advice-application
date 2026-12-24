---
phase: 218-static-banner-and-settings-driven-top-bar
plan: 01
subsystem: ui, settings
tags: [header, settings, theme, svelte]
requires:
  - phase: 217-theme-derivation-foundation
    provides: the pair table that guarantees header text and icons against the base shades
provides:
  - "`header.background` (`base-100 | base-200 | base-300`, default `base-300`) replaces `headerStyle`; older stored rows still parse"
  - "A static `Header.svelte`: no `darkMode`, no image; the bar's background is the named shade's class"
  - "`PosterImage`: a decorative `<picture>` whose dark variant the browser chooses by `prefers-color-scheme`"
  - "The voter front page, the Admin App login and the Contestant App login draw their poster in their own content"
key-files:
  created:
    - packages/app-shared/src/settings/headerSettings.ts
    - apps/frontend/src/lib/components/posterImage/PosterImage.svelte
    - apps/frontend/src/lib/components/posterImage/PosterImage.type.ts
    - apps/frontend/src/lib/components/posterImage/PosterImage.svelte.test.ts
    - apps/frontend/src/lib/components/posterImage/index.ts
  modified:
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - packages/dev-seed/src/templates/e2e/base.ts
    - apps/frontend/src/lib/layouts/main/Header.svelte
    - apps/frontend/src/lib/contexts/layout/layoutContext.type.ts
    - apps/frontend/src/routes/(voters)/+page.svelte
    - apps/frontend/src/routes/admin/login/+page.svelte
    - apps/frontend/src/routes/contestant/login/+page.svelte
    - tests/tests/fixtures/admin/adminLoginPage.fixture.ts
    - tests/tests/specs/contestant/contestant-entry-phone.spec.ts
    - the publishers' and developers' app-settings docs pages
key-decisions:
  - "The Admin App login's phone check no longer measures an illustration painted by the header: it asserts the header paints no image and the page's illustration lies below the header (the same truth, logo clear, under D-06)"
requirements-completed: [BAR-02]
completed: 2026-12-13
---

# Phase 218 Plan 01: One base shade for the header, posters in their pages Summary

**`headerStyle` is replaced by `header.background`, the header is static (no `darkMode`, no image) and the three header images are drawn in their pages through `PosterImage`. The unit suites, svelte-check and all five targeted E2E projects are green.**

## Task Commits
1. **Task 1 (the setting)**: `890145549` feat(218-01) [package], fixups `dc52e194c` (docs table) and `31679f8ae` (schema)
2. **Task 2 (static header, posters)**: `b2ad1581a` feat(218-01)
3. **Task 3 (targeted E2E)**: one test fix found by the run, `ca13dc73e` fixup! of `b2ad1581a`

## Deviation: one E2E check rewritten (Rule 1)
`admin-access` pulls `contestant-entry-phone` in as a dependency. Its test "phone 320: the Admin App's login illustration leaves the header's logo clear" failed (`218-01-admin-access`: 1 failed, 456 did not run, 415 passed). The test drew the header's background image on a canvas and counted its opaque pixels under the logo. Under D-06 the header paints no image, so the test's premise no longer held. `expectIllustrationClearOfLogo` became `expectIllustrationBelowHeader`: nothing in the header paints an image (as a background or an `<img>`), and the page's `picture img` is painted at a size whose top is at or below the header's bottom. Both viewport heights are still checked. **Title pin changed:** "…the Admin App's login illustration leaves the header's logo clear" became "…the Admin App's login illustration is drawn below the header, leaving its logo clear". The test count is unchanged.

## Gates
- `yarn workspace @openvaa/app-shared test:unit`: 389 passed
- `yarn workspace @openvaa/dev-seed test:unit`: 1283 passed
- `yarn workspace @openvaa/frontend test:unit`: 12248 passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- ESLint and Prettier clean on the changed test files

## Targeted E2E (each `tests/scripts/e2e-run.sh --run-dir … --no-db-reset --no-watch --project <p>`)
| run dir | head | result | project count vs 217-full |
|---|---|---|---|
| `tests/e2e-runs/218-01-voter-journey` | b2ad1581a | exit 0, 5 passed | voter-journey 3 = 3 |
| `tests/e2e-runs/218-01-voter-dark-mode` | b2ad1581a | exit 0, 3 passed | voter-dark-mode 1 = 1 |
| `tests/e2e-runs/218-01-contestant-entry-scan` | b2ad1581a | exit 0, 47 passed | contestant-entry-scan 45 = 45 |
| `tests/e2e-runs/218-01-a11y-smoke` | b2ad1581a | exit 0, 26 passed | a11y-smoke 24 = 24 |
| `tests/e2e-runs/218-01-admin-access` | b2ad1581a | exit 1, 1 failed, 456 did not run (superseded) | — |
| `tests/e2e-runs/218-01-admin-access-3` | ca13dc73e | exit 0, 872 passed, 0 failed, 0 did not run | admin-access 17 = 17, contestant-entry-phone 67 = 67 |

None of the runs is void. Deltas against 217-full: 0 tests, one title pin (above). `218-01-admin-access-2` was stopped by hand after it started, because its time limit was too short; it is not evidence. The fix in `ca13dc73e` touches only the test files of `contestant-entry-phone`, so the four runs at `b2ad1581a` still stand for the served tree.
