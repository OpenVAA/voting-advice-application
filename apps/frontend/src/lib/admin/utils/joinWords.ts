/**
 * Words in one phrase, joined as the language joins a list, such as `a, b and c`.
 * @param words - The words.
 * @param locale - The language of the interface.
 */
export function joinWords(words: ReadonlyArray<string>, locale: string): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(words);
}
