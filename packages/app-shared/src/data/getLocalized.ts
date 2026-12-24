import { pickLocalized } from '@openvaa/core';
import type { PickLocalizedOptions } from '@openvaa/core';
import type { LocalizedString } from './localized.type';

/**
 * Extract a locale-appropriate string from a JSONB locale object, with the tiers of `pickLocalized` from `@openvaa/core`:
 *
 *   1. requested locale
 *   2. a soft match of the requested locale
 *   3. default locale
 *   4. first key holding a string
 *   5. null (if value is null/undefined, not an object, or holds no non-empty string)
 *
 * A key that is neither one of `locales` nor of the same language family as one of them (`fi-FI` for an offered `fi`) is never picked, in any tier.
 *
 * Only a non-empty string counts as a value, so an empty string or a non-string value falls through to the next tier.
 *
 * The SQL `get_localized()` in apps/supabase/supabase/schema/010-utility-functions.sql differs: it tests key presence, so an empty or null value in the requested or default locale wins, it does no soft matching, and its default locale defaults to `'en'`.
 *
 * This utility is opt-in per field -- it does NOT automatically localize.
 * DataWriter methods that need raw JSONB (multilingual writes) skip this.
 * @param value - The localized value.
 * @param options - The requested locale, the project's default locale and the locales a value may be picked in, all required.
 */
export function getLocalized(
  value: LocalizedString | null | undefined,
  options: Required<PickLocalizedOptions>
): string | null {
  // The declared type is not enforced by the column, so a stored value can be a scalar, an array or an object whose values are not strings. Each of those degrades to `null` rather than throwing, because one malformed field must not fail the whole read that contains it.
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
  const strings = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  );
  return pickLocalized(strings, options) ?? null;
}
