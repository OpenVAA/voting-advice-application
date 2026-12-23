/**
 * The send of one bulk mail batch for a served project: the project's sender identity, one message handed to the transport per recipient with a complete mail, and one `mail` line per recipient.
 *
 * Every effect is a dependency passed in, so the module has no Deno imports, no URL imports and no reference to the Deno global, and vitest can import it.
 */

import { say, sendLogged } from '../_shared/failureDetail.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { escapeHtml } from '../_shared/mailTemplates.ts';
import { composeMessage, mailIdentity } from '../_shared/mailTransport.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailMessage } from '../_shared/mailTransport.ts';

/** One rendered message of the batch and its recipient. */
export interface BulkMail {
  email: string;
  /** The locale the message is written in. */
  locale: string;
  subject: string;
  text: string;
  html: string;
}

/** A recipient no complete message could be rendered for. Nothing is sent to them. */
export interface IncompleteMail {
  email: string;
  error: typeof INCOMPLETE_MAIL_ERROR;
}

/** The error a recipient is reported with when neither their preferred language nor the project's default language gives a complete message. */
export const INCOMPLETE_MAIL_ERROR =
  "No complete message in the recipient's language or the project's default language";

/** One recipient's entry in the function's answer. */
export interface RecipientResult {
  user_id: string;
  email: string;
  status?: 'sent' | 'failed';
  error?: string;
  subject?: string;
  body?: string;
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
 * Send each message of a batch as the served project, one after another, in an HTML part marked with its language. A recipient without a complete message is sent nothing and answered as failed, with one failed `mail` line.
 *
 * @param mails - The batch
 * @param deps - Every effect, injected
 * @returns Each message's outcome, in the order of `mails`. Never rejects for a failed send or a failed settings read: a failed read sends as the configured sender with no project name or contact.
 */
export async function sendBulk(
  mails: ReadonlyArray<BulkMail | IncompleteMail>,
  deps: BulkSendDeps
): Promise<Array<BulkOutcome>> {
  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings());
  const identity = mailIdentity({
    smtpFrom: deps.smtpFrom,
    sender: settings,
    defaultReplyTo: deps.defaultReplyTo
  });

  const outcomes: Array<BulkOutcome> = [];
  for (const mail of mails) {
    if ('error' in mail) {
      say(deps, 'mail', { event: 'mail', mail: 'bulk', outcome: 'failed', code: 'ERR_MAIL_INCOMPLETE' });
      outcomes.push({ outcome: 'failed', error: mail.error });
      continue;
    }
    const html = `<div lang="${escapeHtml(mail.locale)}">${mail.html}</div>`;
    try {
      await sendLogged(deps, { mail: 'bulk', locale: mail.locale }, () =>
        deps.transport.sendMail(composeMessage({ ...mail, html, to: mail.email }, identity))
      );
      outcomes.push({ outcome: 'sent' });
    } catch (error) {
      outcomes.push({ outcome: 'failed', error: error instanceof Error ? error.message : 'Unknown send error' });
    }
  }
  return outcomes;
}

/**
 * The results of a dry run: each rendered message, and each recipient without a complete one as failed, exactly as a send would report them.
 *
 * @param mails - The batch, each entry with its recipient's user id
 * @returns One result per entry, in the same order
 */
export function dryRunResults(
  mails: ReadonlyArray<(BulkMail | IncompleteMail) & { user_id: string }>
): Array<RecipientResult> {
  return mails.map((mail) =>
    'error' in mail
      ? { user_id: mail.user_id, email: mail.email, status: 'failed', error: mail.error }
      : { user_id: mail.user_id, email: mail.email, subject: mail.subject, body: mail.text }
  );
}
