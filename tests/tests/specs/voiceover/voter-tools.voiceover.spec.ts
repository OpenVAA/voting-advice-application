/**
 * What a voter can do with the results, walked with the real VoiceOver in WebKit: editing answers beside the list, searching and ordering the questions of a candidate's opinions, pinning one, bookmarking and the comparison. Each walk checks what VoiceOver speaks (for the message of a search, its live region) and where focus lands after each action, and uses the keyboard from the moment the results are open.
 *
 * Runs on the `perm-org-matching` dataset, four Likert questions and two candidates, with the voter's first answer at 5. `beforeAll` turns the tools on and `afterAll` puts back the settings.
 *
 * Runs only in the `voiceover-tools` project (see `tests/tests/utils/voiceOver.ts`).
 */

import { expect } from '@playwright/test';
import { literal, messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { enterWebContent, expectSpokenAfter, tabTo, voiceOverLoggedTest as test } from '../../utils/voiceOver';
import { answerChoices, navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { Locator, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const { bookmarks, entityDetail, questions, results, voterTools } = testIds.voter;

const NO_MATCHES = literal(messageOf('entityList', 'controls.noSearchResults'));
const SEARCH = literal(messageOf('questions', 'editing.search'));

let seededSettings: Awaited<ReturnType<SupabaseAdminClient['requireAppSettings']>> | undefined;

test.beforeAll(async () => {
  const client = new SupabaseAdminClient();
  seededSettings = await client.requireAppSettings();
  await client.updateAppSettings({
    answerEditing: { inResults: true, showResultsPreview: true, inEntityDetails: true, inComparison: true },
    bookmarks: { enabled: true, comparison: true },
    questions: { allowPinning: true, autoAdvance: false }
  });
});

test.beforeEach(async ({ page }) => {
  await navigateToFirstQuestion(page);
  await answerChoices(page).nth(4).click();
  await expect(answerChoices(page).nth(4)).toBeChecked();
  await page.getByTestId(testIds.voter.banner.results).click();
  await expect(page.getByTestId(results.list).getByTestId(results.card)).toHaveCount(2);
});

test.afterAll(async () => {
  if (seededSettings) await new SupabaseAdminClient().replaceAppSettings(seededSettings);
});

/** The field of a search with the given test id, whose element holds the field and its button. */
function searchField(page: Page, testId: string): Locator {
  return page.getByTestId(testId).getByRole('textbox');
}

/**
 * Expect the live region of a search to say that nothing matches.
 *
 * The region is read from the page, not from VoiceOver: on macOS 27, VoiceOver receives no live-region announcement from Playwright's WebKit, although it speaks the same region in Safari.
 */
async function expectSearchStatus(page: Page, testId: string): Promise<void> {
  await expect(page.getByTestId(testId).getByTestId(voterTools.searchStatus)).toHaveText(NO_MATCHES);
}

function orderMessage(key: string): string {
  return messageOf('bookmarks', `compare.order.${key}`);
}

test('the answers beside the results: the search says when nothing matches, and Escape leads back', async ({
  page,
  voiceOver
}) => {
  const open = page.getByTestId(results.editAnswers);
  const listed = page.getByRole('dialog').getByTestId(entityDetail.opinionQuestion);
  await enterWebContent(voiceOver);

  await test.step('the button opens the answers, which take focus and are named', async () => {
    await tabTo(voiceOver, open);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [literal(messageOf('questions', 'editing.title'))]);
    await expect(listed).toHaveCount(4);
  });

  await test.step('the search is named, and the message of an empty list reaches its live region', async () => {
    const field = searchField(page, voterTools.searchQuestions);
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, field), [SEARCH]);
    await voiceOver.type('zzz');
    await expectSearchStatus(page, voterTools.searchQuestions);
    await expect(field).toBeFocused();
    await expect(listed).toHaveCount(0);
  });

  await test.step('Escape closes the answers and focus returns to the button', async () => {
    await voiceOver.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});

test('the opinions of a candidate: the search, the order, a pin and an answer speak what they do', async ({
  page,
  voiceOver
}) => {
  await page
    .getByTestId(results.list)
    .getByTestId(results.cardAction)
    .filter({ hasText: /\[CA1A\]/ })
    .click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('tab', { name: /Opinions/ }).click();
  const listed = drawer.getByTestId(entityDetail.opinionQuestion);
  await expect(listed).toHaveCount(4);
  await enterWebContent(voiceOver);
  await drawer.getByRole('tab', { name: /Opinions/ }).focus();

  await test.step('the search is named, and the message of an empty list reaches its live region', async () => {
    const field = searchField(page, entityDetail.opinionsSearch);
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, field), [SEARCH]);
    await voiceOver.type('zzz');
    await expectSearchStatus(page, entityDetail.opinionsSearch);
    for (let i = 0; i < 3; i++) await voiceOver.press('Backspace');
    await expect(listed).toHaveCount(4);
  });

  await test.step('the order is named with its value, chosen from a menu, and spoken again once chosen', async () => {
    const order = drawer.getByTestId(voterTools.questionOrder);
    const label = literal(orderMessage('label')).source;
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, order), [
      new RegExp(`${label}.*${literal(orderMessage('short.category')).source}`)
    ]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [literal(orderMessage('category'))]);
    await expect(page.getByRole('menuitemradio', { checked: true })).toBeFocused();
    await expectSpokenAfter(voiceOver, () => voiceOver.press('ArrowDown'), [literal(orderMessage('distance'))]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [
      new RegExp(`${label}.*${literal(orderMessage('short.distance')).source}`)
    ]);
    await expect(order).toBeFocused();
  });

  const question = listed.filter({ hasText: /\[QU3\]/ });

  await test.step('the pin is named after its question and keeps focus', async () => {
    const pin = question.getByTestId(voterTools.questionPin);
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, pin), [
      new RegExp(`${literal(messageOf('questions', 'editing.pin')).source}.*QU3`)
    ]);
    await voiceOver.act();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await expect(pin).toBeFocused();
    await expect(listed.first()).toContainText('[QU3]');
  });

  await test.step('a question opens at its choices, and closes back to its button', async () => {
    const edit = question.getByTestId(voterTools.questionEdit);
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, edit), [/QU3.*button/i]);
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [/radio/i]);
    const options = question.getByTestId(questions.answerOption);
    await expect.poll(() => options.evaluateAll((all) => all.some((el) => el === document.activeElement))).toBe(true);
    await tabTo(voiceOver, question.getByTestId(voterTools.questionDone));
    await voiceOver.act();
    await expect(edit).toBeFocused();
  });
});

test('bookmarking and the comparison: the buttons name their candidates, and focus follows', async ({
  page,
  voiceOver
}) => {
  await enterWebContent(voiceOver);

  await test.step('the bookmark buttons are named after their candidates and keep focus', async () => {
    for (const name of ['CA1A', 'CA2A']) {
      const button = page
        .getByTestId(results.list)
        .getByTestId(bookmarks.button)
        .and(page.getByRole('button', { name: new RegExp(name) }));
      await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, button), [new RegExp(`Bookmark.*${name}`)]);
      await voiceOver.act();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(button).toBeFocused();
    }
  });

  await test.step('the comparison opens at its close button and names whom it compares', async () => {
    await page.getByTestId(bookmarks.resultsLink).click();
    await tabTo(voiceOver, page.getByTestId(bookmarks.compareLink));
    await expectSpokenAfter(voiceOver, () => voiceOver.press('Enter'), [
      literal(messageOf('bookmarks', 'compare.close'))
    ]);
    await expect(page.getByTestId(bookmarks.compareClose)).toBeFocused();
    const included = page.getByTestId(bookmarks.compareEntity).getByRole('checkbox');
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, included.first()), [/Compare.*CA[12]A/]);
  });

  await test.step('the order of the questions is reached and named here too', async () => {
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, page.getByTestId(voterTools.questionOrder)), [
      literal(orderMessage('label'))
    ]);
  });

  await test.step('closing the comparison leads back to the button that opened it', async () => {
    await tabTo(voiceOver, page.getByTestId(bookmarks.compareClose), 'Shift+Tab');
    await voiceOver.act();
    await expect(page.getByTestId(bookmarks.compareLink)).toBeFocused();
  });
});
