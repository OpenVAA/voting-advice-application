/**
 * Pure helpers for a video's source and end position.
 */

/**
 * A small margin in seconds within which the video is treated as being at the end.
 */
export const END_EPS = 0.05;

/**
 * The media URL as tracked: everything from the first `?` or `#` on is removed.
 * @param url - The media URL, if any.
 * @returns The URL without its query and fragment.
 */
export function stripQueryAndFragment(url: string | undefined): string | undefined {
  return url?.split(/[?#]/, 1)[0];
}

/**
 * Get the source type of a video source from its file extension.
 * @param src - The source URL.
 * @returns The MIME type, e.g. `video/webm`, or `undefined` if the URL has no extension.
 */
export function getVideoType(src: string): string | undefined {
  const match = src.match(/\.(\w+)$/);
  return match ? `video/${match[1]}` : undefined;
}

/**
 * Check whether the supplied time is at the end of the video, within `END_EPS`.
 * @param timepoint - The time point to check.
 * @param duration - The video's duration.
 * @returns Whether the time point is at the end.
 */
export function isAtEnd(timepoint: number, duration: number): boolean {
  return duration - timepoint <= END_EPS;
}
