/**
 * The placeholders of a mass mail's texts: their substitution, and their values in the one language a mail is written in.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. `massMail.ts` renders a mailing's templates through it.
 */

import { isPlainObject } from './guards.ts';

/**
 * The placeholder pattern.
 *
 * THE CAPTURED KEY IS LOOKED UP FLAT, so a key containing a dot is one key whose text contains a dot -- not a path into a nested object. `private.mailing_variables` in `apps/supabase/supabase/schema/521-admin-mailing-rpcs.sql` is the producer, and it emits its keys already dotted (`candidate.first_name`, `organization.name`, `nomination.constituency.name`), built with `jsonb_build_object` into a single flat JSONB object with no nesting anywhere in it. Resolving the `(?:\.\w+)*` group as a traversal would therefore find nothing and break every placeholder in the product, which is why the lookup stays flat.
 *
 * The `\s*` on each side of the capture lets a template write `{{ name }}` as well as `{{name}}` without widening what the capture accepts, so a template written without spaces keeps its meaning. The `\s*` sits OUTSIDE the capture on purpose: `{{ candidate . first_name }}` is still not a placeholder, because the key must be contiguous.
 *
 * `\w+` requires at least one character, so `{{}}` and `{{ }}` are not placeholders and pass through untouched.
 */
export const PLACEHOLDER_PATTERN = /\{\{\s*(\w+(?:\.\w+)*)\s*\}\}/g;

/**
 * Replace every `{{ key }}` placeholder in `text` with its value from `vars`.
 *
 * A key absent from `vars` leaves its placeholder in the output exactly as written, braces and all, so a missing value is seen rather than silently lost.
 *
 * Substitution does not recurse. `String.prototype.replace` never re-scans what it inserted, so a value that itself looks like a placeholder is inserted as inert text -- which matters because values arrive from the database rather than from the template author.
 *
 * @param text - The template text, normally a subject line or a message body
 * @param vars - The flat variable map, one text per key
 * @returns The text with every known placeholder replaced and every unknown one left as written
 */
export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER_PATTERN, (matched, key: string) => vars[key] ?? matched);
}

/** One template: the subject and the body of a mail in one language. */
export interface MailTemplate {
  subject: string;
  body: string;
}

/** The variables `text` uses, each in `locale`; null when one the recipient has is missing in it. */
export function varsInLocale(
  text: string,
  variables: Readonly<Record<string, unknown>>,
  locale: string
): Record<string, string> | null {
  const vars: Record<string, string> = {};
  for (const [, key] of text.matchAll(PLACEHOLDER_PATTERN)) {
    if (!Object.hasOwn(variables, key)) continue;
    const value = textInLocale(variables[key], locale);
    if (value === undefined) return null;
    vars[key] = value;
  }
  return vars;
}

/** A name's text in the language of `locale`: under the locale itself, else its bare language, else another region of it, as the application's pages match them (`matchLocale` in `@openvaa/core`). A plain string is the text of every language, and a blank text is none. */
export function textInLocale(name: unknown, locale: string): string | undefined {
  if (typeof name === 'string') return name;
  if (!isPlainObject(name)) return undefined;
  const texts = Object.entries(name)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== '')
    .map(([key, text]) => ({ key: key.toLowerCase(), text }));
  const wanted = locale.toLowerCase();
  const [language] = wanted.split('-');
  const found =
    texts.find(({ key }) => key === wanted) ??
    texts.find(({ key }) => key === language) ??
    texts.find(({ key }) => key.startsWith(`${language}-`));
  return found?.text;
}
