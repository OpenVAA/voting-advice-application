/**
 * The HTML escaping of every value the account mails insert into markup.
 *
 * A pure function with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. It is a module of its own so that `mailTemplates.ts` and `mailBranding.ts` share one implementation without importing each other.
 */

/**
 * Escape the five characters HTML gives meaning to, so a value is inserted into markup as text, in an element or in a quoted attribute.
 *
 * @param value - The text to insert
 * @returns The text with `&`, `<`, `>`, `"` and `'` replaced by character references
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
