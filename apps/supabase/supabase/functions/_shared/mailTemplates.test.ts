/**
 * The five link mails, the sign-in mail, the recovery mail, the address-confirmation mail and the sign-in and recovery mails the election administrators send: five sentences per locale for each, one locale per message directory of the frontend, the project's app name in every subject, and a project's overrides of the app name and of each sentence. The address-change notice and the request-outcome notice: their sentences in every locale, their app name, a project's overrides of each sentence, and the user-supplied values the outcome notice carries, as text in the text part and escaped in the html part.
 *
 * Every completeness case runs over all five link mails. The locale set, the supported locales of the static settings, the label of the forgot-password control and the app name of each locale are read from their sources rather than restated, so a locale added to the application without a mail, a control renamed without its mail and an app name changed in a catalogue only fail here.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { escapeHtml } from './escapeHtml.ts';
import { renderLinkMailHtml } from './mailBranding.ts';
import {
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  ADDRESS_CHANGE_NOTICE_PARTS,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  ADMIN_RECOVERY_MAIL_TEMPLATES,
  ADMIN_SIGN_IN_MAIL_TEMPLATES,
  DEFAULT_APP_NAMES,
  DEFAULT_MAIL_LOCALE,
  EMPTY_MAIL_SETTINGS,
  MAIL_LOCALES,
  MAIL_OVERRIDE_PARTS,
  parseMailSettings,
  RECOVERY_MAIL_TEMPLATES,
  renderAddressChangeNotice,
  renderAddressConfirmationMail,
  renderAdminRecoveryMail,
  renderAdminSignInMail,
  renderRecoveryMail,
  renderRequestOutcomeNotice,
  renderSignInMail,
  renderSupportTicketNotice,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES,
  REQUEST_OUTCOME_NOTICE_PARTS,
  resolveMailLocale,
  SIGN_IN_MAIL_TEMPLATES,
  SUPPORT_TICKET_MAIL_CATEGORIES,
  SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES,
  SUPPORT_TICKET_NOTICE_PARTS
} from './mailTemplates.ts';
import { staticSettings } from '../../../../../packages/app-shared/src/settings/staticSettings.ts';
import type { MailLocale, MailSettings, RequestOutcomeNotice, SupportTicketNoticeTicket } from './mailTemplates.ts';

/** The subjects the auth service uses for its own mails. A mail of this function must be told apart from each. */
const AUTH_SERVICE_SUBJECTS = [
  'Your sign-in link',
  'Reset your password',
  'You have been invited',
  'Confirm your signup',
  'Confirm your email change'
];

const MESSAGES = new URL('../../../../frontend/messages/', import.meta.url);

const MESSAGE_DIRECTORIES = readdirSync(MESSAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/** A link as the function builds it, and the same link as the html part must hold it. */
const LINK = 'http://localhost:5173/fi/auth/confirm?token_hash=abc123&type=magiclink';
const ESCAPED_LINK = 'http://localhost:5173/fi/auth/confirm?token_hash=abc123&amp;type=magiclink';

/** The five link mails, each with its override name, its sentences and its renderer. */
const MAILS = [
  ['the sign-in mail', 'signIn', SIGN_IN_MAIL_TEMPLATES, renderSignInMail],
  ['the recovery mail', 'recovery', RECOVERY_MAIL_TEMPLATES, renderRecoveryMail],
  [
    'the address-confirmation mail',
    'addressConfirmation',
    ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
    renderAddressConfirmationMail
  ],
  ['the administrators’ sign-in mail', 'adminSignIn', ADMIN_SIGN_IN_MAIL_TEMPLATES, renderAdminSignInMail],
  ['the administrators’ recovery mail', 'adminRecovery', ADMIN_RECOVERY_MAIL_TEMPLATES, renderAdminRecoveryMail]
] as const;

/** The self-service link mails and the mail the election administrators send in their place. */
const ADMIN_MAILS = [
  ['sign-in', SIGN_IN_MAIL_TEMPLATES, ADMIN_SIGN_IN_MAIL_TEMPLATES],
  ['recovery', RECOVERY_MAIL_TEMPLATES, ADMIN_RECOVERY_MAIL_TEMPLATES]
] as const;

/** Every mail rendered in every locale with no settings, named by its mail and its locale. */
const RENDERED = MAILS.flatMap(([mail, , sentences, render]) =>
  MAIL_LOCALES.map((locale) => [mail, locale, render(locale, LINK), sentences[locale]] as const)
);

/** How many times a string holds another. */
function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** The text of an html part's sentences, with the character references it uses read back. */
function unescaped(html: string): string {
  return html
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Whether a subject starts with a name and the colon of a locale: `: `, or ` : ` in French. */
function startsWithName(subject: string, name: string): boolean {
  return subject.startsWith(`${name}: `) || subject.startsWith(`${name} : `);
}

/** A shipped subject without its leading `{appName}` and colon. */
function withoutAppName(subject: string): string {
  return subject.replace(/^\{appName\} ?: /, '');
}

/** Settings carrying only the given overrides. */
function settingsWith(overrides: Record<string, unknown>, defaultLocale: unknown = 'en'): MailSettings {
  return parseMailSettings({ defaultLocale, overrides });
}

/**
 * A value a locale's message catalogue holds.
 *
 * @param locale - The message directory to read
 * @param file - The catalogue file of that directory
 * @param path - The keys leading to the value
 */
function catalogueValue(locale: MailLocale, file: string, path: ReadonlyArray<string>): string {
  let value: unknown = JSON.parse(readFileSync(new URL(`${locale}/${file}`, MESSAGES), 'utf8'));
  for (const key of path) value = (value as Record<string, unknown>)[key];
  return value as string;
}

describe('the locale set', () => {
  it('equals the message directories of the frontend', () => {
    expect(MESSAGE_DIRECTORIES.length).toBeGreaterThan(0);
    expect([...MAIL_LOCALES].sort()).toEqual(MESSAGE_DIRECTORIES);
  });

  it.each(MAILS)('%s has sentences for every locale and no other', (_mail, _name, sentences) => {
    expect(Object.keys(sentences).sort()).toEqual([...MAIL_LOCALES].sort());
  });

  it('holds every locale the static settings support, and defaults to their default', () => {
    const supported = staticSettings.supportedLocales.map(({ code }) => code);
    expect(supported.length).toBeGreaterThan(0);
    for (const code of supported) expect(MAIL_LOCALES).toContain(code);
    const defaults = staticSettings.supportedLocales.filter(({ isDefault }) => isDefault).map(({ code }) => code);
    expect(defaults).toEqual([DEFAULT_MAIL_LOCALE]);
  });

  it('defaults to a locale of the set', () => {
    expect(MAIL_LOCALES).toContain(DEFAULT_MAIL_LOCALE);
    expect(DEFAULT_MAIL_LOCALE).toBe('en');
  });
});

describe('the default app names', () => {
  it.each(MAIL_LOCALES.map((locale) => [locale]))(
    'equal in %s the name the catalogue gives dynamic.appName in dynamic.json',
    (locale) => {
      const name = catalogueValue(locale, 'dynamic.json', ['dynamic', 'appName']);
      expect(name.trim()).not.toBe('');
      expect(DEFAULT_APP_NAMES[locale]).toBe(name);
    }
  );
});

describe.each(RENDERED)('%s in %s, with no settings', (_mail, locale, mail, sentences) => {
  it('holds the link exactly once in its text and once, escaped, in its html, and no placeholder', () => {
    expect(count(mail.text, LINK)).toBe(1);
    expect(count(mail.html, ESCAPED_LINK)).toBe(1);
    expect(mail.html).toContain(`<a href="${ESCAPED_LINK}">`);
    for (const part of [mail.subject, mail.text, mail.html]) {
      expect(part).not.toContain('{{');
      expect(part).not.toContain('{appName}');
    }
  });

  it('starts its subject with the app name of its locale', () => {
    expect(startsWithName(mail.subject, DEFAULT_APP_NAMES[locale])).toBe(true);
    expect(startsWithName(sentences.subject, '{appName}')).toBe(true);
  });

  it('has a subject of its own that is none of the auth service’s', () => {
    expect(mail.subject.trim()).not.toBe('');
    for (const theirs of AUTH_SERVICE_SUBJECTS) {
      expect(mail.subject.toLowerCase()).not.toBe(theirs.toLowerCase());
    }
  });

  it('states no duration and no address', () => {
    for (const part of [mail.subject, mail.text.replace(LINK, ''), unescaped(mail.html.replace(/<[^>]+>/g, ' '))]) {
      expect(part).not.toMatch(/\d/);
      expect(part).not.toContain('@');
    }
  });

  it('holds no markup character in its sentences', () => {
    for (const part of MAIL_OVERRIDE_PARTS) expect(sentences[part]).not.toMatch(/[<>&]/);
  });

  it('has five parts, none of them blank', () => {
    for (const part of MAIL_OVERRIDE_PARTS) expect(sentences[part].trim()).not.toBe('');
    const lines = mail.text.split('\n').filter((line) => line.trim() !== '');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe(LINK);
    expect(mail.html).not.toContain('<p></p>');
  });
});

describe('the default subjects', () => {
  it.each(MAILS)('%s has a subject no other locale shares', (_mail, _name, _sentences, render) => {
    const subjects = MAIL_LOCALES.map((locale) => render(locale, LINK).subject);
    expect(new Set(subjects).size).toBe(subjects.length);
  });

  it('tell the five link mails apart in every locale', () => {
    const subjects = MAILS.flatMap(([, , , render]) => MAIL_LOCALES.map((locale) => render(locale, LINK).subject));
    expect(new Set(subjects).size).toBe(subjects.length);
  });
});

describe('the English mails', () => {
  it('the address-confirmation mail does not address its reader as the one who registered', () => {
    const { text } = renderAddressConfirmationMail('en', LINK);
    expect(text.startsWith('Someone who registered')).toBe(true);
    expect(text).not.toMatch(/\byou registered\b|\byour account\b/i);
  });

  it.each(MAILS)('%s names no sign-in page', (_mail, _name, _sentences, render) => {
    expect(render('en', LINK).text.toLowerCase()).not.toContain('sign-in page');
  });
});

describe('the address-confirmation mail in every locale', () => {
  /** The first sentence of the sign-in mail's paragraph after the link: the link works once, and only the newest one works. */
  function onceSentence(locale: MailLocale): string {
    return SIGN_IN_MAIL_TEMPLATES[locale].once.split(/(?<=\.)\s/)[0];
  }

  it.each(MAIL_LOCALES.map((locale) => [locale]))(
    'says in %s, in the sign-in mail’s own words, that the link works once and only the newest one works',
    (locale) => {
      const sentence = onceSentence(locale);
      const mail = renderAddressConfirmationMail(locale, LINK);
      expect(sentence.length).toBeGreaterThan(20);
      expect(sentence.endsWith('.')).toBe(true);
      expect(count(mail.text, sentence)).toBe(1);
      expect(count(unescaped(mail.html), sentence)).toBe(1);
    }
  );

  it.each(MAIL_LOCALES.map((locale) => [locale]))(
    'differs in %s from the sign-in and the recovery mail in every part but that sentence',
    (locale) => {
      const mine = ADDRESS_CONFIRMATION_MAIL_TEMPLATES[locale];
      for (const other of [SIGN_IN_MAIL_TEMPLATES[locale], RECOVERY_MAIL_TEMPLATES[locale]]) {
        expect(mine.intro).not.toBe(other.intro);
        expect(mine.once).not.toBe(other.once);
        expect(mine.ignore).not.toBe(other.ignore);
        expect(mine.subject).not.toBe(other.subject);
      }
    }
  );
});

describe('the mails the election administrators send', () => {
  it.each(
    ADMIN_MAILS.flatMap(([kind, self, admin]) => MAIL_LOCALES.map((locale) => [kind, locale, self, admin] as const))
  )(
    'the %s mail differs in %s from the self-service one in every part but the link label',
    (_kind, locale, self, admin) => {
      for (const part of ['subject', 'intro', 'once', 'ignore'] as const) {
        expect(admin[locale][part]).not.toBe(self[locale][part]);
      }
      expect(admin[locale].linkLabel).toBe(self[locale].linkLabel);
    }
  );

  it.each(ADMIN_MAILS)(
    'the English %s mail says the administrators sent it and that nobody asked',
    (_kind, _self, admin) => {
      const { intro, once, ignore } = admin.en;
      expect(intro).toContain('election administrators sent you this link');
      expect(ignore).toContain('contact the election administrators');
      for (const part of [intro, once, ignore]) expect(part).not.toMatch(/you asked|did not ask/);
    }
  );
});

describe('the forgot-password control', () => {
  it.each(
    MAIL_LOCALES.flatMap((locale) => [
      [locale, 'the recovery mail', renderRecoveryMail] as const,
      [locale, 'the administrators’ recovery mail', renderAdminRecoveryMail] as const
    ])
  )('is named for %s in %s by the label the catalogue gives it', (locale, _mail, render) => {
    const label = catalogueValue(locale, 'common.json', ['common', 'account', 'forgotPassword']);
    const mail = render(locale, LINK);
    expect(label.trim()).not.toBe('');
    expect(count(mail.text, label)).toBe(1);
    expect(count(unescaped(mail.html), label)).toBe(1);
  });
});

describe('resolveMailLocale', () => {
  it.each(MAIL_LOCALES.map((locale) => [locale]))('returns %s for itself', (locale) => {
    expect(resolveMailLocale(locale)).toBe(locale);
    expect(resolveMailLocale(locale, { defaultLocale: 'fi', locales: null })).toBe(locale);
  });

  it.each([
    ['an unknown code', 'de'],
    ['a known code in upper case', 'FI'],
    ['a known code with a region', 'en-GB'],
    ['a known code with a space', ' fi'],
    ['an empty string', ''],
    ['the prototype key', '__proto__'],
    ['the constructor key', 'constructor'],
    ['an inherited method name', 'toString'],
    ['a number', 3],
    ['null', null],
    ['undefined', undefined],
    ['an array holding a known code', ['fi']],
    ['an object', { locale: 'fi' }]
  ])('returns the default for %s with no settings, and the project default when it is in the set', (_label, input) => {
    expect(resolveMailLocale(input)).toBe(DEFAULT_MAIL_LOCALE);
    expect(resolveMailLocale(input, { defaultLocale: 'sv', locales: null })).toBe('sv');
    expect(resolveMailLocale(input, { defaultLocale: 'sv', locales: ['sv', 'fi'] })).toBe('sv');
  });

  it.each([
    ['an unknown code', 'de'],
    ['the prototype key', '__proto__'],
    ['an inherited method name', 'toString'],
    ['a number', 7],
    ['null', null]
  ])('returns the default for a request with no locale and a project default that is %s', (_label, fallback) => {
    expect(resolveMailLocale(undefined, { defaultLocale: fallback as string | null, locales: null })).toBe(
      DEFAULT_MAIL_LOCALE
    );
  });

  it('returns a requested locale outside the project subset as the project default', () => {
    expect(resolveMailLocale('sv', { defaultLocale: 'fi', locales: ['fi', 'en'] })).toBe('fi');
  });

  it('returns a requested locale inside the project subset as itself', () => {
    expect(resolveMailLocale('en', { defaultLocale: 'fi', locales: ['fi', 'en'] })).toBe('en');
  });

  it('returns any locale of the set as itself when the project stores no subset', () => {
    expect(resolveMailLocale('sv', { defaultLocale: 'fi', locales: null })).toBe('sv');
    expect(resolveMailLocale('xx', { defaultLocale: 'fi', locales: null })).toBe('fi');
  });

  it('returns the shipped default when the project default is outside the set', () => {
    expect(resolveMailLocale('sv', { defaultLocale: 'xx', locales: ['fi'] })).toBe(DEFAULT_MAIL_LOCALE);
  });

  it('never resolves a property name every object inherits as itself, under a subset', () => {
    expect(resolveMailLocale('constructor', { defaultLocale: 'fi', locales: ['fi', 'en'] })).toBe('fi');
    expect(resolveMailLocale('constructor')).toBe(DEFAULT_MAIL_LOCALE);
  });
});

describe('parseMailSettings', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'settings'],
    ['an array', [{ defaultLocale: 'fi' }]],
    ['a non-string default locale', { defaultLocale: 7 }],
    ['an array of overrides', { overrides: [] }]
  ])('answers the empty settings for %s, without throwing', (_label, raw) => {
    expect(parseMailSettings(raw)).toEqual({ ...EMPTY_MAIL_SETTINGS, defaultLocale: null });
  });

  it('has no subset in the empty settings', () => {
    expect(EMPTY_MAIL_SETTINGS.locales).toBeNull();
  });

  it.each<[string, unknown, ReadonlyArray<MailLocale> | null]>([
    ['a list of mail locales', ['fi', 'en'], ['fi', 'en']],
    ['null', null, null],
    ['an absent member', undefined, null],
    ['a string', 'fi', null],
    ['a list keeping no mail locale', ['xx'], null],
    ['a list with an unknown code and a duplicate', ['fi', 'xx', 'fi'], ['fi']]
  ])('reads the offered locales from %s', (_label, locales, expected) => {
    const raw =
      locales === undefined ? { defaultLocale: 'fi', overrides: {} } : { defaultLocale: 'fi', locales, overrides: {} };
    expect(parseMailSettings(raw).locales).toEqual(expected);
  });

  it('drops unknown keys, unknown locales and non-string members', () => {
    const parsed = parseMailSettings({
      defaultLocale: 'fi',
      overrides: {
        'common.closeDialog': { fi: 'Sulje' },
        'accountAccess.signIn.footer': { fi: 'Ei osa' },
        'accountAccess.other.subject': { fi: 'Ei posti' },
        'dynamic.appName': { fi: 'Nimi', de: 'Name', sv: 7 },
        'accountAccess.recovery.intro': 'not an object'
      }
    });
    expect(parsed).toEqual({
      defaultLocale: 'fi',
      locales: null,
      appNames: { fi: 'Nimi' },
      sentences: {},
      senderName: null,
      adminContact: null
    });
  });

  it('keeps the sentences of the admin mails and the two notices, and drops a part a mail does not have', () => {
    const parsed = parseMailSettings({
      defaultLocale: 'fi',
      overrides: {
        'accountAccess.adminSignIn.intro': { fi: 'Järjestäjät lähettivät linkin' },
        'accountAccess.addressChangeNotice.body': { fi: 'Osoite vaihdettiin' },
        'accountAccess.requestOutcomeNotice.closing': { fi: 'Kiitos' },
        'accountAccess.addressChangeNotice.intro': { fi: 'Ei osa' },
        'accountAccess.requestOutcomeNotice.body': { fi: 'Ei osa' },
        'accountAccess.signIn.closing': { fi: 'Ei osa' }
      }
    });
    expect(parsed.sentences).toEqual({
      'accountAccess.adminSignIn.intro': { fi: 'Järjestäjät lähettivät linkin' },
      'accountAccess.addressChangeNotice.body': { fi: 'Osoite vaihdettiin' },
      'accountAccess.requestOutcomeNotice.closing': { fi: 'Kiitos' }
    });
  });

  it('holds the notices to the subject rule: one line of at most 200 characters', () => {
    for (const notice of ['addressChangeNotice', 'requestOutcomeNotice']) {
      const parsed = parseMailSettings({
        overrides: {
          [`accountAccess.${notice}.subject`]: { en: 'Line one\nBcc: x', fi: 's'.repeat(201), sv: 'Ämne' },
          [`accountAccess.${notice}.${notice === 'addressChangeNotice' ? 'body' : 'closing'}`]: {
            en: 'b'.repeat(1001),
            fi: 'Line one\nline two'
          }
        }
      });
      expect(Object.values(parsed.sentences)).toEqual([{ sv: 'Ämne' }, { fi: 'Line one\nline two' }]);
    }
  });

  it('round-trips a well-formed answer', () => {
    const parsed = parseMailSettings({
      defaultLocale: 'sv',
      overrides: {
        'dynamic.appName': { fi: 'Nimi', sv: 'Namn' },
        'accountAccess.recovery.intro': { sv: 'Hej' },
        'accountAccess.signIn.subject': { fi: '{appName} – linkki' }
      }
    });
    expect(parsed).toEqual({
      defaultLocale: 'sv',
      locales: null,
      appNames: { fi: 'Nimi', sv: 'Namn' },
      sentences: {
        'accountAccess.recovery.intro': { sv: 'Hej' },
        'accountAccess.signIn.subject': { fi: '{appName} – linkki' }
      },
      senderName: null,
      adminContact: null
    });
  });

  it('has no display name and no contact in the empty settings', () => {
    expect(EMPTY_MAIL_SETTINGS.senderName).toBeNull();
    expect(EMPTY_MAIL_SETTINGS.adminContact).toBeNull();
  });

  it('keeps a display name that meets the rule', () => {
    expect(parseMailSettings({ defaultLocale: 'fi', senderName: 'Vaalikone 2027' }).senderName).toBe('Vaalikone 2027');
    expect(parseMailSettings({ senderName: 'n'.repeat(64) }).senderName).toBe('n'.repeat(64));
    expect(parseMailSettings({ senderName: 'Ääni 😀' }).senderName).toBe('Ääni 😀');
  });

  it.each<[string, unknown]>([
    ['an empty string', ''],
    ['white space alone', '   '],
    ['no-break spaces alone', '\u00a0\u3000'],
    ['65 characters', 'n'.repeat(65)],
    ['a <', 'a<b'],
    ['a >', 'a>b'],
    ['a double quote', 'a"b'],
    ['a backslash', 'a\\b'],
    ['a line feed', 'a\nb'],
    ['a carriage return', 'a\rb'],
    ['a tab', 'a\tb'],
    ['a DEL', 'a\u007fb'],
    ['a C1 control', 'a\u0085b'],
    ['a number', 7],
    ['null', null],
    ['an absent member', undefined]
  ])('drops a display name that is %s', (_label, senderName) => {
    const raw = senderName === undefined ? { defaultLocale: 'fi' } : { defaultLocale: 'fi', senderName };
    expect(parseMailSettings(raw).senderName).toBeNull();
  });

  it('keeps an explicit contact that is a bare address', () => {
    expect(parseMailSettings({ adminContact: { email: 'contact@example.org' } }).adminContact).toBe(
      'contact@example.org'
    );
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['an empty object', {}],
    ['an empty address', { email: '' }],
    ['an address with a space', { email: 'a b@c' }],
    ['an address with a display name', { email: 'Name <a@b.c>' }],
    ['an address with two @', { email: 'a@b@c' }],
    ['no @', { email: 'contact.example.org' }],
    ['a non-string address', { email: 7 }],
    ['a string', 'contact@example.org'],
    ['an absent member', undefined]
  ])('drops an explicit contact that is %s', (_label, adminContact) => {
    const raw = adminContact === undefined ? { defaultLocale: 'fi' } : { defaultLocale: 'fi', adminContact };
    expect(parseMailSettings(raw).adminContact).toBeNull();
  });
});

describe('the overrides', () => {
  it('an app-name override in sv names the sv mails and leaves the fi mails as shipped', () => {
    const settings = settingsWith({ 'dynamic.appName': { sv: 'Unga valkompassen' } });
    for (const [, , , render] of MAILS) {
      expect(render('sv', LINK, settings).subject.startsWith('Unga valkompassen: ')).toBe(true);
      expect(render('fi', LINK, settings).subject.startsWith('Vaalikone: ')).toBe(true);
    }
  });

  it('a sentence override is inserted as text in the text part and escaped in the html part, with the app name', () => {
    const settings = settingsWith({
      'dynamic.appName': { sv: 'Unga valkompassen' },
      'accountAccess.recovery.intro': { sv: 'Hej från {appName} <b>!</b>' }
    });
    const mail = renderRecoveryMail('sv', LINK, settings);
    expect(mail.text).toContain('Hej från Unga valkompassen <b>!</b>');
    expect(mail.html).toContain('Hej från Unga valkompassen &lt;b&gt;!&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>');
  });

  it('a subject override replaces the subject, with the app name', () => {
    const settings = settingsWith({ 'accountAccess.signIn.subject': { fi: '{appName} – linkki' } });
    expect(renderSignInMail('fi', LINK, settings).subject).toBe('Vaalikone – linkki');
  });

  it('the app name is escaped in the html part', () => {
    const settings = settingsWith({
      'dynamic.appName': { en: 'A & <B>' },
      'accountAccess.signIn.intro': { en: 'Welcome to {appName}.' }
    });
    const mail = renderSignInMail('en', LINK, settings);
    expect(mail.subject).toBe('A & <B>: Sign-in link');
    expect(mail.html).toContain('Welcome to A &amp; &lt;B&gt;.');
    expect(mail.html).not.toContain('<B>');
  });

  it('a sentence holding a link marker is inert text, and the link stays once per part in its own paragraph', () => {
    const settings = settingsWith({
      'accountAccess.signIn.intro': { en: 'Open {{link}} now: $& $1' },
      'accountAccess.signIn.once': { en: 'Not {{link}}.' }
    });
    const mail = renderSignInMail('en', LINK, settings);
    expect(mail.text).toContain('Open {{link}} now: $& $1');
    expect(count(mail.text, LINK)).toBe(1);
    expect(count(mail.html, ESCAPED_LINK)).toBe(1);
    expect(mail.text.split('\n')[1]).toBe(LINK);
    expect(mail.html).toContain(`<p><a href="${ESCAPED_LINK}">`);
  });

  it('an override in fi only leaves the en mail as shipped', () => {
    const settings = settingsWith({
      'accountAccess.recovery.intro': { fi: 'Avaa linkki' },
      'accountAccess.recovery.subject': { fi: 'Palautus' }
    });
    expect(renderRecoveryMail('en', LINK, settings)).toEqual(renderRecoveryMail('en', LINK));
  });

  it.each([
    ['a subject override with a newline', { 'accountAccess.signIn.subject': { en: 'Line one\nBcc: x' } }],
    ['a subject override with a carriage return', { 'accountAccess.signIn.subject': { en: 'Line one\rBcc: x' } }],
    ['a subject override over 200 characters', { 'accountAccess.signIn.subject': { en: `  ${'s'.repeat(201)}  ` } }],
    ['an app name with a newline', { 'dynamic.appName': { en: 'Name\nBcc: x' } }],
    ['an app name with a carriage return', { 'dynamic.appName': { en: 'Name\rBcc: x' } }],
    ['an app name over 100 characters', { 'dynamic.appName': { en: 'n'.repeat(101) } }],
    ['another sentence over 1000 characters', { 'accountAccess.signIn.intro': { en: 'i'.repeat(1001) } }],
    ['an empty sentence', { 'accountAccess.signIn.intro': { en: '   ' } }]
  ])('ignores %s for the shipped text', (_label, overrides) => {
    expect(renderSignInMail('en', LINK, settingsWith(overrides))).toEqual(renderSignInMail('en', LINK));
  });

  it('keeps a subject override of exactly 200 characters and an app name of exactly 100 after trimming', () => {
    const settings = settingsWith({
      'accountAccess.signIn.subject': { en: ` ${'s'.repeat(200)} ` },
      'dynamic.appName': { en: ` ${'n'.repeat(100)} ` }
    });
    expect(renderSignInMail('en', LINK, settings).subject).toBe('s'.repeat(200));
    expect(renderRecoveryMail('en', LINK, settings).subject).toBe(`${'n'.repeat(100)}: Reset your password`);
  });
});

describe.each(MAILS)('rendering %s', (_mail, _name, _sentences, render) => {
  it.each(MAIL_LOCALES.map((locale) => [locale]))(
    'states %s as the language of its html part and as the locale it was rendered in',
    (locale) => {
      const mail = render(locale, LINK);
      expect(mail.locale).toBe(locale);
      expect(mail.html.startsWith(`<div lang="${locale}">`)).toBe(true);
      expect(mail.html.endsWith('</div>')).toBe(true);
      expect(count(mail.html, 'lang=')).toBe(1);
    }
  );

  it('states the default locale as the language of a mail rendered for a value outside the set', () => {
    const mail = render('de' as MailLocale, LINK);
    expect(mail.locale).toBe(DEFAULT_MAIL_LOCALE);
    expect(mail.html.startsWith(`<div lang="${DEFAULT_MAIL_LOCALE}">`)).toBe(true);
  });

  it('escapes every character HTML gives meaning to', () => {
    const hostile = "http://x.example/?a=\"><script>alert('1')</script>&b=1";
    const mail = render('en', hostile);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&quot;&gt;&lt;script&gt;alert(&#39;1&#39;)&lt;/script&gt;&amp;b=1');
    expect(count(mail.text, hostile)).toBe(1);
  });

  it('inserts a link holding replacement patterns as written', () => {
    const patterned = "http://x.example/?a=$&b=$1&c=$$&d=$'";
    expect(count(render('en', patterned).text, patterned)).toBe(1);
  });

  it('renders the default locale for a value outside the set', () => {
    for (const hostile of ['__proto__', 'constructor', 'de']) {
      expect(render(hostile as MailLocale, LINK).subject).toBe(render(DEFAULT_MAIL_LOCALE, LINK).subject);
    }
  });
});

describe('a mail without a branding', () => {
  it('holds its sentences and a plain link in its html, and no header', () => {
    expect(renderSignInMail('en', LINK).html).toBe(
      '<div lang="en"><p>Open this link to sign in:</p>' +
        `<p><a href="${ESCAPED_LINK}">Sign in</a></p>` +
        '<p>The link works once and expires soon, and only the newest link you asked for works. If it no longer works, ask for a new one in the application.</p>' +
        '<p>If you did not ask for this link, you can ignore this message.</p></div>'
    );
  });
});

/** A branding with both parts, and one with the button only. */
const BRANDINGS: ReadonlyArray<readonly [string, MailBranding]> = [
  [
    'a logo and a button',
    {
      logo: { url: 'http://127.0.0.1:54321/storage/v1/object/public/public-assets/p/project/branding/a.png' },
      button: { background: '#6b2d7a', color: '#ffffff' }
    }
  ],
  ['a button only', { logo: null, button: { background: '#f5f5f5', color: '#000000' } }]
];

/** The branded mails, each with its shipped sentences and its override name. */
const BRANDED_MAILS = [
  ['the sign-in mail', 'signIn', SIGN_IN_MAIL_TEMPLATES, renderSignInMail],
  ['the recovery mail', 'recovery', RECOVERY_MAIL_TEMPLATES, renderRecoveryMail],
  ['the administrators’ sign-in mail', 'adminSignIn', ADMIN_SIGN_IN_MAIL_TEMPLATES, renderAdminSignInMail],
  ['the administrators’ recovery mail', 'adminRecovery', ADMIN_RECOVERY_MAIL_TEMPLATES, renderAdminRecoveryMail]
] as const;

describe.each(BRANDED_MAILS)('%s with a branding', (_mail, name, shipped, render) => {
  const settings = settingsWith({
    'dynamic.appName': { fi: 'Nuorten vaalikone' },
    [`accountAccess.${name}.intro`]: { sv: 'Öppna länken till {appName}:' }
  });

  /** The html the branded renderer gives the sentences the mail resolves for a locale. */
  function expectedHtml(locale: MailLocale, branding: MailBranding): string {
    const appName = settings.appNames[locale] ?? DEFAULT_APP_NAMES[locale];
    function part(key: 'intro' | 'linkLabel' | 'once' | 'ignore'): string {
      const sentence = settings.sentences[`accountAccess.${name}.${key}`]?.[locale] ?? shipped[locale][key];
      return sentence.replace(/\{appName\}/g, () => appName);
    }
    return renderLinkMailHtml({
      locale,
      appName,
      intro: part('intro'),
      link: LINK,
      linkLabel: part('linkLabel'),
      once: part('once'),
      ignore: part('ignore'),
      branding
    });
  }

  describe.each(BRANDINGS)('of %s', (_label, branding) => {
    it.each(MAIL_LOCALES.map((locale) => [locale]))(
      'renders the branded html in %s with the subject and the text part unchanged',
      (locale) => {
        const plain = render(locale, LINK, settings);
        const branded = render(locale, LINK, { ...settings, branding });
        expect(branded.html).toBe(expectedHtml(locale, branding));
        expect(branded.html).not.toBe(plain.html);
        expect(branded.subject).toBe(plain.subject);
        expect(branded.text).toBe(plain.text);
        expect(branded.locale).toBe(plain.locale);
      }
    );
  });
});

describe('the address-confirmation mail with a branding', () => {
  it('stays plain', () => {
    for (const [, branding] of BRANDINGS) {
      for (const locale of MAIL_LOCALES) {
        expect(renderAddressConfirmationMail(locale, LINK, { ...EMPTY_MAIL_SETTINGS, branding })).toEqual(
          renderAddressConfirmationMail(locale, LINK)
        );
      }
    }
  });
});

describe('the address-change notice', () => {
  it('exists in every locale of the set, with a subject, a body and a line for an unexpected change', () => {
    expect(Object.keys(ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES).sort()).toEqual([...MAIL_LOCALES].sort());
    for (const locale of MAIL_LOCALES) {
      const notice = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[locale];
      for (const part of [notice.subject, notice.body, notice.unexpected]) expect(part.trim()).not.toBe('');
      expect(startsWithName(notice.subject, '{appName}')).toBe(true);
    }
  });

  it.each(MAIL_LOCALES)('in %s carries no link, no address and its app name', (locale) => {
    const notice = renderAddressChangeNotice({ locale, settings: EMPTY_MAIL_SETTINGS });
    expect(notice.locale).toBe(locale);
    for (const part of [notice.subject, notice.text, notice.html]) {
      expect(part).not.toMatch(/http|www\.|@/i);
      expect(part).not.toContain('{appName}');
    }
    expect(notice.html).not.toContain('<a');
    expect(startsWithName(notice.subject, DEFAULT_APP_NAMES[locale])).toBe(true);
    expect(notice.html.startsWith(`<div lang="${locale}">`)).toBe(true);
  });

  it("has a subject of its own that is none of the other mails' and none of the auth service's", () => {
    for (const locale of MAIL_LOCALES) {
      const subject = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const [, , other] of MAILS) {
        expect(subject).not.toBe(other[locale].subject);
      }
      expect(AUTH_SERVICE_SUBJECTS).not.toContain(withoutAppName(subject));
    }
  });

  it('names the project by its app-name override, escaped in the html part and as written in the text part', () => {
    const hostile = 'Vaalit <b>&</b> "2027"';
    const settings: MailSettings = { ...EMPTY_MAIL_SETTINGS, appNames: { fi: hostile } };
    const notice = renderAddressChangeNotice({ locale: 'fi', settings });
    expect(notice.subject.startsWith(`${hostile}: `)).toBe(true);
    expect(notice.html).not.toContain('<b>');
    expect(notice.html).toContain('Vaalit &lt;b&gt;&amp;&lt;/b&gt; &quot;2027&quot;');
    expect(renderAddressChangeNotice({ locale: 'sv', settings }).subject).toContain(DEFAULT_APP_NAMES.sv);
  });

  it('renders the default locale for a value outside the set', () => {
    const notice = renderAddressChangeNotice({ locale: 'de' as MailLocale, settings: EMPTY_MAIL_SETTINGS });
    expect(notice.locale).toBe(DEFAULT_MAIL_LOCALE);
  });

  it('uses a sentence override in its own locale only, with the app name, escaped in the html part', () => {
    const settings = settingsWith({
      'dynamic.appName': { sv: 'Unga valkompassen' },
      'accountAccess.addressChangeNotice.subject': { sv: '{appName} – ny adress' },
      'accountAccess.addressChangeNotice.body': { sv: 'Kommunen bytte din adress i {appName} <b>!</b>' },
      'accountAccess.addressChangeNotice.unexpected': { sv: 'Ring kommunen.' }
    });
    const notice = renderAddressChangeNotice({ locale: 'sv', settings });
    expect(notice.subject).toBe('Unga valkompassen – ny adress');
    expect(notice.text).toBe('Kommunen bytte din adress i Unga valkompassen <b>!</b>\n\nRing kommunen.\n');
    expect(notice.html).toContain('Kommunen bytte din adress i Unga valkompassen &lt;b&gt;!&lt;/b&gt;');
    expect(notice.html).not.toContain('<b>');
    expect(renderAddressChangeNotice({ locale: 'fi', settings })).toEqual(
      renderAddressChangeNotice({ locale: 'fi', settings: EMPTY_MAIL_SETTINGS })
    );
  });

  it('has an override key for each of its sentences', () => {
    expect([...ADDRESS_CHANGE_NOTICE_PARTS].sort()).toEqual(
      Object.keys(ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES.en).sort()
    );
  });
});

describe('the request-outcome notice', () => {
  /** A value holding every character HTML gives meaning to and every replacement pattern. */
  const HOSTILE = "<script>&\"'$&$'{appName}{party}{requested}{reason}";
  const ESCAPED_HOSTILE = '&lt;script&gt;&amp;&quot;&#39;$&amp;$&#39;{appName}{party}{requested}{reason}';

  /** Every outcome a notice can carry, each with values that appear nowhere in the shipped sentences. */
  const OUTCOMES: ReadonlyArray<RequestOutcomeNotice> = [
    { kind: 'parent', outcome: 'linked', requested: 'Asked Party', parentName: { en: 'Linked Party' }, reason: null },
    { kind: 'parent', outcome: 'created', requested: 'Asked Party', parentName: { en: 'New Party' }, reason: null },
    { kind: 'parent', outcome: 'rejected', requested: 'Asked Party', parentName: null, reason: 'Not registered' },
    { kind: 'parent', outcome: 'removed', requested: null, parentName: { en: 'Gone Party' }, reason: 'Duplicate' },
    { kind: 'name', outcome: 'approved', requested: null, parentName: null, reason: null },
    { kind: 'name', outcome: 'rejected', requested: null, parentName: null, reason: 'Misspelt' }
  ];

  const SENTENCE_KEYS = REQUEST_OUTCOME_NOTICE_PARTS;

  it('exists in every locale of the set, every sentence written and its placeholders in place', () => {
    expect(Object.keys(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES).sort()).toEqual([...MAIL_LOCALES].sort());
    for (const locale of MAIL_LOCALES) {
      const sentences = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[locale];
      expect(Object.keys(sentences).sort()).toEqual([...SENTENCE_KEYS].sort());
      for (const key of SENTENCE_KEYS) expect(sentences[key].trim()).not.toBe('');
      expect(startsWithName(sentences.subject, '{appName}')).toBe(true);
      expect(sentences.subject.replace('{appName}', '')).not.toMatch(/\{/);
      expect(sentences.parentLinked).toContain('{requested}');
      expect(sentences.parentLinked).toContain('{party}');
      expect(sentences.parentCreated).toContain('{requested}');
      expect(sentences.parentCreated).toContain('{party}');
      expect(sentences.parentRejected).toContain('{requested}');
      expect(sentences.parentRemoved).toContain('{party}');
      expect(sentences.reason).toContain('{reason}');
      expect(sentences.closing).toContain('{appName}');
      expect(Object.isFrozen(sentences)).toBe(true);
    }
    expect(Object.isFrozen(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES)).toBe(true);
  });

  it("has a subject of its own that is none of the other mails' and none of the auth service's", () => {
    for (const locale of MAIL_LOCALES) {
      const subject = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const other of [...MAILS.map(([, , templates]) => templates), ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES]) {
        expect(subject).not.toBe(other[locale].subject);
      }
      expect(AUTH_SERVICE_SUBJECTS).not.toContain(withoutAppName(subject));
    }
  });

  describe.each(MAIL_LOCALES)('in %s', (locale) => {
    it.each(OUTCOMES.map((notice) => [`${notice.kind} ${notice.outcome}`, notice] as const))(
      'renders %s with its app name in the subject, no link and no placeholder',
      (_name, notice) => {
        const mail = renderRequestOutcomeNotice({ locale, notices: [notice], settings: settingsWith({}, 'en') });
        expect(mail.locale).toBe(locale);
        expect(mail.subject).toBe(
          REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[locale].subject.replace('{appName}', DEFAULT_APP_NAMES[locale])
        );
        for (const part of [mail.subject, mail.text, mail.html]) {
          expect(part).not.toMatch(/http|www\.|@/i);
          expect(part).not.toMatch(/\{(appName|requested|party|reason)\}/);
        }
        expect(mail.html).not.toContain('<a');
        expect(mail.html.startsWith(`<div lang="${locale}">`)).toBe(true);
        expect(mail.text).toContain(DEFAULT_APP_NAMES[locale]);
        for (const value of [
          'Asked Party',
          'Linked Party',
          'New Party',
          'Gone Party',
          'Not registered',
          'Duplicate',
          'Misspelt'
        ]) {
          expect(mail.subject).not.toContain(value);
        }
      }
    );
  });

  it('names the requested and the linked party, and gives the reason of a rejection and a removal only', () => {
    const [linked, created, rejected, removed, approved, nameRejected] = OUTCOMES.map((notice) =>
      renderRequestOutcomeNotice({ locale: 'en', notices: [notice], settings: settingsWith({}, 'en') })
    );
    expect(linked.text).toContain('Asked Party');
    expect(linked.text).toContain('Linked Party');
    expect(created.text).toContain('New Party');
    expect(rejected.text).toContain('Asked Party');
    expect(rejected.text).toContain('Not registered');
    expect(removed.text).toContain('Gone Party');
    expect(removed.text).toContain('Duplicate');
    expect(nameRejected.text).toContain('Misspelt');
    expect(approved.text).not.toContain(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en.reason.replace('{reason}', ''));

    const withReason = renderRequestOutcomeNotice({
      locale: 'en',
      settings: settingsWith({}, 'en'),
      notices: [
        { ...OUTCOMES[0], reason: 'Ignored on a link' },
        { ...OUTCOMES[4], reason: 'Ignored on an approval' }
      ]
    });
    expect(withReason.text).not.toContain('Ignored');
    expect(withReason.html).not.toContain('Ignored');
    const blank = renderRequestOutcomeNotice({
      locale: 'en',
      settings: settingsWith({}, 'en'),
      notices: [{ ...OUTCOMES[2], reason: '   ' }]
    });
    expect(blank.text).not.toContain(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en.reason.replace('{reason}', ''));
  });

  it('inserts <script> and every other markup character as written in the text part and escaped in the html part', () => {
    const notices: Array<RequestOutcomeNotice> = [
      { kind: 'parent', outcome: 'linked', requested: HOSTILE, parentName: { en: HOSTILE }, reason: null },
      { kind: 'parent', outcome: 'rejected', requested: 'Plain', parentName: null, reason: HOSTILE }
    ];
    const mail = renderRequestOutcomeNotice({ locale: 'en', notices, settings: settingsWith({}, 'en') });
    expect(count(mail.text, HOSTILE)).toBe(3);
    expect(mail.html).not.toContain('<script>');
    expect(count(mail.html, ESCAPED_HOSTILE)).toBe(3);
    expect(unescaped(mail.html)).toContain(HOSTILE);
    expect(mail.subject).toBe(`${DEFAULT_APP_NAMES.en}: ${REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en.subject.slice(11)}`);
  });

  it('inserts a value holding $& or a placeholder literally, never as a replacement pattern', () => {
    const reason = 'Use $& and $1 and {appName} and {party}';
    const mail = renderRequestOutcomeNotice({
      locale: 'en',
      settings: settingsWith({}, 'en'),
      notices: [{ kind: 'name', outcome: 'rejected', requested: null, parentName: null, reason }]
    });
    expect(mail.text).toContain(reason);
    expect(unescaped(mail.html)).toContain(reason);
    expect(mail.text).not.toContain(`Use ${DEFAULT_APP_NAMES.en}`);
  });

  it("reads the party's name in the recipient's locale, then the project default, then any locale", () => {
    const parentName = { sv: 'Svenska partiet', fi: 'Suomen puolue', de: 'Deutsche Partei' };
    function render(locale: MailLocale, defaultLocale: string | null, name: Record<string, string>): string {
      return renderRequestOutcomeNotice({
        locale,
        settings: settingsWith({}, defaultLocale),
        notices: [{ kind: 'parent', outcome: 'linked', requested: 'X', parentName: name, reason: null }]
      }).text;
    }
    expect(render('sv', 'fi', parentName)).toContain('Svenska partiet');
    expect(render('en', 'fi', parentName)).toContain('Suomen puolue');
    expect(render('en', 'fr', { de: 'Deutsche Partei' })).toContain('Deutsche Partei');
    expect(render('en', null, { sv: '  ', de: 'Deutsche Partei' })).toContain('Deutsche Partei');
  });

  it('renders one sentence per notice, in the order given, before the closing', () => {
    const notices: Array<RequestOutcomeNotice> = [
      { kind: 'name', outcome: 'approved', requested: null, parentName: null, reason: null },
      { kind: 'parent', outcome: 'rejected', requested: 'First', parentName: null, reason: null },
      { kind: 'parent', outcome: 'linked', requested: 'Second', parentName: { en: 'Third' }, reason: null }
    ];
    const mail = renderRequestOutcomeNotice({ locale: 'en', notices, settings: settingsWith({}, 'en') });
    const sentences = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en;
    const approved = mail.text.indexOf(sentences.nameApproved);
    const first = mail.text.indexOf('First');
    const second = mail.text.indexOf('Second');
    const closing = mail.text.indexOf(sentences.closing.replace('{appName}', DEFAULT_APP_NAMES.en));
    expect(approved).toBeGreaterThanOrEqual(0);
    expect([approved, first, second, closing]).toEqual([approved, first, second, closing].sort((a, b) => a - b));
    expect(count(mail.html, '<p>')).toBe(4);
  });

  it('uses a sentence override in its own locale only, filling its placeholders with the values as text', () => {
    const settings = settingsWith({
      'accountAccess.requestOutcomeNotice.parentRejected': { en: 'The municipality refused “{requested}” <i>.' },
      'accountAccess.requestOutcomeNotice.reason': { en: 'Because: {reason}' },
      'accountAccess.requestOutcomeNotice.closing': { en: 'Questions? Ask {appName}.' }
    });
    const notices: Array<RequestOutcomeNotice> = [OUTCOMES[2]];
    const mail = renderRequestOutcomeNotice({ locale: 'en', notices, settings });
    expect(mail.text).toBe(
      `The municipality refused “Asked Party” <i>.\n\nBecause: Not registered\n\nQuestions? Ask ${DEFAULT_APP_NAMES.en}.\n`
    );
    expect(mail.html).toContain('The municipality refused “Asked Party” &lt;i&gt;.');
    expect(mail.html).not.toContain('<i>');
    expect(renderRequestOutcomeNotice({ locale: 'fi', notices, settings })).toEqual(
      renderRequestOutcomeNotice({ locale: 'fi', notices, settings: EMPTY_MAIL_SETTINGS })
    );
  });

  it('fills only the app name in a subject override, so no requested name, party name or reason reaches the header', () => {
    const settings = settingsWith({
      'accountAccess.requestOutcomeNotice.subject': { en: '{appName}: {requested} {party} {reason}' }
    });
    const mail = renderRequestOutcomeNotice({ locale: 'en', notices: [OUTCOMES[2], OUTCOMES[3]], settings });
    expect(mail.subject).toBe(`${DEFAULT_APP_NAMES.en}: {requested} {party} {reason}`);
    for (const value of ['Asked Party', 'Gone Party', 'Not registered', 'Duplicate']) {
      expect(mail.subject).not.toContain(value);
    }
  });

  it('renders the default locale for a value outside the set, and uses an app-name override in its own locale only', () => {
    const notices: Array<RequestOutcomeNotice> = [OUTCOMES[4]];
    expect(
      renderRequestOutcomeNotice({ locale: 'de' as MailLocale, notices, settings: settingsWith({}, null) }).locale
    ).toBe(DEFAULT_MAIL_LOCALE);
    const hostile = 'Vaalit <b>&</b>';
    const settings: MailSettings = { ...EMPTY_MAIL_SETTINGS, appNames: { fi: hostile } };
    const fi = renderRequestOutcomeNotice({ locale: 'fi', notices, settings: { ...settings, defaultLocale: 'fi' } });
    expect(fi.subject.startsWith(`${hostile}: `)).toBe(true);
    expect(fi.text).toContain(hostile);
    expect(fi.html).not.toContain('<b>');
    expect(fi.html).toContain('Vaalit &lt;b&gt;&amp;&lt;/b&gt;');
    expect(
      renderRequestOutcomeNotice({ locale: 'sv', notices, settings: { ...settings, defaultLocale: 'fi' } }).subject
    ).toContain(DEFAULT_APP_NAMES.sv);
  });
});

describe('escapeHtml', () => {
  it('escapes the ampersand first, so an existing reference is not double-decoded', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
  });
});

describe('the support ticket notice', () => {
  const ADMIN_LINK = 'https://admin.example.test/admin/00000000-0000-4000-8000-000000000001/support?ticket=t1&x=1';
  const ESCAPED_ADMIN_LINK = ADMIN_LINK.replace('&', '&amp;');

  /** A ticket as the claim answers it, with values that appear nowhere in the shipped sentences. */
  const TICKET: SupportTicketNoticeTicket = {
    reference: 'K7M2Q9XZ',
    category: 'technical-error',
    message: 'Line one\nLine two',
    reply_email: 'reporter@example.test',
    reply_verified: true,
    app: 'contestant',
    route_id: '/contestant/login',
    locale: 'fi',
    build: 'build-123',
    entity_type: 'candidate',
    entity_id: '00000000-0000-4000-8000-0000000000e1'
  };

  function render(locale: MailLocale, ticket: Partial<SupportTicketNoticeTicket> = {}, waiting = 0) {
    return renderSupportTicketNotice({
      locale,
      appName: 'Nuorten vaalikone',
      ticket: { ...TICKET, ...ticket },
      waiting,
      link: ADMIN_LINK
    });
  }

  /** The camel-case name a category carries in the frontend's catalogue. */
  function camel(category: string): string {
    return category.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  }

  it('exists in every locale of the set, every part written and its placeholders in place', () => {
    expect(Object.keys(SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES).sort()).toEqual([...MAIL_LOCALES].sort());
    for (const locale of MAIL_LOCALES) {
      const sentences = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale];
      expect(Object.keys(sentences).sort()).toEqual([...SUPPORT_TICKET_NOTICE_PARTS, 'categories'].sort());
      for (const part of SUPPORT_TICKET_NOTICE_PARTS) expect(sentences[part].trim()).not.toBe('');
      expect(startsWithName(sentences.subject, '{appName}')).toBe(true);
      expect(sentences.subject).toContain('{reference}');
      expect(sentences.subject.replace('{appName}', '').replace('{reference}', '')).not.toMatch(/\{/);
      expect(sentences.intro).toContain('{appName}');
      for (const [part, placeholder] of [
        ['reference', '{reference}'],
        ['category', '{category}'],
        ['app', '{app}'],
        ['route', '{route}'],
        ['locale', '{locale}'],
        ['build', '{build}'],
        ['entity', '{entity}'],
        ['replyVerified', '{email}'],
        ['replyUnverified', '{email}'],
        ['waiting', '{count}']
      ] as const)
        expect(sentences[part]).toContain(placeholder);
      expect(Object.isFrozen(sentences)).toBe(true);
    }
    expect(Object.isFrozen(SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES)).toBe(true);
  });

  it.each(MAIL_LOCALES)('names each category in %s as the support form does', (locale) => {
    const categories = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].categories;
    expect(Object.keys(categories).sort()).toEqual([...SUPPORT_TICKET_MAIL_CATEGORIES].sort());
    for (const category of SUPPORT_TICKET_MAIL_CATEGORIES)
      expect(categories[category]).toBe(
        catalogueValue(locale, 'support.json', ['support', 'category', camel(category)])
      );
  });

  it("has a subject of its own that is none of the other mails' and none of the auth service's", () => {
    for (const locale of MAIL_LOCALES) {
      const subject = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const other of [
        ...MAILS.map(([, , templates]) => templates),
        ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
        REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES
      ])
        expect(subject).not.toBe(other[locale].subject);
      expect(AUTH_SERVICE_SUBJECTS).not.toContain(withoutAppName(subject));
    }
  });

  describe.each(MAIL_LOCALES)('in %s', (locale) => {
    it('carries the app name and the reference in its subject and nothing the sender wrote', () => {
      const mail = render(locale, {
        message: 'Hello\r\nBcc: victim@example.test\nSubject: x',
        reply_email: 'a@b.test'
      });
      expect(mail.locale).toBe(locale);
      expect(startsWithName(mail.subject, 'Nuorten vaalikone')).toBe(true);
      expect(mail.subject).toContain('K7M2Q9XZ');
      expect(mail.subject).not.toMatch(/[\r\n]/);
      for (const text of ['Bcc', 'victim', 'Hello', 'a@b.test']) expect(mail.subject).not.toContain(text);
    });

    it('holds the message as written in the text part and escaped in the html part, its line breaks kept', () => {
      const message = '<script>alert(1)</script> & "quoted"\nnext line';
      const mail = render(locale, { message });
      expect(mail.text).toContain(message);
      expect(mail.html).not.toContain('<script>');
      expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quoted&quot;<br>next line');
      expect(mail.html).toMatch(new RegExp(`^<div lang="${locale}">`));
    });

    it('holds the link once, as written in the text part and as an escaped href in the html part', () => {
      const mail = render(locale);
      expect(count(mail.text, ADMIN_LINK)).toBe(1);
      expect(mail.html).toContain(`<a href="${ESCAPED_ADMIN_LINK}">`);
      expect(mail.html).toContain(escapeHtml(SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].linkLabel));
    });

    it('states the waiting tickets only when there are some', () => {
      const sentence = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].waiting;
      const lead = sentence.split('{count}')[0] || sentence.split('{count}')[1];
      expect(render(locale, {}, 0).text).not.toContain(lead.trim());
      const waiting = render(locale, {}, 3);
      expect(waiting.text).toContain(sentence.replace('{count}', '3'));
      expect(waiting.html).toContain(escapeHtml(sentence.replace('{count}', '3')));
    });

    it('marks a verified reply address verified, an unverified one unverified, and says when there is none', () => {
      const sentences = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale];
      expect(render(locale).text).toContain(sentences.replyVerified.replace('{email}', 'reporter@example.test'));
      const unverified = render(locale, { reply_verified: false }).text;
      expect(unverified).toContain(sentences.replyUnverified.replace('{email}', 'reporter@example.test'));
      expect(unverified).not.toContain(sentences.replyVerified.replace('{email}', 'reporter@example.test'));
      const none = render(locale, { reply_email: null, reply_verified: false }).text;
      expect(none).toContain(sentences.noReply);
      expect(none).not.toContain('reporter@example.test');
    });

    it('labels the details, leaving out the ones the ticket does not have', () => {
      const sentences = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale];
      const full = render(locale).text;
      expect(full).toContain(sentences.reference.replace('{reference}', 'K7M2Q9XZ'));
      expect(full).toContain(sentences.category.replace('{category}', sentences.categories['technical-error']));
      expect(full).toContain(sentences.route.replace('{route}', '/contestant/login'));
      expect(full).toContain(sentences.build.replace('{build}', 'build-123'));
      expect(full).toContain('00000000-0000-4000-8000-0000000000e1');
      const bare = render(locale, {
        app: null,
        route_id: null,
        locale: null,
        build: null,
        entity_type: null,
        entity_id: null
      }).text;
      for (const part of ['app', 'route', 'locale', 'build', 'entity'] as const)
        expect(bare).not.toContain(sentences[part].split('{')[0].trim());
    });

    it('inserts a value holding a placeholder or a replacement pattern as written', () => {
      const hostile = "$&$'{appName}{reference}{count}{email}";
      const mail = render(locale, { message: hostile, route_id: hostile });
      expect(mail.text).toContain(hostile);
      expect(count(mail.text, 'Nuorten vaalikone')).toBe(count(render(locale).text, 'Nuorten vaalikone'));
    });
  });

  it('renders the default locale for a value outside the set and names an unknown category as other', () => {
    const mail = renderSupportTicketNotice({
      locale: 'xx' as MailLocale,
      appName: 'App',
      ticket: { ...TICKET, category: 'bogus' },
      waiting: 0,
      link: ADMIN_LINK
    });
    expect(mail.locale).toBe(DEFAULT_MAIL_LOCALE);
    expect(mail.text).toContain(SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES.en.categories.other);
  });
});
