/**
 * ranking — answering a ranking (`preferenceOrder`) question through its pool buttons.
 *
 * The ranking input lists the ranked choices in `ranking-list` and the choices not yet ranked as buttons in `ranking-pool`; pressing a pool button ranks its choice last. Like `selectSmallestValidMultiChoice`, `rankSmallestValid` takes the smallest valid ranking from the app's own validity signal rather than from a count copied out of the seed: it presses the first pool button until a control that is enabled iff the ranking is a valid answer enables. Pressing the first pool button each time ranks the choices in their order, so the walk's ranking is the question's first choices, best first.
 */

import { expect } from '@playwright/test';
import { pollEnabled } from './multiChoice';
import { testIds } from './testIds';
import { TIMEOUTS } from '../helpers';
import type { Locator } from '@playwright/test';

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
 * Replace the ranking of the ranking input inside `scope` by `labels`, by keyboard: press each ranked row's Remove button until none is ranked, then press the pool buttons with the given labels in order.
 *
 * Only a partial ranking offers Remove on its rows; a ranking that must be complete offers Start over instead, and the helper fails at once on one.
 *
 * @param scope - The element holding this question's ranking input.
 * @param labels - The choice labels of the new ranking, best first.
 */
export async function rerank(scope: Locator, labels: Array<string>): Promise<void> {
  const ranked = rankedLabels(scope);
  const removeButtons = scope
    .getByTestId(testIds.shared.ranking.list)
    .getByRole('button', { name: /^Remove .+ from the ranking/ });
  const count = await ranked.count();
  await expect(removeButtons, 'rerank needs a partial ranking, whose every ranked row offers Remove').toHaveCount(
    count
  );
  for (let i = count; i > 0; i--) {
    await removeButtons.first().press('Enter');
    await expect(ranked).toHaveCount(i - 1);
  }
  const pool = rankingPoolButtons(scope);
  for (const label of labels) {
    await pool.filter({ hasText: label }).press('Enter');
  }
  await expect(ranked).toHaveText(labels);
}

/**
 * Drag `source` with the mouse and release it just above or just below `target`, over the horizontal middle of the ranking list inside `scope`.
 *
 * The pointer first hovers `source`, which scrolls it into view where it receives the pointer, and the release point is measured after that. The pointer then moves in steps, so the press passes the input's drag threshold and the list sees the moves over its rows. A ranked row drags by its handle; a pool item drags by its button.
 *
 * @param scope - The element holding this question's ranking input.
 * @param source - The drag handle of a ranked row, or a pool button.
 * @param target - A ranked row's label to release beside.
 * @param edge - `above` releases in the gap before the target's row, `below` in the gap after it.
 */
export async function dragInRanking({
  scope,
  source,
  target,
  edge
}: {
  scope: Locator;
  source: Locator;
  target: Locator;
  edge: 'above' | 'below';
}): Promise<void> {
  const page = scope.page();
  await source.hover();
  const from = await boxOf(source);
  const list = await boxOf(scope.getByTestId(testIds.shared.ranking.list));
  const to = await boxOf(target);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(list.x + list.width / 2, edge === 'above' ? to.y : to.y + to.height + 4, { steps: 12 });
  await page.mouse.up();
}

/** The bounding box of `locator`, failing when it is not rendered. */
export async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  expect(box, 'boxOf: the element is not rendered').not.toBeNull();
  return box as { x: number; y: number; width: number; height: number };
}

/** The drag handles of the ranked rows of the ranking input inside `scope`, in rank order. */
export function rankedRowHandles(scope: Locator): Locator {
  return scope.getByTestId(testIds.shared.ranking.list).getByTestId(testIds.shared.ranking.dragHandle);
}
