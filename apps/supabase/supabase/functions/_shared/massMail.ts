/**
 * The mail an administrator writes to many contestants: the variables it can name, what keeps its texts from being sent, and one recipient's rendered copy.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. `contestant-admin` previews and starts a mailing with it and `mass-mail` sends it, so what is previewed is what is sent.
 */

import { escapeHtml } from './escapeHtml.ts';
import { isPlainObject } from './guards.ts';
import { DEFAULT_APP_NAMES, isMailLocale } from './mailTemplates.ts';
import { appPageUrl } from './signInLink.ts';
import { PLACEHOLDER_PATTERN, renderTemplate, varsInLocale } from './templateVars.ts';
import type { MailSettings, RenderedMail } from './mailTemplates.ts';
import type { MailTemplate } from './templateVars.ts';

/** The variables a mail to each type of contestant can name. `public.admin_mailing_audience` answers the first ones; the last three are added here. */
export const MASS_MAIL_VARIABLES = Object.freeze({
  candidate: [
    'candidate.first_name',
    'candidate.last_name',
    'organization.name',
    'nomination.election.name',
    'nomination.constituency.name',
    'account.email',
    'app.name',
    'app.url'
  ],
  organization: [
    'organization.name',
    'nomination.election.name',
    'nomination.constituency.name',
    'account.email',
    'app.name',
    'app.url'
  ]
} as const);

/** The variables only a recipient with an account has. */
export const ACCOUNT_VARIABLES: ReadonlyArray<string> = ['account.email'];

/** The type of contestant a mailing goes to. */
export type MassMailEntityType = keyof typeof MASS_MAIL_VARIABLES;

/** The mails to many a project can send in 24 hours when the deployment sets no `MASS_MAIL_DAILY_LIMIT`. */
export const DEFAULT_DAILY_LIMIT = 10000;

/**
 * The deployment's daily limit.
 *
 * @param value - `MASS_MAIL_DAILY_LIMIT` as read
 * @returns The value when it is a whole number of at least 1, else {@link DEFAULT_DAILY_LIMIT}
 */
export function dailyLimit(value: string | undefined): number {
  const limit = /^[1-9][0-9]{0,8}$/.test(value?.trim() ?? '') ? Number(value) : DEFAULT_DAILY_LIMIT;
  return limit;
}

/** One recipient, as `public.admin_mailing_audience` and `public.mailing_claim` answer them. */
export interface MassMailRecipient {
  /** The hash of the address, which names the recipient. */
  key: string;
  email: string;
  entityId: string;
  hasAccount: boolean;
  /** The recipient's stored language when the project offers it, else the project's default. */
  preferredLocale: string;
  /** A text, or an object of locale to text, by variable. */
  variables: Record<string, unknown>;
}

/**
 * Read a list of recipients from the database's answer.
 *
 * @param value - The answer's `recipients`
 * @returns The recipients, or null when the list or an entry is of another shape
 */
export function massMailRecipients(value: unknown): Array<MassMailRecipient> | null {
  if (!Array.isArray(value)) return null;
  const recipients = new Array<MassMailRecipient>();
  for (const entry of value) {
    if (!isPlainObject(entry) || !isPlainObject(entry.variables)) return null;
    const { key, email, entity_id: entityId, has_account: hasAccount, preferred_locale: preferredLocale } = entry;
    if (typeof key !== 'string' || typeof email !== 'string' || email === '' || typeof entityId !== 'string')
      return null;
    if (typeof hasAccount !== 'boolean' || typeof preferredLocale !== 'string') return null;
    recipients.push({ key, email, entityId, hasAccount, preferredLocale, variables: entry.variables });
  }
  return recipients;
}

/**
 * Read a mailing's templates, leaving out a language in which nothing is written.
 *
 * @param value - The stored templates, by locale
 * @returns The templates; a part that is not text reads as empty
 */
export function massMailTemplates(value: unknown): Record<string, MailTemplate> {
  const templates: Record<string, MailTemplate> = {};
  for (const [locale, template] of Object.entries(isPlainObject(value) ? value : {})) {
    if (!isPlainObject(template)) continue;
    const subject = typeof template.subject === 'string' ? template.subject.trim() : '';
    const body = typeof template.body === 'string' ? template.body.trim().replace(/\r\n?/g, '\n') : '';
    if (subject !== '' || body !== '') templates[locale] = { subject, body };
  }
  return templates;
}

/** What keeps a mailing from being sent as it is written: no text in the project's default language, a language with a subject or a body alone, a variable that does not exist, or one that needs an account in a group where someone has none. */
export type MassMailProblem =
  | { code: 'default-missing'; locale: string }
  | { code: 'half-written'; locale: string }
  | { code: 'unknown-variable'; locale: string; variable: string }
  | { code: 'needs-account'; locale: string; variable: string };

/**
 * What keeps the texts from being sent.
 *
 * @param templates - The templates, from {@link massMailTemplates}
 * @param entityType - The type of contestant the mailing goes to
 * @param defaultLocale - The project's default locale, which every recipient's mail falls back to
 * @param everyoneHasAccount - Whether every recipient has an account
 * @returns The problems, none when the mailing can be sent
 */
export function massMailProblems({
  templates,
  entityType,
  defaultLocale,
  everyoneHasAccount
}: {
  templates: Readonly<Record<string, MailTemplate>>;
  entityType: MassMailEntityType;
  defaultLocale: string;
  everyoneHasAccount: boolean;
}): Array<MassMailProblem> {
  const problems = new Array<MassMailProblem>();
  if (!Object.hasOwn(templates, defaultLocale)) problems.push({ code: 'default-missing', locale: defaultLocale });
  const known: ReadonlyArray<string> = MASS_MAIL_VARIABLES[entityType];
  for (const [locale, { subject, body }] of Object.entries(templates)) {
    if (subject === '' || body === '') problems.push({ code: 'half-written', locale });
    const text = `${subject}\n${body}`;
    for (const variable of usedVariables(text)) {
      if (!known.includes(variable)) problems.push({ code: 'unknown-variable', locale, variable });
      else if (!everyoneHasAccount && ACCOUNT_VARIABLES.includes(variable))
        problems.push({ code: 'needs-account', locale, variable });
    }
    // What is left of a pair of braces that is no placeholder, such as one with a space in its name.
    const [broken] = text.replace(PLACEHOLDER_PATTERN, '').match(/\{\{[^\n}]{0,40}\}{0,2}/) ?? [];
    if (broken !== undefined) problems.push({ code: 'unknown-variable', locale, variable: broken });
  }
  return problems;
}

/**
 * Render one recipient's copy, in one language throughout: the recipient's own when the mail is written in it and everything it names exists in it, else the project's default language under the same conditions.
 *
 * The body is plain text. The HTML part is made from it: its paragraphs and lines, every value escaped, and a link where the text holds a web address or `app.url`. An address inside any other value stays text, since contestants write those values.
 *
 * `app.url` is the page the recipient starts from: the Contestant App for one with an account, and the page that sends a sign-in link for one invited by email.
 *
 * @param recipient - The recipient
 * @param templates - The templates, from {@link massMailTemplates}
 * @param defaultLocale - The project's default locale
 * @param settings - The project's mail settings, for the app's name
 * @param origin - The project's origin
 * @returns The mail, or null when neither language gives a complete one, which is not sent
 */
export function renderMassMail({
  recipient,
  templates,
  defaultLocale,
  settings,
  origin
}: {
  recipient: MassMailRecipient;
  templates: Readonly<Record<string, MailTemplate>>;
  defaultLocale: string;
  settings: MailSettings;
  origin: string;
}): RenderedMail | null {
  for (const locale of new Set([recipient.preferredLocale, defaultLocale])) {
    if (!isMailLocale(locale) || !Object.hasOwn(templates, locale)) continue;
    const { subject, body } = templates[locale];
    if (subject === '' || body === '') continue;
    const used = usedVariables(`${subject}\n${body}`);
    const vars = varsInLocale(
      `${subject}\n${body}`,
      {
        ...recipient.variables,
        ...(recipient.hasAccount ? { 'account.email': recipient.email } : {}),
        'app.name': settings.appNames[locale] ?? DEFAULT_APP_NAMES[locale],
        'app.url': appPageUrl({ origin, locale, page: recipient.hasAccount ? 'home' : 'register' })
      },
      locale
    );
    if (vars === null || used.some((variable) => (vars[variable] ?? '').trim() === '')) continue;
    return {
      locale,
      // A header holds one line, and a name may hold a line break.
      subject: renderTemplate(subject, vars).replace(/\s+/g, ' '),
      text: `${renderTemplate(body, vars)}\n`,
      html: `<div lang="${locale}">${htmlOf(body, vars)}</div>`
    };
  }
  return null;
}

/** The variables a text names, once each. */
function usedVariables(text: string): Array<string> {
  return [...new Set(Array.from(text.matchAll(PLACEHOLDER_PATTERN), ([, variable]) => variable))];
}

/** The HTML of a plain-text body: a paragraph per block of lines. */
function htmlOf(body: string, vars: Record<string, string>): string {
  return body
    .split(/\n{2,}/)
    .map((paragraph) => {
      // Splitting by a pattern with one group gives the text around the placeholders and, at the odd places, their names.
      const parts = paragraph
        .split(PLACEHOLDER_PATTERN)
        .map((part, i) =>
          i % 2 === 0 ? linked(part) : part === 'app.url' ? linkTo(vars[part]) : escapeHtml(vars[part])
        );
      return `<p>${parts.join('').replace(/\n/g, '<br>')}</p>`;
    })
    .join('');
}

/** A text of the author's as HTML, with its web addresses as links. */
function linked(text: string): string {
  return text
    .split(/(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)])/)
    .map((part, i) => (i % 2 === 0 ? escapeHtml(part) : linkTo(part)))
    .join('');
}

function linkTo(url: string): string {
  return `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;
}
