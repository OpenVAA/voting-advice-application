/**
 * Type guards and small readers for values read from a request, a database answer, stored metadata or the configuration.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function imports it by relative path (`../_shared/guards.ts`).
 */

/** A uuid in its canonical textual form, of any case. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether a value is a uuid string: 32 hexadecimal digits in the groups 8-4-4-4-12, of any case.
 *
 * @param value - The value, of any type
 * @returns True only for a string of exactly that shape
 */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/**
 * Whether a value is an object that is neither null nor an array.
 *
 * @param value - The value, of any type
 * @returns True for any non-null, non-array object
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The marker {@link optional} answers for a field that is present and not acceptable. */
export const MALFORMED: unique symbol = Symbol('malformed');

/**
 * Whether a value is absent from a request: undefined or null.
 *
 * @param value - The value, of any type
 * @returns True for undefined and null only
 */
export function isAbsent(value: unknown): value is undefined | null {
  return value === undefined || value === null;
}

/**
 * Read an optional field.
 *
 * @param value - The field's value, of any type
 * @param accepts - The guard a present value must pass
 * @returns Null when the field is absent, the value when `accepts` admits it, and {@link MALFORMED} when it is present and is not admitted
 */
export function optional<TValue extends string>(
  value: unknown,
  accepts: (candidate: unknown) => candidate is TValue
): TValue | null | typeof MALFORMED {
  if (isAbsent(value)) return null;
  return accepts(value) ? value : MALFORMED;
}

/** The longest address, in characters, after trimming. */
export const EMAIL_MAX_LENGTH = 254;

/**
 * An email address as a request names one, trimmed and lower-cased.
 *
 * @param value - The value, of any type
 * @returns The address trimmed and lower-cased, or null unless it is a string with exactly one `@`, text on both sides, no white space and at most {@link EMAIL_MAX_LENGTH} characters
 */
export function normalizedEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length === 0 || email.length > EMAIL_MAX_LENGTH || /\s/.test(email)) return null;
  const parts = email.split('@');
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null;
  return email;
}

/**
 * Whether a value is one address with nothing around it: one `@` with text on each side, and no white space, angle bracket, quote or comma, so neither a display name nor a list. It does not validate the address.
 *
 * @param value - The value, of any type
 * @returns True only for a string of that shape
 */
export function isBareAddress(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@<>",]+@[^\s@<>",]+$/.test(value);
}

/**
 * The URL of a bare `http:` or `https:` origin.
 *
 * @param value - The configured value
 * @returns The parsed URL, or null when the value is not a URL, is of another scheme, or carries credentials, a path other than `/`, a query or a fragment
 */
export function parseBareOrigin(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return null;
  return url;
}

const BEARER = /^Bearer ([^\s]+)$/i;

/**
 * The token of an `Authorization` header.
 *
 * @param header - The header's value, or null when the request carried none
 * @returns The token of a `Bearer` header with exactly one token, and null for anything else
 */
export function bearerToken(header: string | null | undefined): string | null {
  if (typeof header !== 'string') return null;
  return BEARER.exec(header)?.[1] ?? null;
}

/**
 * Whether an access token was issued to a connected program, a program that a user lets act for them, and not to the user's own sign-in. The auth service names the program in the token's `client_id`.
 *
 * It only reads the token and does not verify it: the caller asks the auth service whether it accepts the token.
 *
 * @param token - The access token
 * @returns True when the token names a program, and false for a string that is not a token
 */
export function isProgramToken(token: string): boolean {
  try {
    const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const claims: unknown = JSON.parse(atob(payload));
    return isPlainObject(claims) && !isAbsent(claims.client_id);
  } catch {
    return false;
  }
}
