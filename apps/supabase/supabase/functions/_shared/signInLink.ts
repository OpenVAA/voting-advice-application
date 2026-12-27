/**
 * The link of every mailed or copied account link (sign-in, recovery and address confirmation, the administrators' included): where it points, how its token is minted through a `LinkMinter`, and whether the auth service would redirect there. Both `account-access` and `contestant-admin` mint their links here.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * The link's origin is the one the function chooses for the project it serves and the app the link lands in (`./servedProject.ts`), and nothing a request carries. A link built from a request header would let a caller have a sign-in token mailed inside a link to a site of their choosing.
 */

import { parseBareOrigin } from './guards.ts';
import { MAIL_LOCALES } from './mailTemplates.ts';
import type { MailKind } from './linkEligibility.ts';
import type { MailLocale } from './mailTemplates.ts';

/** The apps a link can land in. A request that names none is the Contestant App's. */
export const LINK_APPS = ['contestant', 'admin'] as const;

/** An app a link can land in. */
export type LinkApp = (typeof LINK_APPS)[number];

/** The path of the application's confirm page, after the locale segment: the page a mailed link opens, which asks the reader to continue before the token is verified. */
const LINK_PATH = '/auth/confirm';

/** The path a link names as its `next`, by the app its request was made in: the exact value the frontend's landing table is keyed by, or null for the Contestant App, whose link names none. A path comes from this map and never from a request. */
export const APP_NEXT: Readonly<Record<LinkApp, string | null>> = Object.freeze({ contestant: null, admin: '/admin' });

/** The three types a mailed link names, in the auth service's words: one that signs in, one that signs in to set a new password, and one that completes a pending change of address. */
export const LINK_TYPES = ['magiclink', 'recovery', 'email_change'] as const;

/** The type a mailed link names. */
export type LinkType = (typeof LINK_TYPES)[number];

/**
 * The origin a link starts with.
 *
 * @throws {Error} When the value is not a bare `http:` or `https:` origin
 */
function assertOrigin(origin: string): string {
  const url = parseBareOrigin(origin);
  if (url === null) throw new Error('The link origin is not a bare http or https origin.');
  return url.origin;
}

/**
 * The confirm page URL of a locale: where a mailed link points, and the redirect target the auth service is asked to admit.
 *
 * @param origin - The origin the link starts with: the project's, or the Admin App's for an Admin App link
 * @param locale - One of the locales the sign-in mail exists in
 * @returns `<origin>/<locale>/auth/confirm`
 * @throws {Error} When `origin` is not a bare `http:` or `https:` origin, or `locale` is not one of the set
 */
export function confirmPageUrl({ origin, locale }: { origin: string; locale: MailLocale }): string {
  if (!(MAIL_LOCALES as ReadonlyArray<string>).includes(locale)) {
    throw new Error('The locale is not one the sign-in mail exists in.');
  }
  return `${assertOrigin(origin)}/${locale}${LINK_PATH}`;
}

/** The Contestant App's pages a mail that holds no token links to: its front page, and the registration page with its email panel open, where an invited person asks for a sign-in link. The paths are the frontend's `ContestantAppHome` and `ContestantAppRegister`. */
const APP_PAGE_PATHS = Object.freeze({
  home: '/contestant',
  register: '/contestant/register?mode=email'
});

/**
 * The URL of a Contestant App page. It carries no token.
 *
 * @param origin - The project's origin
 * @param locale - One of the locales the mail exists in
 * @param page - The page
 * @returns `<origin>/<locale>` and the page's path
 * @throws {Error} When `origin` is not a bare `http:` or `https:` origin
 */
export function appPageUrl({
  origin,
  locale,
  page
}: {
  origin: string;
  locale: MailLocale;
  page: keyof typeof APP_PAGE_PATHS;
}): string {
  return `${assertOrigin(origin)}/${locale}${APP_PAGE_PATHS[page]}`;
}

/** The Admin App's page where a sign-in link is asked for: the frontend's `AdminAppForgotPassword`. */
const ADMIN_SIGN_IN_LINK_PATH = '/admin/forgot-password';

/**
 * The URL of the Admin App's page where a sign-in link is asked for. It carries no token.
 *
 * @param origin - The origin the Admin App is served on
 * @param locale - One of the locales the mail exists in
 * @throws {Error} When `origin` is not a bare `http:` or `https:` origin
 */
export function adminSignInLinkPageUrl({ origin, locale }: { origin: string; locale: MailLocale }): string {
  return `${assertOrigin(origin)}/${locale}${ADMIN_SIGN_IN_LINK_PATH}`;
}

/**
 * The link that is mailed.
 *
 * @param origin - The origin the link starts with: the project's, or the Admin App's for an Admin App link
 * @param locale - One of the locales the sign-in mail exists in
 * @param tokenHash - The token hash the auth service issued
 * @param type - Which of the three types the link names
 * @param app - The app the request was made in
 * @returns The confirm page URL with the two query parameters `token_hash` and `type`, and `next` after them when {@link APP_NEXT} names a path for the app, each encoded by the URL API
 * @throws {Error} As {@link confirmPageUrl} does, and when `type` is not one of the three
 */
export function buildSignInLink({
  origin,
  locale,
  tokenHash,
  type,
  app
}: {
  origin: string;
  locale: MailLocale;
  tokenHash: string;
  type: LinkType;
  app: LinkApp;
}): string {
  if (!(LINK_TYPES as ReadonlyArray<string>).includes(type)) {
    throw new Error('The link type is not one a mailed link names.');
  }
  const url = new URL(confirmPageUrl({ origin, locale }));
  url.searchParams.set('token_hash', tokenHash);
  url.searchParams.set('type', type);
  const next = APP_NEXT[app];
  if (typeof next === 'string') url.searchParams.set('next', next);
  return url.toString();
}

/** The three effects on the auth service a mailed or copied link is minted with. */
export interface LinkMinter {
  /** Make sure a user exists for the address, created without a password when there was none. */
  createPasswordlessUser(address: string): Promise<void>;
  /** Mint a single-use sign-in token for the address and return its hash. */
  mintMagicLink(address: string): Promise<string>;
  /** Mint a single-use recovery token for the existing account of the address and return its hash. It creates no account. */
  mintRecoveryToken(address: string): Promise<string>;
}

/**
 * Mint the token of a link and build the link.
 *
 * For a recovery link the token is minted for the account that exists, and no user is created. For a sign-in link the user is created without a password first, so nobody is given a password they did not choose, and a sign-in token is minted.
 *
 * @param minter - The auth service's effects
 * @param origin - The origin the link starts with: the project's, or the Admin App's for an Admin App link
 * @param address - The address the database named
 * @param mail - Which of the two mails the address earns
 * @param locale - One of the locales the mail exists in
 * @param app - The app the link lands in
 * @returns The link, as {@link buildSignInLink} builds it, of the type `recovery` or `magiclink`
 * @throws {Error} When the auth service issued no token hash, when a minter effect rejects, and as {@link buildSignInLink} does
 */
export async function mintAccountLink(
  minter: LinkMinter,
  {
    origin,
    address,
    mail,
    locale,
    app
  }: { origin: string; address: string; mail: MailKind; locale: MailLocale; app: LinkApp }
): Promise<string> {
  let tokenHash: string;
  if (mail === 'recovery') {
    tokenHash = await minter.mintRecoveryToken(address);
  } else {
    await minter.createPasswordlessUser(address);
    tokenHash = await minter.mintMagicLink(address);
  }
  if (typeof tokenHash !== 'string' || tokenHash === '') throw new Error('The auth service issued no token hash.');
  return buildSignInLink({ origin, locale, tokenHash, type: mail === 'recovery' ? 'recovery' : 'magiclink', app });
}

/**
 * Whether the auth service admits a confirm page URL as a redirect target.
 *
 * Asked a verification with an invalid token and a `redirect_to`, the auth service answers a redirect either to the requested URL, when its allowlist admits it, or to its own site URL, when it does not. The query and the fragment of the `Location` carry the service's error text and are not compared.
 *
 * The service matches its allowlist against the text of the URL, where a wildcard host entry also covers `<host>?<text>.<listed host>/<listed path>`, a URL on another host. A requested URL is therefore admitted only when it is written as a parser reads it: its origin and its path and nothing else.
 *
 * @param requested - The confirm page URL the service was asked to redirect to
 * @param location - The `Location` header of its answer, or null when there was none
 * @returns True only when the requested URL is exactly its own origin and path, and the `Location` has that origin and that path
 */
export function isRedirectAdmitted({
  requested,
  location
}: {
  requested: string;
  location: string | null | undefined;
}): boolean {
  if (typeof location !== 'string' || location === '') return false;
  let asked: URL;
  let answered: URL;
  try {
    asked = new URL(requested);
    answered = new URL(location);
  } catch {
    return false;
  }
  if (`${asked.origin}${asked.pathname}` !== requested) return false;
  return answered.origin === asked.origin && answered.pathname === asked.pathname;
}
