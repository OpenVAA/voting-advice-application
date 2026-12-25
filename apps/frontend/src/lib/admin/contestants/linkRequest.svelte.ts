import { postAction } from '#lib/admin/utils/postAction.ts';
import { copiedLink } from './contestantLinks';
import { actionProblem } from './labels';
import type { TranslationKey } from '#types/index.ts';
import type { ActionResult } from '$app/forms';

/**
 * The requests a dialog makes about a contestant's links: whether one is under way, why the last one was refused and the link the last `copyLink` answered.
 *
 * The dialog calls `reset` when it closes, which drops the link and makes a request still under way stale: its answer changes nothing here.
 */
export function createLinkRequest() {
  let pending = $state(false);
  let problem = $state<TranslationKey | null>(null);
  let link = $state<string | null>(null);
  /** Counts the resets, so an answer that comes after one is recognised as stale. */
  let resets = 0;

  return {
    get pending(): boolean {
      return pending;
    },
    /** The message that says why the last request did not do what it was asked. */
    get problem(): TranslationKey | null {
      return problem;
    },
    get link(): string | null {
      return link;
    },
    reset(): void {
      resets += 1;
      pending = false;
      problem = null;
      link = null;
    },
    /**
     * Post an action of the page.
     * @param action - The action's name.
     * @param fields - The form's fields.
     * @returns The answer, null when the request itself failed, and whether `reset` was called before it came.
     */
    async post(
      action: string,
      fields: Record<string, string>
    ): Promise<{ result: ActionResult | null; stale: boolean }> {
      const askedAfter = resets;
      pending = true;
      problem = null;
      link = null;
      const result = await postAction(action, fields);
      if (askedAfter !== resets) return { result, stale: true };
      pending = false;
      if (action === 'copyLink') {
        const answer = copiedLink(result);
        if ('link' in answer) link = answer.link;
        else problem = answer.problem;
      } else if (result?.type !== 'success') problem = actionProblem(result);
      return { result, stale: false };
    }
  };
}
