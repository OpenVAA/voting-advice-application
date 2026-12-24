---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 04
subsystem: dev-seed, tests, docs
tags: [branding, poster, alt, localization, a11y, dev-seed, e2e, docs]
status: complete
requires:
  - 220-03 (StoredPosterSchema, TemplatePosterRef, parseStoredPoster, PosterImage alt)
provides:
  - "`PERM_BRANDING_POSTER_ALT` (dev-seed): the `perm-branding` voter poster's alt in en, fi and sv, exported from the package root"
  - "`expectPoster(page, poster, shown, alt = '')` (tests): asserts the poster image's `alt`, empty for a decorative poster"
  - "Developers' docs: the posters' alt as a locale object; regenerated PosterImage page with the `alt` prop"
  - "Browser evidence for plans 03 and 04: red `perm-branding` run and green whole-suite `perm-closed-project` run"
affects: [220-08, 220-10]
tech-stack:
  added: []
  patterns:
    - "Specs import a template's expected values from `@openvaa/dev-seed` instead of copying literals"
key-files:
  created: []
  modified:
    - packages/dev-seed/src/templates/e2e/perm/perm-branding.ts
    - packages/dev-seed/src/templates/index.ts
    - packages/dev-seed/src/index.ts
    - packages/dev-seed/tests/templates/perm-branding.test.ts
    - tests/tests/utils/branding.ts
    - tests/tests/specs/perm/perm-branding.spec.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/posterImage/PosterImage/+page.md
decisions:
  - "220-04: `expectPoster` asserts the alt with the web-first `toHaveAttribute('alt', alt)` rather than `getAttribute`, which the project's `playwright/prefer-web-first-assertions` rule flags"
  - "220-04: the dev-seed locale test iterates `staticSettings.supportedLocales` instead of a hard-coded en/fi/sv list"
metrics:
  duration: about 95 min (of which about 77 min E2E)
  completed: 2026-12-15
  tasks: 2 of 2
  files: 8
---

# Phase 220 Plan 04: Poster alt seeded, asserted and documented Summary

The branded E2E dataset now stores its voter poster with an alt text in every supported locale (`PERM_BRANDING_POSTER_ALT`, en "E2E Brand poster", fi "E2E Brand -juliste", sv "E2E Brand-affisch"), which passes `validateStoredCustomization`; the closed project reuses the brand and so carries it too. `expectPoster` asserts the poster image's `alt` (empty by default, a decorative poster), and both poster tests on the English voter home expect `PERM_BRANDING_POSTER_ALT.en`, imported from `@openvaa/dev-seed`. The developers' customization docs describe the posters' alt as a locale object, and the generated PosterImage page lists the `alt` prop. A red-first `perm-branding` run failed the poster tests on their alt alone; the whole-suite `perm-closed-project` run is green, with no count or title change.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED (dev-seed) | f52c34fa0 | test(220-04): add failing tests for the perm-branding poster's localized alt [dev-seed] |
| 1 GREEN (dev-seed) | 54b5e0f1b | feat(220-04): perm-branding seeds the voter poster's alt in en, fi and sv [dev-seed] |
| 1 tests | 545c1acd5 | test(220-04): the branded home poster carries its English alt text |
| 1 docs | 9e75698b5 | docs(220-04): the posters' alt text is a locale object |

## What was built

- **dev-seed.** RED: the new case "gives the voter poster an alt text in every supported locale" failed (`PERM_BRANDING_POSTER_ALT` undefined); the extended validation case now also asserts `valid.poster.alt` deep-equals `PERM_BRANDING_POSTER_ALT`. GREEN: the constant with TSDoc, referenced from the poster ref, mentioned in the template docblock, re-exported from `templates/index.ts` and `src/index.ts` (and its docblock list). dev-seed 1333/1333, typecheck clean.
- **tests.** `expectPoster` gains `alt = ''` and asserts it after the `currentSrc` check; its TSDoc and both `reason:` comments state the current rule (a poster without a stored alt is decorative and has no role; no poster carries a test id; so the picture is found by its own `src`). The spec docblock names the alt. Test titles unchanged.
- **docs.** app-customization: the stored-shape list points to a new "Poster alt text" subsection (locale object, locale fallback, decorative when absent or empty, a string refused by `validateStoredCustomization` at `poster.alt` / `contestantPoster.alt` and dropped alone by the read side; the logo and favicon keep a string alt). `generate:docs` regenerated only the PosterImage page (no other tracked change); the docs build is green and link validation passes.

## E2E

Both runs use `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --no-db-reset --no-watch`, on the tree at `9e75698b5`.

- **Red, `tests/e2e-runs/220-04-perm-branding-red`** (`--project perm-branding`, with the `alt` prop temporarily removed from the voter front page's `PosterImage`, recorded in the run's `worktree-status.txt`, restored with `git checkout -- apps/frontend/src` after the run): `wrapper-exit` 1, not void. 405 tests in the closure, 34 projects: 403 expected, 2 unexpected, 0 flaky, 0 did not run. The two failures are `perm-branding` "the favicon links and the home poster name the uploaded files" and "the browser shows the dark poster in the dark scheme", each at `toHaveAttribute('alt')`: expected "E2E Brand poster", received "" (the light and dark poster tests both pass the alt, so both go red). Nothing else failed.
- **Green, `tests/e2e-runs/220-04-perm-closed-project`** (`--project perm-closed-project`, whole closure), head `9e75698b5`, clean tree: `wrapper-exit` 0, not void, restore ok. 1059 expected, 0 unexpected, 0 flaky, 0 skipped, 0 did not run, across 141 projects.

Deltas, for plans 03 and 04 together: against `tests/e2e-runs/219-full-2/results.json` (1059 tests, 141 projects) the per-project test-count delta is 0 for every project, no project added or removed; against `tests/e2e-runs/220-01-perm-closed-project` likewise 0. Title pins: the (spec file, title path) set is identical per project in both comparisons, so no title changed. This run covers plan 03's served change (`StoredPosterSchema` on every root layout's customization parse, `parseStoredPoster`, `PosterImage` on the voter home and contestant login, unbranded posters still decorative) as well as this plan's seeded alt.

## Gates (at 9e75698b5)

- `yarn build`: 14/14 tasks
- `yarn lint:check`: exit 0 (warnings only, all pre-existing in files this plan does not touch)
- `yarn format:check`: clean
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (3928 files)
- `yarn test:unit` (whole repo): 27/27 tasks
- `yarn assert:comment-hygiene`: 0 violations
- `yarn typecheck:tests`, eslint on the two test files, dev-seed typecheck: clean
- docs: `yarn workspace @openvaa/docs generate:docs` (links validated) and `build`: green

## Deviations from Plan

1. **[Rule 3 - Lint] web-first alt assertion.** The plan names `getAttribute('alt')`; `expect(await image.getAttribute('alt')).toBe(alt)` draws the project's `playwright/prefer-web-first-assertions` warning, so `expectPoster` uses `await expect(image).toHaveAttribute('alt', alt)`, which also retries. The artifact's `contains: "getAttribute('alt')"` string is therefore absent; the assertion is the same. Commit 545c1acd5.
2. **Second `reason:` comment updated.** Besides the `posterPicture` comment the plan names, the comment inside `expectPoster` said the picture's `img` has no role, which is no longer true for a poster with an alt; it now says so. Commit 545c1acd5.
3. **Both poster tests are red in the red run**, not one: the plan's spec change makes both the light and the dark poster test assert the alt. Each fails on the alt alone.

## Known Stubs

None.

## Threat Flags

None. T-220-16: the seeded alt is a fixed literal, validated by `validateStoredCustomization` in `perm-branding.test.ts`, and rendered as an escaped attribute. T-220-17a: the red run is recorded before the green run, the green run is the whole-suite closure, and no void run occurred.

## Self-Check: PASSED

All 8 files exist; commits f52c34fa0, 54b5e0f1b, 545c1acd5, 9e75698b5 are on `feat/voter-production-readiness`; both run directories hold `results.json` and `wrapper-exit`.
