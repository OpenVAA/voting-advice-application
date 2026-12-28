/**
 * The effects of an operation that sends mails, which every such operation takes as dependencies.
 *
 * Types alone. They are not in `failureDetail.ts`, which the frontend's type check reads and which so imports nothing of the transport.
 */

import type { CountMail, Log } from './failureDetail.ts';
import type { OutgoingMail } from './mailer.ts';
import type { MailSender } from './mailTransport.ts';

/** The effects of an operation that sends mails, each bound to whom the request is served for. */
export interface MailEffects {
  /** Hand one mail to the transport, sent as the given sender. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail, sender: MailSender): Promise<void>;
  /** Count one mail for the served project, or for the deployment when the request names none. */
  countMail: CountMail;
  /** Write one log line. It never receives an address, a name, a code, an identifier, a token, a token hash, a link, a user id or a request; only a `mail` line names the mail's locale. */
  log: Log;
}
