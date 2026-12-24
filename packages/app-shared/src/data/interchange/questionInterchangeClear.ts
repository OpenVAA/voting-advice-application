/**
 * The clear token and the table form's cell escape.
 *
 * **The clear token** is `#CLEAR`: exact and case-sensitive, and the same string in every carrier, a CSV or XLSX cell or a JSON string value. Where it may stand and what it clears is decided by the import's patch reading; a document read whole (a dev-seed template, a JSON backup) has nothing to clear and refuses it. A value that is the token apart from case or surrounding spaces is a near miss and an error, never a text.
 *
 * **The cell escape** neutralises spreadsheet formulas in a written table and keeps the round trip exact. On write, a text matching `/^'*(?:[=+\-@\t\r]|#CLEAR$)/` gets one leading `'`; on read, a text matching `/^'+(?:[=+\-@\t\r]|#CLEAR$)/` loses one. Every other text is untouched. The rule is a bijection, so export followed by import is the identity, including texts that already start with `'` and a stored text equal to the token, which is written as `'#CLEAR` and read back as text.
 */

/** The value that clears a stored value in an import. */
export const QUESTION_INTERCHANGE_CLEAR_TOKEN = '#CLEAR' as const;

/** The type of {@link QUESTION_INTERCHANGE_CLEAR_TOKEN}. */
export type ClearToken = typeof QUESTION_INTERCHANGE_CLEAR_TOKEN;

/** A text the writer prefixes with one apostrophe. */
const NEEDS_ESCAPE = /^'*(?:[=+\-@\t\r]|#CLEAR$)/;

/** A text the reader strips one apostrophe from. */
const ESCAPED = /^'+(?:[=+\-@\t\r]|#CLEAR$)/;

/**
 * Whether a value is exactly the clear token.
 * @param value - Any value.
 */
export function isClearToken(value: unknown): value is ClearToken {
  return value === QUESTION_INTERCHANGE_CLEAR_TOKEN;
}

/**
 * Whether a text is the clear token apart from case or surrounding whitespace, such as `#clear` or `#CLEAR `. The token itself is not a near miss.
 * @param value - A cell or string value.
 */
export function isNearClearToken(value: string): boolean {
  return value !== QUESTION_INTERCHANGE_CLEAR_TOKEN && value.trim().toUpperCase() === QUESTION_INTERCHANGE_CLEAR_TOKEN;
}

/**
 * Escape a text for a written table cell: one leading `'` when it starts with a formula trigger (`=`, `+`, `-`, `@`, tab, CR) after any apostrophes, or is the clear token after any apostrophes.
 * @param text - The stored text.
 * @returns The cell text; {@link restoreCell} returns the stored text from it.
 */
export function neutraliseCell(text: string): string {
  return NEEDS_ESCAPE.test(text) ? `'${text}` : text;
}

/**
 * Undo {@link neutraliseCell}: remove one leading `'` from a cell that the writer would have escaped.
 * @param text - The cell text.
 * @returns The stored text.
 */
export function restoreCell(text: string): string {
  return ESCAPED.test(text) ? text.slice(1) : text;
}
