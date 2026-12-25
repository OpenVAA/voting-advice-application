import { actionProblem } from './labels';
import type { ContestantLinkMail } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
import type { TranslationKey } from '#types/index.ts';
import type { ActionResult } from '$app/forms';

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
 * Read the answer of a `copyLink` action.
 * @param result - The answer, or null when the request itself failed.
 * @returns The link, or the message that says why there is none.
 */
export function copiedLink(result: ActionResult | null): { link: string } | { problem: TranslationKey } {
  if (result?.type === 'success' && typeof result.data?.link === 'string') return { link: result.data.link };
  return { problem: actionProblem(result) };
}
