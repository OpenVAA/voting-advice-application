/**
 * The support ticket notice: its sentences, category labels, detail labels, entity type labels and Contestant App label in every locale, held equal to the frontend's catalogues, the categories and the apps held equal to the ones a ticket can be filed under and from, and the user-supplied values it carries, as text in the text part and escaped in the html part.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  renderSupportTicketNotice,
  SUPPORT_TICKET_MAIL_APPS,
  SUPPORT_TICKET_MAIL_CATEGORIES,
  SUPPORT_TICKET_MAIL_ENTITY_TYPES,
  SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES,
  SUPPORT_TICKET_NOTICE_PARTS
} from './ticketNotice.ts';
import {
  SUPPORT_TICKET_APPS,
  SUPPORT_TICKET_CATEGORIES
} from '../../../../../packages/app-shared/src/data/schemas/supportTicket.schema.ts';
import { escapeHtml } from '../_shared/escapeHtml.ts';
import {
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  ADMIN_RECOVERY_MAIL_TEMPLATES,
  ADMIN_SIGN_IN_MAIL_TEMPLATES,
  DEFAULT_MAIL_LOCALE,
  MAIL_LOCALES,
  RECOVERY_MAIL_TEMPLATES,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES,
  SIGN_IN_MAIL_TEMPLATES
} from '../_shared/mailTemplates.ts';
import type { MailLocale } from '../_shared/mailTemplates.ts';
import type { SupportTicketNoticeTicket } from './ticketNotice.ts';

const MESSAGES = new URL('../../../../frontend/messages/', import.meta.url);

/** The subjects the auth service uses for its own mails. A mail of this function must be told apart from each. */
const AUTH_SERVICE_SUBJECTS = [
  'Your sign-in link',
  'Reset your password',
  'You have been invited',
  'Confirm your signup',
  'Confirm your email change'
];

/** How many times a string holds another. */
function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** Whether a subject starts with a name and the colon of a locale: `: `, or ` : ` in French. */
function startsWithName(subject: string, name: string): boolean {
  return subject.startsWith(`${name}: `) || subject.startsWith(`${name} : `);
}

/** A shipped subject without its leading `{appName}` and colon. */
function withoutAppName(subject: string): string {
  return subject.replace(/^\{appName\} ?: /, '');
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
      expect(Object.keys(sentences).sort()).toEqual(
        [...SUPPORT_TICKET_NOTICE_PARTS, 'categories', 'entityTypes', 'apps'].sort()
      );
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

  it('knows the categories a ticket can be filed under, and no other', () => {
    expect([...SUPPORT_TICKET_MAIL_CATEGORIES]).toEqual([...SUPPORT_TICKET_CATEGORIES]);
  });

  it('knows the apps a ticket can be filed from, and no other', () => {
    expect([...SUPPORT_TICKET_MAIL_APPS]).toEqual([...SUPPORT_TICKET_APPS]);
  });

  it.each(MAIL_LOCALES)('names each app in %s, the Contestant App as the frontend does', (locale) => {
    const apps = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].apps;
    expect(Object.keys(apps).sort()).toEqual([...SUPPORT_TICKET_MAIL_APPS].sort());
    for (const app of SUPPORT_TICKET_MAIL_APPS) expect(apps[app].trim()).not.toBe('');
    expect(apps.contestant).toBe(
      catalogueValue(locale, 'dynamic.json', ['dynamic', 'contestantAppName', 'candidateAndOrganization'])
    );
  });

  it.each(MAIL_LOCALES)(
    'labels the app, the page, the language and the build in %s as the Support page does',
    (locale) => {
      for (const [part, key] of [
        ['app', 'app'],
        ['route', 'routeId'],
        ['locale', 'locale'],
        ['build', 'build']
      ] as const)
        expect(SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale][part].split(/ ?: /)[0]).toBe(
          catalogueValue(locale, 'support.json', ['support', 'details', 'key', key])
        );
    }
  );

  it.each(MAIL_LOCALES)('names each entity type in %s as the app does', (locale) => {
    const entityTypes = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].entityTypes;
    expect(Object.keys(entityTypes).sort()).toEqual([...SUPPORT_TICKET_MAIL_ENTITY_TYPES].sort());
    for (const type of SUPPORT_TICKET_MAIL_ENTITY_TYPES)
      expect(entityTypes[type]).toBe(catalogueValue(locale, 'common.json', ['common', type, 'singular']));
  });

  it("has a subject of its own that is none of the other mails' and none of the auth service's", () => {
    for (const locale of MAIL_LOCALES) {
      const subject = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[locale].subject;
      for (const other of [
        SIGN_IN_MAIL_TEMPLATES,
        RECOVERY_MAIL_TEMPLATES,
        ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
        ADMIN_SIGN_IN_MAIL_TEMPLATES,
        ADMIN_RECOVERY_MAIL_TEMPLATES,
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
      expect(full).toContain(sentences.app.replace('{app}', sentences.apps.contestant));
      expect(full).toContain(sentences.route.replace('{route}', '/contestant/login'));
      expect(full).toContain(sentences.build.replace('{build}', 'build-123'));
      expect(full).toContain(
        sentences.entity.replace(
          '{entity}',
          `${sentences.entityTypes.candidate} (00000000-0000-4000-8000-0000000000e1)`
        )
      );
      expect(count(render(locale).html, '<li>')).toBe(7);
      const bare = render(locale, {
        app: null,
        route_id: null,
        locale: null,
        build: null,
        entity_type: null,
        entity_id: null
      });
      expect(count(bare.html, '<li>')).toBe(2);
      for (const part of ['app', 'route', 'locale', 'build', 'entity'] as const)
        expect(bare.text).not.toContain(sentences[part].split('{')[0].trim());
    });

    it('inserts a value holding a placeholder or a replacement pattern as written', () => {
      const hostile = "$&$'{appName}{reference}{count}{email}";
      const mail = render(locale, { message: hostile, route_id: hostile });
      expect(mail.text).toContain(hostile);
      expect(count(mail.text, 'Nuorten vaalikone')).toBe(count(render(locale).text, 'Nuorten vaalikone'));
    });
  });

  it('leaves out the entity of a type it has no label for', () => {
    const mail = render('en', { entity_type: 'constituency' });
    expect(mail.text).not.toContain('constituency');
    expect(mail.text).not.toContain('00000000-0000-4000-8000-0000000000e1');
  });

  it('leaves out an app it has no label for', () => {
    const mail = render('en', { app: 'bogus' });
    expect(mail.text).not.toContain('bogus');
    expect(mail.text).not.toContain('App:');
  });

  it("marks the message with the page's locale only when that is a mail locale other than the notice's", () => {
    const paragraph = 'Line one<br>Line two</p>';
    expect(render('fi', { locale: 'sv' }).html).toContain(`<p lang="sv">${paragraph}`);
    for (const locale of ['fi', 'xx', '"><script>', null])
      expect(render('fi', { locale }).html).toContain(`<p>${paragraph}`);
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
