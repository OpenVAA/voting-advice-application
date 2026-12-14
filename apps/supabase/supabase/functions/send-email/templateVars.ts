/**
 * Template placeholder substitution for transactional email.
 *
 * Pure functions extracted from the send-email Edge Function for testability. This module has no Deno imports, no URL imports and no reference to the Deno global, so it can be imported by both the Edge Function and vitest.
 *
 * Used by one function only, so it lives in that function's directory rather than in `functions/_shared/`.
 */

/**
 * The placeholder pattern.
 *
 * THE CAPTURED KEY IS LOOKED UP FLAT, so a key containing a dot is one key whose text contains a dot -- not a path into a nested object. `public.resolve_email_variables` in `apps/supabase/supabase/schema/502-email-helpers.sql` is the producer, and it emits its keys already dotted (`candidate.first_name`, `organization.name`, `nomination.constituency.name`), built with `jsonb_build_object` into a single flat JSONB object with no nesting anywhere in it. Resolving the `(?:\.\w+)*` group as a traversal would therefore find nothing and break every placeholder in the product, which is why decision D-D4 rejected that option and kept the lookup flat.
 *
 * The only change from the expression this replaced is the `\s*` on each side of the capture, which is what lets a template write `{{ name }}` as well as `{{name}}` (REVIEW-EDGE-03). The capture itself is byte-identical to the previous one, so no existing template changes meaning. The `\s*` sits OUTSIDE the capture on purpose: `{{ candidate . first_name }}` is still not a placeholder, because the key must be contiguous.
 *
 * `\w+` requires at least one character, so `{{}}` and `{{ }}` are not placeholders and pass through untouched.
 */
const PLACEHOLDER_PATTERN = /\{\{\s*(\w+(?:\.\w+)*)\s*\}\}/g;

/**
 * Replace every `{{ key }}` placeholder in `text` with its value from `vars`.
 *
 * A key absent from `vars` leaves its placeholder in the output exactly as written, braces and all. That pass-through is deliberate rather than a gap: `resolve_email_variables` returns an empty variables object for a recipient who holds neither a candidate nor a party role, so a template rendered for such a recipient would otherwise silently lose its text.
 *
 * Substitution does not recurse. `String.prototype.replace` never re-scans what it inserted, so a value that itself looks like a placeholder is inserted as inert text -- which matters because values arrive from the database rather than from the template author.
 *
 * @param text - The template text, normally a subject line or a message body
 * @param vars - The flat variable map, normally one recipient's `variables` object
 * @returns The text with every known placeholder replaced and every unknown one left as written
 */
export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER_PATTERN, (matched, key: string) => vars[key] ?? matched);
}

/**
 * Escape the five characters HTML gives meaning to, so a value is inserted into markup as text.
 *
 * @param value - Any string, normally a variable value that originated in the database
 * @returns The value with `&`, `<`, `>`, `"` and `'` replaced by their character references
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render `text` for the HTML part of a message: identical to {@link renderTemplate}, except every substituted VALUE is HTML-escaped first.
 *
 * The template is the operator's own markup and is left as written; the values are not the operator's. Entity names reach `resolve_email_variables` from rows an entity editor writes, so an unescaped name such as `<a href=...>` would be injected into every message sent under the deployment's SMTP identity (162-REVIEW WR-02). The plain-text part keeps {@link renderTemplate}, where escaping would only corrupt the text.
 *
 * @param text - The template text for the HTML part
 * @param vars - The flat variable map, normally one recipient's `variables` object
 * @returns The text with every known placeholder replaced by its escaped value and every unknown one left as written
 */
export function renderTemplateHtml(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER_PATTERN, (matched, key: string) =>
    typeof vars[key] === 'string' ? escapeHtml(vars[key]) : matched
  );
}

/**
 * Choose the locale of the template a recipient is sent.
 *
 * The recipient's own locale when the caller sent a template for it, else the project's default locale when the caller sent a template for that, else the first template the caller sent. A value counts only when it is a string that is literally one of `available`, so a prototype member name such as `constructor` is never picked unless the caller sent a template under that key.
 *
 * @param opts.preferred - The recipient's locale, as `resolve_email_variables` answers it in `preferred_locale`
 * @param opts.projectDefault - The project's default locale, as `resolve_email_variables` answers it in `default_locale`
 * @param opts.available - The locales the caller sent templates for, in the order sent; never empty
 * @returns The locale whose template the recipient is sent
 */
export function pickTemplateLocale({
  preferred,
  projectDefault,
  available
}: {
  preferred: unknown;
  projectDefault: unknown;
  available: ReadonlyArray<string>;
}): string {
  if (typeof preferred === 'string' && available.includes(preferred)) return preferred;
  if (typeof projectDefault === 'string' && available.includes(projectDefault)) return projectDefault;
  return available[0];
}
