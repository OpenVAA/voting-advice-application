import { fontFallbackFace, getLocalized } from '@openvaa/app-shared';
import type {
  StoredBrandingImage,
  StoredFont,
  StoredImage,
  StoredLocalizedImage,
  StoredPoster
} from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';
import type { ResolvedFont } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * The one transformation the render endpoint is asked for: a 100×100 cover crop, which serves both Avatar sizes at 2× pixel density. Storage negotiates the output format from the browser's `Accept` header.
 */
const THUMBNAIL_RENDITION_QUERY = 'width=100&height=100&resize=cover';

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
 * Choose a stored branding image's file for one locale: its replacement for `locale` when it has one, its default file otherwise.
 *
 * The chosen file's paths, size and focal point replace the default's; a replacement without a size or focal point takes the default's. Every other member, the alt included, is kept. The publisher logo, the posters and the partner logos all resolve their locale through this rule.
 * @param stored - The stored image with optional replacements per locale.
 * @param locale - The locale to choose for.
 * @returns The image without `byLocale`, its files those of `locale`.
 */
export function pickLocaleImage<
  TImage extends StoredLocalizedImage & { byLocale?: Record<string, StoredLocalizedImage> }
>(stored: TImage, locale: string): Omit<TImage, 'byLocale'> {
  const { byLocale, ...image } = stored;
  const replacement = byLocale?.[locale];
  if (!replacement) return image;
  const chosen = { ...image, path: replacement.path };
  delete chosen.pathDark;
  if (replacement.pathDark) chosen.pathDark = replacement.pathDark;
  if (replacement.width !== undefined) chosen.width = replacement.width;
  if (replacement.height !== undefined) chosen.height = replacement.height;
  if (replacement.focalPoint) chosen.focalPoint = replacement.focalPoint;
  return chosen;
}

/**
 * Convert the stored publisher logo to an `Image` for one locale.
 *
 * The file is chosen by {@link pickLocaleImage}, and the URLs are those of {@link parseStoredImage}.
 * @param stored - The stored logo, if any.
 * @param supabaseUrl - The Supabase API URL.
 * @param locale - The locale to choose the file for.
 * @returns The logo, or `undefined` when none is stored.
 */
export function parseStoredBrandingImage(
  stored: StoredBrandingImage | null | undefined,
  supabaseUrl: string,
  locale: string
): Image | undefined {
  if (!stored) return undefined;
  return parseStoredImage(pickLocaleImage(stored, locale), supabaseUrl);
}

/**
 * Convert a stored poster to an `Image` for one locale: its file chosen by {@link pickLocaleImage} and its alt text in that locale.
 *
 * The URLs are those of {@link parseStoredImage}. The alt is the text of `locale`, falling back to `defaultLocale` and then to any locale holding a text; when there is none, or it is empty, the image has no alt and the poster is decorative.
 * @param stored - The stored poster, if any.
 * @param supabaseUrl - The Supabase API URL.
 * @param locale - The locale to choose the file and the alt text for.
 * @param defaultLocale - The locale to fall back to for the alt text.
 * @returns The poster, or `undefined` when none is stored.
 */
export function parseStoredPoster(
  stored: StoredPoster | null | undefined,
  supabaseUrl: string,
  locale: string,
  defaultLocale: string
): Image | undefined {
  if (!stored) return undefined;
  const { alt, ...image } = pickLocaleImage(stored, locale);
  const poster = parseStoredImage(image, supabaseUrl);
  if (!poster) return undefined;
  const text = getLocalized(alt, locale, defaultLocale);
  if (text) poster.alt = text;
  return poster;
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
  if (stored.source === 'stylesheet') {
    const { family, style, stylesheetUrl } = stored;
    return { source: 'stylesheet', family, style, stylesheetUrl };
  }
  const { family, style, faces, metrics } = stored;
  const resolvedFaces = faces.map(({ path, weight, italic }) => ({
    url: toPublicAssetUrl(path, supabaseUrl),
    weight: typeof weight === 'object' ? { min: weight.min, max: weight.max } : weight,
    italic: italic ?? false
  }));
  const regular =
    resolvedFaces.find(({ weight, italic }) => !italic && weight === 400) ??
    resolvedFaces.find(
      ({ weight, italic }) => !italic && typeof weight === 'object' && weight.min <= 400 && weight.max >= 400
    ) ??
    resolvedFaces[0];
  return {
    source: 'upload',
    family,
    style,
    faces: resolvedFaces,
    preloadUrl: regular.url,
    fallback: fontFallbackFace(metrics, style, family)
  };
}
