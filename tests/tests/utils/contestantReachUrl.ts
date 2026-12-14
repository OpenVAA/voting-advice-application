/**
 * @file Where a contestant scan settled, read from the settled URL.
 */

/**
 * Whether a URL is inside the Contestant App, with or without a locale prefix.
 *
 * @param url - The full settled URL.
 */
export function isInsideContestantApp(url: string): boolean {
  return /\/contestant(\/|$|\?|#)/.test(url);
}

/**
 * Whether a URL is the Contestant App's login route.
 *
 * @param url - The full settled URL.
 */
export function isContestantLogin(url: string): boolean {
  return /\/contestant\/login(\/|$|\?|#)/.test(url);
}
