import { commandProblem } from './labels';
import type { CommandResult } from '#lib/commands/index.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The Commands a dialog calls about a contestant's links: whether one is under way, why the last one was refused and the link the last `copyLink` answered.
 *
 * The dialog calls `reset` when it closes, which drops the link and makes a call still under way stale: its answer changes nothing here.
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
    /** The message that says why the last Command did not do what it was asked. */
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
     * Follow a Command.
     * @param answer - The Command's answer, as calling it returns.
     * @returns The answer, and whether `reset` was called before it came.
     */
    async follow<TResult extends CommandResult<unknown, unknown>>(
      answer: Promise<TResult>
    ): Promise<{ result: TResult; stale: boolean }> {
      const askedAfter = resets;
      pending = true;
      problem = null;
      link = null;
      const result = await answer;
      if (askedAfter !== resets) return { result, stale: true };
      pending = false;
      if (result.type !== 'success') problem = commandProblem(result);
      else link = (result.data as { link?: string }).link ?? null;
      return { result, stale: false };
    }
  };
}
