---
phase: 224-content-pages
plan: 08
subsystem: admin-branding
tags: [admin, branding, page-hero, image-slot, i18n, a11y]
requires: [224-07]
provides:
  - ImageSlot for page hero slots (savePageHero/removePageHero, alt per locale, optional note)
  - page hero slot limits and labels (AnyImageSlot)
  - Content pages group on the branding page
  - adminApp.branding.pages strings and the three notices in 7 catalogues
affects: [224-09, 224-10, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: [action names chosen by slot kind with isPageHeroSlot]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.type.ts
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/branding/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.branding.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "imageSlotInfo's maps and helpers take AnyImageSlot = ImageSlot | PageHeroSlot, so ImageSlot reads limits and labels for both kinds through one table"
  - "The note is a paragraph with its own id, added to the fieldset's aria-describedby after the info line"
  - "NOTICE_KEYS is a full Record<BrandingNotice, TranslationKey> again (plan 07 had made it partial)"
metrics:
  duration: 40 min
  completed: 2026-12-19
---

# Phase 224 Plan 08: Editor UI for page hero images Summary

The branding editor now has a Content pages group between Images and Partner logos. It holds five page hero slots: About, Election information, Privacy, Introduction and Results. Each slot is the shared `ImageSlot`, with light and dark image inputs and alt text per locale, and saves and removes through plan 07's `savePageHero` and `removePageHero`. A hero set to the emoji, a video or none by import is described in a note. All strings exist in the 7 catalogues.

## What was built

- **`ImageSlot`:**
  - `imageSlot: ImageSlot | PageHeroSlot`. A page hero slot is poster-type, with a multilingual alt and one hidden `alt.<locale>` field per locale.
  - Its forms post to `?/savePageHero` and `?/removePageHero`. Every existing slot still posts to `?/saveImage` and `?/removeImage`, and every existing test passes.
  - The new optional `note` renders before the inputs and joins the fieldset's `aria-describedby`.
- **`imageSlotInfo.ts`:** the five page hero slots take PNG, JPEG and WebP up to 5 MB, the same as the server's `PAGE_HERO_RULE`, which a test checks. Their labels are `adminApp.branding.pages.slots.<slot>` and `<slot>Info`.
- **Branding page:**
  - `branding-pages` has the group head (title, default/custom state, Reset behind a confirmation), the intro line and five slots bound to `editor.pageHeroes`.
  - The note comes from `heroType` (`adminApp.branding.pages.heroType` with `heroTypes.emoji|video|none`). Pending keys are `savePageHero:<slot>`, and a saved hero's file inputs are cleared.
  - The `pageHeroSaved` and `pageHeroRemoved` notices name the slot. A refused hero file states the posters' types and size.
  - The docblock now describes five groups.
- **Catalogues:** `adminApp.branding.pages` (title, intro, current, reset, resetConfirm, resetConfirmLabel, heroType, heroTypes, slots) and the notices `pageHeroSaved`, `pageHeroRemoved` and `resetPages`.
  - English follows UI-SPEC, and fi, sv, da, et, fr and lb are written in each language.
  - Keys are sorted as in the existing files, and the diff only adds lines.
  - `generate:translation-key-type` and `paraglide:compile` were run.

## Deviations from Plan

1. **[Rule 3 - Blocking] Catalogues moved into Task 1.** `SLOT_LABELS` is typed by `TranslationKey`, so the new slot keys had to exist before Task 1 could typecheck. All the `adminApp.branding` additions (slots, group, notices) therefore landed in Task 1's feat commit (37d5713a4), together with the regenerated `translationKey.ts`.
2. **[Rule 1] Two existing page tests updated for the fifth group:** the heading list and the section order ("follows the content pages").
3. **Style commit.** ESLint import sorting in ImageSlot.svelte and imageSlotInfo.test.ts was fixed after the feat commit (6294f1e91).
4. **Translation names.** The fi strings name the privacy page "Yksityisyys", as the voter app's `privacy.title` does.

## TDD Gate Compliance

Task 1: red b1768a797, then green 37d5713a4 (and style 6294f1e91). Task 2: red 33561a48f, then green 1645d67ac.

## Verification

- `vitest run src/lib/admin/branding/components`: 91 tests green. `vitest run "src/routes/admin/(protected)/branding" src/lib/admin/branding src/lib/i18n`: 3749 tests green, including the axe runs on a page hero slot with a note and on the customized Content pages group.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- The plan's catalogue loop (`'pages' in d and 'pageHeroSaved' in d['notices']` for the 7 locales) passes.
- Lint chain green: turbo lint, eslint tests, typecheck:tests, turbo typecheck, supabase typecheck and every `assert:*`, `assert:i18n-catalog-namespaces` included. `yarn test:unit` green: 27 of 27 tasks.
- Served change in the Admin App branding page. No E2E run, delta 0. `perm-branding-editor` runs in plan 10.

## Flags for Kalle's localized-images branch

- **ImageSlot.svelte changed:** the slot type is widened to page hero slots, action names follow the slot kind (`isPageHeroSlot`), and there is a new optional `note` prop (37d5713a4, 6294f1e91). **ImageSlot.type.ts** and **imageSlotInfo.ts** (`AnyImageSlot`, five new entries) changed with it.
- **Branding page `+page.svelte`:** new Content pages group, and `NOTICE_KEYS` is exhaustive again.
- Unchanged in this plan: storedImage, storedCustomization and staticSettings schemas, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

The modified files exist. Commits b1768a797, 37d5713a4, 6294f1e91, 33561a48f and 1645d67ac are in `git log`.
