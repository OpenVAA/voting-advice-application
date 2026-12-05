/**
 * @file contestantQuestionsAllPage fixture.
 *
 * Function-fixture for the page of every opinion question of a candidate or an organization at `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/+page.svelte`.
 *
 * Surface:
 *  - open(locale?)                        — open the page of the session's one entity by its entity-less route, in English or in the locale given, and wait for the first card.
 *  - expectCategories(groups)             — the category sections in order: each named by its heading, with the heading's text and the questions of its cards, in order.
 *  - selectChoice(questionLabel, index)   — click the choice at `index` of the card of the question matching `questionLabel`.
 *  - toggleChoice(questionLabel, choice)  — click the choice labelled `choice` of a multiple-choice question's card.
 *  - expectChosen(questionLabel, index)   — the choice at `index` of that card is checked.
 *  - expectSaveEnabled(enabled)           — whether the Save button is enabled.
 *  - save()                               — press Save and wait for the questions list.
 *  - cancel()                             — press Cancel and wait for the questions list.
 *  - expectReadOnly()                     — the note that answers are locked, a Return button, no Save button and no enabled choice.
 *  - leaveThroughMenu({ answer })         — try to leave through the menu's home item, and answer the question the page asks about unsaved changes.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildEntityLessRoute, contestantUrlRe } from '../../utils/contestantEntityUrl';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { localePath } from '../../utils/localePath';
import { testIds } from '../../utils/testIds';
import { createNavMenu } from '../shared/navMenu.fixture';
import type { Dialog, Locator, Page } from '@playwright/test';

/**
 * Build the fixture over a page.
 * @param page - The page the session's user browses.
 * @returns The steps of the page of every opinion question.
 */
export function createContestantQuestionsAllPage(page: Page) {
  const navMenu = createNavMenu(page);
  const cards = page.getByTestId(testIds.contestant.questions.allCard);
  const saveButton = page.getByTestId(testIds.contestant.questions.allSave);

  /** The card of the question whose heading matches `label`. */
  function cardOf(label: string | RegExp): Locator {
    return cards.filter({ has: page.getByRole('heading', { level: 3, name: label }) });
  }

  /** The choices of a card, in order. */
  function choicesOf(label: string | RegExp): Locator {
    return cardOf(label).getByTestId(testIds.voter.questions.answerOption);
  }

  async function expectOnQuestionsList(): Promise<void> {
    await expect(page).toHaveURL(contestantUrlRe('/questions'), { timeout: TIMEOUTS.slowPage });
    await expect(page.getByTestId(testIds.contestant.questions.intro)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  }

  return {
    /**
     * Open the page of the session's one entity, and wait for its first card.
     *
     * @param locale - The locale to open it in, English by default.
     */
    async open(locale = 'en'): Promise<void> {
      await page.goto(localePath(locale) + buildEntityLessRoute({ route: 'ContestantAppQuestionsAll', locale }));
      await expect(cards.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expectDocumentLocale(page, locale);
    },

    /**
     * Assert the category sections in order: one per group, each named by its heading, its heading's text the group's name, and its cards' questions exactly the group's, in order.
     */
    async expectCategories(groups: Array<{ name: string; questions: Array<RegExp> }>): Promise<void> {
      const sections = page.getByTestId(testIds.contestant.questions.allCategory);
      await expect(sections).toHaveCount(groups.length, { timeout: TIMEOUTS.page });
      for (const [i, group] of groups.entries()) {
        const section = sections.nth(i);
        await expect(section.getByRole('heading', { level: 2 })).toHaveText(group.name);
        await expect(section).toHaveAccessibleName(group.name);
        const sectionCards = section.getByTestId(testIds.contestant.questions.allCard);
        await expect(sectionCards).toHaveCount(group.questions.length);
        for (const [j, label] of group.questions.entries()) {
          await expect(sectionCards.nth(j).getByRole('heading', { level: 3 })).toHaveText(label);
        }
      }
    },

    /**
     * Click the choice at `index` of the card of the question matching `questionLabel`.
     */
    async selectChoice(questionLabel: string | RegExp, index: number): Promise<void> {
      await choicesOf(questionLabel).nth(index).click();
      await expect(choicesOf(questionLabel).nth(index)).toBeChecked();
    },

    /**
     * Click the choice labelled `choice` of the card of a multiple-choice question.
     */
    async toggleChoice(questionLabel: string | RegExp, choice: string): Promise<void> {
      await cardOf(questionLabel).getByRole('checkbox', { name: choice }).click();
    },

    /**
     * Assert that the choice at `index` of the card of the question matching `questionLabel` is checked.
     */
    async expectChosen(questionLabel: string | RegExp, index: number): Promise<void> {
      await expect(choicesOf(questionLabel).nth(index)).toBeChecked();
    },

    /**
     * Assert whether the Save button is enabled.
     */
    async expectSaveEnabled(enabled: boolean): Promise<void> {
      if (enabled) await expect(saveButton).toBeEnabled();
      else await expect(saveButton).toBeDisabled();
    },

    /**
     * Press Save and wait for the questions list.
     */
    async save(): Promise<void> {
      await expect(saveButton).toBeEnabled();
      await saveButton.click();
      await expectOnQuestionsList();
    },

    /**
     * Press Cancel and wait for the questions list.
     */
    async cancel(): Promise<void> {
      const cancel = page.getByTestId(testIds.contestant.questions.allCancel);
      await expect(cancel).toBeEnabled();
      await cancel.click();
      await expectOnQuestionsList();
    },

    /**
     * Assert that the page shows the answers read-only: the note that answers are locked, a Return button, no Save button and no enabled choice.
     */
    async expectReadOnly(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.common.answersLockedWarning)).toBeVisible({
        timeout: TIMEOUTS.page
      });
      await expect(page.getByTestId(testIds.contestant.questions.allReturn)).toBeVisible();
      await expect(saveButton).toHaveCount(0);
      const choices = cards.getByTestId(testIds.voter.questions.answerOption);
      const count = await choices.count();
      for (let i = 0; i < count; i += 1) await expect(choices.nth(i)).toBeDisabled();
    },

    /**
     * Try to leave the page through the menu's home item, and answer the question the page asks about unsaved changes: `stay` keeps the page, `leave` goes.
     */
    async leaveThroughMenu(opts: { answer: 'stay' | 'leave' }): Promise<void> {
      const raised: Array<string> = [];
      const answer = async (dialog: Dialog): Promise<void> => {
        raised.push(dialog.type());
        if (opts.answer === 'leave') await dialog.accept();
        else await dialog.dismiss();
      };
      page.on('dialog', answer);
      try {
        await navMenu.openMobileNav();
        await navMenu.menu.getByTestId(testIds.contestant.nav.home).click();
        await expect.poll(() => raised, { timeout: TIMEOUTS.page }).toEqual(['confirm']);
        await expect(navMenu.menu).toBeHidden({ timeout: TIMEOUTS.page });
        if (opts.answer === 'stay') await expect(page).toHaveURL(contestantUrlRe('/questions/all'));
      } finally {
        page.off('dialog', answer);
      }
    }
  };
}

export type ContestantQuestionsAllPageFixture = ReturnType<typeof createContestantQuestionsAllPage>;
