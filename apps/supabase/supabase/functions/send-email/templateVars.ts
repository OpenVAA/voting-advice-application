/**
 * Template placeholder substitution for transactional email, and the choice of the one language a recipient's mail is written in.
 *
 * Pure functions extracted from the send-email Edge Function for testability. This module has no Deno imports, no URL imports and no reference to the Deno global, so it can be imported by both the Edge Function and vitest.
 *
 * Used by one function only, so it lives in that function's directory rather than in `functions/_shared/`.
 */

import { isPlainObject } from '../_shared/guards.ts';
import { escapeHtml } from '../_shared/mailTemplates.ts';

/**
 * The placeholder pattern.
 *
 * THE CAPTURED KEY IS LOOKED UP FLAT, so a key containing a dot is one key whose text contains a dot -- not a path into a nested object. `public.resolve_email_variables` in `apps/supabase/supabase/schema/502-email-helpers.sql` is the producer, and it emits its keys already dotted (`candidate.first_name`, `organization.name`, `nomination.constituency.name`), built with `jsonb_build_object` into a single flat JSONB object with no nesting anywhere in it. Resolving the `(?:\.\w+)*` group as a traversal would therefore find nothing and break every placeholder in the product, which is why the lookup stays flat.
 *
 * The `\s*` on each side of the capture lets a template write `{{ name }}` as well as `{{name}}` without widening what the capture accepts, so a template written without spaces keeps its meaning. The `\s*` sits OUTSIDE the capture on purpose: `{{ candidate . first_name }}` is still not a placeholder, because the key must be contiguous.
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
 * @param vars - The flat variable map, one text per key
 * @returns The text with every known placeholder replaced and every unknown one left as written
 */
export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER_PATTERN, (matched, key: string) => vars[key] ?? matched);
}

/**
 * Render `text` for the HTML part of a message: identical to {@link renderTemplate}, except every substituted VALUE is HTML-escaped first.
 *
 * The template is the operator's own markup and is left as written; the values are not the operator's. Entity names reach `resolve_email_variables` from rows an entity editor writes, so an unescaped name such as `<a href=...>` would be injected into every message sent under the deployment's SMTP identity. The plain-text part keeps {@link renderTemplate}, where escaping would only corrupt the text.
 *
 * @param text - The template text for the HTML part
 * @param vars - The flat variable map, one text per key
 * @returns The text with every known placeholder replaced by its escaped value and every unknown one left as written
 */
export function renderTemplateHtml(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER_PATTERN, (matched, key: string) =>
    typeof vars[key] === 'string' ? escapeHtml(vars[key]) : matched
  );
}

/** One template: the subject and the body of a mail in one language. */
export interface MailTemplate {
  subject: string;
  body: string;
}

/** A mail rendered in one language. */
export interface RenderedInOneLanguage {
  /** The locale the mail is written in. */
  locale: string;
  subject: string;
  text: string;
  /** The HTML part, with every substituted value escaped. */
  html: string;
}

/**
 * Render a recipient's mail in one language throughout, the template and every name in it alike.
 *
 * The language is the recipient's preferred locale when the caller sent a template in it and every name the template uses exists in it, else the project's default locale under the same two conditions. No third language is tried, so a mail never mixes languages and never uses one the project does not offer.
 *
 * A name is missing only when the recipient has the row it names, that is, when `variables` holds its key, and the row has no text in the language. A placeholder whose key `variables` does not hold is left as written.
 *
 * @param opts.preferred - The recipient's locale, as `resolve_email_variables` answers it in `preferred_locale`
 * @param opts.projectDefault - The project's default locale, as `resolve_email_variables` answers it in `default_locale`
 * @param opts.templates - The templates the caller sent, by locale
 * @param opts.variables - The recipient's variables, as `resolve_email_variables` answers them: a string for a name of every language, an object of locale to text for a localized one
 * @returns The rendered mail, or null when neither language gives a complete one
 */
export function renderInOneLanguage({
  preferred,
  projectDefault,
  templates,
  variables
}: {
  preferred: string;
  projectDefault: string;
  templates: Readonly<Record<string, MailTemplate>>;
  variables: Readonly<Record<string, unknown>>;
}): RenderedInOneLanguage | null {
  for (const locale of [preferred, projectDefault]) {
    if (!Object.hasOwn(templates, locale)) continue;
    const { subject, body } = templates[locale];
    const vars = varsInLocale(`${subject}\n${body}`, variables, locale);
    if (vars === null) continue;
    return {
      locale,
      subject: renderTemplate(subject, vars),
      text: renderTemplate(body, vars),
      html: renderTemplateHtml(body, vars)
    };
  }
  return null;
}

/** The variables `text` uses, each in `locale`; null when one the recipient has is missing in it. */
function varsInLocale(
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
function textInLocale(name: unknown, locale: string): string | undefined {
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
