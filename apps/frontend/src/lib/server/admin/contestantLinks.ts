/**
 * The actions that send or copy a contestant's password reset or sign-in link. The caller says which contestant, from the address or from the form.
 *
 * - `sendLink`: `{ type: 'done', notice: 'resetSent' | 'linkSent' }`, once the link was mailed.
 * - `copyLink`: `{ type: 'link', link }`. The link is told in this answer alone and is never logged.
 *
 * Both take the account (`userId`) with the kind of link (`mail`), or the invitation (`invitationId`), and answer a refusal as `fail(422, { type: 'refused', reason })`, 400 for a malformed form, 403 or 500.
 */

import { CONTESTANT_LINK_MAILS } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { linkMailOf } from '#lib/admin/contestants/contestantLinks.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { badInput, forbidden, internalError } from './actionFailures';
import { adminFormAction } from './requireAdminAction';
import type { ContestantAdminRefusal, ContestantLinkMail, ServedEntityType } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';

const LOG_PREFIX = '[Admin App contestant links]';

/**
 * Make the two actions.
 * @param contestantOf - The contestant a request is about, or null for a malformed one.
 */
export function contestantLinkActions<TEvent extends RequestEvent>(
  contestantOf: (event: TEvent, form: FormData) => { type: ServedEntityType; id: string } | null
) {
  return {
    sendLink: adminFormAction(async (event: TEvent, form, writer) => {
      const contestant = contestantOf(event, form);
      const target = linkTargetOf(form);
      if (!contestant || !target) return badInput();
      const outcome = await writer.sendLink(contestant.type, contestant.id, target);
      if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'sendLink');
      return {
        type: 'done' as const,
        notice: linkMailOf(target) === 'recovery' ? ('resetSent' as const) : ('linkSent' as const)
      };
    }),

    copyLink: adminFormAction(async (event: TEvent, form, writer) => {
      const contestant = contestantOf(event, form);
      const target = linkTargetOf(form);
      if (!contestant || !target) return badInput();
      const outcome = await writer.copyLink(contestant.type, contestant.id, target);
      if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'copyLink');
      return { type: 'link' as const, link: outcome.link };
    })
  };
}

/**
 * The answer to a `contestant-admin` operation that did not succeed. A 403 from the function is a refusal for the caller.
 * @param outcome - The outcome.
 * @param prefix - The prefix of the caller's log records.
 * @param call - The operation, for the log.
 */
export function contestantAdminFailure(
  outcome: { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number },
  prefix: string,
  call: string
) {
  if (outcome.type === 'refused') return fail(422, { type: 'refused' as const, reason: outcome.reason });
  if (outcome.status === 401 || outcome.status === 403) return forbidden();
  return internalError(prefix, call);
}

/** What a link is for: an account and the kind of link, or an invitation, and never both. */
function linkTargetOf(form: FormData): ContestantLinkTarget | null {
  const userId = form.get('userId');
  const invitationId = form.get('invitationId');
  const mail = form.get('mail') as ContestantLinkMail | null;
  if (invitationId === null) {
    return isCanonicalUuid(userId) && mail !== null && CONTESTANT_LINK_MAILS.includes(mail) ? { userId, mail } : null;
  }
  return isCanonicalUuid(invitationId) && userId === null && mail === null ? { invitationId } : null;
}
