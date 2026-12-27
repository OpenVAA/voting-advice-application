/**
 * The mails of the account functions in every locale the application has messages for, and the resolution of a requested locale: the sign-in mail, the recovery mail, the mail that asks the holder of a typed address to confirm it for an account registered with an identity provider, the sign-in mail and the recovery mail the election administrators send from the Admin App, the notice, with no link, that the election administrators changed an account's sign-in address, the notice, with no link, of how they resolved a contestant's requests, the announcement that they invited somebody, whose link opens the page where a sign-in link is asked for, and the mail of an invitation to the Admin App, whose link does the same there.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * Each of the link mails (sign-in, recovery, address confirmation, the administrators' sign-in and recovery, and the announcement) is five sentences per locale, the shipped defaults: a subject that starts with the app name, the sentence before the link, the link's label, the sentences after it and the sentence for a recipient who did not ask or did not expect it. A project may override the app name (`dynamic.appName`) and each sentence (`accountAccess.<mail>.<part>`) in its stored translation overrides, read through {@link parseMailSettings}; an override enters the mail as text, and a sentence's is used only in its own locale. `{appName}` in any sentence is replaced by the app name of {@link appNameOf}. The link is the only value the function builds, and it is inserted once, in its own paragraph, never into or from a sentence. The two notices carry no link, and a project overrides their sentences in the same way (`accountAccess.addressChangeNotice.<part>`, `accountAccess.requestOutcomeNotice.<part>`); the request-outcome notice inserts the requested name, the party name and the reason as text, escaped in the html part. An Edge Function is its own deployment unit and cannot import the application's message catalogues, so the defaults live here.
 *
 * The html part of the sign-in and recovery mails, the administrators' two included, carries the project's branding when the settings hold one, built by `mailBranding.ts`; the text part never changes.
 */

import { escapeHtml } from './escapeHtml.ts';
import { isBareAddress, isPlainObject } from './guards.ts';
import { renderLinkMailHtml } from './mailBranding.ts';
import type { MailBranding } from './mailBranding.ts';

/**
 * The locales the account mails exist in: one per message directory of the frontend, which covers every locale `staticSettings.supportedLocales` of `@openvaa/app-shared` can name.
 *
 * An Edge Function cannot import either, so the set is restated here and `mailTemplates.test.ts` holds it equal to the message directories and holds every supported locale of the static settings inside it.
 */
export const MAIL_LOCALES = ['da', 'en', 'et', 'fi', 'fr', 'lb', 'sv'] as const;

/** One of the locales the account mails exist in. */
export type MailLocale = (typeof MAIL_LOCALES)[number];

/** The locale used when neither the request nor the project names one of the set. */
export const DEFAULT_MAIL_LOCALE: MailLocale = 'en';

/** The link mails, by the name their overrides carry in `accountAccess.<mail>.<part>`. */
export const MAIL_OVERRIDE_MAILS = [
  'signIn',
  'recovery',
  'addressConfirmation',
  'adminSignIn',
  'adminRecovery',
  'announcement'
] as const;

/** One of the link mails, by the name its overrides carry. */
export type OverridableMail = (typeof MAIL_OVERRIDE_MAILS)[number];

/** The five sentences of a link mail, by the name their overrides carry in `accountAccess.<mail>.<part>`. */
export const MAIL_OVERRIDE_PARTS = ['subject', 'intro', 'linkLabel', 'once', 'ignore'] as const;

/** One of the five sentences of a link mail. */
export type MailPart = (typeof MAIL_OVERRIDE_PARTS)[number];

/** The sentences of the address-change notice, by the name their overrides carry in `accountAccess.addressChangeNotice.<part>`. */
export const ADDRESS_CHANGE_NOTICE_PARTS = ['subject', 'body', 'unexpected'] as const;

/** One of the sentences of the address-change notice. */
export type AddressChangeNoticePart = (typeof ADDRESS_CHANGE_NOTICE_PARTS)[number];

/** The sentences of the request-outcome notice, by the name their overrides carry in `accountAccess.requestOutcomeNotice.<part>`. */
export const REQUEST_OUTCOME_NOTICE_PARTS = [
  'subject',
  'parentLinked',
  'parentCreated',
  'parentRejected',
  'parentRemoved',
  'nameApproved',
  'nameRejected',
  'reason',
  'closing'
] as const satisfies ReadonlyArray<keyof RequestOutcomeSentences>;

/** One of the sentences of the request-outcome notice. */
export type RequestOutcomeNoticePart = (typeof REQUEST_OUTCOME_NOTICE_PARTS)[number];

/** The key of a sentence override in a project's translation overrides. */
export type MailOverrideKey =
  | `accountAccess.${OverridableMail}.${MailPart}`
  | `accountAccess.addressChangeNotice.${AddressChangeNoticePart}`
  | `accountAccess.requestOutcomeNotice.${RequestOutcomeNoticePart}`;

/**
 * One locale's sentences of a mail: the subject line, the sentence that precedes the link, the visible text of the link in the html part, the sentences saying that the link works once and expires, that only the newest link works and what to do until it is opened or once it no longer works, and the sentences for a recipient who did not ask for the link.
 */
export type MailSentences = Readonly<Record<MailPart, string>>;

/** A rendered mail, ready to hand to the transport. */
export interface RenderedMail {
  /** The locale the mail was rendered in, which its html part states as its `lang` and the transport as its `Content-Language`. */
  locale: MailLocale;
  subject: string;
  text: string;
  html: string;
}

/**
 * A project's settings for the account mails, as {@link parseMailSettings} reads them: the project's default locale, the locales it offers, and the overrides that passed their checks, each in the locales it was given in.
 */
export interface MailSettings {
  /** The project's default locale, or `null` when it was not read. Only a locale of the set is ever used. */
  defaultLocale: string | null;
  /** The project's offered locales that are mail locales, or `null` when the project offers every locale. */
  locales: ReadonlyArray<MailLocale> | null;
  /** The app name per locale. */
  appNames: Readonly<Partial<Record<MailLocale, string>>>;
  /** The sentence overrides per key, each per locale. */
  sentences: Readonly<Partial<Record<MailOverrideKey, Readonly<Partial<Record<MailLocale, string>>>>>>;
  /** The project's branding of the sign-in and recovery mails, the administrators' two included, or `null` for the plain html. */
  branding: MailBranding | null;
  /** The project's display name for the From header, or `null`. Kept only under the rule of {@link isMailSenderName}, the rule of `public.account_access_mail_settings`. */
  senderName: string | null;
  /** The project's explicit public contact, a bare address, or `null`, on which the deployment's default contact applies. */
  adminContact: string | null;
}

/** The settings of a project that overrides nothing, and of a read that failed. */
export const EMPTY_MAIL_SETTINGS: MailSettings = Object.freeze({
  defaultLocale: null,
  locales: null,
  appNames: Object.freeze({}),
  sentences: Object.freeze({}),
  branding: null,
  senderName: null,
  adminContact: null
});

/** One locale's sentences of the address-change notice: the subject line, the sentences saying what changed, and the sentence for a recipient who did not expect it. */
export type NoticeSentences = Readonly<Record<AddressChangeNoticePart, string>>;

/** One locale's sentences of the request-outcome notice: the subject line, one sentence per outcome, the sentence that gives a reason, and the closing. */
export type RequestOutcomeSentences = Readonly<{
  /** The subject line. It holds `{appName}` and no other placeholder, so no user-supplied value reaches a header. */
  subject: string;
  /** A requested party or alliance, `{requested}`, was matched to an existing one, `{party}`. */
  parentLinked: string;
  /** A requested party or alliance, `{requested}`, was added as `{party}`. */
  parentCreated: string;
  /** A requested party or alliance, `{requested}`, was not accepted. */
  parentRejected: string;
  /** The party or alliance a nomination was linked to, `{party}`, was removed. */
  parentRemoved: string;
  nameApproved: string;
  nameRejected: string;
  /** The administrators' reason, `{reason}`, given after a rejection or a removal. */
  reason: string;
  /** Where to turn with questions, naming `{appName}`. */
  closing: string;
}>;

/** One resolved request as the notice states it: a parent request linked, added, not accepted or its parent removed, or a name change approved or not. */
export type RequestOutcomeNotice =
  | (RequestOutcomeValues & { kind: 'parent'; outcome: 'linked' | 'created' | 'rejected' | 'removed' })
  | (RequestOutcomeValues & { kind: 'name'; outcome: 'approved' | 'rejected' });

/** The user-supplied values of one resolved request. Each enters the mail as text. */
export interface RequestOutcomeValues {
  /** The party or alliance name the contestant asked for, as written, or null. */
  requested: string | null;
  /** The name of the party or alliance the nomination was linked to or lost, by locale, or null. A member that is not text is passed over. */
  parentName: Readonly<Record<string, unknown>> | null;
  /** The administrators' reason, or null. Stated only for a rejection or a removal. */
  reason: string | null;
}

/**
 * Resolve the locale of a mail against the closed set and the project's offered locales: the request's locale when the project offers it, else the project's default, else the shipped default.
 *
 * @param input - Whatever the request carried as its locale, or the recipient's stored preferred locale
 * @param settings - The project's default locale and offered locales, when they were read
 * @returns The input when it is exactly one of the seven locales and the project offers it (no settings, or no subset, offers every one), else the project's default when it is one of the seven, else the shipped default: an unknown code, a non-string and a property name every object inherits never resolve as themselves
 */
export function resolveMailLocale(
  input: unknown,
  settings?: Pick<MailSettings, 'defaultLocale' | 'locales'>
): MailLocale {
  if (isMailLocale(input) && (!settings?.locales || settings.locales.includes(input))) return input;
  if (isMailLocale(settings?.defaultLocale)) return settings.defaultLocale;
  return DEFAULT_MAIL_LOCALE;
}

/**
 * Read a project's mail settings from the answer of `public.account_access_mail_settings`: `{ defaultLocale, locales, overrides }`, where `locales` is the project's stored subset or `null` when it offers every locale, and `overrides` maps a translation key to an object of locale to text.
 *
 * `locales` keeps the members of a list that are mail locales, in order and once each; a list that keeps none, `null`, an absent member and any other value read as `null`.
 *
 * Only `dynamic.appName`, the keys `accountAccess.<mail>.<part>` of the link mails and their five parts, and the keys `accountAccess.addressChangeNotice.<part>` and `accountAccess.requestOutcomeNotice.<part>` of the two notices' sentences are kept, each only in the locales of the set and only as strings. A value is trimmed and then kept only when it is not empty and within its bound: the app name and a subject on one line, at most 100 and 200 characters, any other sentence at most 1000. A value that breaks its rule is left out, so its mail uses the shipped sentence.
 *
 * `senderName` is kept only when {@link isMailSenderName} admits it, and `adminContact` only when it is `{ email }` with a bare address ({@link isBareAddress}); either is `null` otherwise. Never throws: an answer of any other shape reads as the empty settings.
 *
 * @param raw - The function's answer, as the client returned it
 * @returns The settings, with `branding` always `null`: `fetchMailSettings` in `mailSettings.ts` reads that member of the answer for a branded mail
 */
export function parseMailSettings(raw: unknown): MailSettings {
  if (!isPlainObject(raw)) return EMPTY_MAIL_SETTINGS;
  const defaultLocale = typeof raw.defaultLocale === 'string' ? raw.defaultLocale : null;
  const locales = offeredMailLocales(raw.locales);
  const overrides = isPlainObject(raw.overrides) ? raw.overrides : {};
  const appNames = localizedOverride(overrides, APP_NAME_KEY, MAX_APP_NAME_LENGTH, true);
  const keys: ReadonlyArray<readonly [MailOverrideKey, boolean]> = [
    ...MAIL_OVERRIDE_MAILS.flatMap((mail) =>
      MAIL_OVERRIDE_PARTS.map((part) => [`accountAccess.${mail}.${part}`, part === 'subject'] as const)
    ),
    ...ADDRESS_CHANGE_NOTICE_PARTS.map(
      (part) => [`accountAccess.addressChangeNotice.${part}`, part === 'subject'] as const
    ),
    ...REQUEST_OUTCOME_NOTICE_PARTS.map(
      (part) => [`accountAccess.requestOutcomeNotice.${part}`, part === 'subject'] as const
    )
  ];
  const parsed: Partial<Record<MailOverrideKey, Partial<Record<MailLocale, string>>>> = {};
  for (const [key, subject] of keys) {
    const value = localizedOverride(overrides, key, subject ? MAX_SUBJECT_LENGTH : MAX_SENTENCE_LENGTH, subject);
    if (Object.keys(value).length > 0) parsed[key] = value;
  }
  const senderName = isMailSenderName(raw.senderName) ? raw.senderName : null;
  const contact = isPlainObject(raw.adminContact) ? raw.adminContact.email : undefined;
  const adminContact = isBareAddress(contact) ? contact : null;
  return { defaultLocale, locales, appNames, sentences: parsed, branding: null, senderName, adminContact };
}

/** The longest display name a From header carries, in characters (code points). */
const MAX_SENDER_NAME_LENGTH = 64;

/** A control character (Unicode's `Cc`, U+0000 to U+001F and U+007F to U+009F), or one of the characters that would end or escape a display name. */
const UNSAFE_SENDER_NAME_CHARACTER = /[\p{Cc}<>"\\]/u;

/** A name made of white space alone: what `trim` removes, less the control characters already refused. */
const BLANK_SENDER_NAME = /^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$/;

/**
 * Whether a value is a display name a From header may carry: a string of 1 to 64 characters (code points), holding no control character and none of `<`, `>`, `"` and backslash, and not white space alone. The character sets are written as code points, as the rule's other copy in `public.account_access_mail_settings` writes them, so both apply the same rule; `isMailSenderName` in `@openvaa/app-shared` applies it where the name is stored.
 *
 * @param value - The answered `senderName`
 * @returns Whether the name is kept
 */
function isMailSenderName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const length = [...value].length;
  return (
    length >= 1 &&
    length <= MAX_SENDER_NAME_LENGTH &&
    !UNSAFE_SENDER_NAME_CHARACTER.test(value) &&
    !BLANK_SENDER_NAME.test(value)
  );
}

/**
 * Render the sign-in mail for a locale.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The sign-in link the function built
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderSignInMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('signIn', SIGN_IN_MAIL_TEMPLATES, locale, link, settings, settings.branding);
}

/**
 * Render the recovery mail for a locale.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The recovery link the function built
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderRecoveryMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('recovery', RECOVERY_MAIL_TEMPLATES, locale, link, settings, settings.branding);
}

/**
 * Render the address-confirmation mail for a locale.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The address-confirmation link the function built
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAddressConfirmationMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('addressConfirmation', ADDRESS_CONFIRMATION_MAIL_TEMPLATES, locale, link, settings);
}

/**
 * Render the sign-in mail the election administrators send from the Admin App, for a locale. It says that they sent the link and tells a recipient who did not expect it to contact them.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The sign-in link the function built
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAdminSignInMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('adminSignIn', ADMIN_SIGN_IN_MAIL_TEMPLATES, locale, link, settings, settings.branding);
}

/**
 * Render the recovery mail the election administrators send from the Admin App, for a locale. It says that they sent the link and tells a recipient who did not expect it to contact them.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The recovery link the function built
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAdminRecoveryMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('adminRecovery', ADMIN_RECOVERY_MAIL_TEMPLATES, locale, link, settings, settings.branding);
}

/**
 * Render the announcement that the election administrators invited somebody to the Contestant App, for a locale.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The page where a sign-in link is asked for, which carries no token
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAnnouncementMail(
  locale: MailLocale,
  link: string,
  settings: MailSettings = EMPTY_MAIL_SETTINGS
): RenderedMail {
  return render('announcement', ANNOUNCEMENT_MAIL_TEMPLATES, locale, link, settings);
}

/** The longest name an invitation mail states. */
const INVITED_TO_MAX_LENGTH = 100;

/**
 * Render the mail that tells somebody they are invited to the Admin App, for a locale. It is a mail of the deployment, so no project overrides its sentences.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The page where a sign-in link is asked for, which carries no token
 * @param invitedTo - The name of the account or the project the invitation is to; its white space is collapsed, since the subject states it
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAdminAppInvitationMail(locale: MailLocale, link: string, invitedTo: string): RenderedMail {
  const resolved = resolveMailLocale(locale);
  const name = invitedTo
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
    .slice(0, INVITED_TO_MAX_LENGTH);
  return renderSentences(
    ADMIN_APP_INVITATION_MAIL_TEMPLATES[resolved],
    resolved,
    link,
    name || appNameOf(EMPTY_MAIL_SETTINGS, resolved)
  );
}

/**
 * Render the address-change notice for a locale.
 *
 * Each sentence is the project's override in exactly that locale, else the shipped one, with `{appName}` replaced by the app name of {@link appNameOf}. The sentences enter the text part as written and the html part HTML-escaped.
 *
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param settings - The project's mail settings
 * @returns The locale, the subject, the text part and the html part
 */
export function renderAddressChangeNotice({
  locale,
  settings = EMPTY_MAIL_SETTINGS
}: {
  locale: MailLocale;
  settings?: MailSettings;
}): RenderedMail {
  const resolved = resolveMailLocale(locale);
  const appName = appNameOf(settings, resolved);
  const shipped = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[resolved];
  function part(name: AddressChangeNoticePart): string {
    return (settings.sentences[`accountAccess.addressChangeNotice.${name}`]?.[resolved] ?? shipped[name]).replace(
      /\{appName\}/g,
      () => appName
    );
  }
  const [subject, body, unexpected] = [part('subject'), part('body'), part('unexpected')];
  return {
    locale: resolved,
    subject,
    text: `${body}\n\n${unexpected}\n`,
    html: `<div lang="${resolved}"><p>${escapeHtml(body)}</p><p>${escapeHtml(unexpected)}</p></div>`
  };
}

/**
 * Render the request-outcome notice, wholly in one locale: one paragraph per resolved request in the order given, each followed by the administrators' reason when the request was rejected or its parent removed and a reason was given, then the closing.
 *
 * The locale is the given one when every party name the notices hold exists in it, else the project's default locale when every one exists in that, else the given one, with each missing name in the default locale or any other it has. A notice whose party has no name in any locale does not count.
 *
 * Each sentence is the project's override in exactly the chosen locale, else the shipped one. Every placeholder is replaced in one pass through a replacer function, so a requested name, a party name or a reason holding `$&` or a placeholder is inserted as written and never read again. The text part holds every value as written; the html part holds it HTML-escaped, its line breaks as `<br>`. Only `{appName}` is replaced in the subject, so no requested name, party name or reason reaches a header, an override's included.
 *
 * @param locale - The reader's locale, the first choice; a value outside the set counts as the default mail locale
 * @param notices - The resolved requests, in the order they are stated
 * @param settings - The project's mail settings, of which the default locale is the second choice
 * @returns The chosen locale, the subject, the text part and the html part
 */
export function renderRequestOutcomeNotice({
  locale,
  notices,
  settings = EMPTY_MAIL_SETTINGS
}: {
  locale: MailLocale;
  notices: ReadonlyArray<RequestOutcomeNotice>;
  settings?: MailSettings;
}): RenderedMail {
  const resolved = outcomeNoticeLocale(resolveMailLocale(locale), notices, settings.defaultLocale);
  const appName = appNameOf(settings, resolved);
  const shipped = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[resolved];
  function sentence(name: RequestOutcomeNoticePart): string {
    return settings.sentences[`accountAccess.requestOutcomeNotice.${name}`]?.[resolved] ?? shipped[name];
  }
  function fill(text: string, values: Readonly<Record<string, string>> = {}): string {
    return text.replace(/\{(appName|requested|party|reason)\}/g, (placeholder, name: string) =>
      name === 'appName' ? appName : (values[name] ?? placeholder)
    );
  }
  const paragraphs: Array<string> = [];
  for (const notice of notices) {
    const party = localizedName(notice.parentName, resolved, settings.defaultLocale);
    const requested = notice.requested ?? party ?? '';
    paragraphs.push(fill(sentence(outcomeSentence(notice)), { requested, party: party ?? requested }));
    const reason = notice.reason ?? '';
    if ((notice.outcome === 'rejected' || notice.outcome === 'removed') && reason.trim() !== '')
      paragraphs.push(fill(sentence('reason'), { reason }));
  }
  paragraphs.push(fill(sentence('closing')));
  return {
    locale: resolved,
    subject: sentence('subject').replace(/\{appName\}/g, () => appName),
    text: `${paragraphs.join('\n\n')}\n`,
    html: `<div lang="${resolved}">${paragraphs
      .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`)
      .join('')}</div>`
  };
}

/** The one locale a request-outcome notice is written in: the reader's when every party name exists in it, else the project's default when every one exists in that, else the reader's. */
function outcomeNoticeLocale(
  locale: MailLocale,
  notices: ReadonlyArray<RequestOutcomeNotice>,
  defaultLocale: string | null
): MailLocale {
  const names = notices
    .map(({ parentName }) => parentName)
    .filter((name) => localizedName(name, locale, defaultLocale) !== null);
  function holdsAll(candidate: MailLocale): boolean {
    return names.every((name) => nameIn(name, candidate) !== null);
  }
  return !holdsAll(locale) && isMailLocale(defaultLocale) && holdsAll(defaultLocale) ? defaultLocale : locale;
}

/** The sentence that states a resolved request. */
function outcomeSentence(
  notice: RequestOutcomeNotice
): Exclude<keyof RequestOutcomeSentences, 'subject' | 'reason' | 'closing'> {
  if (notice.kind === 'name') return notice.outcome === 'approved' ? 'nameApproved' : 'nameRejected';
  switch (notice.outcome) {
    case 'linked':
      return 'parentLinked';
    case 'created':
      return 'parentCreated';
    case 'rejected':
      return 'parentRejected';
    case 'removed':
      return 'parentRemoved';
  }
}

/**
 * A localized name in the first locale that holds one: the given locale, then the fallback, then any other.
 *
 * @returns The name, or null when no locale holds a non-blank string
 */
function localizedName(
  name: Readonly<Record<string, unknown>> | null,
  locale: string,
  fallback: string | null
): string | null {
  return (
    nameIn(name, locale) ??
    nameIn(name, fallback) ??
    Object.keys(name ?? {})
      .map((key) => nameIn(name, key))
      .find((value) => value !== null) ??
    null
  );
}

/** A localized name in exactly one locale, or null when it holds no non-blank string there. */
function nameIn(name: Readonly<Record<string, unknown>> | null, locale: string | null): string | null {
  if (!isPlainObject(name) || locale === null || !Object.hasOwn(name, locale)) return null;
  const value = name[locale];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Render one locale of a link mail around a link.
 *
 * Each sentence is the project's override in exactly that locale, else the shipped one.
 *
 * @param mail - The mail's name in its override keys
 * @param shipped - The mail's shipped sentences, one set per locale
 * @param locale - The locale to render; a value outside the set renders the default locale
 * @param link - The link the function built
 * @param settings - The project's mail settings
 * @param branding - The project's branding, which {@link renderLinkMailHtml} adds to the html part; `null` for the plain one
 */
function render(
  mail: OverridableMail,
  shipped: Readonly<Record<MailLocale, MailSentences>>,
  locale: MailLocale,
  link: string,
  settings: MailSettings,
  branding: MailBranding | null = null
): RenderedMail {
  const resolved = resolveMailLocale(locale);
  function part(name: MailPart): string {
    return settings.sentences[`accountAccess.${mail}.${name}`]?.[resolved] ?? shipped[resolved][name];
  }
  return renderSentences(
    sentences(part('subject'), part('intro'), part('linkLabel'), part('once'), part('ignore')),
    resolved,
    link,
    appNameOf(settings, resolved),
    branding
  );
}

/**
 * Render the five sentences of a link mail around a link.
 *
 * `{appName}` in each sentence is replaced by the app name. The sentences and the link enter the text part as written and the html part HTML-escaped; the subject is plain text. Every value is inserted through a replacer function or a template literal, so no character sequence in it is read as a replacement pattern, and the link is never searched for in a sentence. The html part is wrapped in an element whose `lang` is the rendered locale, so a screen reader reads it in that language.
 *
 * @param sentences - The sentences, in the locale
 * @param locale - The locale they are written in
 * @param link - The link the function built
 * @param appName - What `{appName}` stands for
 * @param branding - The project's branding, which {@link renderLinkMailHtml} adds to the html part; `null` for the plain one
 */
function renderSentences(
  sentences: MailSentences,
  locale: MailLocale,
  link: string,
  appName: string,
  branding: MailBranding | null = null
): RenderedMail {
  function part(name: MailPart): string {
    return sentences[name].replace(/\{appName\}/g, () => appName);
  }
  const [intro, linkLabel, once, ignore] = [part('intro'), part('linkLabel'), part('once'), part('ignore')];
  return {
    locale,
    subject: part('subject'),
    text: `${intro}\n${link}\n\n${once}\n\n${ignore}\n`,
    html: renderLinkMailHtml({ locale, appName, intro, link, linkLabel, once, ignore, branding })
  };
}

/**
 * One override's text per locale of the set: only own string members, trimmed, not empty, at most `maxLength` characters and, for `singleLine`, holding no line break.
 *
 * @param overrides - The project's overrides
 * @param key - The translation key to read
 * @param maxLength - The longest text kept, after trimming
 * @param singleLine - Whether a text with a carriage return or a line feed is left out
 */
function localizedOverride(
  overrides: Record<string, unknown>,
  key: string,
  maxLength: number,
  singleLine: boolean
): Partial<Record<MailLocale, string>> {
  const result: Partial<Record<MailLocale, string>> = {};
  if (!Object.hasOwn(overrides, key)) return result;
  const value = overrides[key];
  if (!isPlainObject(value)) return result;
  for (const locale of MAIL_LOCALES) {
    if (!Object.hasOwn(value, locale)) continue;
    const text = value[locale];
    if (typeof text !== 'string') continue;
    const trimmed = text.trim();
    if (trimmed === '' || trimmed.length > maxLength) continue;
    if (singleLine && /[\r\n]/.test(trimmed)) continue;
    result[locale] = trimmed;
  }
  return result;
}

/** Whether a value is one of the seven locales. */
export function isMailLocale(value: unknown): value is MailLocale {
  return typeof value === 'string' && (MAIL_LOCALES as ReadonlyArray<string>).includes(value);
}

/** The mail locales of a stored subset, in order and once each, or `null` when the value is not a list or keeps none. */
function offeredMailLocales(value: unknown): ReadonlyArray<MailLocale> | null {
  if (!Array.isArray(value)) return null;
  const locales = [...new Set(value.filter(isMailLocale))];
  return locales.length > 0 ? locales : null;
}

/**
 * The app name per locale when the project overrides none: the name each frontend message catalogue gives `dynamic.appName`. Restated because an Edge Function cannot read the catalogues; `mailTemplates.test.ts` holds each equal to its catalogue.
 */
export const DEFAULT_APP_NAMES: Readonly<Record<MailLocale, string>> = Object.freeze({
  da: 'Valgtest',
  en: 'Election Compass',
  et: 'Valimiskompass',
  fi: 'Vaalikone',
  fr: 'Boussole électorale',
  lb: 'Wal-Kompass',
  sv: 'Valkompassen'
});

/** The translation-override key of the app name. */
export const APP_NAME_KEY = 'dynamic.appName';

/**
 * The app's name in a mail: the project's own in the mail's locale, else in the project's default locale, else in the first locale by code that the project offers and has one in, else the shipped name in the mail's locale. `projectTextOf` of the frontend keeps the same order, so that a mail and a page name the app alike.
 *
 * @param settings - The project's mail settings
 * @param locale - The locale the mail is written in
 * @returns The name
 */
export function appNameOf(
  { appNames, defaultLocale, locales }: Pick<MailSettings, 'appNames' | 'defaultLocale' | 'locales'>,
  locale: MailLocale
): string {
  // MAIL_LOCALES is in the order of the codes.
  const offered = MAIL_LOCALES.filter((code) => !locales || locales.includes(code));
  const source = [locale, ...offered.filter((code) => code === defaultLocale), ...offered].find(
    (code) => appNames[code]
  );
  return (source && appNames[source]) ?? DEFAULT_APP_NAMES[locale];
}

/** The longest app name, after trimming. */
export const MAX_APP_NAME_LENGTH = 100;

/** The longest subject override, after trimming. */
export const MAX_SUBJECT_LENGTH = 200;

/** The longest override of any other sentence, after trimming. */
export const MAX_SENTENCE_LENGTH = 1000;

/**
 * Freeze one locale's sentences of a link mail.
 *
 * @param subject - The subject line, starting with `{appName}` and the locale's colon: `{appName}: `, or `{appName} : ` in French
 * @param intro - The sentence that precedes the link
 * @param linkLabel - The visible text of the link in the html part
 * @param once - The sentences saying that the link works once and expires, that only the newest link works, and what to do until it is opened or once it no longer works
 * @param ignore - The sentences for a recipient who did not ask for the link or did not expect it
 */
function sentences(subject: string, intro: string, linkLabel: string, once: string, ignore: string): MailSentences {
  return Object.freeze({ subject, intro, linkLabel, once, ignore });
}

/** The sentences of the sign-in mail per locale. None states a duration, a name or an address, or names a page of the application. */
export const SIGN_IN_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Loginlink',
    'Åbn dette link for at logge ind:',
    'Log ind',
    'Linket virker én gang og udløber snart, og kun det nyeste link, du har bedt om, virker. Hvis det ikke længere virker, kan du bede om et nyt i applikationen.',
    'Hvis du ikke har bedt om dette link, kan du se bort fra denne besked.'
  ),
  en: sentences(
    '{appName}: Sign-in link',
    'Open this link to sign in:',
    'Sign in',
    'The link works once and expires soon, and only the newest link you asked for works. If it no longer works, ask for a new one in the application.',
    'If you did not ask for this link, you can ignore this message.'
  ),
  et: sentences(
    '{appName}: Sisselogimislink',
    'Sisselogimiseks ava see link:',
    'Logi sisse',
    'Link toimib ühe korra ja aegub peagi ning toimib ainult kõige uuem link, mille oled küsinud. Kui see enam ei toimi, küsi rakenduses uus link.',
    'Kui sa seda linki ei küsinud, võid seda kirja eirata.'
  ),
  fi: sentences(
    '{appName}: Kirjautumislinkki',
    'Avaa tämä linkki kirjautuaksesi sisään:',
    'Kirjaudu',
    'Linkki toimii yhden kerran ja vanhenee pian, ja vain uusin pyytämäsi linkki toimii. Jos se ei enää toimi, pyydä uusi linkki sovelluksessa.',
    'Jos et pyytänyt tätä linkkiä, voit jättää tämän viestin huomiotta.'
  ),
  fr: sentences(
    '{appName} : Lien de connexion',
    'Ouvrez ce lien pour vous connecter :',
    'Se connecter',
    "Le lien ne fonctionne qu'une seule fois et expire bientôt, et seul le dernier lien que vous avez demandé fonctionne. S'il ne fonctionne plus, demandez-en un nouveau dans l'application.",
    "Si vous n'avez pas demandé ce lien, vous pouvez ignorer ce message."
  ),
  lb: sentences(
    '{appName}: Umelllink',
    'Maacht dëse Link op, fir Iech unzemellen:',
    'Umellen',
    'De Link funktionéiert eemol a leeft geschwënn of, an nëmmen deen neiste Link, deen Dir ugefrot hutt, funktionéiert. Wann en net méi funktionéiert, frot an der Applikatioun en neien un.',
    'Wann Dir dëse Link net ugefrot hutt, kënnt Dir dëse Message ignoréieren.'
  ),
  sv: sentences(
    '{appName}: Inloggningslänk',
    'Öppna den här länken för att logga in:',
    'Logga in',
    'Länken fungerar en gång och upphör snart att gälla, och bara den senaste länken du har bett om fungerar. Om den inte längre fungerar kan du be om en ny i applikationen.',
    'Om du inte har bett om den här länken kan du bortse från det här meddelandet.'
  )
});

/**
 * The sentences of the recovery mail per locale, in the five parts of the sign-in mail. None states a duration, a name or an address.
 *
 * Each names the control that asks for a new link by the label the locale's message catalogue gives it, `common.account.forgotPassword`, which the login pages of the Contestant App and the Admin App both show, so the mail fits a request made in either.
 */
export const RECOVERY_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Nulstil din adgangskode',
    'Åbn dette link for at logge ind og vælge en ny adgangskode:',
    'Vælg en ny adgangskode',
    'Linket virker én gang og udløber snart, og kun det nyeste link, du har bedt om, virker. Hvis det ikke længere virker, kan du bede om et nyt med ”Glemt adgangskode?” i applikationen.',
    'Hvis du ikke har bedt om dette link, kan du se bort fra denne besked. Din adgangskode er ikke blevet ændret.'
  ),
  en: sentences(
    '{appName}: Reset your password',
    'Open this link to sign in and choose a new password:',
    'Choose a new password',
    'The link works once and expires soon, and only the newest link you asked for works. If it no longer works, ask for a new one with “Forgot Password?” in the application.',
    'If you did not ask for this link, you can ignore this message. Your password has not been changed.'
  ),
  et: sentences(
    '{appName}: Parooli lähtestamine',
    'Sisselogimiseks ja uue parooli määramiseks ava see link:',
    'Määra uus parool',
    'Link toimib ühe korra ja aegub peagi ning toimib ainult kõige uuem link, mille oled küsinud. Kui see enam ei toimi, küsi rakenduses uus link valikuga „Unustasid salasõna?“.',
    'Kui sa seda linki ei küsinud, võid seda kirja eirata. Sinu parooli ei ole muudetud.'
  ),
  fi: sentences(
    '{appName}: Salasanan palautus',
    'Avaa tämä linkki kirjautuaksesi sisään ja asettaaksesi uuden salasanan:',
    'Aseta uusi salasana',
    'Linkki toimii yhden kerran ja vanhenee pian, ja vain uusin pyytämäsi linkki toimii. Jos se ei enää toimi, pyydä uusi linkki sovelluksen kohdasta ”Unohditko salasanan?”.',
    'Jos et pyytänyt tätä linkkiä, voit jättää tämän viestin huomiotta. Salasanaasi ei ole muutettu.'
  ),
  fr: sentences(
    '{appName} : Réinitialisation de votre mot de passe',
    'Ouvrez ce lien pour vous connecter et définir un nouveau mot de passe :',
    'Définir un nouveau mot de passe',
    "Le lien ne fonctionne qu'une seule fois et expire bientôt, et seul le dernier lien que vous avez demandé fonctionne. S'il ne fonctionne plus, demandez-en un nouveau avec « Mot de passe oublié ? » dans l'application.",
    "Si vous n'avez pas demandé ce lien, vous pouvez ignorer ce message. Votre mot de passe n'a pas été modifié."
  ),
  lb: sentences(
    '{appName}: Äert Passwuert zrécksetzen',
    'Maacht dëse Link op, fir Iech unzemellen an en neit Passwuert festzeleeën:',
    'Neit Passwuert festleeën',
    'De Link funktionéiert eemol a leeft geschwënn of, an nëmmen deen neiste Link, deen Dir ugefrot hutt, funktionéiert. Wann en net méi funktionéiert, frot an der Applikatioun mat „Passwuert vergiess?“ en neien un.',
    'Wann Dir dëse Link net ugefrot hutt, kënnt Dir dëse Message ignoréieren. Äert Passwuert gouf net geännert.'
  ),
  sv: sentences(
    '{appName}: Återställ ditt lösenord',
    'Öppna den här länken för att logga in och ställa in ett nytt lösenord:',
    'Ställ in ett nytt lösenord',
    'Länken fungerar en gång och upphör snart att gälla, och bara den senaste länken du har bett om fungerar. Om den inte längre fungerar kan du be om en ny med ”Glömt lösenord?” i applikationen.',
    'Om du inte har bett om den här länken kan du bortse från det här meddelandet. Ditt lösenord har inte ändrats.'
  )
});

/**
 * The sentences of the address-confirmation mail per locale, in the five parts of the sign-in mail. None states a duration, a name or an address.
 *
 * The mail goes to an address somebody typed, which may belong to somebody else. So it addresses nobody as the one who registered: it says what opening the link does, attaching the address to an account registered with the identity provider, and tells a recipient who did not register not to open it. Each names the provider by the word the locale's message catalogue uses in `contestantApp.register.modes.identityProvider`.
 */
export const ADDRESS_CONFIRMATION_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Bekræft din e-mailadresse',
    'En person, der har registreret sig med BankID, har angivet denne adresse som den, vedkommende vil logge ind med. Åbn dette link for at bekræfte adressen og knytte den til den konto:',
    'Bekræft min e-mailadresse',
    'Linket virker én gang og udløber snart, og kun det nyeste link, du har bedt om, virker. Indtil du åbner linket, skal du logge ind i applikationen med BankID.',
    'Hvis du ikke har registreret dig, skal du ikke åbne linket. Du kan se bort fra denne besked, og adressen bliver ikke knyttet til nogen konto.'
  ),
  en: sentences(
    '{appName}: Confirm your email address',
    'Someone who registered with Bank ID gave this address as the one they will sign in with. Open this link to confirm it and attach it to that account:',
    'Confirm my email address',
    'The link works once and expires soon, and only the newest link you asked for works. Until you open it, sign in to the application with Bank ID.',
    'If you did not register, do not open the link. You can ignore this message, and the address will not be attached to any account.'
  ),
  et: sentences(
    '{appName}: Kinnita oma e-posti aadress',
    'Keegi, kes registreerus pangatunnustega, andis selle aadressi aadressiks, millega ta sisse logib. Ava see link, et aadress kinnitada ja see selle kontoga siduda:',
    'Kinnita minu e-posti aadress',
    'Link toimib ühe korra ja aegub peagi ning toimib ainult kõige uuem link, mille oled küsinud. Kuni sa linki ei ava, logi rakendusse sisse pangatunnustega.',
    'Kui sa ei registreerunud, ära ava linki. Võid seda kirja eirata ja aadressi ei seota ühegi kontoga.'
  ),
  fi: sentences(
    '{appName}: Vahvista sähköpostiosoitteesi',
    'Joku, joka rekisteröityi pankkitunnuksilla, antoi tämän osoitteen osoitteeksi, jolla hän kirjautuu sisään. Avaa tämä linkki vahvistaaksesi osoitteen ja liittääksesi sen kyseiseen tiliin:',
    'Vahvista sähköpostiosoitteeni',
    'Linkki toimii yhden kerran ja vanhenee pian, ja vain uusin pyytämäsi linkki toimii. Kunnes avaat linkin, kirjaudu sovellukseen pankkitunnuksilla.',
    'Jos et rekisteröitynyt, älä avaa linkkiä. Voit jättää tämän viestin huomiotta, eikä osoitetta liitetä mihinkään tiliin.'
  ),
  fr: sentences(
    '{appName} : Confirmez votre adresse e-mail',
    "Une personne qui s'est inscrite avec un Bank ID a indiqué cette adresse comme celle avec laquelle elle se connectera. Ouvrez ce lien pour la confirmer et la rattacher à ce compte :",
    'Confirmer mon adresse e-mail',
    "Le lien ne fonctionne qu'une seule fois et expire bientôt, et seul le dernier lien que vous avez demandé fonctionne. Tant que vous n'avez pas ouvert le lien, connectez-vous à l'application avec un Bank ID.",
    "Si vous ne vous êtes pas inscrit·e, n'ouvrez pas le lien. Vous pouvez ignorer ce message, et l'adresse ne sera rattachée à aucun compte."
  ),
  lb: sentences(
    '{appName}: Confirméiert Är E-Mail-Adress',
    "Eng Persoun, déi sech mat engem Bank ID registréiert huet, huet dës Adress als déi uginn, mat där se sech umellt. Maacht dëse Link op, fir d'Adress ze confirméieren an un dee Kont ze bannen:",
    'Meng E-Mail-Adress confirméieren',
    'De Link funktionéiert eemol a leeft geschwënn of, an nëmmen deen neiste Link, deen Dir ugefrot hutt, funktionéiert. Bis Dir de Link opmaacht, meldt Iech mat engem Bank ID an der Applikatioun un.',
    "Wann Dir Iech net registréiert hutt, maacht de Link net op. Dir kënnt dëse Message ignoréieren, an d'Adress gëtt mat kengem Kont verbonnen."
  ),
  sv: sentences(
    '{appName}: Bekräfta din e-postadress',
    'Någon som har registrerat sig med bank-id har angett den här adressen som den adress hen loggar in med. Öppna den här länken för att bekräfta adressen och koppla den till det kontot:',
    'Bekräfta min e-postadress',
    'Länken fungerar en gång och upphör snart att gälla, och bara den senaste länken du har bett om fungerar. Logga in i applikationen med bank-id tills du har öppnat länken.',
    'Om du inte har registrerat dig ska du inte öppna länken. Du kan bortse från det här meddelandet, och adressen kopplas inte till något konto.'
  )
});

/**
 * The sentences of the sign-in mail the election administrators send from the Admin App, per locale, in the five parts of the sign-in mail. None states a duration, a name or an address, or names a page of the application.
 *
 * The recipient did not ask for this link, so the mail says who sent it and tells a recipient who did not expect it to contact the administrators.
 */
export const ADMIN_SIGN_IN_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Loginlink fra valgets administratorer',
    'Valgets administratorer har sendt dig dette link. Åbn det for at logge ind:',
    'Log ind',
    'Linket virker én gang og udløber snart, og kun det nyeste link virker. Hvis det ikke længere virker, kan du bede om et nyt i applikationen.',
    'Hvis du ikke ventede dette link, skal du kontakte valgets administratorer.'
  ),
  en: sentences(
    '{appName}: Sign-in link from the election administrators',
    'The election administrators sent you this link. Open it to sign in:',
    'Sign in',
    'The link works once and expires soon, and only the newest link works. If it no longer works, ask for a new one in the application.',
    'If you did not expect this link, contact the election administrators.'
  ),
  et: sentences(
    '{appName}: Sisselogimislink valimiste korraldajatelt',
    'Valimiste korraldajad saatsid sulle selle lingi. Sisselogimiseks ava see:',
    'Logi sisse',
    'Link toimib ühe korra ja aegub peagi ning toimib ainult kõige uuem link. Kui see enam ei toimi, küsi rakenduses uus link.',
    'Kui sa seda linki ei oodanud, võta ühendust valimiste korraldajatega.'
  ),
  fi: sentences(
    '{appName}: Kirjautumislinkki vaalien järjestäjiltä',
    'Vaalien järjestäjät lähettivät sinulle tämän linkin. Avaa se kirjautuaksesi sisään:',
    'Kirjaudu',
    'Linkki toimii yhden kerran ja vanhenee pian, ja vain uusin linkki toimii. Jos se ei enää toimi, pyydä uusi linkki sovelluksessa.',
    'Jos et odottanut tätä linkkiä, ota yhteyttä vaalien järjestäjiin.'
  ),
  fr: sentences(
    "{appName} : Lien de connexion envoyé par les administrateurs de l'élection",
    "Les administrateurs de l'élection vous ont envoyé ce lien. Ouvrez-le pour vous connecter :",
    'Se connecter',
    "Le lien ne fonctionne qu'une seule fois et expire bientôt, et seul le dernier lien fonctionne. S'il ne fonctionne plus, demandez-en un nouveau dans l'application.",
    "Si vous ne vous attendiez pas à ce lien, contactez les administrateurs de l'élection."
  ),
  lb: sentences(
    '{appName}: Umelllink vun den Administrateure vun de Walen',
    "D'Administrateure vun de Walen hunn Iech dëse Link geschéckt. Maacht en op, fir Iech unzemellen:",
    'Umellen',
    'De Link funktionéiert eemol a leeft geschwënn of, an nëmmen deen neiste Link funktionéiert. Wann en net méi funktionéiert, frot an der Applikatioun en neien un.',
    "Wann Dir dëse Link net erwaart hutt, kontaktéiert d'Administrateure vun de Walen."
  ),
  sv: sentences(
    '{appName}: Inloggningslänk från valets administratörer',
    'Valets administratörer har skickat den här länken till dig. Öppna den för att logga in:',
    'Logga in',
    'Länken fungerar en gång och upphör snart att gälla, och bara den senaste länken fungerar. Om den inte längre fungerar kan du be om en ny i applikationen.',
    'Om du inte väntade dig den här länken, kontakta valets administratörer.'
  )
});

/**
 * The sentences of the recovery mail the election administrators send from the Admin App, per locale, in the five parts of the sign-in mail. None states a duration, a name or an address.
 *
 * The recipient did not ask for this link, so the mail says who sent it and tells a recipient who did not expect it to contact the administrators. Each names the control that asks for a new link by the label the locale's message catalogue gives it, `common.account.forgotPassword`, as the recovery mail does.
 */
export const ADMIN_RECOVERY_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Adgangskodelink fra valgets administratorer',
    'Valgets administratorer har sendt dig dette link. Åbn det for at logge ind og vælge en ny adgangskode:',
    'Vælg en ny adgangskode',
    'Linket virker én gang og udløber snart, og kun det nyeste link virker. Hvis det ikke længere virker, kan du bede om et nyt med ”Glemt adgangskode?” i applikationen.',
    'Hvis du ikke ventede dette link, skal du kontakte valgets administratorer. Din adgangskode er ikke blevet ændret.'
  ),
  en: sentences(
    '{appName}: Password link from the election administrators',
    'The election administrators sent you this link. Open it to sign in and choose a new password:',
    'Choose a new password',
    'The link works once and expires soon, and only the newest link works. If it no longer works, ask for a new one with “Forgot Password?” in the application.',
    'If you did not expect this link, contact the election administrators. Your password has not been changed.'
  ),
  et: sentences(
    '{appName}: Paroolilink valimiste korraldajatelt',
    'Valimiste korraldajad saatsid sulle selle lingi. Sisselogimiseks ja uue parooli määramiseks ava see:',
    'Määra uus parool',
    'Link toimib ühe korra ja aegub peagi ning toimib ainult kõige uuem link. Kui see enam ei toimi, küsi rakenduses uus link valikuga „Unustasid salasõna?“.',
    'Kui sa seda linki ei oodanud, võta ühendust valimiste korraldajatega. Sinu parooli ei ole muudetud.'
  ),
  fi: sentences(
    '{appName}: Salasanalinkki vaalien järjestäjiltä',
    'Vaalien järjestäjät lähettivät sinulle tämän linkin. Avaa se kirjautuaksesi sisään ja asettaaksesi uuden salasanan:',
    'Aseta uusi salasana',
    'Linkki toimii yhden kerran ja vanhenee pian, ja vain uusin linkki toimii. Jos se ei enää toimi, pyydä uusi linkki sovelluksen kohdasta ”Unohditko salasanan?”.',
    'Jos et odottanut tätä linkkiä, ota yhteyttä vaalien järjestäjiin. Salasanaasi ei ole muutettu.'
  ),
  fr: sentences(
    "{appName} : Lien de mot de passe envoyé par les administrateurs de l'élection",
    "Les administrateurs de l'élection vous ont envoyé ce lien. Ouvrez-le pour vous connecter et définir un nouveau mot de passe :",
    'Définir un nouveau mot de passe',
    "Le lien ne fonctionne qu'une seule fois et expire bientôt, et seul le dernier lien fonctionne. S'il ne fonctionne plus, demandez-en un nouveau avec « Mot de passe oublié ? » dans l'application.",
    "Si vous ne vous attendiez pas à ce lien, contactez les administrateurs de l'élection. Votre mot de passe n'a pas été modifié."
  ),
  lb: sentences(
    '{appName}: Passwuertlink vun den Administrateure vun de Walen',
    "D'Administrateure vun de Walen hunn Iech dëse Link geschéckt. Maacht en op, fir Iech unzemellen an en neit Passwuert festzeleeën:",
    'Neit Passwuert festleeën',
    'De Link funktionéiert eemol a leeft geschwënn of, an nëmmen deen neiste Link funktionéiert. Wann en net méi funktionéiert, frot an der Applikatioun mat „Passwuert vergiess?“ en neien un.',
    "Wann Dir dëse Link net erwaart hutt, kontaktéiert d'Administrateure vun de Walen. Äert Passwuert gouf net geännert."
  ),
  sv: sentences(
    '{appName}: Lösenordslänk från valets administratörer',
    'Valets administratörer har skickat den här länken till dig. Öppna den för att logga in och ställa in ett nytt lösenord:',
    'Ställ in ett nytt lösenord',
    'Länken fungerar en gång och upphör snart att gälla, och bara den senaste länken fungerar. Om den inte längre fungerar kan du be om en ny med ”Glömt lösenord?” i applikationen.',
    'Om du inte väntade dig den här länken, kontakta valets administratörer. Ditt lösenord har inte ändrats.'
  )
});

/**
 * The sentences of the announcement the election administrators mail to the people they invited, per locale, in the five parts of the sign-in mail. Its link opens the page where a sign-in link is asked for and signs nobody in, which the fourth part says.
 */
export const ANNOUNCEMENT_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Du er inviteret til at deltage',
    'Valgets administratorer har inviteret dig til at udfylde dine svar i {appName}. Åbn denne side for at begynde:',
    'Bed om et login-link',
    'Skriv den e-mailadresse, som denne besked blev sendt til, på siden, så sender vi dig et link til at logge ind. Du kan bede om et nyt link, når du har brug for det.',
    'Hvis du ikke ventede denne besked, skal du kontakte valgets administratorer.'
  ),
  en: sentences(
    '{appName}: You are invited to take part',
    'The election administrators have invited you to fill in your answers in {appName}. Open this page to begin:',
    'Ask for a sign-in link',
    'On the page, enter the email address this message was sent to, and we will email you a link that signs you in. You can ask for a new link whenever you need one.',
    'If you did not expect this message, contact the election administrators.'
  ),
  et: sentences(
    '{appName}: Oled kutsutud osalema',
    'Valimiste korraldajad on kutsunud sind oma vastuseid rakenduses {appName} täitma. Alustamiseks ava see leht:',
    'Küsi sisselogimislinki',
    'Sisesta lehel e-posti aadress, millele see kiri saadeti, ja saadame sulle lingi sisselogimiseks. Uut linki saad küsida alati, kui seda vajad.',
    'Kui sa seda kirja ei oodanud, võta ühendust valimiste korraldajatega.'
  ),
  fi: sentences(
    '{appName}: Sinut on kutsuttu mukaan',
    'Vaalien järjestäjät ovat kutsuneet sinut täyttämään vastauksesi. Sovelluksen nimi on {appName}. Aloita avaamalla tämä sivu:',
    'Pyydä kirjautumislinkki',
    'Anna sivulla sähköpostiosoite, johon tämä viesti lähetettiin, niin lähetämme sinulle linkin, jolla kirjaudut sisään. Voit pyytää uuden linkin aina, kun tarvitset sellaisen.',
    'Jos et odottanut tätä viestiä, ota yhteyttä vaalien järjestäjiin.'
  ),
  fr: sentences(
    '{appName} : Vous êtes invité(e) à participer',
    "Les administrateurs de l'élection vous invitent à remplir vos réponses dans {appName}. Ouvrez cette page pour commencer :",
    'Demander un lien de connexion',
    "Sur la page, saisissez l'adresse e-mail à laquelle ce message a été envoyé, et nous vous enverrons un lien qui vous connecte. Vous pouvez demander un nouveau lien chaque fois que vous en avez besoin.",
    "Si vous ne vous attendiez pas à ce message, contactez les administrateurs de l'élection."
  ),
  lb: sentences(
    '{appName}: Dir sidd invitéiert matzemaachen',
    "D'Administrateure vun de Wahlen hunn Iech invitéiert, Är Äntwerten an {appName} anzeginn. Maacht dës Säit op, fir unzefänken:",
    'E Login-Link ufroen',
    "Gitt op der Säit d'E-Mail-Adress an, un déi dëse Message geschéckt gouf, da schécke mir Iech e Link, mat deem Dir Iech umellt. Dir kënnt ëmmer en neie Link ufroen, wann Dir ee braucht.",
    "Wann Dir dëse Message net erwaart hutt, kontaktéiert d'Administrateure vun de Wahlen."
  ),
  sv: sentences(
    '{appName}: Du är inbjuden att delta',
    'Valets administratörer har bjudit in dig att fylla i dina svar i {appName}. Öppna den här sidan för att börja:',
    'Be om en inloggningslänk',
    'Ange på sidan den e-postadress som det här meddelandet skickades till, så skickar vi en länk som loggar in dig. Du kan be om en ny länk när du behöver en.',
    'Om du inte väntade dig det här meddelandet, kontakta valets administratörer.'
  )
});

/**
 * The sentences of the mail that tells somebody they are invited to the Admin App, per locale, in the five parts of the sign-in mail. `{appName}` is the name of the account or the project the invitation is to. The sentences serve account admins, project admins and project editors alike, so they name no role. Its link opens the page where a sign-in link is asked for and signs nobody in, which the fourth part says.
 */
export const ADMIN_APP_INVITATION_MAIL_TEMPLATES: Readonly<Record<MailLocale, MailSentences>> = Object.freeze({
  da: sentences(
    '{appName}: Du er inviteret til administrationen',
    'Du er inviteret til administrationen af {appName} i OpenVAA. Åbn denne side for at begynde:',
    'Bed om et login-link',
    'Skriv den e-mailadresse, som denne besked blev sendt til, på siden, så sender vi dig et link til at logge ind. Du kan bede om et nyt link, når du har brug for det.',
    'Hvis du ikke ventede denne invitation, kan du se bort fra beskeden.'
  ),
  en: sentences(
    '{appName}: You are invited to the administration',
    'You have been invited to the administration of {appName} in OpenVAA. Open this page to begin:',
    'Ask for a sign-in link',
    'On the page, enter the email address this message was sent to, and we will email you a link that signs you in. You can ask for a new link whenever you need one.',
    'If you did not expect this invitation, you can ignore this message.'
  ),
  et: sentences(
    '{appName}: Oled kutsutud haldusse',
    'Sind on kutsutud OpenVAA haldusse: {appName}. Alustamiseks ava see leht:',
    'Küsi sisselogimislinki',
    'Sisesta lehel e-posti aadress, millele see kiri saadeti, ja saadame sulle lingi sisselogimiseks. Uut linki saad küsida alati, kui seda vajad.',
    'Kui sa seda kutset ei oodanud, võid kirja tähelepanuta jätta.'
  ),
  fi: sentences(
    '{appName}: Sinut on kutsuttu ylläpitoon',
    'Sinut on kutsuttu ylläpitoon OpenVAA-palvelussa. Kohde on {appName}. Aloita avaamalla tämä sivu:',
    'Pyydä kirjautumislinkki',
    'Anna sivulla sähköpostiosoite, johon tämä viesti lähetettiin, niin lähetämme sinulle linkin, jolla kirjaudut sisään. Voit pyytää uuden linkin aina, kun tarvitset sellaisen.',
    'Jos et odottanut tätä kutsua, voit jättää viestin huomiotta.'
  ),
  fr: sentences(
    "{appName} : Vous êtes invité(e) à rejoindre l'administration",
    "Vous êtes invité(e) à rejoindre l'administration de {appName} dans OpenVAA. Ouvrez cette page pour commencer :",
    'Demander un lien de connexion',
    "Sur la page, saisissez l'adresse e-mail à laquelle ce message a été envoyé, et nous vous enverrons un lien qui vous connecte. Vous pouvez demander un nouveau lien chaque fois que vous en avez besoin.",
    'Si vous ne vous attendiez pas à cette invitation, vous pouvez ignorer ce message.'
  ),
  lb: sentences(
    "{appName}: Dir sidd an d'Administratioun invitéiert",
    "Dir sidd an d'Administratioun vun {appName} an OpenVAA invitéiert. Maacht dës Säit op, fir unzefänken:",
    'E Login-Link ufroen',
    "Gitt op der Säit d'E-Mail-Adress an, un déi dëse Message geschéckt gouf, da schécke mir Iech e Link, mat deem Dir Iech umellt. Dir kënnt ëmmer en neie Link ufroen, wann Dir ee braucht.",
    'Wann Dir dës Invitatioun net erwaart hutt, kënnt Dir dëse Message ignoréieren.'
  ),
  sv: sentences(
    '{appName}: Du är inbjuden till administrationen',
    'Du är inbjuden till administrationen av {appName} i OpenVAA. Öppna den här sidan för att börja:',
    'Be om en inloggningslänk',
    'Ange på sidan den e-postadress som det här meddelandet skickades till, så skickar vi en länk som loggar in dig. Du kan be om en ny länk när du behöver en.',
    'Om du inte väntade dig den här inbjudan kan du bortse från meddelandet.'
  )
});

/**
 * The sentences of the notice mailed when the election administrators change the sign-in address of an account, per locale. It goes to the old address and to the new one alike, so it names neither: it says that the address was changed by the administrators and that the new one signs in from now on, and tells a recipient who did not expect the change to contact them. It carries no link.
 */
export const ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES: Readonly<Record<MailLocale, NoticeSentences>> = Object.freeze({
  da: Object.freeze({
    subject: '{appName}: Din loginadresse er ændret',
    body: 'Valgets administratorer har ændret den e-mailadresse, du logger ind i {appName} med. Log fremover ind med den nye adresse.',
    unexpected: 'Hvis du ikke ventede denne ændring, skal du kontakte valgets administratorer.'
  }),
  en: Object.freeze({
    subject: '{appName}: Your sign-in address was changed',
    body: 'The election administrators changed the email address you sign in to {appName} with. From now on, sign in with the new address.',
    unexpected: 'If you did not expect this change, contact the election administrators.'
  }),
  et: Object.freeze({
    subject: '{appName}: Sinu sisselogimisaadress on muudetud',
    body: 'Valimiste korraldajad muutsid e-posti aadressi, millega sa rakendusse {appName} sisse logid. Logi edaspidi sisse uue aadressiga.',
    unexpected: 'Kui sa seda muudatust ei oodanud, võta ühendust valimiste korraldajatega.'
  }),
  fi: Object.freeze({
    subject: '{appName}: Kirjautumisosoitteesi on vaihdettu',
    body: 'Vaalien järjestäjät ovat vaihtaneet sähköpostiosoitteen, jolla kirjaudut palveluun {appName}. Kirjaudu tästä lähtien sisään uudella osoitteella.',
    unexpected: 'Jos et odottanut tätä muutosta, ota yhteyttä vaalien järjestäjiin.'
  }),
  fr: Object.freeze({
    subject: '{appName} : Votre adresse de connexion a été modifiée',
    body: "Les administrateurs de l'élection ont modifié l'adresse e-mail avec laquelle vous vous connectez à {appName}. Connectez-vous désormais avec la nouvelle adresse.",
    unexpected: "Si vous ne vous attendiez pas à ce changement, contactez les administrateurs de l'élection."
  }),
  lb: Object.freeze({
    subject: '{appName}: Är Umelladress gouf geännert',
    body: "D'Administrateure vun de Walen hunn d'E-Mail-Adress geännert, mat där Dir Iech bei {appName} umellt. Mellt Iech vun elo un mat der neier Adress un.",
    unexpected: "Wann Dir dës Ännerung net erwaart hutt, kontaktéiert d'Administrateure vun de Walen."
  }),
  sv: Object.freeze({
    subject: '{appName}: Din inloggningsadress har ändrats',
    body: 'Valets administratörer har ändrat e-postadressen som du loggar in i {appName} med. Logga hädanefter in med den nya adressen.',
    unexpected: 'Om du inte väntade dig den här ändringen, kontakta valets administratörer.'
  })
});

/**
 * The sentences of the notice mailed when the election administrators resolve a contestant's request, per locale: the party or alliance a nomination asked for was linked, added or not accepted, a party or alliance a nomination was linked to was removed, or a requested name change was approved or not. It goes to every editor of the contestant and names no address. It carries no link.
 */
export const REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES: Readonly<Record<MailLocale, RequestOutcomeSentences>> =
  Object.freeze({
    da: Object.freeze({
      subject: '{appName}: Din anmodning er behandlet',
      parentLinked:
        'Valgets administratorer godkendte det parti eller den valgalliance, du anmodede om, „{requested}“: din opstilling er nu knyttet til „{party}“.',
      parentCreated:
        'Valgets administratorer godkendte det parti eller den valgalliance, du anmodede om, „{requested}“, som er tilføjet under navnet „{party}“. Din opstilling er knyttet til „{party}“.',
      parentRejected:
        'Valgets administratorer godkendte ikke det parti eller den valgalliance, du anmodede om, „{requested}“.',
      parentRemoved: 'Valgets administratorer fjernede „{party}“, som din opstilling var knyttet til.',
      nameApproved: 'Valgets administratorer godkendte den navneændring, du anmodede om.',
      nameRejected: 'Valgets administratorer godkendte ikke den navneændring, du anmodede om.',
      reason: 'Begrundelse: {reason}',
      closing: 'Hvis du har spørgsmål, skal du kontakte valgets administratorer for {appName}.'
    }),
    en: Object.freeze({
      subject: '{appName}: Your request was handled',
      parentLinked:
        'The election administrators accepted the party or alliance you requested, “{requested}”: your nomination is now linked to “{party}”.',
      parentCreated:
        'The election administrators accepted the party or alliance you requested, “{requested}”, and added it as “{party}”. Your nomination is linked to it.',
      parentRejected: 'The election administrators did not accept the party or alliance you requested, “{requested}”.',
      parentRemoved: 'The election administrators removed “{party}”, which your nomination was linked to.',
      nameApproved: 'The election administrators approved the name change you requested.',
      nameRejected: 'The election administrators did not approve the name change you requested.',
      reason: 'Their reason: {reason}',
      closing: 'If you have questions, contact the election administrators of {appName}.'
    }),
    et: Object.freeze({
      subject: '{appName}: Sinu taotlus on läbi vaadatud',
      parentLinked:
        'Valimiste korraldajad kiitsid heaks sinu taotletud erakonna või valimisliidu „{requested}“: sinu kandideerimine on nüüd seotud nimega „{party}“.',
      parentCreated:
        'Valimiste korraldajad kiitsid heaks sinu taotletud erakonna või valimisliidu „{requested}“ ja lisasid selle nimega „{party}“. Sinu kandideerimine on sellega seotud.',
      parentRejected: 'Valimiste korraldajad ei kiitnud heaks sinu taotletud erakonda või valimisliitu „{requested}“.',
      parentRemoved: 'Valimiste korraldajad eemaldasid „{party}“, millega sinu kandideerimine oli seotud.',
      nameApproved: 'Valimiste korraldajad kiitsid heaks sinu taotletud nimemuudatuse.',
      nameRejected: 'Valimiste korraldajad ei kiitnud heaks sinu taotletud nimemuudatust.',
      reason: 'Põhjendus: {reason}',
      closing: 'Kui sul on küsimusi, võta ühendust rakenduse {appName} valimiste korraldajatega.'
    }),
    fi: Object.freeze({
      subject: '{appName}: Pyyntösi on käsitelty',
      parentLinked:
        'Vaalien järjestäjät hyväksyivät pyytämäsi puolueen tai vaaliliiton ”{requested}”: ehdokkuutesi on nyt liitetty kohteeseen ”{party}”.',
      parentCreated:
        'Vaalien järjestäjät hyväksyivät pyytämäsi puolueen tai vaaliliiton ”{requested}” ja lisäsivät sen nimellä ”{party}”. Ehdokkuutesi on liitetty siihen.',
      parentRejected: 'Vaalien järjestäjät eivät hyväksyneet pyytämääsi puoluetta tai vaaliliittoa ”{requested}”.',
      parentRemoved: 'Vaalien järjestäjät poistivat kohteen ”{party}”, johon ehdokkuutesi oli liitetty.',
      nameApproved: 'Vaalien järjestäjät hyväksyivät pyytämäsi nimenmuutoksen.',
      nameRejected: 'Vaalien järjestäjät eivät hyväksyneet pyytämääsi nimenmuutosta.',
      reason: 'Perustelu: {reason}',
      closing: 'Jos sinulla on kysyttävää, ota yhteyttä palvelun {appName} vaalien järjestäjiin.'
    }),
    fr: Object.freeze({
      subject: '{appName} : Votre demande a été traitée',
      parentLinked:
        "Les administrateurs de l'élection ont accepté le parti ou l'alliance que vous avez demandé, « {requested} » : votre candidature est désormais rattachée à « {party} ».",
      parentCreated:
        "Les administrateurs de l'élection ont accepté le parti ou l'alliance que vous avez demandé, « {requested} », et l'ont ajouté sous le nom « {party} ». Votre candidature y est rattachée.",
      parentRejected:
        "Les administrateurs de l'élection n'ont pas accepté le parti ou l'alliance que vous avez demandé, « {requested} ».",
      parentRemoved:
        "Les administrateurs de l'élection ont supprimé « {party} », auquel votre candidature était rattachée.",
      nameApproved: "Les administrateurs de l'élection ont approuvé le changement de nom que vous avez demandé.",
      nameRejected: "Les administrateurs de l'élection n'ont pas approuvé le changement de nom que vous avez demandé.",
      reason: 'Motif : {reason}',
      closing: "Si vous avez des questions, contactez les administrateurs de l'élection de {appName}."
    }),
    lb: Object.freeze({
      subject: '{appName}: Är Ufro gouf behandelt',
      parentLinked:
        "D'Administrateure vun de Walen hunn d'Partei oder d'Allianz „{requested}“ ugeholl, déi Dir ugefrot hutt: Är Nominatioun ass elo mat „{party}“ verbonnen.",
      parentCreated:
        "D'Administrateure vun de Walen hunn d'Partei oder d'Allianz „{requested}“ ugeholl, déi Dir ugefrot hutt, a se als „{party}“ derbäigesat. Är Nominatioun ass domat verbonnen.",
      parentRejected:
        "D'Administrateure vun de Walen hunn d'Partei oder d'Allianz „{requested}“, déi Dir ugefrot hutt, net ugeholl.",
      parentRemoved: "D'Administrateure vun de Walen hunn „{party}“ ewechgeholl, mat där Är Nominatioun verbonne war.",
      nameApproved: "D'Administrateure vun de Walen hunn d'Nummännerung, déi Dir ugefrot hutt, ugeholl.",
      nameRejected: "D'Administrateure vun de Walen hunn d'Nummännerung, déi Dir ugefrot hutt, net ugeholl.",
      reason: 'Begrënnung: {reason}',
      closing: "Wann Dir Froen hutt, kontaktéiert d'Administrateure vun de Walen vun {appName}."
    }),
    sv: Object.freeze({
      subject: '{appName}: Din begäran har behandlats',
      parentLinked:
        'Valets administratörer godkände partiet eller valalliansen du begärde, ”{requested}”: din nominering är nu kopplad till ”{party}”.',
      parentCreated:
        'Valets administratörer godkände partiet eller valalliansen du begärde, ”{requested}”, som har lagts till under namnet ”{party}”. Din nominering är kopplad till ”{party}”.',
      parentRejected: 'Valets administratörer godkände inte partiet eller valalliansen du begärde, ”{requested}”.',
      parentRemoved: 'Valets administratörer tog bort ”{party}”, som din nominering var kopplad till.',
      nameApproved: 'Valets administratörer godkände namnändringen du begärde.',
      nameRejected: 'Valets administratörer godkände inte namnändringen du begärde.',
      reason: 'Motivering: {reason}',
      closing: 'Om du har frågor, kontakta valets administratörer för {appName}.'
    })
  });

/** The shipped sentences of every account mail, by the name its overrides carry in `accountAccess.<mail>.<part>`. */
export const MAIL_TEMPLATES = Object.freeze({
  signIn: SIGN_IN_MAIL_TEMPLATES,
  recovery: RECOVERY_MAIL_TEMPLATES,
  addressConfirmation: ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  adminSignIn: ADMIN_SIGN_IN_MAIL_TEMPLATES,
  adminRecovery: ADMIN_RECOVERY_MAIL_TEMPLATES,
  announcement: ANNOUNCEMENT_MAIL_TEMPLATES,
  addressChangeNotice: ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  requestOutcomeNotice: REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES
}) satisfies Readonly<
  Record<
    OverridableMail | 'addressChangeNotice' | 'requestOutcomeNotice',
    Readonly<Record<MailLocale, Readonly<Record<string, string>>>>
  >
>;
