/**
 * Type guards for values read from a request body, a database answer or stored metadata.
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
