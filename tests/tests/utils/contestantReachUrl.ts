/**
 * @file Where a contestant scan settled, read from the settled URL's pathname alone.
 *
 * A plain module with no Playwright import, so that its unit test loads nothing from Playwright. Only the pathname decides: a path carried in the query or the hash, such as a `redirect=/contestant/login` parameter, says nothing about where the page is.
 */

/** An optional leading locale segment, such as `/fi` or `/en-GB`. */
const LOCALE_PREFIX = String.raw`^(?:/[a-z]{2}(?:-[A-Za-z]+)?)?`;
/** The Contestant App's root at the start of the pathname, with or without a locale prefix. `/api/contestant/...` is outside. */
const CONTESTANT_APP_PATH = new RegExp(String.raw`${LOCALE_PREFIX}/contestant(?:/|$)`);
/** The Contestant App's login route — the surface a lost session silently lands on — at the start of the pathname, with or without a locale prefix. */
const CONTESTANT_LOGIN_PATH = new RegExp(String.raw`${LOCALE_PREFIX}/contestant/login(?:/|$)`);

/**
 * Whether a URL's pathname is inside the Contestant App, with or without a locale prefix.
 *
 * @param url - The full settled URL.
 * @returns `true` when the pathname is `/contestant` or below it, after at most a locale segment.
 */
export function isInsideContestantApp(url: string): boolean {
  return CONTESTANT_APP_PATH.test(new URL(url).pathname);
}

/**
 * Whether a URL's pathname is the Contestant App's login route, with or without a locale prefix.
 *
 * @param url - The full settled URL.
 * @returns `true` when the pathname is `/contestant/login` or below it, after at most a locale segment.
 */
export function isContestantLogin(url: string): boolean {
  return CONTESTANT_LOGIN_PATH.test(new URL(url).pathname);
}
