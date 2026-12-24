/**
 * The HTML escaping shared by every function that builds mail markup. A pure module with no Deno or URL imports, so vitest can import it, and separate from `mailTemplates.ts` so that `mailBranding.ts`, which that module imports, can use it without an import cycle.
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
