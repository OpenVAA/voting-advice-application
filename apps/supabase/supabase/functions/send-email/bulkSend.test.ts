/**
 * The bulk send of `send-email`, with fakes for the settings read, the transport and the logger: the identity every message is sent with, the one `mail` line per recipient, and the project a bound logger puts on every line.
 */

import { describe, expect, it } from 'vitest';
import { dryRunResults, INCOMPLETE_MAIL_ERROR, sendBulk } from './bulkSend.ts';
import { bindLog } from '../_shared/failureDetail.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import type { Log, LogFields } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailMessage } from '../_shared/mailTransport.ts';
import type { BulkMail, BulkSendDeps, IncompleteMail } from './bulkSend.ts';

const P2 = '33333333-4444-5555-6666-777777777777';
const SMTP_FROM = 'OpenVAA <noreply@openvaa.org>';
const NAMED: MailSettings = { ...EMPTY_MAIL_SETTINGS, senderName: 'Project One', adminContact: 'contact@p1.example' };

const MAILS: Array<BulkMail> = [
  { email: 'first@example.org', locale: 'fi', subject: 'Hei', text: 'Teksti', html: '<p>Teksti</p>' },
  { email: 'second@example.org', locale: 'en', subject: 'Hello', text: 'Text', html: '<p>Text</p>' }
];

/** A recipient no complete message could be rendered for. */
const INCOMPLETE: IncompleteMail = { email: 'third@example.org', error: INCOMPLETE_MAIL_ERROR };

interface Behaviour {
  settings?: () => Promise<MailSettings>;
  /** The recipients whose send the transport rejects. */
  rejects?: Array<string>;
  defaultReplyTo?: string;
  log?: Log;
}

function harness(behaviour: Behaviour = {}) {
  const sent: Array<MailMessage> = [];
  const lines: Array<[string, LogFields | undefined]> = [];
  const deps: BulkSendDeps = {
    mailSettings: behaviour.settings ?? (async () => EMPTY_MAIL_SETTINGS),
    smtpFrom: SMTP_FROM,
    defaultReplyTo: behaviour.defaultReplyTo,
    transport: {
      async sendMail(message) {
        sent.push(message);
        if (behaviour.rejects?.includes(message.to)) {
          throw new Error(`the transport refused ${message.to}`);
        }
      }
    },
    log: behaviour.log ?? ((message, fields) => lines.push([message, fields]))
  };
  return { deps, sent, lines };
}

describe('sendBulk: the identity', () => {
  it("sends every message from SMTP_FROM's address under the project's display name, replying to its contact", async () => {
    const { deps, sent } = harness({ settings: async () => NAMED });
    await sendBulk(MAILS, deps);
    expect(sent).toHaveLength(2);
    for (const message of sent) {
      expect(message.from).toEqual({ name: 'Project One', address: 'noreply@openvaa.org' });
      expect(message.replyTo).toBe('contact@p1.example');
    }
    expect(sent.map((message) => message.to)).toEqual(['first@example.org', 'second@example.org']);
  });

  it('hands the transport each rendered message with its own locale as the Content-Language and the language of its HTML', async () => {
    const { deps, sent } = harness();
    await sendBulk(MAILS, deps);
    expect(sent).toEqual(
      MAILS.map(({ email, locale, subject, text, html }) => ({
        from: SMTP_FROM,
        to: email,
        subject,
        text,
        html: `<div lang="${locale}">${html}</div>`,
        headers: { 'Content-Language': locale }
      }))
    );
  });

  it('replies to the default contact when the project names none, and sends SMTP_FROM as written without a display name', async () => {
    const { deps, sent } = harness({ defaultReplyTo: 'default@openvaa.org' });
    await sendBulk(MAILS, deps);
    expect(sent[0].from).toBe(SMTP_FROM);
    expect(sent[0].replyTo).toBe('default@openvaa.org');
  });

  it('sends as the deployment, with no Reply-To, when the settings cannot be read, and writes one line saying so', async () => {
    const { deps, sent, lines } = harness({
      settings: async () => {
        throw Object.assign(new Error('read failed for contact@p1.example'), { code: 'PGRST301' });
      }
    });
    await sendBulk(MAILS, deps);
    expect(sent[0].from).toBe(SMTP_FROM);
    expect(sent[0]).not.toHaveProperty('replyTo');
    expect(lines[0]).toEqual([
      'the mail settings could not be read; the defaults are used',
      { name: 'Error', code: 'PGRST301' }
    ]);
  });
});

describe('sendBulk: a recipient without a complete message', () => {
  it('sends them nothing, answers them as failed in their place, and writes one failed mail line', async () => {
    const { deps, sent, lines } = harness();
    await expect(sendBulk([MAILS[0], INCOMPLETE, MAILS[1]], deps)).resolves.toEqual([
      { outcome: 'sent' },
      { outcome: 'failed', error: INCOMPLETE_MAIL_ERROR },
      { outcome: 'sent' }
    ]);
    expect(sent.map((message) => message.to)).toEqual(['first@example.org', 'second@example.org']);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toEqual(['mail', { event: 'mail', mail: 'bulk', outcome: 'failed', code: 'ERR_MAIL_INCOMPLETE' }]);
    expect(JSON.stringify(lines)).not.toContain('@');
  });
});

describe('dryRunResults', () => {
  it('answers each rendered message, and a recipient without a complete one as failed with the same error', () => {
    expect(
      dryRunResults([
        { ...MAILS[0], user_id: 'u1' },
        { ...INCOMPLETE, user_id: 'u3' }
      ])
    ).toEqual([
      { user_id: 'u1', email: 'first@example.org', subject: 'Hei', body: 'Teksti' },
      { user_id: 'u3', email: 'third@example.org', status: 'failed', error: INCOMPLETE_MAIL_ERROR }
    ]);
  });
});

describe('sendBulk: the outcomes and the mail lines', () => {
  it('answers each recipient sent or failed, with the failure message', async () => {
    const { deps } = harness({ rejects: ['second@example.org'] });
    await expect(sendBulk(MAILS, deps)).resolves.toEqual([
      { outcome: 'sent' },
      { outcome: 'failed', error: 'the transport refused second@example.org' }
    ]);
  });

  it('writes one mail line per recipient with the locale, the outcome and a failure’s name, and no address', async () => {
    const { deps, lines } = harness({ rejects: ['second@example.org'] });
    await sendBulk(MAILS, deps);
    expect(lines).toEqual([
      ['mail', { event: 'mail', mail: 'bulk', locale: 'fi', outcome: 'sent' }],
      ['mail', { event: 'mail', mail: 'bulk', locale: 'en', outcome: 'failed', name: 'Error' }]
    ]);
    expect(JSON.stringify(lines)).not.toContain('@');
  });

  it('writes every line with the served project through a bound logger, the failure lines included', async () => {
    const lines: Array<[string, LogFields | undefined]> = [];
    const log = bindLog((message, fields) => lines.push([message, fields]), { project: P2 });
    const { deps } = harness({
      log,
      rejects: ['first@example.org', 'second@example.org'],
      settings: async () => {
        throw new Error('read failed');
      }
    });
    await sendBulk(MAILS, deps);
    expect(lines).toHaveLength(3);
    for (const [message, fields] of lines) expect(fields?.project, message).toBe(P2);
  });

  it('cannot reject because the logger throws', async () => {
    const { deps } = harness({
      log: () => {
        throw new Error('the logger failed');
      },
      rejects: ['first@example.org']
    });
    await expect(sendBulk(MAILS, deps)).resolves.toHaveLength(2);
  });
});
