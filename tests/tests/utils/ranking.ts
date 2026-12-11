/**
 * ranking — answering a ranking (`preferenceOrder`) question through its pool buttons.
 *
 * The ranking input lists the ranked choices in `ranking-list` and the choices not yet ranked as buttons in `ranking-pool`; pressing a pool button ranks its choice last. Like `selectSmallestValidMultiChoice`, `rankSmallestValid` takes the smallest valid ranking from the app's own validity signal rather than from a count copied out of the seed: it presses the first pool button until a control that is enabled iff the ranking is a valid answer enables. Pressing the first pool button each time ranks the choices in their order, so the walk's ranking is the question's first choices, best first.
 */

import { expect } from '@playwright/test';
import { pollEnabled } from './multiChoice';
import { testIds } from './testIds';
import { TIMEOUTS } from '../helpers';
import type { Locator, Page } from '@playwright/test';

/** The buttons of the pool of the ranking input inside `scope`. */
export function rankingPoolButtons(scope: Locator): Locator {
  return scope.getByTestId(testIds.shared.ranking.pool).getByRole('button');
}

/** The labels of the ranked rows of the ranking input inside `scope`, in order. */
export function rankedLabels(scope: Locator): Locator {
  return scope.getByTestId(testIds.shared.ranking.list).getByTestId(testIds.shared.ranking.rankedLabel);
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
  const total = await pool.count();
  expect(total, 'rankSmallestValid: the ranking input shows no pool button').toBeGreaterThan(0);
  for (let i = 0; i < total; i++) {
    await pool.first().click();
    await expect(rankedLabels(scope)).toHaveCount(i + 1);
    if (await pollEnabled(validWhenEnabled, probeTimeout)) return i + 1;
  }
  await expect(
    validWhenEnabled,
    `rankSmallestValid: ranking all ${total} choices never produced a valid answer`
  ).toBeEnabled({ timeout: probeTimeout });
  return total;
}

/**
 * The ranking inputs of a question walk's page, told apart from the one the walk answered last. A question page can keep the input of the question it is leaving mounted until the next question renders; the ranking input is a group named by its question, so a group still carrying the answered name belongs to the answered question, not the current one.
 *
 * @param page - The page the walk answers questions on.
 * @param inputTestId - The test id of a question's answer input on that page.
 */
export function createRankingWalk(page: Page, inputTestId: string) {
  let answeredName: string | null = null;
  return {
    /** The ranking inputs of the page, except the one answered last. The negated attribute is not expressible via getByTestId, so a raw attribute locator is used. */
    current(): Locator {
      const notAnswered = answeredName ? `:not([aria-label=${JSON.stringify(answeredName)}])` : '';
      // eslint-disable-next-line playwright/no-restricted-locators -- testid+role+attribute negation not expressible via getByTestId
      return page.locator(`[data-testid="${inputTestId}"][role="group"]${notAnswered}`);
    },

    /** Give `input` its smallest valid ranking, as `rankSmallestValid` does, and remember it as the one answered last. */
    async answer(input: Locator, validWhenEnabled: Locator): Promise<void> {
      await rankSmallestValid({ scope: input, validWhenEnabled });
      answeredName = await input.getAttribute('aria-label');
    }
  };
}

/**
 * The ranking input of the voter app's question page.
 *
 * - `list`: its ranked list, shown iff the current question is a ranking question.
 * - `answer()`: give it its smallest valid ranking. The voter app stores a ranking only once it is within its bounds, and its delete button, enabled iff a valid answer is stored, is the signal.
 */
export function voterQuestionRanking(page: Page): { list: Locator; answer: () => Promise<void> } {
  const input = page.getByTestId(testIds.voter.questions.input);
  return {
    list: input.getByTestId(testIds.shared.ranking.list),
    async answer(): Promise<void> {
      await rankSmallestValid({ scope: input, validWhenEnabled: page.getByTestId(testIds.shared.questionDelete) });
    }
  };
}
