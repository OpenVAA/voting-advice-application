---
phase: 223-front-pages-and-sharing
plan: 12
subsystem: e2e-voter-front-page
tags: [e2e, playwright, perm-chain, front-page, open-graph, share, posters, a11y]
requires: [223-04, 223-05, 223-06, 223-07, 223-09, 223-10]
provides:
  - the `perm-front-page` perm triad (setup, spec with 12 tests, teardown) in PERM_CHAIN after `perm-branding-mail`
  - tests/tests/utils/frontPage.ts (homePath, readPreviewTags, stepTexts, partnerImageUrl, withoutMembers, stubNativeShare, removeNativeShare, readSharedData)
  - branding.ts `ImageUrls`, `StoredImageUrls`, `storedImageUrlsOf`; `BrandingUrls` gains optional contestantPoster/adminPoster/shareImage; `expectPoster` takes an image with an optional dark file
  - test ids voter.home.{infoLink,aboutLink,steps,partnerLogos,partnerLogo}, voter.intro.steps, shared.header.{share,shareStatus}
affects: [223-15 full run (+14 tests, +3 projects)]
tech-stack:
  added: []
  patterns: [Web Share API stubbed by an init script that records its argument on window, clipboard read with granted permissions, status clearing checked by expect.poll with the 4 s plus a margin]
key-files:
  created:
    - tests/tests/setup/perm/perm-front-page.setup.ts
    - tests/tests/setup/perm/perm-front-page.teardown.ts
    - tests/tests/specs/perm/perm-front-page.spec.ts
    - tests/tests/utils/frontPage.ts
  modified:
    - tests/playwright.config.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/utils/branding.ts
key-decisions:
  - "The stored share image carries no og:image:width/height (only the shipped default does), so test 5 pins their absence and test 10 pins 1200 x 630 on the default"
  - "Poster images whose dark file is optional use a new `ImageUrls` type; `SchemedUrls` stays for members that always have both files"
  - "The front page's URL in a locale is `localePath(locale) || '/'` (Paraglide serves the base locale without a prefix); og:url is checked against it on the served origin"
  - "The born-dark admin poster in test 8 uses `page.emulateMedia` and a reload instead of a second context, keeping the project's baseURL and the test count at 12"
metrics:
  duration: ~40min
  completed: 2026-12-18
  tasks: 2
---

# Phase 223 Plan 12: perm-front-page E2E triad Summary

A new perm triad `perm-front-page` gives the voter-facing half of the phase its browser tests: front page content with no script, steps equal to /intro's, Start skipping the intro, partner logos under `fi` with safe links, server-rendered link-preview tags with the share image and its fallbacks, the native share and copy paths, `header.showShare: false`, the login posters and axe in light and dark.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Triad scaffolding, chain entry and test ids | dd25dbf43 |
| 2 | The twelve spec tests | 1d6716fa9 |

## Title pins (spec `perm-front-page: the front page, its link preview and sharing`)

1. `the front page renders its content with no script` (describe `with no script`)
2. `the front page steps equal the intro steps`
3. `Start skips the intro and lands where Continue leads`
4. `partner logos use the locale replacement and safe links`
5. `link-preview tags are server-rendered on the front page and a deep page` (describe `link preview with no script`)
6. `share uses the native share sheet when it exists`
7. `share copies the link when there is no share sheet` (describe `without a share sheet`)
8. `the login pages show their posters and the logo` (describe `login posters with no script`)
9. `showShare off hides the share button`
10. `the preview image falls back to the poster, then to the default` (describe `preview image fallbacks with no script`)
11. `axe accessibility scan — front page, light`
12. `axe accessibility scan — front page, dark` (describe `the front page in a born-dark context`, which holds the `afterAll`)

Setup: `import perm-front-page dataset`; teardown: `delete perm-front-page dataset and its branding`.

## Verification

- `npx tsc --noEmit -p tests` clean; ESLint and Prettier clean on every new and changed file.
- `playwright test --list --project perm-front-page`: the spec lists 12 tests, and `data-setup-perm-front-page` and `data-teardown-perm-front-page` list one each.
- Default run list (`./tests --grep-invert @probe --list`): **1125 tests in 169 files**, which is 1111 (222-full-6) + 14.
- `grep -c "javaScriptEnabled: false"` = 4; `grep -c waitForTimeout` = 0.
- Lint chain (turbo lint, eslint tests, typecheck:tests, turbo typecheck without supabase, supabase typecheck with DENO_CERT, all 24 asserts): pass. svelte-check: 0 errors, 0 warnings. `yarn test:unit` (DENO_CERT set): 27/27 tasks green.
- E2E: no run (operator ruling 2026-12-17). Expected delta against 222-full-6: **+14 tests** (12 spec, setup, teardown), **+3 projects** (`data-setup-perm-front-page`, `perm-front-page`, `data-teardown-perm-front-page`). Plan 15's full run is the browser proof.

## Deviations from Plan

**1. og:image size on the stored share image** — the plan's test 5 asked for og:image:width 1200 and height 630 on the seeded share image. `OpenGraphTags` (223-09) emits the size only for the shipped default, whose size it knows; a stored image's size is not stored. Test 5 asserts the tags are absent with a stored share image, and test 10 asserts 1200 x 630 on the default, with no alt.

**2. `ImageUrls` instead of `SchemedUrls | undefined`** — the seeded Contestant App poster and the share image have no dark file, so the new optional members are `ImageUrls { light; dark? }`, and `expectPoster` checks there is no dark `<source>` when the image has no dark file. `brandingUrlsOf` still requires the font, favicon, logo and poster it did; the front-page dataset stores no font, so the spec reads its images through the new `storedImageUrlsOf`.

**3. Extra pins** — test 3 also checks that Start's `href` equals Continue's; test 6 checks the share texts as well as the URL and that no status is announced; test 10 checks the poster's alt as the preview alt.

**4. Ingress locator** — `getByText` is forbidden by the repo's ESLint rule; the ingress is asserted with `toContainText` on the `voter-home` root.

**5. Test ids** — `voter-home-info-link` and `voter-home-about-link` were added to testIds.ts as well (the plan's test 1 uses them).

## Threat mitigations

- T-223-12-01: test 9 restores `header.showShare` and test 10 the stored customization in `finally` (then asserts equality); the last describe's `afterAll` replaces the settings row with the seeded one and empties the customization; the teardown empties it and removes the branding objects; the next setup replaces both.
- T-223-12-02 (accept): the service client reads its key from the environment and never prints it.

## Self-Check: PASSED

- The four created files exist; commits dd25dbf43 and 1d6716fa9 are on the branch.
