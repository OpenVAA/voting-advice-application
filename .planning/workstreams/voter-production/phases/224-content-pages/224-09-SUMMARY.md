---
phase: 224-content-pages
plan: 09
subsystem: docs
tags: [docs, content-pages, markdown, localized-images, settings]
requires: [224-05, 224-06, 224-08]
provides:
  - App customization docs: Content pages section (the pages member, hero types, per-locale images, page texts as Markdown and their limits, editor group)
  - App settings docs: intro.showSteps, about.showOrganizationMatching, about.showSource, info.showElectionDate
  - Generated component pages for Markdown and PageHero; Video page with endTrackingOnNavigate
  - schema-reference line for customization.pages
affects: [224-10, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/markdown/Markdown/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/pageHero/PageHero/+page.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/Video/+page.md
    - apps/frontend/src/lib/dynamic-components/pageHero/__tests__/PageHeroVideoHarness.svelte
    - .claude/skills/database/schema-reference.md
decisions:
  - The page hero test harness carries a plain test-only header instead of a @component docstring, like every other harness, so the generator does not list it
metrics:
  duration: 12min
  completed: 2026-12-19
---

# Phase 224 Plan 09: Content pages docs Summary

Publisher and developer docs for content pages: the strict `pages` member with its four hero types on all five pages, `StoredLocalizedImageSchema` and the `pickLocaleImage` rule, the page texts as Markdown on their translation keys with the sanitiser's element list, the four new settings, and regenerated component pages for `Markdown` and `PageHero`.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Customization, settings and skill docs | 8a8b726fe | app-customization, app-settings, schema-reference.md |
| 2 | Regenerate the component pages and validate links | d5d69313d, 445ceda49 | PageHeroVideoHarness.svelte, generated component pages |

## What the docs say

- **App customization** (`developers-guide/configuration/app-customization`): the intro list and the stored-shape list name `pages`; the branding editor section lists the Content pages group, its upload row (PNG, JPEG, WebP, 5 MiB, `PAGE_HERO_RULE`) and what it does not edit (per-locale replacements, videos, texts). A new `## Content pages` section has a member table for `pages.{about,info,privacy,intro,results}.hero`, a type table (`emoji`, `image`, `video`, `none`, the same on every page; absent shows the emoji from `dynamic.<page>.heroEmoji`), the results video behaviour (keeps playing on tab switches, pauses when an entity's details open, stops on leaving results), a JSON example, the read-side drop, "Per-locale images" and "Page texts" (the keys per page, Markdown through `translationOverrides`, allowed elements, link schemes, forced `rel="noopener noreferrer"`, `#` renders as `h2` and clamps at `h4`, images show their alt, no tables, raw HTML allowed but limited to the same elements, Markdown inside an HTML block not parsed).
- **App settings** (`publishers-guide/app-settings`): new `intro`, `about` and `info` sections with defaults (all `true`); the intro note says the steps show with or without a video unless `intro.showSteps` is `false`, and `frontPage.skipIntro` skips the page; `showOrganizationMatching` also notes it never shows when `matching.organizationMatching` is `none`. The Branding section names the fifth part, Content pages.
- **Schema reference:** `customization.pages` exists, stored shape in `storedContentPages.schema.ts`, not answered by `get_public_app_settings`.

## Verification

- The JSON example parses with `StoredCustomizationSchema` (scratchpad tsx script reading the block out of the page: `PARSE OK`); a control value `{ pages: { privacy: { hero: { type: 'bogus' } } } }` is refused (`false`).
- Grep counts: app-customization 13 (`pages.|byLocale|Markdown`), app-settings 4 (the four setting names).
- `yarn format:check` green (the app-customization page needed the docs workspace's Prettier, which reflowed one table).
- `generate:docs` exit 0; `validate:links` 0 findings. Tracked generated pages for `Markdown` and `PageHero`; index total 159 components.
- `vitest run src/lib/dynamic-components/pageHero`: 17 passed after the harness header change.
- No E2E run (nothing served changes). Delta 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test harness listed in the component reference**
- **Found during:** Task 2
- **Issue:** `generate:docs` produced a page and an index entry for `pageHero/__tests__/PageHeroVideoHarness`, because plan 04 gave the harness a `@component` docstring. No other harness in the tree has one or is listed.
- **Fix:** the header is now a plain "Test-only harness" comment like its siblings; the generator was re-run and lists `Markdown` and `PageHero` only.
- **Files modified:** `apps/frontend/src/lib/dynamic-components/pageHero/__tests__/PageHeroVideoHarness.svelte`
- **Commit:** d5d69313d

Unrelated generator output: none. The only other generated change, the `endTrackingOnNavigate` line on the Video page, comes from plan 04's change to `Video.svelte` (5030c432f), so it was committed. `ImageSlot` is under `lib/admin` and has no generated page; route pages are not generated.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings. The docs now describe `StoredLocalizedImageSchema` and `pickLocaleImage` (app-customization § Per-locale images), which the branch can point to.

## Self-Check: PASSED

The two created generated pages exist; commits 8a8b726fe, d5d69313d and 445ceda49 are in `git log`.
