import type { ContestantLinkMail } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';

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
