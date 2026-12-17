/**
 * The send of one bulk mail batch for a served project: the project's sender identity, one message per recipient handed to the transport, and one `mail` line per recipient.
 *
 * Every effect is a dependency passed in, so the module has no Deno imports, no URL imports and no reference to the Deno global, and vitest can import it.
 */

import { describeFailure, say } from '../_shared/failureDetail.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import { mailIdentity } from '../_shared/mailTransport.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailIdentity } from '../_shared/mailTransport.ts';

/** One rendered message of the batch and its recipient. */
export interface BulkMail {
  email: string;
  /** The template locale the message was rendered in. */
  locale: string;
  subject: string;
  text: string;
  html: string;
}

/** What the transport is handed for one recipient. */
export interface BulkMessage {
  from: MailIdentity['from'];
  replyTo?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** What happened to one recipient's message. */
export type BulkOutcome = { outcome: 'sent' } | { outcome: 'failed'; error: string };

/** Every effect of a bulk send. */
export interface BulkSendDeps {
  /** The project's mail settings. Rejects when they cannot be read. */
  mailSettings(): Promise<Pick<MailSettings, 'senderName' | 'adminContact'>>;
  /** `SMTP_FROM` as configured. */
  smtpFrom: string;
  /** The deployment's default contact, or undefined. */
  defaultReplyTo: string | undefined;
  /** The mail transport. Rejects when it does not accept a message. */
  transport: { sendMail(message: BulkMessage): Promise<unknown> };
  /** Write one log line. It never receives an address. */
  log: Log;
}

/**
 * Send each message of a batch as the served project, one after another.
 *
 * @param projectId - The served project, named on every `mail` line
 * @param mails - The rendered messages
 * @param deps - Every effect, injected
 * @returns Each message's outcome, in the order of `mails`. Never rejects for a failed send or a failed settings read: a failed read sends as the configured sender with no project name or contact.
 */
export async function sendBulk(
  projectId: string,
  mails: ReadonlyArray<BulkMail>,
  deps: BulkSendDeps
): Promise<Array<BulkOutcome>> {
  const settings = await deps.mailSettings().catch((error) => {
    say(deps, 'the mail settings could not be read; the configured sender is used', {
      project: projectId,
      ...describeFailure(error)
    });
    return EMPTY_MAIL_SETTINGS;
  });
  const identity = mailIdentity({
    smtpFrom: deps.smtpFrom,
    senderName: settings.senderName,
    contact: settings.adminContact,
    defaultReplyTo: deps.defaultReplyTo
  });

  const outcomes: Array<BulkOutcome> = [];
  for (const mail of mails) {
    try {
      await deps.transport.sendMail({
        from: identity.from,
        ...(identity.replyTo === undefined ? {} : { replyTo: identity.replyTo }),
        to: mail.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html
      });
      say(deps, 'mail', { project: projectId, event: 'mail', mail: 'bulk', locale: mail.locale, outcome: 'sent' });
      outcomes.push({ outcome: 'sent' });
    } catch (error) {
      say(deps, 'mail', { project: projectId, event: 'mail', mail: 'bulk', locale: mail.locale, outcome: 'failed' });
      outcomes.push({ outcome: 'failed', error: error instanceof Error ? error.message : 'Unknown send error' });
    }
  }
  return outcomes;
}
