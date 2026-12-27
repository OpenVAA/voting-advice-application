/**
 * Capitalize the first letter of a string.
 * @param text - The string.
 * @param locale - The language whose rules apply. @defaultValue the environment's own
 */
export function ucFirst(text: string, locale?: string) {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
