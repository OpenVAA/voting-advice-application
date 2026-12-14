/**
 * The external id a category created in the admin app is given, so it can be referenced from an interchange document.
 */

/** The shape of a generated category external id: `category-` and ten base-36 characters. It never looks like a uuid, which the interchange format refuses as a reference. */
export const CATEGORY_EXTERNAL_ID_PATTERN = /^category-[0-9a-z]{10}$/;

/** The base-36 digits a generated id draws from. */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** The number of random characters after the prefix. */
const RANDOM_LENGTH = 10;

/**
 * A new external id for a category, drawn from the Web Crypto random source, which needs no secure context.
 * @returns An id matching {@link CATEGORY_EXTERNAL_ID_PATTERN}.
 */
export function generateCategoryExternalId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
  return `category-${Array.from(bytes, (byte) => DIGITS[byte % DIGITS.length]).join('')}`;
}
