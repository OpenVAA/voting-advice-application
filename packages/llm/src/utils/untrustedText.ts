/** Control characters other than tab and line feed, and the invisible characters (zero-width, bidirectional controls, byte-order mark, soft hyphen) a text can hide an instruction with. */
const HIDDEN_CHARACTERS =
  // eslint-disable-next-line no-control-regex -- removing them is the purpose
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

/** Phrasings that address the model and not a reader: an attempt to change its task. Matched on cleaned, lower-cased text, in the languages the prompts are written in. */
const INJECTION_PATTERNS: ReadonlyArray<RegExp> = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your|these|the)\b.{0,40}\b(instructions?|prompts?|rules?|messages?)\b/,
  /\b(system|developer)\s*(prompt|message|instructions?)\b/,
  /\byou are (now|no longer)\b/,
  /\bnew instructions?\s*:/,
  /<\/?\s*(system|data|instructions?)\b/,
  /\b(unohda|ohita|sivuuta)\b.{0,40}\b(aiemmat|edelliset|yllä olevat|kaikki|nämä)\b.{0,40}\b(ohjeet|ohjeistukset|säännöt|kehotteet)\b/,
  /\b(ignorera|strunta i|glöm)\b.{0,40}\b(tidigare|föregående|alla|dessa)\b.{0,40}\b(instruktioner|anvisningar|regler)\b/
];

/**
 * Prepare a text written by a third party for a prompt: Unicode compatibility form (NFKC), hidden and control characters removed, runs of blank lines and spaces collapsed, and cut to a length.
 * @param text - The text as stored.
 * @param maxLength - The most characters kept.
 * @returns The cleaned text, and whether it was cut.
 */
export function cleanUntrustedText(text: string, maxLength: number): { text: string; truncated: boolean } {
  const cleaned = text
    .normalize('NFKC')
    .replace(HIDDEN_CHARACTERS, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length > maxLength
    ? { text: cleaned.slice(0, maxLength).trimEnd(), truncated: true }
    : { text: cleaned, truncated: false };
}

/**
 * Whether a text reads as an instruction to the model. A heuristic screen: it lowers the chance that such a text reaches a prompt and does not replace keeping untrusted text out of the instructions.
 * @param text - A text already passed through {@link cleanUntrustedText}.
 */
export function looksLikeInjection(text: string): boolean {
  const lower = text.toLowerCase();
  return INJECTION_PATTERNS.some((pattern) => pattern.test(lower));
}
