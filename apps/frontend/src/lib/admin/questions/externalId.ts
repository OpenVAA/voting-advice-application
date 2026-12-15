/**
 * The external ids a category, a question or a choice created in the admin app is given, so it can be referenced from an interchange document.
 */

/** The shape of a generated category external id: `category-` and ten base-36 characters. It never looks like a uuid, which the interchange format refuses as a reference. */
export const CATEGORY_EXTERNAL_ID_PATTERN = /^category-[0-9a-z]{10}$/;

/** The shape of a generated question external id: `question-` and ten base-36 characters. It never looks like a uuid. */
export const QUESTION_EXTERNAL_ID_PATTERN = /^question-[0-9a-z]{10}$/;

/** The base-36 digits a generated id draws from. */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** The number of random characters after the prefix of a category or question external id. */
const RANDOM_LENGTH = 10;

/**
 * A new external id for a category, drawn from the Web Crypto random source, which needs no secure context.
 * @returns An id matching {@link CATEGORY_EXTERNAL_ID_PATTERN}.
 */
export function generateCategoryExternalId(): string {
  return randomId('category-', RANDOM_LENGTH);
}

/**
 * A new external id for a question, drawn from the Web Crypto random source.
 * @returns An id matching {@link QUESTION_EXTERNAL_ID_PATTERN}.
 */
export function generateQuestionExternalId(): string {
  return randomId('question-', RANDOM_LENGTH);
}

/**
 * A prefix followed by random base-36 characters, each equally likely: a byte at or above the largest multiple of 36 is drawn again.
 * @param prefix - The text the id starts with.
 * @param length - The number of random characters.
 * @returns The id.
 */
export function randomId(prefix: string, length: number): string {
  const limit = 256 - (256 % DIGITS.length);
  let id = prefix;
  while (id.length < prefix.length + length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte >= limit) continue;
      id += DIGITS[byte % DIGITS.length];
      if (id.length === prefix.length + length) break;
    }
  }
  return id;
}
