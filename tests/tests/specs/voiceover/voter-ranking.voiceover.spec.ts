/**
 * The voter app's ranking question, walked with the real VoiceOver in WebKit: what VoiceOver speaks on each control and change, and where focus lands after each action.
 *
 * The base dataset's ranking question ranks 2 to 3 of its 4 choices, "Rank option A" to "Rank option D". Every base candidate who answers it ranked A then B, so on the opinions tab every rank of the comparison table is shared and C and D are unranked on both sides.
 *
 * Runs only in the `voiceover` project (see `tests/tests/utils/voiceOver.ts`).
 */

import { expect } from '@playwright/test';
import { TAB_LABELS } from '../../fixtures/voter/entityDetails.fixture';
import { TIMEOUTS } from '../../helpers';
import { skipToBaseRankingQuestion } from '../../utils/baseRankingQuestion';
import { rankedLabels, rankingPoolButtons } from '../../utils/ranking';
import { testIds } from '../../utils/testIds';
import { attachSpokenLog, expectSpokenAfter, tabTo, voiceOverVoterTest as test } from '../../utils/voiceOver';
import type { Locator, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const QUESTION = /Base opinion 9 — Ranking/;

function rankingInput(page: Page): Locator {
  return page.getByTestId(testIds.voter.questions.answerInput);
}

function rowButton(input: Locator, action: 'Move' | 'Remove', option: string, direction?: 'up' | 'down'): Locator {
  const name = action === 'Remove' ? `Remove ${option} from the ranking` : `Move ${option} ${direction}`;
  return input.getByRole('button', { name: new RegExp(`^${name}, `) });
}

test.afterEach(async ({ voiceOver }, testInfo) => {
  await attachSpokenLog(voiceOver, testInfo);
});

test('the ranking input speaks its controls and every change, and keeps focus inside the input', async ({
  locatedVoterPage: page,
  voiceOver
}) => {
  await skipToBaseRankingQuestion(page);
  const input = rankingInput(page);
  const pool = rankingPoolButtons(input);
  await expect(pool).toHaveCount(4, { timeout: TIMEOUTS.slowPage });
  await voiceOver.navigateToWebContent();

  // The group's name is checked last, so a missing name does not hide the steps after it.
  let enteringSpeech = '';

  await test.step('M1–M2: tabbing into the input reads the count sentence, the pool and its first row', async () => {
    const since = (await voiceOver.spokenPhraseLog()).length;
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, pool.first()), [
      /Rank 2 to 3 options\./i,
      /Not yet ranked/i,
      /Rank Rank option A as number 1.*button/i
    ]);
    enteringSpeech = (await voiceOver.spokenPhraseLog()).slice(since).join(' | ');
  });

  await test.step('M3: adding announces the rank and moves focus to the pool row that took its place', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/Added Rank option A at rank 1 of 3\./]);
    await expect(rankedLabels(input)).toHaveText(['Rank option A']);
    await expect(pool.first()).toHaveText(/Rank option B/);
    await expect(pool.first()).toBeFocused();
  });

  await test.step('M4: each ranked row control names its action, choice, rank and question', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/Added Rank option B at rank 2 of 3\./]);
    await expectSpokenAfter(
      voiceOver,
      () => tabTo(voiceOver, rowButton(input, 'Remove', 'Rank option B'), 'Shift+Tab'),
      [/Remove Rank option B from the ranking, rank 2 of 3, .*Base opinion 9/]
    );
    await expectSpokenAfter(
      voiceOver,
      () => tabTo(voiceOver, rowButton(input, 'Move', 'Rank option B', 'up'), 'Shift+Tab'),
      [/Move Rank option B up, rank 2 of 3, .*Base opinion 9/]
    );
  });

  await test.step('M5: moving up announces the new rank, and focus goes to Move down once Move up is disabled', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/Moved Rank option B to rank 1 of 3\./]);
    await expect(rankedLabels(input)).toHaveText(['Rank option B', 'Rank option A']);
    await expect(rowButton(input, 'Move', 'Rank option B', 'down')).toBeFocused();
  });

  await test.step('M6: removing announces it, and focus goes to the Remove of the row now at that position or before it', async () => {
    await tabTo(voiceOver, rowButton(input, 'Remove', 'Rank option A'));
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/Removed Rank option A from the ranking\./]);
    await expect(rankedLabels(input)).toHaveText(['Rank option B']);
    await expect(rowButton(input, 'Remove', 'Rank option B')).toBeFocused();
  });

  await test.step('M7: ranking the maximum replaces the pool with the cap sentence', async () => {
    await tabTo(voiceOver, pool.first());
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/at rank 2 of 3\./]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/at rank 3 of 3\. Ranking complete\./]);
    await expect(rankedLabels(input)).toHaveCount(3);
    await expect(input.getByTestId(testIds.shared.ranking.pool)).toHaveCount(0);
    await expect(input.getByRole('group').first()).toHaveAccessibleDescription(
      /You have ranked the most allowed, 3 options\. Remove one to rank another\./
    );
    await expect(input.getByRole('button', { name: /^Move Rank option .+ up, rank 3 of 3/ })).toBeFocused();
  });

  await test.step("M1: tabbing into the input also reads the group's name, the question", async () => {
    expect(enteringSpeech, 'VoiceOver did not name the ranking group when Tab entered it').toMatch(QUESTION);
  });
});

test('the drawer reads the ranking comparison as a table and the info ranking as a list', async ({
  answeredVoterPage: page,
  voiceOver
}) => {
  const card = page.getByTestId(testIds.voter.results.card).first();
  await card.waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
  await card.click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout: TIMEOUTS.slowPage });
  await voiceOver.navigateToWebContent();

  await test.step('M14: the info ranking is an ordered list of three, with no "Not ranked" line', async () => {
    const infoRanking = dialog
      .getByTestId(testIds.voter.entityDetail.infoTab)
      .getByTestId(testIds.shared.ranking.display)
      .first();
    await expect(infoRanking).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await findUntil(voiceOver, 'findNextList', /list 3 items/i);
    await expectSpokenAfter(voiceOver, async () => {
      for (let i = 0; i < 3; i++) await voiceOver.next();
    }, [/Ranked info C/, /Ranked info A/, /Ranked info B/]);
    await expect(infoRanking.getByTestId(testIds.shared.ranking.displayUnranked)).toHaveCount(0);
  });

  await test.step('M10–M11, M13: the comparison table is named by the question, its shared cells name both sides', async () => {
    await dialog.getByRole('tab', { name: TAB_LABELS.opinions }).click();
    await expect(dialog.getByTestId(testIds.shared.ranking.compare)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await voiceOver.navigateToWebContent();
    await expectSpokenAfter(voiceOver, () => findUntil(voiceOver, 'findNextTable', QUESTION), [/table/i]);
    await expectSpokenAfter(voiceOver, async () => {
      await voiceOver.interact();
      for (let i = 0; i < 12; i++) await voiceOver.next();
      await voiceOver.stopInteracting();
    }, [/Rank/, /You/, /You & .+:\s*Rank option A/, /Not ranked/]);
  });
});

/** Repeat a VoiceOver "find next" command until the item it lands on reads `pattern`. */
async function findUntil(
  voiceOver: Parameters<typeof attachSpokenLog>[0],
  command: 'findNextList' | 'findNextTable',
  pattern: RegExp
): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await voiceOver.perform(voiceOver.keyboardCommands[command]);
    if (pattern.test(await voiceOver.lastSpokenPhrase())) return;
  }
  expect(await voiceOver.lastSpokenPhrase(), `VoiceOver's ${command} never reached ${pattern}`).toMatch(pattern);
}
