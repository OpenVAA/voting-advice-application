---
created: "2026-12-18T15:30:00.000Z"
title: Per-locale images for the publisher logo and every poster
area: ui
files:
  - packages/app-shared/src/data/schemas/storedImage.schema.ts
  - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
  - packages/app-shared/src/settings/staticSettings.schema.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts
  - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
  - apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte
  - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte
  - apps/frontend/src/lib/admin/branding/components/PartnerLogoForm.svelte
  - apps/frontend/src/lib/server/branding/brandingActions.ts
  - apps/frontend/src/lib/server/branding/brandingUpload.ts
  - apps/supabase/supabase/schema/502-email-helpers.sql
  - apps/supabase/supabase/functions/_shared/mailBranding.ts
  - packages/dev-seed/src/templates/e2e/perm/perm-branding.ts
  - packages/dev-seed/src/templates/e2e/perm/perm-front-page.ts
tags: [branding, admin, voter, contestant, i18n]
keywords: [publisherLogo, poster, contestantPoster, adminPoster, shareImage, byLocale, partnerLogos]
---

## Problem

A publisher whose logo or posters carry text needs a different image per locale. Nuorten vaalikone 2027 has fi, sv and en logos. In v2.20 only the partner logos can vary by locale: each entry has `byLocale: { [locale]: { path, pathDark? } }`, resolved per request by `parseStoredPartnerLogos`. The publisher logo and the four poster images are one image each:
- `publisherLogo` and `favicon` are `StoredImageSchema`: `{ path, pathDark?, alt?, width?, height?, focalPoint? }`.
- `poster`, `contestantPoster`, `adminPoster` and `shareImage` are `StoredPosterSchema`, which is the same with a localized `alt`.
- The static fallback `staticSettings.publisherLogo` is `{ url, urlDark? }`.

**Sequencing.** This change merges into upstream only after v2.20 (`feat/voter-production-readiness`) and v2.21 (`feat/admin-content-editing`) have landed. The branch `feat/localized-branding-images` is cut from the v2.20 tip `483729eb3e` and is rebased onto the merged base before review.

**Overlap with origin (checked 2026-12-18).**
- v2.20 at `483729eb3e`: only 223-15 is left in Phase 223, and it re-baselines two visual screenshots. Phase 224 has no plans yet; its PAGES-02 and PAGES-04 hero images are the one expected overlap.
- v2.21 at `51ba2a0b56`: touches three files of this change, all small: `supabaseAdminWriter.ts`, `routes/admin/login/page.svelte.test.ts` and the generated `translationKey.ts`.
- The implementation starts now on the v2.20 tip and is rebased as both move.

## Design

Give the publisher logo and every poster the partner logos' behaviour, through one shared shape. The favicon is left out.

1. **app-shared schemas.**
   - Add `StoredLocalizedImageSchema`, a strict `{ path, pathDark?, width?, height?, focalPoint? }` (the replacement image of one locale).
   - Give `publisherLogo` and the four posters an optional `byLocale: z.record(z.string(), StoredLocalizedImageSchema)`, through a schema shared by `StoredImageSchema`'s logo use and `StoredPosterSchema`. Not on `favicon`.
   - Make `StoredPartnerLogoImageSchema` the same schema, so there is one per-locale image shape. Its `width` and `height` stay optional, so stored partner logos still parse.
   - Add a strict-rejection case per new level to `storedCustomization.schema.test.ts`, and an accept case to `storedImage.schema.test.ts`.
   - Coordinate with v2.20 Phase 224 (content pages: hero images per locale). If it lands its own per-locale image shape first, reuse that shape instead.
2. **Static fallback.** `staticSettings.publisherLogo` gains `byLocale: { [locale]: { url, urlDark? } }`. `resolveStaticSettings` refuses a locale key that is not in `supportedLocales`. Update `instance/README.md`.
3. **Resolution.**
   - `supabaseDataProvider` resolves `publisherLogo`, `poster`, `contestantPoster`, `adminPoster` and `shareImage` for the request's locale. The image of `byLocale[locale]` is used, else the default `{ path, pathDark }`, as `parseStoredPartnerLogos` does now.
   - Extract that rule into one helper, `pickLocaleImage`, used by all six.
   - `width`, `height` and `focalPoint` come from the chosen image, else from the default image.
   - The closed-project path (`get_public_app_settings`) needs no migration, because it answers each member's object as stored. Pin that with a pgTAP case on a stored `byLocale`.
   - `AppLogo`'s static tier applies the same rule to `staticSettings.publisherLogo.byLocale` with the current locale.
4. **Consumers.**
   - These follow once the resolved image is per locale: `AppLogo`, the three front pages' posters, the admin and contestant login posters, `OpenGraphTags` and the share image (`og:image` per locale), and `ShareAction`.
   - Check each one that caches a resolved URL across a locale switch. Results-navigation invariants: no new tracked URL read in `(located)`.
5. **Admin branding editor.**
   - `ImageSlot` for `publisherLogo` and the four posters gains the per-locale replacement rows that `PartnerLogoForm` already has: one light and one dark upload per supported locale, each removable. The default image stays required before any replacement.
   - `brandingActions` writes and reads `byLocale` for these slots. `referencedBrandingPaths` in `brandingUpload.ts` collects the `byLocale` paths of these members too, so the orphan sweep never deletes a referenced replacement.
   - The size and type limits per slot are unchanged.
   - New messages in all seven locales.
6. **Account mail logo.**
   - `public.account_access_mail_settings` answers only `customization.publisherLogo.path`. A new appended migration (and the matching `schema/502-email-helpers.sql` change) also answers `logoByLocale`: `{ [locale]: path }` for each string `byLocale[locale].path`.
   - `mailBranding.ts` picks the mail's locale's raster logo, else the default one, with the existing path pattern check on whichever it uses.
   - pgTAP: extend `78-account-mail-branding.test.sql`.
7. **dev-seed and E2E.**
   - `perm-branding` and `perm-front-page` store a `byLocale` replacement for the logo and one poster in a second locale.
   - The `perm-branding` and `perm-front-page` specs assert that the second locale's page shows the replacement image (and `og:image`), and that the default locale shows the default image.
   - `perm-branding-editor` uploads and removes a replacement.
   - `perm-branding-mail` asserts a mail in the second locale carries its logo.
8. **Docs.** The branding section of the admin guide, `instance/README.md`, and the stored-customization schema's divergence list.

## Checks

- **Targeted E2E projects:** `perm-branding`, `perm-front-page`, `perm-branding-editor`, `perm-branding-mail`, `perm-closed-project` and `admin-access`. Each new or rewritten test goes red first, then green.
- **Gates:** pgTAP 38 and 78, `yarn db:lint:sql`, and unit tests for app-shared, frontend and dev-seed.
- After the rebase onto the merged v2.20 and v2.21 base: one full suite run before review.

## v2.22 overlap (from the v2.22 session, 2026-12-18)

- v2.22 redefines `account_access_mail_settings` in migrations 00043–00045. Write this branch's mail-logo migration on v2.22's latest definition of that function (or do that step after v2.22 lands), not on v2.20's `schema/502-email-helpers.sql`, or the rebase conflicts there.
- v2.22 Phase 269 changes `staticSettings` and the data provider's settings handling. Expect to rework the `publisherLogo.byLocale` static-settings schema and the `supabaseDataProvider.ts` logo resolution on rebase.
