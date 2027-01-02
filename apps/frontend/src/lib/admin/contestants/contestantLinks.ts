import { LINK_KEYS } from './labels';
import type { ContestantLinkMail, ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
import type { AdminContext } from '#lib/contexts/admin/index.ts';
import type { ContestantFormSend } from './contestantWrite.type';

/** What a contestant's password reset or sign-in link can be made for, as the list's dialog shows it. */
export type ContestantLinkChoices = {
  accounts: Array<{ userId: string; email: string | null; privileged: boolean }>;
  /** The open email invitations. */
  invitations: Array<{ id: string; email: string | null }>;
  /** Whether the project's Contestant App has an address a link can lead to. */
  contestantApp: boolean;
};

/**
 * The kind of link a target gets: an invitation's is always a sign-in link.
 * @param target - What the link is made for.
 */
export function linkMailOf(target: ContestantLinkTarget): ContestantLinkMail {
  return 'userId' in target ? target.mail : 'sign-in';
}

/**
 * The options of a form that mails a link, whose outcome the page tells.
 * @param ctx - The Admin App's context.
 * @param options.send - Gives the form its Command.
 * @param options.contestant - The contestant.
 * @param options.target - What the link is made for.
 */
export function sendLinkForm(
  { commands, track }: Pick<AdminContext, 'commands' | 'track'>,
  {
    send,
    contestant,
    target
  }: { send: ContestantFormSend; contestant: { type: ServedEntityType; id: string }; target: ContestantLinkTarget }
) {
  return send(
    'sendLink',
    () => commands.sendLink({ contestant, target }),
    ({ mail }) => {
      track('adminContestants_linkMade', { entityType: contestant.type, mail, action: 'send' });
      return { key: LINK_KEYS[mail].sent };
    }
  );
}
