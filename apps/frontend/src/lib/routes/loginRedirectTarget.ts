/**
 * # Post-login redirect-target validation
 *
 * Shared by the candidate and admin login form actions, which both accept a `redirectTo` field and redirect to it, localized, after a sign-in.
 *
 * `redirectTo` reaches the action from `?redirectTo=` on the address of the page that posts it (`contestant/login/email/+page.svelte`, `admin/login/+page.svelte` read it off `page.url.searchParams` and post it back in a hidden field), so its value is fully caller-controlled. The Contestant App's login screen, `contestant/login/+page.svelte`, passes the value on to its sign-in screen's address unread. The app has exactly ONE legitimate producer: `hooks.server.ts` builds `?redirectTo=` with `loginRedirectTargetOf` below when it bounces an unauthenticated visitor off a `(protected)` route of the Contestant App or the Admin App.
 *
 * The action roots the value at `/` and localizes it with `localizeHref`, which adds a locale prefix only for a locale other than the project's default and returns any href that is not a path unchanged. So it is this validator, refusing a leading slash, that keeps the value from forming a `//host` or `scheme:` URL; the action checks again that the localized result is a path rooted at a single `/`. Neither check stops a crafted link from steering a just-authenticated user to an arbitrary in-origin path. The voter side validates its analogous `?next=` parameter against an allowlist, twice, and says why (`(located)/+layout.ts`, `constituencies/+page.svelte`); this module is that guard on the auth path.
 *
 * Deliberately conservative and fail-safe: anything that is not a plain relative app path returns `undefined`, and both callers then fall back to their app home — which is exactly the behaviour they already have when `redirectTo` is absent. A rejected value therefore degrades the deep link; it cannot break the login.
 */

import { deLocalizeUrl } from '#lib/paraglide/runtime.js';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { match as isServedEntityType } from './matchers/servedEntityType';
import { ROUTE } from './route';

/**
 * The `redirectTo` value for a visitor bounced to a login page from `url`: the in-app path with its query, without the locale prefix and the leading separator, which is the form `safeRedirectTarget` accepts and the login action roots at `/` and localizes. The parameter that names a form action (`?/allow`) is dropped, since the sign-in ends in a page load. A query that form does not admit is left out, so that it never costs the visitor the path.
 *
 * @param url - The URL the visitor requested.
 * @returns The path without its locale prefix or leading separator, followed by the query when `safeRedirectTarget` accepts the two together.
 */
export function loginRedirectTargetOf(url: URL): string {
  const path = deLocalizeUrl(url).pathname.slice(1);
  const query = url.search
    .slice(1)
    .split('&')
    .filter((parameter) => !parameter.startsWith('/'))
    .join('&');
  return safeRedirectTarget(query ? `${path}?${query}` : path) ?? path;
}

/**
 * Relative app path only: one or more `segment/` groups made of unreserved URL characters, optionally followed by a query string. No leading slash (the caller roots the value at `/` before localizing it), no scheme, no authority, no backslash, and no `.` segment — so `..`, `//host`, `https://host` and `\\host` are all rejected.
 */
const RELATIVE_APP_PATH = /^[A-Za-z0-9\-_~]+(?:\/[A-Za-z0-9\-_~]+)*\/?(?:\?[A-Za-z0-9\-_~.=&%[\]]*)?$/;

/** The first segments of a page of one contestant in the Contestant App. */
const CONTESTANT_PAGE = /^contestant\/([^/?]+)\/([^/?]+)(?:[/?]|$)/;

/**
 * Whether a post-login `redirectTo` value names a page of one contestant, as an administrator's link into the Contestant App does.
 *
 * @param redirectTo - The raw value, which may be absent or attacker-supplied.
 * @returns `true` for a valid relative path under a contestant's own pages.
 */
export function namesContestantPage(redirectTo: string | null | undefined): boolean {
  const [, entityType, entityId] = CONTESTANT_PAGE.exec(safeRedirectTarget(redirectTo) ?? '') ?? [];
  return !!entityType && isServedEntityType(entityType) && isCanonicalUuid(entityId);
}

/** The `redirectTo` value of an administrator's way into the project's apps while the public may not open them. */
export const PREVIEW_REDIRECT_TARGET = ROUTE.AppPreview.slice(1);

/**
 * Whether a sign-in page is one an administrator signs in on: a page of the Contestant App's password sign-in, on a host where administrators sign in, reached from a link to one contestant's page or from the preview entry. It is shown while the Contestant App is closed or the apps are under maintenance; anyone else who signs in this way meets the notice after it.
 *
 * @param page - The page's route id, whether administrators sign in on its host, and its `redirectTo` parameter.
 * @returns `true` for such a page.
 */
export function isAdminSignInPage({
  routeId,
  adminsSignInHere,
  redirectTo
}: {
  routeId: string | null;
  adminsSignInHere: boolean;
  redirectTo: string | null | undefined;
}): boolean {
  if (!adminsSignInHere) return false;
  if (routeId !== ROUTE.ContestantAppLogin && routeId !== ROUTE.ContestantAppLoginEmail) return false;
  return namesContestantPage(redirectTo) || safeRedirectTarget(redirectTo) === PREVIEW_REDIRECT_TARGET;
}

/**
 * Validate a post-login `redirectTo` value.
 *
 * @param redirectTo - The raw form value, which may be absent or attacker-supplied.
 * @returns The value when it is a plain relative app path, `undefined` otherwise.
 */
export function safeRedirectTarget(redirectTo: string | null | undefined): string | undefined {
  if (typeof redirectTo !== 'string' || redirectTo === '') return undefined;
  if (!RELATIVE_APP_PATH.test(redirectTo)) return undefined;
  return redirectTo;
}
