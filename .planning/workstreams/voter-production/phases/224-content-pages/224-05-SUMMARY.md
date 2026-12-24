---
phase: 224-content-pages
plan: 05
subsystem: frontend
tags: [voter-app, content-pages, markdown, hero, settings, i18n]
requires: [224-02, 224-03, 224-04]
provides:
  - About, Info and Privacy pages on PageHero and Markdown
  - about.showOrganizationMatching, about.showSource and info.showElectionDate wired
  - about.content and about.organizationMatching.content as Markdown in 7 catalogues
affects: [224-09, 224-10]
tech-stack:
  added: []
  patterns: [page hero snippet passed to MainContent only when pageHeroInFigure]
key-files:
  created:
    - apps/frontend/src/routes/(voters)/about/page.svelte.test.ts
    - apps/frontend/src/routes/(voters)/info/page.svelte.test.ts
  modified:
    - apps/frontend/src/routes/(voters)/about/+page.svelte
    - apps/frontend/src/routes/(voters)/info/+page.svelte
    - apps/frontend/src/routes/(voters)/privacy/+page.svelte
    - apps/frontend/src/routes/(voters)/privacy/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/about.json
key-decisions:
  - "The page's hero snippet is defined at the top level and passed as MainContent's hero only when pageHeroInFigure, so a video or none hero leaves MainContent without a hero region"
  - "Each page's docstring lists its customization (pages.<page>.hero) in its own section beside Settings"
metrics:
  duration: 40 min
  completed: 2026-12-19
---

# Phase 224 Plan 05: About, Info and Privacy on the content model Summary

About, Info and Privacy now show the project's hero for the current locale through `PageHero`, and a video hero plays in the layout player. Each page renders its project text through `Markdown` and the content allow-list. Three settings can trim the About and Info pages, and the shipped About texts are now Markdown.

## What was built

- **About:** `PageHero` and `loadPageHeroVideo` for `pages.about.hero`. `about.content` and `about.organizationMatching.content` render through `Markdown`. `about.showOrganizationMatching` hides the party-matching section and `about.showSource` hides the source link. `sanitizeHtml` is no longer imported.
- **Info:** the same hero wiring for `info`. `dynamic.info.content` renders through `Markdown`. The date line now requires `date && ctx.appSettings.info.showElectionDate`, read in place; the `dataRoot` rule comment stays.
- **Privacy:** the same hero wiring for `privacy`. `dynamic.privacy.content` renders through `Markdown` as the content's first child. The analytics, cookie and consent sections are unchanged, and `privacy.cookies.content` still goes through `sanitizeHtml`.
- **Catalogues:** `about.content` and the three `about.organizationMatching.content` variants are Markdown in all 7 locales. Paragraphs are separated by a blank line and list items become `- ` lines. No `about.json` contains `<p>`, `<ul>` or `<li>`.
- **Text comparison:** a scratchpad script compared each old value's text (tags stripped, entities decoded, whitespace collapsed) with the text of the new value rendered by `marked` with the same options. Before the write it printed `differences: 0` for the 28 values. The script was not committed.

## Deviations from Plan

1. **[Rule 1 - Visible change] fr/lb e-mail address becomes a link.** GFM autolinks the address `patrick.dumont@uni.lu` in the fr and lb `about.content`, so it now renders as a `mailto:` link, which the allow-list keeps. The text is identical; the comparison ignores link tags.
2. **Separate style commit.** Prettier removed a blank line in the About page after the feat commit (e72195a00).
3. **The E2E fixture is unchanged.** `aboutPage.fixture.ts` strips tags from the English variant, and the result is the same sentence for the Markdown value (the impute variant's two paragraphs collapse to one space, as before). `perm-org-matching` runs in plan 10.

## TDD Gate Compliance

Task 1: red 08369305f, then green 857862b0c (and style e72195a00). Task 2: red 01955965d, then green a272ce872.

## Verification

- `vitest run "src/routes/(voters)/about" "src/routes/(voters)/info" "src/routes/(voters)/privacy"`: 33 tests green. `src/lib/i18n`: green, 3531 tests together with About.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `grep -n "sanitizeHtml(t('dynamic.info.content'))\|sanitizeHtml(t('dynamic.privacy.content'))"` over the voter pages, and `grep -n sanitizeHtml` on the About page: no match.
- Lint chain green: turbo lint, eslint tests, typecheck:tests, turbo typecheck, supabase typecheck and every `assert:*`. `yarn test:unit` green: 27 of 27 tasks. It was rerun after a container restart and `openvaa-stack-up`.
- Served change on `/about`, `/info` and `/privacy`. With the defaults it is visually equal, apart from the fr/lb mail link. No E2E run, delta 0. Plan 10 runs `perm-org-matching`, `cold-entry-dataroot` and `a11y-smoke`.

## Flags for Kalle's localized-images branch

None of these changed: storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

The two new test files exist. Commits 08369305f, 857862b0c, e72195a00, 01955965d and a272ce872 are in `git log`.
