/**
 * Whether a raw environment value counts as unset. An empty or whitespace-only value does, because the application's own readers turn an unset variable into `''`.
 *
 * @param raw - The raw value, typed `unknown` because the process environment can hand over a non-string.
 * @returns `true` when the value is not a string or holds nothing but whitespace.
 */
export function isUnset(raw: unknown): boolean {
  // `typeof`, not a nullish check: a non-string reaching `.trim()` would throw.
  return typeof raw !== 'string' || raw.trim() === '';
}
