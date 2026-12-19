---
phase: 224-content-pages
plan: 07
subsystem: admin-branding
tags: [admin, branding, page-hero, upload, storage-cleanup]
requires: [224-02]
provides:
  - PAGE_HERO_SLOTS, PageHeroSlot, pageOfHeroSlot, isPageHeroSlot and the pages branding group
  - PAGE_HERO_RULE (the poster rule) in checkImageUpload
  - referencedBrandingPaths collects image hero paths
  - savePageHero, removePageHero and their route actions
  - BrandingPageData.pageHeroes (BrandingPageHeroSummary), RESET_NOTICES.pages
affects: [224-08, 224-10, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: [one page's hero replaced in the nested pages member, empty page and pages members removed]
key-files:
  created:
    - apps/frontend/src/lib/server/branding/pageHeroActions.ts
    - apps/frontend/src/lib/server/branding/pageHeroActions.test.ts
  modified:
    - apps/frontend/src/lib/admin/branding/brandingGroups.ts
    - apps/frontend/src/lib/admin/branding/brandingGroups.test.ts
    - apps/frontend/src/lib/admin/branding/brandingAction.type.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.test.ts
    - apps/frontend/src/lib/server/branding/brandingActions.ts
    - apps/frontend/src/lib/server/branding/brandingActions.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/branding/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
key-decisions:
  - "A new light file drops the stored width, height and focal point (they described the old file) but keeps the hero's byLocale; a save without a light file keeps them"
  - "removePageHero refuses a hero that is not an image and a dark image not stored, so the image slot never deletes an imported video, emoji or none hero"
  - "BrandingPageHeroSummary lives beside BrandingImageSummary in brandingAction.type.ts, re-exported from brandingActions.ts"
metrics:
  duration: 35 min
  completed: 2026-12-19
---

# Phase 224 Plan 07: Editor server for page hero images Summary

The branding editor's server can now save and remove each content page's hero image. A save writes `customization.pages.<page>.hero = { type: 'image', image }` on the shared save path and keeps every other page, member and hero. Cleanup knows the hero files, and the page data lists one summary per page hero slot.

## What was built

- **Slots and group** (`brandingGroups.ts`): `PAGE_HERO_SLOTS` (`aboutHero`, `infoHero`, `privacyHero`, `introHero`, `resultsHero`), `pageOfHeroSlot`, `isPageHeroSlot`, and `BRANDING_GROUPS.pages = ['pages']`. An issue under `pages.…` lies inside the group.
- **Upload rule** (`brandingUpload.ts`): `checkImageUpload` takes a page hero slot and applies `PAGE_HERO_RULE`, the posters' PNG/JPEG/WebP at 5 MiB, with no SVG.
- **Cleanup** (`brandingUpload.ts`): `referencedBrandingPaths` adds the `path`, `pathDark` and every `byLocale` path of each `type: 'image'` hero. A video hero contributes nothing, and a member out of shape contributes only the string paths it holds.
- **Actions** (`pageHeroActions.ts`):
  - `savePageHero` checks the gate (route), then the version, the file bytes and size rule, then validates the whole row, uploads and commits.
  - It needs a light image, posted or stored as an image hero, so a save over a video hero without a light file is refused at `pages.<page>.hero.image.path`.
  - `removePageHero` `light` deletes the page's hero, and the page and `pages` members when left empty. `dark` removes only `pathDark`. The files are removed after the write lands.
- **Loader** (`brandingActions.ts`): `BrandingPageData.pageHeroes: Record<PageHeroSlot, BrandingPageHeroSummary>`, which carries URLs and alt for an image hero and `heroType` for every hero. `customized.pages` is set, and `RESET_NOTICES.pages = 'resetPages'`.
- **Route**: `savePageHero` and `removePageHero`, each opening with `requireBrandingEditor` before the form is read.

## Deviations from Plan

1. **[Rule 3 - Blocking] `+page.svelte` touched to keep svelte-check green.** Adding the `pages` group and the three notices broke two exhaustive records in the branding page: `generations` and `NOTICE_KEYS`. `generations` gains `pages: 0`. `NOTICE_KEYS` becomes `Partial<Record<BrandingNotice, TranslationKey>>` with an explicit lookup, because the notice texts and their catalogue keys arrive in plan 08. **Plan 08 should restore `Record<BrandingNotice, TranslationKey>`** when it adds `pageHeroSaved`, `pageHeroRemoved` and `resetPages`.
2. **[Rule 3] `RESET_NOTICES.pages` and the `customized` expectations moved into Task 1.** The new group made the record and three existing `loadBranding` expectations fail at Task 1, so they changed in that commit.
3. **[Rule 1] Test fixture.** The red `loadBranding` fixture's video used `noSpeech` without a description, which the video schema refuses. In the green commit it carries captions instead.
4. **[Rule 2] `removePageHero` refuses non-image heroes**, which the plan left open. This keeps the image slot from deleting an imported video, emoji or none hero.
5. **[Rule 3 - Blocking] Project-scoped query gate.** `assert:project-scoped-queries` and the dev-seed gate spec failed on `parseContentPages.ts`, which plan 04 added under the adapter's `utils/` without listing it in `GUARDED_SOURCES`. The file reaches no client, so it is now listed there (01a15f630).
6. **Environment.** The first `yarn test:unit` ran with Docker stopped, so dev-seed's integration test failed on `fetch failed`. After `openvaa-stack-up`, the full run is green.

## TDD Gate Compliance

Task 1: red 1dfe563ab, then green b5eedf3d4. Task 2: red 8e7b79e06, then green 8b87d66d5.

## Verification

- `vitest run src/lib/server/branding src/lib/admin/branding src/routes/admin/(protected)/branding`: 18 files, 335 tests green.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier on the touched files are clean.
- Lint chain green: turbo lint, eslint tests, typecheck:tests, turbo typecheck, supabase typecheck, and every `assert:*` of `lint:check`.
- `yarn test:unit` green: 27 of 27 tasks.
- Nothing served to voters changes. The Admin App gains two actions that no form posts yet. No E2E run, delta 0. `perm-branding-editor` runs in plan 10.

## Flags for Kalle's localized-images branch

- **brandingActions.ts changed:** `loadBranding` answers `pageHeroes`, `BrandingPageData.pageHeroes`, `RESET_NOTICES.pages`, and the `BrandingPageHeroSummary` re-export (b5eedf3d4, 8b87d66d5).
- **brandingUpload.ts changed:** `checkImageUpload` takes page hero slots (`PAGE_HERO_RULE`), and `referencedBrandingPaths` collects `pages` image hero paths including `byLocale` (b5eedf3d4).
- **brandingGroups.ts / brandingAction.type.ts:** new `pages` group, slots, notices and `BrandingPageHeroSummary`.
- Unchanged: storedImage, storedCustomization and staticSettings schemas, ImageSlot.svelte, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

`pageHeroActions.ts` and `pageHeroActions.test.ts` exist. Commits 1dfe563ab, b5eedf3d4, 8e7b79e06, 8b87d66d5 and 01a15f630 are in `git log`.
