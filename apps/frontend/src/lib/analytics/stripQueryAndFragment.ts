/**
 * Remove the query string and the fragment of a URL: everything from the first `?` or `#` on.
 *
 * @param url - A URL or any string.
 * @returns The part before the first `?` or `#`.
 */
export function stripQueryAndFragment(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}
