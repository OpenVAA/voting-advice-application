import type { StoredImage } from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';

/**
 * The one transformation the render endpoint is asked for: a 100×100 cover crop, which serves both Avatar sizes at 2× pixel density. Storage negotiates the output format from the browser's `Accept` header.
 */
const THUMBNAIL_RENDITION_QUERY = 'width=100&height=100&resize=cover';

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
    return `${supabaseUrl}/storage/v1/object/public/public-assets/${p}`;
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
