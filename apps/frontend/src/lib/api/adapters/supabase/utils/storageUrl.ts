import { fontFallbackFace, getLocalized, pickLocaleImage } from '@openvaa/app-shared';
import type { StoredBrandingImage, StoredFont, StoredImage, StoredPoster } from '@openvaa/app-shared';
import type { PickLocalizedOptions } from '@openvaa/core';
import type { Image } from '@openvaa/data';
import type { ResolvedFont } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * The one transformation the render endpoint is asked for: a 100×100 cover crop, which serves both Avatar sizes at 2× pixel density. Storage negotiates the output format from the browser's `Accept` header.
 */
const THUMBNAIL_RENDITION_QUERY = 'width=100&height=100&resize=cover';

/**
 * What a stored asset with localized content is resolved against: the requested locale, the locale to fall back to for the alt text and the locales an alt text may be picked in.
 */
export type StoredAssetContext = Required<PickLocalizedOptions> & {
  /** The Supabase API URL. */
  supabaseUrl: string;
};

/**
 * Convert a storage path relative to the `public-assets` bucket to its public object URL.
 * @param path - The storage path.
 * @param supabaseUrl - The Supabase API URL.
 * @returns The public URL of the object.
 */
export function toPublicAssetUrl(path: string, supabaseUrl: string): string {
  return `${supabaseUrl}/storage/v1/object/public/public-assets/${path}`;
}

/**
 * Convert a Supabase storage path to a fully-qualified public URL.
 *
 * Returns `undefined` when the input is null/undefined or missing a `path`.
 * The caller provides `supabaseUrl` (from `constants.PUBLIC_SUPABASE_URL`) to keep this utility pure and testable without env mocking.
 *
 * The `thumbnail` format, and its dark variant when `pathDark` exists, is a 100×100 rendition served by Storage's render endpoint, which needs image transformations enabled on the Supabase project; `url` and `urlDark` stay the original objects, for the full-image link.
 *
 * The `StoredImage` shape this consumes is declared beside its schema in `@openvaa/app-shared` (`data/schemas/storedImage.schema.ts`), because the shape is a property of the JSONB column and is therefore shared. This function stays in the adapter, because the `public-assets` bucket URL layout is Supabase Storage's and is not.
 */
export function parseStoredImage(stored: StoredImage | null | undefined, supabaseUrl: string): Image | undefined {
  if (!stored?.path) return undefined;

  function toUrl(p: string): string {
    return toPublicAssetUrl(p, supabaseUrl);
  }

  function toRenderUrl(p: string): string {
    return `${supabaseUrl}/storage/v1/render/image/public/public-assets/${p}?${THUMBNAIL_RENDITION_QUERY}`;
  }

  const image: Image = {
    url: toUrl(stored.path),
    formats: {
      thumbnail: stored.pathDark
        ? { url: toRenderUrl(stored.path), urlDark: toRenderUrl(stored.pathDark) }
        : { url: toRenderUrl(stored.path) }
    }
  };

  if (stored.pathDark) {
    image.urlDark = toUrl(stored.pathDark);
  }

  if (stored.alt) {
    image.alt = stored.alt;
  }

  return image;
}

/**
 * Convert the stored publisher logo to an `Image` for one locale.
 *
 * The files are chosen by {@link pickLocaleImage}, and the URLs are those of {@link parseStoredImage}.
 * @param stored - The stored logo, if any.
 * @param context - The API URL and the locale to choose the files for.
 * @returns The logo, or `undefined` when none is stored.
 */
export function parseStoredBrandingImage(
  stored: StoredBrandingImage | null | undefined,
  { supabaseUrl, locale }: Pick<StoredAssetContext, 'supabaseUrl' | 'locale'>
): Image | undefined {
  if (!stored) return undefined;
  const files = pickLocaleImage(stored, locale);
  return parseStoredImage(stored.alt === undefined ? files : { ...files, alt: stored.alt }, supabaseUrl);
}

/**
 * Convert a stored image whose alt text is stored per locale, such as a poster, the share image or a page hero, to an `Image` for one locale: its files chosen by {@link pickLocaleImage} and its alt text in that locale.
 *
 * The URLs are those of {@link parseStoredImage}. The alt is the text of `locale`, falling back to `defaultLocale` and then to any of `locales` holding a text; when there is none, or it is empty, the image has no alt and is decorative.
 * @param stored - The stored image, if any.
 * @param context - The API URL and the locales to resolve with.
 * @returns The image, or `undefined` when none is stored.
 */
export function parseStoredImageWithAlt(
  stored: StoredPoster | null | undefined,
  { supabaseUrl, ...localeOptions }: StoredAssetContext
): Image | undefined {
  if (!stored) return undefined;
  const image = parseStoredImage(pickLocaleImage(stored, localeOptions.locale), supabaseUrl);
  if (!image) return undefined;
  const text = getLocalized(stored.alt, localeOptions);
  if (text) image.alt = text;
  return image;
}

/**
 * Resolve a stored project font for the page head.
 *
 * An upload's face paths become public URLs, the normal-style 400 face (or the variable face that covers it) becomes the URL to preload, and the size-matched local fallback face is computed from the stored metrics. A stylesheet font is passed through as it is.
 * @param stored - The schema-validated stored font, if any.
 * @param supabaseUrl - The Supabase API URL.
 * @returns The resolved font, or `undefined` when none is stored.
 */
export function parseStoredFont(stored: StoredFont | undefined, supabaseUrl: string): ResolvedFont | undefined {
  if (!stored) return undefined;
  if (stored.source === 'stylesheet') return stored;
  const { family, style, faces, metrics } = stored;
  const resolvedFaces = faces.map(({ path, weight, italic }) => ({
    url: toPublicAssetUrl(path, supabaseUrl),
    weight,
    italic: italic ?? false
  }));
  const regular =
    resolvedFaces.find(
      ({ weight, italic }) =>
        !italic && (typeof weight === 'object' ? weight.min <= 400 && weight.max >= 400 : weight === 400)
    ) ?? resolvedFaces[0];
  return {
    source: 'upload',
    family,
    style,
    faces: resolvedFaces,
    preloadUrl: regular.url,
    fallback: fontFallbackFace(metrics, style, family)
  };
}
