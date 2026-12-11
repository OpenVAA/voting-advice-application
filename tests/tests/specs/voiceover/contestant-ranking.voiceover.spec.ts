/**
 * The Contestant App's ranking questions, walked with the real VoiceOver in WebKit as the base candidate.
 *
 * The profile's info ranking, [qu-info-ranking], must rank all three of its choices, so it offers Start over instead of Remove; the base dataset seeds the base candidate's answer as C, A, B. On the preview's opinions tab, the candidate's own partial ranking of base opinion 9, A then B, is an ordered list followed by the choices left unranked. Nothing is saved.
 *
 * Runs only in the `voiceover` project (see `tests/tests/utils/voiceOver.ts`).
 */

import { expect } from '@playwright/test';
import { STORAGE_STATE } from '../../../playwright.config';
import { createContestantPreviewPage } from '../../fixtures/contestant/contestantPreviewPage.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createEntityDetails } from '../../fixtures/voter/entityDetails.fixture';
import { TIMEOUTS } from '../../helpers';
import { rankedLabels, rankingPoolButtons } from '../../utils/ranking';
import { testIds } from '../../utils/testIds';
import { expectSpokenAfter, findUntil, tabTo, voiceOverLoggedTest as test } from '../../utils/voiceOver';

test.use({ storageState: STORAGE_STATE });

test('Start over clears a complete info ranking, and ranking every choice again announces completion', async ({
  page,
  voiceOver
}) => {
  const profilePage = createContestantProfilePage(page);
  await profilePage.open();
  const input = profilePage.getQuestion(/\[qu-info-ranking\]/).first();
  const pool = rankingPoolButtons(input);
  await expect(rankedLabels(input)).toHaveText(
    ['Ranked info C Rechtsschutzversicherungsgesellschaften', 'Ranked info A', 'Ranked info B'],
    {
      timeout: TIMEOUTS.page
    }
  );
  await voiceOver.navigateToWebContent();

  await test.step('Start over announces "Ranking cleared." and puts focus on the first pool row', async () => {
    await tabTo(voiceOver, input.getByTestId(testIds.shared.ranking.startOver));
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/Ranking cleared\./]);
    await expect(rankedLabels(input)).toHaveCount(0);
    await expect(pool).toHaveCount(3);
    await expect(pool.first()).toBeFocused();
  });

  await test.step('ranking every choice announces "Ranking complete." and lifts the Save block', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [
      /Added Ranked info A at rank 1 of 3\. 2 left to rank\./
    ]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [
      /Added Ranked info B at rank 2 of 3\. 1 left to rank\./
    ]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [
      /Added Ranked info C Rechtsschutzversicherungsgesellschaften at rank 3 of 3\. Ranking complete\./
    ]);
    await expect(rankedLabels(input)).toHaveCount(3);
    await expect(page.getByTestId(testIds.contestant.profile.saveReason)).toBeHidden({ timeout: TIMEOUTS.page });
  });
});

test("the preview reads the candidate's own partial ranking as a list followed by the unranked choices", async ({
  page,
  voiceOver
}) => {
  await createContestantPreviewPage(page).open();
  await createEntityDetails(page).selectTab('opinions');
  const display = page
    .getByTestId(testIds.contestant.preview.container)
    .getByTestId(testIds.shared.ranking.display)
    .first();
  await expect(display).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await voiceOver.navigateToWebContent();

  await test.step('an ordered list of two, then "Not ranked" with the other two', async () => {
    await expectSpokenAfter(voiceOver, async () => {
      await findUntil(voiceOver, 'findNextList', /list 2 items/i);
      for (let i = 0; i < 4; i++) await voiceOver.next();
    }, [/list 2 items/i, /Rank option A/, /Rank option B/, /Not ranked: .*Rank option C.*Rank option D/i]);
  });
});
