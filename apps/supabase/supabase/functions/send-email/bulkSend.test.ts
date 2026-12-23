/**
 * The bulk send of `send-email`, with fakes for the settings read, the transport and the logger: the identity every message is sent with, the one `mail` line per recipient, and the project on every line.
 */

import { describe, expect, it } from 'vitest';
import { sendBulk } from './bulkSend.ts';
import { bindLog } from '../_shared/failureDetail.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import type { Log, LogFields } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailMessage } from '../_shared/mailTransport.ts';
import type { BulkMail, BulkSendDeps } from './bulkSend.ts';

const P1 = '22222222-3333-4444-5555-666666666666';
const P2 = '33333333-4444-5555-6666-777777777777';
const SMTP_FROM = 'OpenVAA <noreply@openvaa.org>';
const NAMED: MailSettings = { ...EMPTY_MAIL_SETTINGS, senderName: 'Project One', adminContact: 'contact@p1.example' };

const MAILS: Array<BulkMail> = [
  { email: 'first@example.org', locale: 'fi', subject: 'Hei', text: 'Teksti', html: '<p>Teksti</p>' },
  { email: 'second@example.org', locale: 'en', subject: 'Hello', text: 'Text', html: '<p>Text</p>' }
];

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
    await sendBulk(P1, MAILS, deps);
    expect(sent).toHaveLength(2);
    for (const message of sent) {
      expect(message.from).toEqual({ name: 'Project One', address: 'noreply@openvaa.org' });
      expect(message.replyTo).toBe('contact@p1.example');
    }
    expect(sent.map((message) => message.to)).toEqual(['first@example.org', 'second@example.org']);
  });

  it('hands the transport each rendered message with its own locale as the Content-Language', async () => {
    const { deps, sent } = harness();
    await sendBulk(P1, MAILS, deps);
    expect(sent).toEqual(
      MAILS.map(({ email, locale, subject, text, html }) => ({
        from: SMTP_FROM,
        to: email,
        subject,
        text,
        html,
        headers: { 'Content-Language': locale }
      }))
    );
  });

  it('replies to the default contact when the project names none, and sends SMTP_FROM as written without a display name', async () => {
    const { deps, sent } = harness({ defaultReplyTo: 'default@openvaa.org' });
    await sendBulk(P1, MAILS, deps);
    expect(sent[0].from).toBe(SMTP_FROM);
    expect(sent[0].replyTo).toBe('default@openvaa.org');
  });

  it('sends as the deployment, with no Reply-To, when the settings cannot be read, and writes one line saying so', async () => {
    const { deps, sent, lines } = harness({
      settings: async () => {
        throw Object.assign(new Error('read failed for contact@p1.example'), { code: 'PGRST301' });
      }
    });
    await sendBulk(P1, MAILS, deps);
    expect(sent[0].from).toBe(SMTP_FROM);
    expect(sent[0]).not.toHaveProperty('replyTo');
    expect(lines[0]).toEqual([
      'the mail settings could not be read; the configured sender is used',
      { project: P1, name: 'Error', code: 'PGRST301' }
    ]);
  });
});

describe('sendBulk: the outcomes and the mail lines', () => {
  it('answers each recipient sent or failed, with the failure message', async () => {
    const { deps } = harness({ rejects: ['second@example.org'] });
    await expect(sendBulk(P1, MAILS, deps)).resolves.toEqual([
      { outcome: 'sent' },
      { outcome: 'failed', error: 'the transport refused second@example.org' }
    ]);
  });

  it('writes one mail line per recipient with the project, the locale and the outcome, and no address', async () => {
    const { deps, lines } = harness({ rejects: ['second@example.org'] });
    await sendBulk(P1, MAILS, deps);
    expect(lines).toEqual([
      ['mail', { project: P1, event: 'mail', mail: 'bulk', locale: 'fi', outcome: 'sent' }],
      ['mail', { project: P1, event: 'mail', mail: 'bulk', locale: 'en', outcome: 'failed' }]
    ]);
    expect(JSON.stringify(lines)).not.toContain('@');
  });

  it("writes each of two projects' lines with its own project", async () => {
    const first = harness();
    const second = harness();
    await sendBulk(P1, MAILS, first.deps);
    await sendBulk(P2, MAILS, second.deps);
    expect(first.lines.map(([, fields]) => fields?.project)).toEqual([P1, P1]);
    expect(second.lines.map(([, fields]) => fields?.project)).toEqual([P2, P2]);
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
    await sendBulk(P2, MAILS, deps);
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
    await expect(sendBulk(P1, MAILS, deps)).resolves.toHaveLength(2);
  });
});
