/**
 * Prepare a text for searching: trimmed, in lower case and without diacritics, so that `aland` finds `Åland`.
 * @param text - The text, an option's or a query's.
 * @returns The key to compare with another text's key.
 */
export function toSearchKey(text: string): string {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}
