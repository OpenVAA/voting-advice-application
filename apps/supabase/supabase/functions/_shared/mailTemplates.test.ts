/**
 * The sign-in mail, the recovery mail and the address-confirmation mail: five sentences per locale for each, one locale per message directory of the frontend, the project's app name in every subject, and a project's overrides of the app name and of each sentence. The address-change notice and the request-outcome notice: their sentences in every locale, their app name, and the user-supplied values the outcome notice carries, as text in the text part and escaped in the html part.
 *
 * Every completeness case runs over all three mails. The locale set, the supported locales of the static settings, the label of the forgot-password control and the app name of each locale are read from their sources rather than restated, so a locale added to the application without a mail, a control renamed without its mail and an app name changed in a catalogue only fail here.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { escapeHtml as sharedEscapeHtml } from './escapeHtml.ts';
import { renderBrandedHtml } from './mailBranding.ts';
import {
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  DEFAULT_APP_NAMES,
  DEFAULT_MAIL_LOCALE,
  EMPTY_MAIL_SETTINGS,
  escapeHtml,
  MAIL_OVERRIDE_PARTS,
  parseMailSettings,
  RECOVERY_MAIL_TEMPLATES,
  renderAddressChangeNotice,
  renderAddressConfirmationMail,
  renderRecoveryMail,
  renderRequestOutcomeNotice,
  renderSignInMail,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES,
  resolveMailLocale,
  SIGN_IN_MAIL_LOCALES,
  SIGN_IN_MAIL_TEMPLATES
} from './mailTemplates.ts';
import { staticSettings } from '../../../../../packages/app-shared/src/settings/staticSettings.ts';
import type { MailBranding } from './mailBranding.ts';
import type { MailSettings, RequestOutcomeNotice, SignInMailLocale } from './mailTemplates.ts';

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

/** The three mails of the function, each with its override name, its sentences and its renderer. */
const MAILS = [
  ['the sign-in mail', 'signIn', SIGN_IN_MAIL_TEMPLATES, renderSignInMail],
  ['the recovery mail', 'recovery', RECOVERY_MAIL_TEMPLATES, renderRecoveryMail],
  [
    'the address-confirmation mail',
    'addressConfirmation',
    ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
    renderAddressConfirmationMail
  ]
] as const;

/** Every mail rendered in every locale with no settings, named by its mail and its locale. */
const RENDERED = MAILS.flatMap(([mail, , sentences, render]) =>
  SIGN_IN_MAIL_LOCALES.map((locale) => [mail, locale, render(locale, LINK), sentences[locale]] as const)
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
function catalogueValue(locale: SignInMailLocale, file: string, path: ReadonlyArray<string>): string {
  let value: unknown = JSON.parse(readFileSync(new URL(`${locale}/${file}`, MESSAGES), 'utf8'));
  for (const key of path) value = (value as Record<string, unknown>)[key];
  return value as string;
}

describe('the locale set', () => {
  it('equals the message directories of the frontend', () => {
    expect(MESSAGE_DIRECTORIES.length).toBeGreaterThan(0);
    expect([...SIGN_IN_MAIL_LOCALES].sort()).toEqual(MESSAGE_DIRECTORIES);
  });

  it.each(MAILS)('%s has sentences for every locale and no other', (_mail, _name, sentences) => {
    expect(Object.keys(sentences).sort()).toEqual([...SIGN_IN_MAIL_LOCALES].sort());
  });

  it('holds every locale the static settings support, and defaults to their default', () => {
    const supported = staticSettings.supportedLocales.map(({ code }) => code);
    expect(supported.length).toBeGreaterThan(0);
    for (const code of supported) expect(SIGN_IN_MAIL_LOCALES).toContain(code);
    const defaults = staticSettings.supportedLocales.filter(({ isDefault }) => isDefault).map(({ code }) => code);
    expect(defaults).toEqual([DEFAULT_MAIL_LOCALE]);
  });

  it('defaults to a locale of the set', () => {
    expect(SIGN_IN_MAIL_LOCALES).toContain(DEFAULT_MAIL_LOCALE);
    expect(DEFAULT_MAIL_LOCALE).toBe('en');
  });
});

describe('the default app names', () => {
  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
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
    expect(mail.subject.startsWith(`${DEFAULT_APP_NAMES[locale]}: `)).toBe(true);
    expect(sentences.subject.startsWith('{appName}: ')).toBe(true);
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
  it.each([
    [renderSignInMail, 'en', 'Election Compass: Sign-in link'],
    [renderSignInMail, 'fi', 'Vaalikone: Kirjautumislinkki'],
    [renderRecoveryMail, 'en', 'Election Compass: Reset your password'],
    [renderRecoveryMail, 'fi', 'Vaalikone: Salasanan palautus'],
    [renderAddressConfirmationMail, 'en', 'Election Compass: Confirm your email address']
  ] as const)('are as shipped (%#)', (render, locale, subject) => {
    expect(render(locale, LINK).subject).toBe(subject);
  });

  it.each(MAILS)('%s has a subject no other locale shares', (_mail, _name, _sentences, render) => {
    const subjects = SIGN_IN_MAIL_LOCALES.map((locale) => render(locale, LINK).subject);
    expect(new Set(subjects).size).toBe(subjects.length);
  });

  it('tell the three mails apart in every locale', () => {
    const subjects = MAILS.flatMap(([, , , render]) =>
      SIGN_IN_MAIL_LOCALES.map((locale) => render(locale, LINK).subject)
    );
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
  function onceSentence(locale: SignInMailLocale): string {
    return SIGN_IN_MAIL_TEMPLATES[locale].once.split(/(?<=\.)\s/)[0];
  }

  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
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

  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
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

describe('the forgot-password control', () => {
  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
    'is named in the recovery mail for %s by the label the catalogue gives it',
    (locale) => {
      const label = catalogueValue(locale, 'common.json', ['common', 'account', 'forgotPassword']);
      const mail = renderRecoveryMail(locale, LINK);
      expect(label.trim()).not.toBe('');
      expect(count(mail.text, label)).toBe(1);
      expect(count(unescaped(mail.html), label)).toBe(1);
    }
  );
});

describe('resolveMailLocale', () => {
  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))('returns %s for itself', (locale) => {
    expect(resolveMailLocale(locale)).toBe(locale);
    expect(resolveMailLocale(locale, 'fi')).toBe(locale);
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
  ])('returns the default for %s with no fallback, and the fallback when it is in the set', (_label, input) => {
    expect(resolveMailLocale(input)).toBe(DEFAULT_MAIL_LOCALE);
    expect(resolveMailLocale(input, 'sv')).toBe('sv');
  });

  it.each([
    ['an unknown code', 'de'],
    ['the prototype key', '__proto__'],
    ['an inherited method name', 'toString'],
    ['a number', 7],
    ['null', null]
  ])('returns the default for a request with no locale and a fallback that is %s', (_label, fallback) => {
    expect(resolveMailLocale(undefined, fallback)).toBe(DEFAULT_MAIL_LOCALE);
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
    expect(parsed).toEqual({ defaultLocale: 'fi', appNames: { fi: 'Nimi' }, sentences: {} });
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
      appNames: { fi: 'Nimi', sv: 'Namn' },
      sentences: {
        'accountAccess.recovery.intro': { sv: 'Hej' },
        'accountAccess.signIn.subject': { fi: '{appName} – linkki' }
      }
    });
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
  it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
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
    const mail = render('de' as SignInMailLocale, LINK);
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
      expect(render(hostile as SignInMailLocale, LINK).subject).toBe(render(DEFAULT_MAIL_LOCALE, LINK).subject);
    }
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
  ['the recovery mail', 'recovery', RECOVERY_MAIL_TEMPLATES, renderRecoveryMail]
] as const;

describe.each(BRANDED_MAILS)('%s with a branding', (_mail, name, shipped, render) => {
  const settings = settingsWith({
    'dynamic.appName': { fi: 'Nuorten vaalikone' },
    [`accountAccess.${name}.intro`]: { sv: 'Öppna länken till {appName}:' }
  });

  /** The html the branded renderer gives the sentences the mail resolves for a locale. */
  function expectedHtml(locale: SignInMailLocale, branding: MailBranding): string {
    const appName = settings.appNames[locale] ?? DEFAULT_APP_NAMES[locale];
    function part(key: 'intro' | 'linkLabel' | 'once' | 'ignore'): string {
      const sentence = settings.sentences[`accountAccess.${name}.${key}`]?.[locale] ?? shipped[locale][key];
      return sentence.replace(/\{appName\}/g, () => appName);
    }
    return renderBrandedHtml({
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
    it.each(SIGN_IN_MAIL_LOCALES.map((locale) => [locale]))(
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

  it('renders the plain html for a null branding', () => {
    for (const locale of SIGN_IN_MAIL_LOCALES) {
      expect(render(locale, LINK, { ...settings, branding: null })).toEqual(render(locale, LINK, settings));
    }
  });
});

describe('the address-confirmation mail with a branding', () => {
  it('stays plain', () => {
    for (const [, branding] of BRANDINGS) {
      for (const locale of SIGN_IN_MAIL_LOCALES) {
        expect(renderAddressConfirmationMail(locale, LINK, { ...EMPTY_MAIL_SETTINGS, branding })).toEqual(
          renderAddressConfirmationMail(locale, LINK)
        );
      }
    }
  });
});

describe('escapeHtml', () => {
  it('is the shared implementation, re-exported', () => {
    expect(escapeHtml).toBe(sharedEscapeHtml);
  });
});

describe('the address-change notice', () => {
  it('exists in every locale of the set, with a subject, a body and a line for an unexpected change', () => {
    expect(Object.keys(ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES).sort()).toEqual([...SIGN_IN_MAIL_LOCALES].sort());
    for (const locale of SIGN_IN_MAIL_LOCALES) {
      const notice = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[locale];
      for (const part of [notice.subject, notice.body, notice.unexpected]) expect(part.trim()).not.toBe('');
      expect(notice.subject.startsWith('{appName}: ')).toBe(true);
    }
  });

  it.each(SIGN_IN_MAIL_LOCALES)('in %s carries no link, no address and its app name', (locale) => {
    const notice = renderAddressChangeNotice({ locale, settings: EMPTY_MAIL_SETTINGS });
    expect(notice.locale).toBe(locale);
    for (const part of [notice.subject, notice.text, notice.html]) {
      expect(part).not.toMatch(/http|www\.|@/i);
      expect(part).not.toContain('{appName}');
    }
    expect(notice.html).not.toContain('<a');
    expect(notice.subject.startsWith(`${DEFAULT_APP_NAMES[locale]}: `)).toBe(true);
    expect(notice.html.startsWith(`<div lang="${locale}">`)).toBe(true);
  });

  it("has a subject of its own that is none of the other mails' and none of the auth service's", () => {
    for (const locale of SIGN_IN_MAIL_LOCALES) {
      const subject = ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const other of [SIGN_IN_MAIL_TEMPLATES, RECOVERY_MAIL_TEMPLATES, ADDRESS_CONFIRMATION_MAIL_TEMPLATES]) {
        expect(subject).not.toBe(other[locale].subject);
      }
      expect(AUTH_SERVICE_SUBJECTS).not.toContain(subject.replace('{appName}: ', ''));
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
    const notice = renderAddressChangeNotice({ locale: 'de' as SignInMailLocale, settings: EMPTY_MAIL_SETTINGS });
    expect(notice.locale).toBe(DEFAULT_MAIL_LOCALE);
  });
});

describe('the request-outcome notice', () => {
  /** A value holding every character HTML gives meaning to and every replacement pattern. */
  const HOSTILE = "<script>&\"'$&$'{appName}{party}{requested}{reason}";
  const ESCAPED_HOSTILE = '&lt;script&gt;&amp;&quot;&#39;$&amp;$&#39;{appName}{party}{requested}{reason}';

  /** Every outcome a notice can carry, each with values that appear nowhere in the shipped sentences. */
  const OUTCOMES: ReadonlyArray<RequestOutcomeNotice> = [
    { kind: 'parent', outcome: 'linked', requested: 'Asked Party', parent_name: { en: 'Linked Party' }, reason: null },
    { kind: 'parent', outcome: 'created', requested: 'Asked Party', parent_name: { en: 'New Party' }, reason: null },
    { kind: 'parent', outcome: 'rejected', requested: 'Asked Party', parent_name: null, reason: 'Not registered' },
    { kind: 'parent', outcome: 'removed', requested: null, parent_name: { en: 'Gone Party' }, reason: 'Duplicate' },
    { kind: 'name', outcome: 'approved', requested: null, parent_name: null, reason: null },
    { kind: 'name', outcome: 'rejected', requested: null, parent_name: null, reason: 'Misspelt' }
  ];

  const SENTENCE_KEYS = [
    'subject',
    'parentLinked',
    'parentCreated',
    'parentRejected',
    'parentRemoved',
    'nameApproved',
    'nameRejected',
    'reason',
    'closing'
  ] as const;

  it('exists in every locale of the set, every sentence written and its placeholders in place', () => {
    expect(Object.keys(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES).sort()).toEqual([...SIGN_IN_MAIL_LOCALES].sort());
    for (const locale of SIGN_IN_MAIL_LOCALES) {
      const sentences = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[locale];
      expect(Object.keys(sentences).sort()).toEqual([...SENTENCE_KEYS].sort());
      for (const key of SENTENCE_KEYS) expect(sentences[key].trim()).not.toBe('');
      expect(sentences.subject.startsWith('{appName}: ')).toBe(true);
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
    for (const locale of SIGN_IN_MAIL_LOCALES) {
      const subject = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const other of [
        SIGN_IN_MAIL_TEMPLATES,
        RECOVERY_MAIL_TEMPLATES,
        ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
        ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES
      ]) {
        expect(subject).not.toBe(other[locale].subject);
      }
      expect(AUTH_SERVICE_SUBJECTS).not.toContain(subject.replace('{appName}: ', ''));
    }
  });

  describe.each(SIGN_IN_MAIL_LOCALES)('in %s', (locale) => {
    it.each(OUTCOMES.map((notice) => [`${notice.kind} ${notice.outcome}`, notice] as const))(
      'renders %s with its app name in the subject, no link and no placeholder',
      (_name, notice) => {
        const mail = renderRequestOutcomeNotice({ locale, defaultLocale: 'en', notices: [notice] });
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
      renderRequestOutcomeNotice({ locale: 'en', defaultLocale: 'en', notices: [notice] })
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
      defaultLocale: 'en',
      notices: [
        { ...OUTCOMES[0], reason: 'Ignored on a link' },
        { ...OUTCOMES[4], reason: 'Ignored on an approval' }
      ]
    });
    expect(withReason.text).not.toContain('Ignored');
    expect(withReason.html).not.toContain('Ignored');
    const blank = renderRequestOutcomeNotice({
      locale: 'en',
      defaultLocale: 'en',
      notices: [{ ...OUTCOMES[2], reason: '   ' }]
    });
    expect(blank.text).not.toContain(REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en.reason.replace('{reason}', ''));
  });

  it('inserts <script> and every other markup character as written in the text part and escaped in the html part', () => {
    const notices: Array<RequestOutcomeNotice> = [
      { kind: 'parent', outcome: 'linked', requested: HOSTILE, parent_name: { en: HOSTILE }, reason: null },
      { kind: 'parent', outcome: 'rejected', requested: 'Plain', parent_name: null, reason: HOSTILE }
    ];
    const mail = renderRequestOutcomeNotice({ locale: 'en', defaultLocale: 'en', notices });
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
      defaultLocale: 'en',
      notices: [{ kind: 'name', outcome: 'rejected', requested: null, parent_name: null, reason }]
    });
    expect(mail.text).toContain(reason);
    expect(unescaped(mail.html)).toContain(reason);
    expect(mail.text).not.toContain(`Use ${DEFAULT_APP_NAMES.en}`);
  });

  it("reads the party's name in the recipient's locale, then the project default, then any locale", () => {
    const parentName = { sv: 'Svenska partiet', fi: 'Suomen puolue', de: 'Deutsche Partei' };
    function render(locale: SignInMailLocale, defaultLocale: string | null, name: Record<string, string>): string {
      return renderRequestOutcomeNotice({
        locale,
        defaultLocale,
        notices: [{ kind: 'parent', outcome: 'linked', requested: 'X', parent_name: name, reason: null }]
      }).text;
    }
    expect(render('sv', 'fi', parentName)).toContain('Svenska partiet');
    expect(render('en', 'fi', parentName)).toContain('Suomen puolue');
    expect(render('en', 'fr', { de: 'Deutsche Partei' })).toContain('Deutsche Partei');
    expect(render('en', null, { sv: '  ', de: 'Deutsche Partei' })).toContain('Deutsche Partei');
  });

  it('renders one sentence per notice, in the order given, before the closing', () => {
    const notices: Array<RequestOutcomeNotice> = [
      { kind: 'name', outcome: 'approved', requested: null, parent_name: null, reason: null },
      { kind: 'parent', outcome: 'rejected', requested: 'First', parent_name: null, reason: null },
      { kind: 'parent', outcome: 'linked', requested: 'Second', parent_name: { en: 'Third' }, reason: null }
    ];
    const mail = renderRequestOutcomeNotice({ locale: 'en', defaultLocale: 'en', notices });
    const sentences = REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES.en;
    const approved = mail.text.indexOf(sentences.nameApproved);
    const first = mail.text.indexOf('First');
    const second = mail.text.indexOf('Second');
    const closing = mail.text.indexOf(sentences.closing.replace('{appName}', DEFAULT_APP_NAMES.en));
    expect(approved).toBeGreaterThanOrEqual(0);
    expect([approved, first, second, closing]).toEqual([approved, first, second, closing].sort((a, b) => a - b));
    expect(count(mail.html, '<p>')).toBe(4);
  });

  it('renders the default locale for a value outside the set, and uses an app-name override in its own locale only', () => {
    const notices: Array<RequestOutcomeNotice> = [OUTCOMES[4]];
    expect(renderRequestOutcomeNotice({ locale: 'de' as SignInMailLocale, defaultLocale: null, notices }).locale).toBe(
      DEFAULT_MAIL_LOCALE
    );
    const hostile = 'Vaalit <b>&</b>';
    const settings: MailSettings = { ...EMPTY_MAIL_SETTINGS, appNames: { fi: hostile } };
    const fi = renderRequestOutcomeNotice({ locale: 'fi', defaultLocale: 'fi', notices, settings });
    expect(fi.subject.startsWith(`${hostile}: `)).toBe(true);
    expect(fi.text).toContain(hostile);
    expect(fi.html).not.toContain('<b>');
    expect(fi.html).toContain('Vaalit &lt;b&gt;&amp;&lt;/b&gt;');
    expect(renderRequestOutcomeNotice({ locale: 'sv', defaultLocale: 'fi', notices, settings }).subject).toContain(
      DEFAULT_APP_NAMES.sv
    );
  });
});
