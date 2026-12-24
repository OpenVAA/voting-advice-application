/**
 * A mass mail's texts and one recipient's copy: what keeps the texts from being sent, the one language a copy is written in, and what enters the HTML part.
 */

import { describe, expect, it } from 'vitest';
import { EMPTY_MAIL_SETTINGS } from './mailTemplates.ts';
import {
  dailyLimit,
  DEFAULT_DAILY_LIMIT,
  massMailProblems,
  massMailRecipients,
  massMailTemplates,
  renderMassMail
} from './massMail.ts';
import type { MassMailRecipient } from './massMail.ts';

const RECIPIENT: MassMailRecipient = {
  key: 'k1',
  email: 'ada@example.test',
  entityId: 'e1',
  hasAccount: true,
  preferredLocale: 'fi',
  variables: {
    'candidate.first_name': 'Ada',
    'candidate.last_name': 'Love',
    'organization.name': { en: 'The Party', fi: 'Puolue' }
  }
};

function render(
  templates: Record<string, { subject: string; body: string }>,
  recipient: Partial<MassMailRecipient> = {}
) {
  return renderMassMail({
    recipient: { ...RECIPIENT, ...recipient },
    templates,
    defaultLocale: 'en',
    settings: { ...EMPTY_MAIL_SETTINGS, appNames: { fi: 'Vaalikone' } },
    origin: 'https://vaa.example.test'
  });
}

function problems(templates: Record<string, { subject: string; body: string }>, everyoneHasAccount = true) {
  return massMailProblems({ templates, entityType: 'candidate', defaultLocale: 'en', everyoneHasAccount });
}

describe('dailyLimit', () => {
  it.each([undefined, '', '0', '-5', '1.5', 'many', '1e9'])('reads %s as the default', (value) => {
    expect(dailyLimit(value)).toBe(DEFAULT_DAILY_LIMIT);
  });

  it('reads a whole number', () => {
    expect(dailyLimit(' 250 ')).toBe(250);
  });
});

describe('massMailRecipients', () => {
  const row = { key: 'k', email: 'a@b.c', entity_id: 'e', has_account: false, preferred_locale: 'en', variables: {} };

  it('reads the database rows', () => {
    expect(massMailRecipients([row])).toEqual([
      { key: 'k', email: 'a@b.c', entityId: 'e', hasAccount: false, preferredLocale: 'en', variables: {} }
    ]);
  });

  it.each([null, [null], [{ ...row, email: '' }], [{ ...row, variables: null }], [{ ...row, has_account: 1 }]])(
    'refuses another shape',
    (value) => {
      expect(massMailRecipients(value)).toBeNull();
    }
  );
});

describe('massMailTemplates', () => {
  it('trims the texts and leaves out an unwritten language', () => {
    expect(
      massMailTemplates({
        en: { subject: ' Hi ', body: 'a\r\nb ' },
        fi: { subject: ' ', body: '' },
        sv: { subject: 'Hej' }
      })
    ).toEqual({ en: { subject: 'Hi', body: 'a\nb' }, sv: { subject: 'Hej', body: '' } });
  });
});

describe('massMailProblems', () => {
  it('finds none in a mail with known variables', () => {
    expect(
      problems({ en: { subject: '{{ app.name }}', body: '{{candidate.first_name}} {{account.email}} {{app.url}}' } })
    ).toEqual([]);
  });

  it('asks for the default language and for both parts', () => {
    expect(problems({ fi: { subject: 'Hei', body: '' } })).toEqual([
      { code: 'default-missing', locale: 'en' },
      { code: 'half-written', locale: 'fi' }
    ]);
  });

  it('names a variable that does not exist and a broken one', () => {
    expect(problems({ en: { subject: '{{party}}', body: 'Hi {{ first name }}' } })).toEqual([
      { code: 'unknown-variable', locale: 'en', variable: 'party' },
      { code: 'unknown-variable', locale: 'en', variable: '{{ first name }}' }
    ]);
  });

  it('refuses an account variable where someone has no account', () => {
    expect(problems({ en: { subject: 'Hi', body: '{{account.email}}' } }, false)).toEqual([
      { code: 'needs-account', locale: 'en', variable: 'account.email' }
    ]);
  });

  it('knows no candidate variable in a mail to organizations', () => {
    expect(
      massMailProblems({
        templates: { en: { subject: 'Hi', body: '{{candidate.first_name}}' } },
        entityType: 'organization',
        defaultLocale: 'en',
        everyoneHasAccount: true
      })
    ).toEqual([{ code: 'unknown-variable', locale: 'en', variable: 'candidate.first_name' }]);
  });
});

describe('renderMassMail', () => {
  const EN = { subject: 'Hi {{candidate.first_name}}', body: 'From {{organization.name}}' };
  const FI = { subject: 'Hei {{candidate.first_name}}', body: '{{organization.name}} ja {{app.name}}' };

  it("writes in the recipient's language", () => {
    expect(render({ en: EN, fi: FI })).toEqual({
      locale: 'fi',
      subject: 'Hei Ada',
      text: 'Puolue ja Vaalikone\n',
      html: '<div lang="fi"><p>Puolue ja Vaalikone</p></div>'
    });
  });

  it('falls back whole to the default language', () => {
    expect(render({ en: EN })).toMatchObject({ locale: 'en', text: 'From The Party\n' });
    expect(
      render({ en: EN, fi: FI }, { variables: { ...RECIPIENT.variables, 'organization.name': { en: 'The Party' } } })
    ).toMatchObject({ locale: 'en', subject: 'Hi Ada' });
  });

  it('gives no mail to a recipient who lacks what every language names', () => {
    expect(render({ en: EN, fi: FI }, { variables: { 'candidate.first_name': 'Ada' } })).toBeNull();
    expect(render({ en: EN }, { variables: { ...RECIPIENT.variables, 'candidate.first_name': ' ' } })).toBeNull();
  });

  it('names an account address only for one who has an account', () => {
    const templates = { en: { subject: 'Hi', body: '{{account.email}}' } };
    expect(render(templates)?.text).toBe('ada@example.test\n');
    expect(render(templates, { hasAccount: false })).toBeNull();
  });

  it('links to the page the recipient starts from', () => {
    const templates = { en: { subject: 'Hi', body: 'Go to {{app.url}}.' } };
    expect(render(templates)?.html).toBe(
      '<div lang="en"><p>Go to <a href="https://vaa.example.test/en/contestant">https://vaa.example.test/en/contestant</a>.</p></div>'
    );
    expect(render(templates, { hasAccount: false })?.text).toBe(
      'Go to https://vaa.example.test/en/contestant/register?mode=email.\n'
    );
  });

  it('makes paragraphs and links of the text, and leaves every value as text', () => {
    const mail = render(
      {
        en: {
          subject: 'Hi {{candidate.last_name}}',
          body: 'One & <b>two</b>\nhttps://a.test/x?y=1&z=2.\n\n{{candidate.last_name}}'
        }
      },
      { variables: { 'candidate.last_name': '<a href="https://evil.test">x</a>\nhttps://evil.test' } }
    );
    expect(mail?.html).toBe(
      '<div lang="en"><p>One &amp; &lt;b&gt;two&lt;/b&gt;<br><a href="https://a.test/x?y=1&amp;z=2">https://a.test/x?y=1&amp;z=2</a>.</p>' +
        '<p>&lt;a href=&quot;https://evil.test&quot;&gt;x&lt;/a&gt;<br>https://evil.test</p></div>'
    );
    expect(mail?.subject).not.toContain('\n');
  });
});
