/**
 * ranking — answering a ranking (`preferenceOrder`) question through its pool buttons.
 *
 * The ranking input lists the ranked choices in `ranking-list` and the choices not yet ranked as buttons in `ranking-pool`; pressing a pool button ranks its choice last. Like `selectSmallestValidMultiChoice`, `rankSmallestValid` takes the smallest valid ranking from the app's own validity signal rather than from a count copied out of the seed: it presses the first pool button until a control that is enabled iff the ranking is a valid answer enables. Pressing the first pool button each time ranks the choices in their order, so the walk's ranking is the question's first choices, best first.
 */

import { expect } from '@playwright/test';
import { stepUntilValid } from './multiChoice';
import { testIds } from './testIds';
import { TIMEOUTS } from '../helpers';
import type { Locator, Page } from '@playwright/test';

/**
 * The ranking input of the voter app's question page.
 *
 * - `list`: its ranked list, shown iff the current question is a ranking question.
 * - `answer()`: give it its smallest valid ranking. The voter app stores a ranking only once it is within its bounds, and its delete button, enabled iff a valid answer is stored, is the signal.
 */
export function voterQuestionRanking(page: Page): { list: Locator; answer: () => Promise<void> } {
  const input = page.getByTestId(testIds.voter.questions.answerInput);
  return {
    list: input.getByTestId(testIds.shared.ranking.list),
    async answer(): Promise<void> {
      await rankSmallestValid({ scope: input, validWhenEnabled: page.getByTestId(testIds.shared.questionDelete) });
    }
  };
}

/**
 * Press the first pool button of the ranking input inside `scope` until `validWhenEnabled` enables, and return how many choices were ranked.
 *
 * @param scope - The element holding this question's ranking input.
 * @param validWhenEnabled - A control that is enabled iff the ranking is a valid answer: the contestant app's Save, or the voter app's delete button, which is enabled only once an answer is stored.
 * @param probeTimeout - How long each press waits for the control to enable.
 */
export async function rankSmallestValid({
  scope,
  validWhenEnabled,
  probeTimeout = TIMEOUTS.element
}: {
  scope: Locator;
  validWhenEnabled: Locator;
  probeTimeout?: number;
}): Promise<number> {
  const pool = rankingPoolButtons(scope);
  return stepUntilValid({
    total: await pool.count(),
    step: async (i) => {
      await pool.first().click();
      await expect(rankedLabels(scope)).toHaveCount(i + 1);
    },
    validWhenEnabled,
    probeTimeout,
    label: 'rankSmallestValid'
  });
}

/** The buttons of the pool of the ranking input inside `scope`. */
export function rankingPoolButtons(scope: Locator): Locator {
  return scope.getByTestId(testIds.shared.ranking.pool).getByRole('button');
}

/** The labels of the ranked rows of the ranking input inside `scope`, in order. */
export function rankedLabels(scope: Locator): Locator {
  return scope.getByTestId(testIds.shared.ranking.list).getByTestId(testIds.shared.ranking.rankedLabel);
}
