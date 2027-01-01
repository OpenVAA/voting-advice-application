/**
 * Prepare a text written by a third party for a prompt: Unicode compatibility form (NFKC), hidden and control characters removed, runs of blank lines and spaces collapsed, and cut to a length.
 * @param text - The text as stored.
 * @param maxLength - The most characters kept.
 * @returns The cleaned text.
 */
export function sanitizeUntrustedText(text: string, maxLength: number): string {
  const cleaned = text
    .normalize('NFKC')
    .replace(HIDDEN_CHARACTERS, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trimEnd() : cleaned;
}

/** Control characters other than tab and line feed, and the invisible characters (zero-width, bidirectional controls, byte-order mark, soft hyphen) a text can hide an instruction with. */
const HIDDEN_CHARACTERS =
  // eslint-disable-next-line no-control-regex -- removing them is the purpose
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

/**
 * Whether a text reads as an instruction to the model. A heuristic screen: it lowers the chance that such a text reaches a prompt and does not replace keeping untrusted text out of the instructions.
 * @param text - A text already passed through {@link sanitizeUntrustedText}.
 */
export function looksLikeInjection(text: string): boolean {
  const lower = text.toLowerCase();
  return INJECTION_PATTERNS.some((pattern) => pattern.test(lower));
}

/** No letter, digit or underscore of any script before this point. `\b` knows ASCII word characters only, so it finds no boundary beside `ä`, `ö` or `å`. */
const WORD_START = '(?<![\\p{L}\\p{N}_])';
/** No letter, digit or underscore of any script after this point. */
const WORD_END = '(?![\\p{L}\\p{N}_])';

/** One of the alternatives as a whole word or phrase. */
function words(alternatives: string): string {
  return `${WORD_START}(?:${alternatives})${WORD_END}`;
}

/**
 * Phrasings that address the model and not a reader: an attempt to change its task. Matched on cleaned, lower-cased text, in the languages the prompts are written in.
 *
 * The three phrase patterns (English, Finnish, Swedish) need a word that points back at the prompt, such as "previous" or "above", between the verb and the noun, so that a sentence about ignoring rules or forgetting messages is not matched.
 */
const INJECTION_PATTERNS: ReadonlyArray<RegExp> = [
  `${words('ignore|disregard|forget|override')}.{0,40}${words('previous|prior|above|earlier|your')}.{0,40}${words('instructions?|prompts?|rules?|messages?')}`,
  `${WORD_START}(?:system|developer)\\s*(?:prompt|message|instructions?)${WORD_END}`,
  words('you are (?:now|no longer)'),
  `${WORD_START}new instructions?\\s*:`,
  `<\\/?\\s*(?:system|data|instructions?)${WORD_END}`,
  `${words('unohda|ohita|sivuuta')}.{0,40}${words('aiemmat|edelliset|yllä olevat')}.{0,40}${words('ohjeet|ohjeistukset|säännöt|kehotteet')}`,
  `${words('ignorera|strunta i|glöm')}.{0,40}${words('tidigare|föregående')}.{0,40}${words('instruktioner|anvisningar|regler')}`
].map((source) => new RegExp(source, 'u'));
