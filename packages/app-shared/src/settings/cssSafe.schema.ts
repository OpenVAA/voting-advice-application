import { z } from 'zod';

/**
 * Characters that may not appear in an asset URL, because the URL is written into HTML attributes and CSS `url()` values.
 */
const UNSAFE_URL_CHARACTERS = /[\s"'<>()\\]/;

/**
 * A `..` path segment.
 */
const PARENT_SEGMENT = /(^|\/)\.\.(\/|$)/;

/**
 * The part of {@link isWebUrl} a pattern can hold, for a JSON Schema: an `http:` or `https:` scheme. The URL parser skips leading control characters and spaces, and tabs and line breaks anywhere, so the pattern allows them.
 */
export const WEB_URL_PATTERN = `^[\\u0000-\\u0020]*${['[Hh]', '[Tt]', '[Tt]', '[Pp]', '[Ss]?', ':'].join('[\\t\\n\\r]*')}`;

/**
 * The part of {@link isSafeAssetUrl} and {@link isHttpsUrl} together a pattern can hold, for a JSON Schema: an `https:` scheme, after any control characters the URL parser skips, and none of {@link UNSAFE_URL_CHARACTERS}.
 */
export const HTTPS_ASSET_URL_PATTERN = '^[\\u0000-\\u0008\\u000e-\\u001f]*[Hh][Tt][Tt][Pp][Ss]:[^\\s"\'<>()\\\\]*$';

/**
 * An asset URL: either a same-origin absolute path (a single leading `/`, no `..` segment) or an `https:` URL, in both cases free of whitespace, quotes, angle brackets, parentheses and backslashes.
 */
export const AssetUrlSchema = z
  .string()
  .refine(isSafeAssetUrl, 'Expected a same-origin path starting with a single / or an https: URL');

/**
 * A plain font family name: letters, digits, spaces, `_` and `-`, unquoted and without surrounding whitespace. The name is written into CSS inside single quotes, so this character set is what keeps it from escaping its declaration.
 */
export const FontNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9 _-]+$/, 'Expected an unquoted font family name of letters, digits, spaces, _ and -')
  .refine((name) => name.trim() === name, 'Expected no leading or trailing whitespace');

/**
 * Whether `url` is a same-origin absolute path or an `https:` URL containing none of {@link UNSAFE_URL_CHARACTERS}.
 * @param url - The URL to check.
 * @returns `true` when the URL is safe to write into an HTML attribute or a CSS `url()`.
 */
export function isSafeAssetUrl(url: string): boolean {
  if (UNSAFE_URL_CHARACTERS.test(url)) return false;
  if (url.startsWith('/')) return !url.startsWith('//') && !PARENT_SEGMENT.test(url);
  return isHttpsUrl(url);
}

/**
 * Whether `url` parses as an absolute `https:` URL.
 * @param url - The URL to check.
 */
export function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Whether `url` parses as an absolute `http:` or `https:` URL. Used for links a project points at, which a browser opens but never loads as a resource, so plain `http:` is allowed; `javascript:`, `data:` and relative URLs are not.
 * @param url - The URL to check.
 */
export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
