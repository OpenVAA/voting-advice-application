/**
 * The send of one bulk mail batch for a served project: the project's sender identity, one message per recipient handed to the transport, and one `mail` line per recipient.
 *
 * Every effect is a dependency passed in, so the module has no Deno imports, no URL imports and no reference to the Deno global, and vitest can import it.
 */

import { sendLogged } from '../_shared/failureDetail.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { composeMessage, mailIdentity } from '../_shared/mailTransport.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailMessage } from '../_shared/mailTransport.ts';

/** One rendered message of the batch and its recipient. */
export interface BulkMail {
  email: string;
  /** The template locale the message was rendered in. */
  locale: string;
  subject: string;
  text: string;
  html: string;
}

/** What happened to one recipient's message. */
export type BulkOutcome = { outcome: 'sent' } | { outcome: 'failed'; error: string };

/** Every effect of a bulk send. */
export interface BulkSendDeps {
  /** The project's mail settings. Rejects when they cannot be read. */
  mailSettings(): Promise<MailSettings>;
  /** `SMTP_FROM` as configured. */
  smtpFrom: string;
  /** The deployment's default contact, or undefined. */
  defaultReplyTo: string | undefined;
  /** The mail transport. Rejects when it does not accept a message. */
  transport: { sendMail(message: MailMessage): Promise<unknown> };
  /** Write one log line, bound to the served project. It never receives an address. */
  log: Log;
}

/**
 * Send each message of a batch as the served project, one after another.
 *
 * @param mails - The rendered messages
 * @param deps - Every effect, injected
 * @returns Each message's outcome, in the order of `mails`. Never rejects for a failed send or a failed settings read: a failed read sends as the configured sender with no project name or contact.
 */
export async function sendBulk(mails: ReadonlyArray<BulkMail>, deps: BulkSendDeps): Promise<Array<BulkOutcome>> {
  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings());
  const identity = mailIdentity({
    smtpFrom: deps.smtpFrom,
    sender: settings,
    defaultReplyTo: deps.defaultReplyTo
  });

  const outcomes: Array<BulkOutcome> = [];
  for (const mail of mails) {
    try {
      await sendLogged(deps, { mail: 'bulk', locale: mail.locale }, () =>
        deps.transport.sendMail(composeMessage({ ...mail, to: mail.email }, identity))
      );
      outcomes.push({ outcome: 'sent' });
    } catch (error) {
      outcomes.push({ outcome: 'failed', error: error instanceof Error ? error.message : 'Unknown send error' });
    }
  }
  return outcomes;
}
