/**
 * The mail of an invitation to the Admin App, asked for by whoever made the invitation: the database's answer on the invitation, then the mail.
 *
 * The mail signs nobody in: its link opens the page where the invited person asks for a sign-in link, so it works for as long as the invitation does, whereas a sign-in link expires within the hour. It is the deployment's mail, sent with no project's settings, and names what the invitation is to.
 *
 * Every effect is a dependency passed in. The module has no Deno imports, no URL imports, no reference to the Deno global and no client.
 */

import { describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { EMPTY_MAIL_SETTINGS, renderAdminAppInvitationMail, resolveMailLocale } from '../_shared/mailTemplates.ts';
import { appPageUrl } from '../_shared/signInLink.ts';
import type { MailEffects } from '../_shared/mailEffects.ts';
import type { AdminInvitationMailOutcome, MailAdminInvitationRequest } from './contract.ts';

/** Every effect of an invitation mail: the mail effects of {@link MailEffects} and the rest. */
export interface AdminInvitationMailDeps extends MailEffects {
  /** The origin the Admin App is served on, where the link starts. */
  adminOrigin: string;
  /** The answer of `admin_invitation_mail_request` to the caller, whose token it is asked with. Null when a limit keeps the mail back for now, and `{ refused: 'inactive' }` while the account is suspended. Rejects for an invitation the caller may not have mailed. */
  invitation(invitationId: string): Promise<unknown>;
}

/**
 * Mail one invitation, if the database lets the caller have it mailed now.
 *
 * @param request - The parsed `mail-admin-invitation` body
 * @param deps - Every effect, injected
 * @returns `'sent'` when the mail was handed to the transport, `'limited'` when a limit held it back, `'inactive'` when the account is suspended, `'refused'` otherwise. Never rejects: a failure is logged by its name and code and is an outcome.
 */
export async function mailAdminInvitation(
  { invitationId, locale: requested }: MailAdminInvitationRequest,
  deps: AdminInvitationMailDeps
): Promise<AdminInvitationMailOutcome> {
  try {
    const invitation = await deps.invitation(invitationId);
    if (invitation === null) {
      say(deps, 'an invitation was not mailed: a limit held it back');
      return 'limited';
    }
    if (isPlainObject(invitation) && invitation.refused === 'inactive') {
      say(deps, 'an invitation was not mailed: the account is suspended');
      return 'inactive';
    }
    if (!isPlainObject(invitation) || typeof invitation.email !== 'string' || typeof invitation.name !== 'string') {
      return 'refused';
    }
    const { email, name } = invitation;
    const locale = resolveMailLocale(requested);
    const page = appPageUrl({ origin: deps.adminOrigin, locale, page: 'adminForgotPassword' });
    const mail = renderAdminAppInvitationMail(locale, page, name);
    await sendLogged(deps, { mail: 'adminAppInvitation', locale }, () =>
      deps.sendMail({ to: email, ...mail }, EMPTY_MAIL_SETTINGS)
    );
    return 'sent';
  } catch (error) {
    say(deps, 'an invitation was not mailed', describeFailure(error));
    return 'refused';
  }
}
