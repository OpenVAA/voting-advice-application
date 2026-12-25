import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';

/**
 * The `Cache-Control` lifetime every stored image is uploaded with.
 *
 * Every upload writes a fresh UUID path, so no object changes under its URL, and the browser and the CDN may keep it for a year without revalidation. Storage repeats the object's lifetime on the renditions its render endpoint serves.
 */
export const STORED_IMAGE_CACHE_CONTROL = '31536000, immutable';

/**
 * The shape of the image JSONB stored in the Supabase content tables.
 *
 * ## Stored, not application
 *
 * This describes what the DATABASE holds — a storage `path` relative to the `public-assets` bucket. The APPLICATION type is `Image` from `@openvaa/data`, which carries a fully-qualified `url` instead. `parseStoredImage` in the Supabase adapter is the derive step between them, and it stays in the adapter because the URL layout is Supabase Storage's, not this package's.
 *
 * ## `z.strictObject` at BOTH levels is not redundant
 *
 * Strictness is a PER-OBJECT setting and does not descend. Measured at this tree's zod (4.3.6) and recorded verbatim at `packages/dev-seed/src/template/schema.ts:35-41`: a top-level-only strict schema parses `{ path: 'a/b.png', focalPoint: { x: 1, y: 2, bogus: 3 } }` with **success** and silently strips `bogus`. `focalPoint` therefore carries its own strict setting, and `storedImage.schema.test.ts` holds one rejection case per level.
 *
 * Every `image` column in the schema is nullable, so call sites that read one use `StoredImageSchema.nullable()`. The schema itself is non-nullable so it can be reused as a member of `StoredCustomizationSchema`.
 */
export const StoredImageSchema = z.strictObject({
  /** The storage path of the default image, relative to the `public-assets` bucket. */
  path: z.string(),
  /** The storage path of the dark-mode variant. */
  pathDark: z.string().optional(),
  /** The alt text. */
  alt: z.string().optional(),
  /** The intrinsic width in pixels. */
  width: z.number().optional(),
  /** The intrinsic height in pixels. */
  height: z.number().optional(),
  /** The focal point used when the image is cropped. */
  focalPoint: z.strictObject({ x: z.number(), y: z.number() }).optional()
});

/**
 * The stored shape of an image JSONB value.
 *
 * This type used to be a hand-written interface in the Supabase adapter (`apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts`). It lives here now so the schema and the type it describes cannot drift.
 */
export type StoredImage = z.infer<typeof StoredImageSchema>;

/**
 * The image files of one locale: their paths, size and focal point, with no alt text and no replacements per locale.
 *
 * It is the shape of each replacement in the `byLocale` record of an image that has per-locale files (the publisher logo, the posters, the partner logos and the content-page heroes), and of the favicon, which has one image for every locale. The alt text is not part of it: an image's alt is resolved separately, from its own localized `alt`. Strict at both levels, because strictness does not descend into `focalPoint`.
 */
export const StoredLocaleImageSchema = StoredImageSchema.omit({ alt: true });

/**
 * The stored shape of the image files of one locale.
 */
export type StoredLocaleImage = z.infer<typeof StoredLocaleImageSchema>;

/**
 * The stored shape of an image with a replacement per locale: the default files, with optional replacement files keyed by locale for an image whose lettering differs by language.
 *
 * The customization's `publisherLogo` has this shape, with no `alt`, because the logo is named by the publisher's name. {@link StoredPosterSchema} extends it with a localized `alt`. The content tables' `image` columns keep {@link StoredImageSchema}, which has no `byLocale`.
 */
export const StoredLocalizedImageSchema = StoredLocaleImageSchema.extend({
  /** Replacement images keyed by locale. A locale without one shows the default image. */
  byLocale: z.record(z.string(), StoredLocaleImageSchema).optional()
});

/**
 * The stored shape of an image JSONB value with a replacement per locale.
 */
export type StoredLocalizedImage = z.infer<typeof StoredLocalizedImageSchema>;

/**
 * The stored shape of an image whose alt text is localized: the customization's `poster`, `contestantPoster`, `adminPoster` and `shareImage`, and the content-page heroes.
 *
 * It is {@link StoredLocalizedImageSchema} with an `alt` keyed by locale, because the image may carry content that has to be described in the reader's language. `.extend` keeps the top level strict, and `focalPoint` keeps its own strict setting.
 */
export const StoredPosterSchema = StoredLocalizedImageSchema.extend({
  /** The alt text per locale. An absent or empty text makes the poster decorative. */
  alt: LocalizedStringSchema.optional()
});

/**
 * The stored shape of a poster JSONB value.
 */
export type StoredPoster = z.infer<typeof StoredPosterSchema>;
