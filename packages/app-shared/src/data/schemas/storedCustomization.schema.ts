import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { StoredContentPagesSchema } from './storedContentPages.schema';
import { StoredFontSchema } from './storedFont.schema';
import { StoredLocaleImageSchema, StoredLocalizedImageSchema, StoredPosterSchema } from './storedImage.schema';
import { StoredPartnerLogosSchema } from './storedPartnerLogo.schema';
import { ThemeInputSchema } from '../../settings/theme/themeInput.schema';

/**
 * The stored shape of the `app_settings.customization` JSONB column.
 *
 * ## Stored, not application
 *
 * The APPLICATION type is `AppCustomization`, declared in the FRONTEND at `apps/frontend/src/lib/contexts/app/appCustomization.type.ts`, and it deliberately stays there: it depends on the generated frontend translation-key union, and moving it would drag the i18n catalog into this shared package. The prohibition grep that guards this is a literal search for that union's name, so the name is described here rather than spelled. `AppCustomization` is the OUTPUT of the derive step in `SupabaseDataProvider._getAppCustomization`, not the output of the parse step this schema performs.
 *
 * Eleven measured divergences between the two:
 *
 * 1. `publisherName` is a LOCALE OBJECT in storage and a `string` in the type.
 * 2. `publisherLogo` ({@link StoredLocalizedImageSchema}), `poster` and `contestantPoster` ({@link StoredPosterSchema}) hold a storage **path** and optional replacement paths per locale (`byLocale`) in storage, and one `Image` — a resolved **URL** — for the request's locale in the type.
 * 3. `translationOverrides` values are locale objects in storage and plain strings in the type.
 * 4. `contestantAppFAQ[].question` and `.answer` are locale objects in storage and strings in the type.
 * 5. `theme` is the brand INPUT (per-scheme brand colours, optional tint and overrides) in storage, and the derived, contrast-checked `ResolvedTheme` in the type.
 * 6. `font` holds storage **paths** and the regular face's metrics in storage, and resolved **URLs** plus the computed fallback face in the type.
 * 7. `favicon` is a {@link StoredLocaleImageSchema}-shaped storage **path** in storage, and an `Image` in the type.
 * 8. The `alt` of `poster` and `contestantPoster` ({@link StoredPosterSchema}) is a LOCALE OBJECT in storage and a `string` in the type.
 * 9. `adminPoster` and `shareImage` are poster-shaped ({@link StoredPosterSchema}): storage **paths**, replacements per locale and a localized alt in storage, an `Image` for the request's locale with a string alt in the type.
 * 10. `partnerLogos` holds storage **paths** with per-locale replacement images and a localized alt in storage ({@link StoredPartnerLogosSchema}), and one resolved `{ url, urlDark, alt, href }` per entry for the request's locale in the type.
 * 11. `pages` holds hero image storage **paths** with per-locale replacements and a localized alt, and videos in their stored form ({@link StoredContentPagesSchema}); the type holds each page's hero resolved for the request's locale.
 *
 * Every field is optional: the column is `DEFAULT '{}'::jsonb` (`apps/supabase/supabase/schema/106-app-settings.sql`), and `SupabaseDataProvider._getAppCustomization` reads the row with `maybeSingle` and returns `{}` when there is none, so `{}` MUST parse.
 *
 * ## Strict at every level
 *
 * Strictness is per-object and does not descend, including into array elements. The FAQ entry object, the image object, every level of the theme and font members, a partner logo entry and its `byLocale` images, and the `pages` object, each page, each hero variant and each hero image's `byLocale` images therefore carry their own strict setting, and `storedCustomization.schema.test.ts` holds a rejection case for each.
 *
 * ## Branding members stay top-level
 *
 * `theme`, `font` and `favicon` are separate top-level members, so the read side's partial preserve drops a failing one alone and keeps the rest. This schema checks the theme's shape only, not its contrast: the read side keeps a parseable theme and drops it when `deriveTheme` refuses it, and the write side refuses it up front through `validateStoredCustomization`.
 */
export const StoredCustomizationSchema = z.strictObject({
  /** The name of the VAA publisher, stored as a locale object. */
  publisherName: LocalizedStringSchema.optional(),
  /** The publisher logo, stored as a storage path with optional replacements per locale. */
  publisherLogo: StoredLocalizedImageSchema.nullable().optional(),
  /** The Voter App frontpage poster, stored as a storage path with a localized alt. */
  poster: StoredPosterSchema.nullable().optional(),
  /** The Contestant App frontpage poster, stored as a storage path with a localized alt. */
  contestantPoster: StoredPosterSchema.nullable().optional(),
  /** Translation overrides keyed by translation key, each value a locale object. */
  translationOverrides: z.record(z.string(), LocalizedStringSchema).optional(),
  /** Contestant App FAQ entries, each field a locale object. */
  contestantAppFAQ: z
    .array(
      z.strictObject({
        question: LocalizedStringSchema,
        answer: LocalizedStringSchema
      })
    )
    .optional(),
  /** The project's brand colours, stored as theme input; `deriveTheme` resolves and checks them. */
  theme: ThemeInputSchema.optional(),
  /** The project's font: uploaded woff2 faces or an https stylesheet. */
  font: StoredFontSchema.optional(),
  /** The favicon, stored as a storage path, with an optional dark-scheme variant. */
  favicon: StoredLocaleImageSchema.nullable().optional(),
  /** The Admin App login poster, stored as a storage path with a localized alt. */
  adminPoster: StoredPosterSchema.nullable().optional(),
  /** The link preview image, stored as a storage path with a localized alt. */
  shareImage: StoredPosterSchema.nullable().optional(),
  /** The partner logos of the project, in display order, shown on the voter front page and on the login pages of the Contestant App and the Admin App. */
  partnerLogos: StoredPartnerLogosSchema.optional(),
  /** The hero of each content page (About, Info, Privacy, intro, results). */
  pages: StoredContentPagesSchema.optional()
});

/**
 * The stored shape of the `app_settings.customization` JSONB column. NOT a substitute for the frontend's `AppCustomization`, which is the derived application-side shape.
 */
export type StoredCustomization = z.infer<typeof StoredCustomizationSchema>;
