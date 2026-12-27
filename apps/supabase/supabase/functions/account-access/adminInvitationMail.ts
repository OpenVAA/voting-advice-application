/**
 * The mail of an invitation to the Admin App, asked for by whoever made the invitation: the database's answer on the invitation, then the mail.
 *
 * The mail signs nobody in: its link opens the page where the invited person asks for a sign-in link, so it works for as long as the invitation does, whereas a sign-in link expires within the hour. It is the deployment's mail, sent with no project's settings, and names what the invitation is to.
 *
 * Every effect is a dependency passed in. The module has no Deno imports, no URL imports, no reference to the Deno global and no client.
 */

import { describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { EMPTY_MAIL_SETTINGS, renderAdminInvitationMail, resolveMailLocale } from '../_shared/mailTemplates.ts';
import { adminSignInLinkPageUrl } from '../_shared/signInLink.ts';
import type { CountMail, Log } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { AdminInvitationMailOutcome, MailAdminInvitationRequest } from './contract.ts';

/** Every effect of an invitation mail. */
export interface AdminInvitationMailDeps {
  /** The origin the Admin App is served on, where the link starts. */
  adminOrigin: string;
  /** The answer of `admin_invitation_mail_request` to the caller, whose token it is asked with. Rejects for an invitation the caller may not have mailed. */
  invitation(invitationId: string): Promise<unknown>;
  /** Hand one mail to the transport, sent as the given sender. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail, sender: MailSender): Promise<void>;
  /** Count one mail of the deployment. */
  countMail: CountMail;
  /** Write one log line. It never receives an address or a name. */
  log: Log;
}

/**
 * Mail one invitation, if the database lets the caller have it mailed now.
 *
 * @param request - The parsed `mail-admin-invitation` body
 * @param deps - Every effect, injected
 * @returns `'sent'` when the mail was handed to the transport, `'refused'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function mailAdminInvitation(
  { invitationId, locale: requested }: MailAdminInvitationRequest,
  deps: AdminInvitationMailDeps
): Promise<AdminInvitationMailOutcome> {
  try {
    const invitation = await deps.invitation(invitationId);
    if (!isPlainObject(invitation) || typeof invitation.email !== 'string' || typeof invitation.name !== 'string') {
      return 'refused';
    }
    const { email, name } = invitation;
    const locale = resolveMailLocale(requested);
    const mail = renderAdminInvitationMail(locale, adminSignInLinkPageUrl({ origin: deps.adminOrigin, locale }), name);
    await sendLogged(deps, { mail: 'adminInvitation', locale }, () =>
      deps.sendMail({ to: email, ...mail }, EMPTY_MAIL_SETTINGS)
    );
    return 'sent';
  } catch (error) {
    say(deps, 'an invitation was not mailed', describeFailure(error));
    return 'refused';
  }
}
