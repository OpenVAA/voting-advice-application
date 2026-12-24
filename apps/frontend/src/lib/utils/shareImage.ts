import type { AppCustomization } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * The image a link preview of the Voter App shows.
 */
export type ShareImage = {
  /** The image URL, absolute for a stored image and root-relative for the shipped one. */
  url: string;
  /** The alt text of the image, when it has one. */
  alt?: string;
  /** The width in pixels, known only for the shipped image. */
  width?: number;
  /** The height in pixels, known only for the shipped image. */
  height?: number;
};

/**
 * The shipped link preview image, served from `static/`, in the 1200x630 size link previews expect.
 */
export const SHARE_DEFAULT_IMAGE = { url: '/images/share-default.png', width: 1200, height: 630 } as const;

/**
 * The image a link preview shows: the project's share image when one is set, else the Voter App poster, else the shipped image. A WebP poster is skipped because several link-preview crawlers ignore WebP images and would show no image at all.
 * @param customization - The project's customization.
 * @returns The chosen image with its alt text.
 */
export function shareImageOf(customization: Pick<AppCustomization, 'shareImage' | 'poster'>): ShareImage {
  const { shareImage, poster } = customization;
  if (shareImage) return withAlt(shareImage.url, shareImage.alt);
  if (poster && !isWebp(poster.url)) return withAlt(poster.url, poster.alt);
  return SHARE_DEFAULT_IMAGE;
}

/**
 * Resolves a URL against an origin, leaving an absolute URL as it is.
 * @param url - An absolute or root-relative URL.
 * @param origin - The origin to resolve against, such as `https://vaa.example.org`.
 * @returns The absolute URL.
 */
export function absoluteUrl(url: string, origin: string): string {
  return new URL(url, origin).href;
}

function withAlt(url: string, alt: string | null | undefined): ShareImage {
  return alt ? { url, alt } : { url };
}

function isWebp(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0];
  return path.toLowerCase().endsWith('.webp');
}
