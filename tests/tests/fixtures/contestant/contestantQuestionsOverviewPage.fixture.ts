/**
 * @file contestantQuestionsOverviewPage fixture.
 *
 * Function-fixture for the candidate /contestant/questions overview page (`apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte`).
 *
 * Surface:
 *  - goToPage(locale?)                    — open the overview of the session's one entity by its entity-less route, in English or in the locale given, and wait for it.
 *  - clickStart()                          — click the contestant-questions-start button (empty-state primary action).
 *  - expectIntroMessage()                  — assert the contestant-questions-intro wrapper is visible.
 *  - expectContinuePrompt()                — assert the contestant-questions-continue button is visible (partial-completion shortcut to next unanswered).
 *  - expectNoContinuePrompt()              — assert the contestant-questions-continue button is absent (every question answered).
 *  - clickContinuePrompt()                 — click contestant-questions-continue.
 *  - expectCompletionMessage()             — assert the contestant-questions-home button is visible AND the completion ingress text is shown.
 *  - expandAllCategories()                 — open every category's disclosure button that reads aria-expanded="false", then assert every one reads "true".
 *  - getCategoryExpander(name)             — returns an object with click() + expectExpanded(state) methods scoped to the matching category's disclosure button.
 *  - getCategoryToggle(index)              — returns the disclosure button of the nth category expander.
 *  - expectCategoryOpen(index)             — assert the nth category's button reads aria-expanded="true" and its aria-controls names a visible element inside the expander.
 *  - expectCategoryClosed(index)           — assert the nth category's button reads aria-expanded="false", has no aria-controls, and the category renders no card.
 *  - getQuestionCard(label)                — returns the Locator for the matching question card (label-based per general API principle).
 *  - clickEditQuestion(textOrNth)          — polymorphic dispatch:
 *                                              number → 0-indexed nth edit button
 *                                              string|RegExp → label match.
 *  - goToQuestion(textOrNth)               — expand all categories, click the matching question's edit action, await navigation onto the per-question route. Use instead of page.goto() with an external_id (the URL is keyed on internal id).
 *  - expectProgress({ answered, total })    — assert the header's progress bar: how many opinion questions are answered, out of how many.
 *  - expectCardText(label, text)           — expand all categories, then assert the matching question card holds `text`, such as the comment of a saved answer.
 *  - clickAnswerAll()                      — click the button to the page of every opinion question and await that page.
 *  - expectAnswerAll(present)              — assert the button to the page of every opinion question is shown, or absent once the overview is shown.
 *  - expectQuestionsListed(labels)         — expand all categories, then assert that the list holds exactly one card for each label and no other card.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildEntityLessRoute } from '../../utils/contestantEntityUrl';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { localePath } from '../../utils/localePath';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';

export interface CategoryExpanderHandle {
  click(): Promise<void>;
  expectExpanded(state: boolean): Promise<void>;
}

/**
 * The disclosure button of a category expander. A card inside an open category holds buttons of its own, so the toggle is the first button carrying `aria-expanded`.
 */
function disclosureToggle(expander: Locator): Locator {
  // reason: the disclosure contract is the `aria-expanded` attribute, which is locale-stable; getByRole cannot select on the attribute's presence regardless of its value.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  return expander.locator('button[aria-expanded]').first();
}

export function createContestantQuestionsOverviewPage(page: Page) {
  /**
   * Return the question-card Locator filtered by displayed label.
   */
  function cardByLabel(label: string | RegExp): Locator {
    return page.getByTestId(testIds.contestant.questions.card).filter({ hasText: label });
  }

  /**
   * Click the per-card edit/answer action. When passed a number, clicks the nth (0-indexed) action button in DOM order; when passed a string|RegExp, clicks the action inside the label-matched card. Shared by `clickEditQuestion` and `goToQuestion`.
   */
  async function clickEdit(textOrNth: string | RegExp | number): Promise<void> {
    const button =
      typeof textOrNth === 'number'
        ? page.getByTestId(testIds.contestant.questions.cardAction).nth(textOrNth)
        : cardByLabel(textOrNth).first().getByTestId(testIds.contestant.questions.cardAction);
    await expect(button).toBeVisible();
    await button.click();
  }

  /**
   * Expand every category of the list. A collapsed category does not render its question cards, and one whose questions are all answered starts collapsed. Expanders that are already open are left as they are.
   */
  async function expandAllCategories(): Promise<void> {
    const expanders = page.getByTestId(testIds.contestant.questions.categoryExpander);
    const expanderCount = await expanders.count();
    for (let i = 0; i < expanderCount; i++) {
      const toggle = disclosureToggle(expanders.nth(i));
      if ((await toggle.getAttribute('aria-expanded')) === 'false') {
        await toggle.click();
      }
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    }
  }

  /**
   * Expect the page to be visible. The page shows a loading view until the question data reaches it, which after a full page load waits for hydration, so the wait is that of a page load.
   */
  async function expectPageVisible(visible = true): Promise<void> {
    const pageLocator = page.getByTestId(testIds.contestant.questions.intro);
    await expect(pageLocator).toBeVisible({ visible, timeout: TIMEOUTS.slowPage });
  }

  return {
    /**
     * Open the overview of the session's one entity by its entity-less route, and wait until it is visible.
     *
     * @param locale - The locale to open it in, English by default.
     */
    async goToPage(locale = 'en'): Promise<void> {
      await page.goto(localePath(locale) + buildEntityLessRoute({ route: 'ContestantAppQuestions', locale }));
      await expectPageVisible();
      await expectDocumentLocale(page, locale);
    },

    expectPageVisible,

    expandAllCategories,

    /**
     * Click the button to the page of every opinion question and await that page.
     */
    async clickAnswerAll(): Promise<void> {
      const button = page.getByTestId(testIds.contestant.questions.answerAll);
      await expect(button).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await button.click();
      await expect(page.getByTestId(testIds.contestant.questions.allCard).first()).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Assert that the button to the page of every opinion question is shown, or, once the overview is shown, that it is absent.
     */
    async expectAnswerAll(present: boolean): Promise<void> {
      await expectPageVisible();
      await expect(page.getByTestId(testIds.contestant.questions.answerAll)).toHaveCount(present ? 1 : 0);
    },

    /**
     * Click the empty-state primary action.
     */
    async clickStart(): Promise<void> {
      await page.getByTestId(testIds.contestant.questions.start).click();
    },

    /**
     * Assert the empty-state intro wrapper is visible.
     */
    async expectIntroMessage(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.intro)).toBeVisible();
    },

    /**
     * Assert the partial-completion contestant-questions-continue shortcut is visible.
     */
    async expectContinuePrompt(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.continue)).toBeVisible();
    },

    /**
     * Assert the partial-completion contestant-questions-continue shortcut is absent, as it is once every question is answered.
     */
    async expectNoContinuePrompt(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.continue)).toHaveCount(0);
    },

    /**
     * Click the contestant-questions-continue partial-completion shortcut.
     */
    async clickContinuePrompt(): Promise<void> {
      await page.getByTestId(testIds.contestant.questions.continue).click();
    },

    /**
     * Assert the completion-state surface: the contestant-questions-home primary-action button is rendered and the list view is in DOM.
     */
    async expectCompletionMessage(): Promise<void> {
      await expect(page.getByTestId('contestant-questions-home')).toBeVisible();
      await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible();
    },

    /**
     * Return a handle for the category-expander whose visible title matches `name`. Filters via hasText against the testid-bearing wrapper.
     */
    getCategoryExpander(name: string | RegExp): CategoryExpanderHandle {
      const expander = page
        .getByTestId(testIds.contestant.questions.categoryExpander)
        .filter({ hasText: name })
        .first();
      return {
        async click(): Promise<void> {
          // The Expander's header is a disclosure button whose `aria-expanded` carries the state; a click flips it.
          await disclosureToggle(expander).click();
        },
        async expectExpanded(state: boolean): Promise<void> {
          await expect(disclosureToggle(expander)).toHaveAttribute('aria-expanded', String(state));
        }
      };
    },

    /**
     * Return the disclosure button of the category expander at `index` (0-based, in DOM order).
     */
    getCategoryToggle(index = 0): Locator {
      return disclosureToggle(page.getByTestId(testIds.contestant.questions.categoryExpander).nth(index));
    },

    /**
     * Assert that the category expander at `index` is open: its button reads `aria-expanded="true"` and names, through `aria-controls`, a visible element inside the expander.
     */
    async expectCategoryOpen(index = 0): Promise<void> {
      const expander = page.getByTestId(testIds.contestant.questions.categoryExpander).nth(index);
      const toggle = disclosureToggle(expander);
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(toggle, 'the open category names its content in aria-controls').toHaveAttribute(
        'aria-controls',
        /\S/
      );
      const controlledId = await toggle.getAttribute('aria-controls');
      // reason: the element is identified only by the id the button names; an attribute selector is locale-stable and needs no escaping of the generated id.
      // eslint-disable-next-line playwright/no-restricted-locators
      await expect(expander.locator(`[id="${controlledId}"]`)).toBeVisible();
    },

    /**
     * Assert that the category expander at `index` is closed: its button reads `aria-expanded="false"`, names no controlled element and the category renders no question card.
     */
    async expectCategoryClosed(index = 0): Promise<void> {
      const expander = page.getByTestId(testIds.contestant.questions.categoryExpander).nth(index);
      const toggle = disclosureToggle(expander);
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).not.toHaveAttribute('aria-controls');
      await expect(expander.getByTestId(testIds.contestant.questions.card)).toHaveCount(0);
    },

    /**
     * Return the question-card Locator for the matching label.
     */
    getQuestionCard(label: string | RegExp): Locator {
      return cardByLabel(label);
    },

    /**
     * Click the edit button for a question. When passed a number, clicks the nth (0-indexed) edit button in DOM order. When passed a string or RegExp, locates the matching question card by displayed text and clicks its edit button.
     *
     * The card CONTAINER carries `contestant-questions-card` (filterable by the question label), while the per-card action button (Answer / Edit) carries `contestant-questions-card-action`. Click the action button — either the nth in DOM order, or the one inside the label-matched card.
     */
    async clickEditQuestion(textOrNth: string | RegExp | number): Promise<void> {
      await clickEdit(textOrNth);
    },

    /**
     * Navigate to a question's editor by clicking through the overview (the per-question URL is keyed on the internal question id, NOT the seed external_id, so `page.goto()` with an external_id is impossible).
     *
     * Steps:
     *   1. Expand EVERY category-expander on the overview (a collapsed category hides its question cards; defaultExpanded only fires when a category has unanswered questions, so already-answered categories render collapsed). Idempotent — expanders already open are skipped.
     *   2. Click the matching question's edit/answer action (number → nth in
     *      DOM order; string|RegExp → label match).
     *   3. Await navigation off the overview onto the per-question route (`/contestant/questions/<questionId>`).
     */
    async goToQuestion(textOrNth: string | RegExp | number): Promise<void> {
      await expandAllCategories();
      await clickEdit(textOrNth);
      await expectPageVisible(false);
    },

    /**
     * Assert the progress bar of the header: `answered` of `total` opinion questions. The bar's value is animated, so the assertion waits for it to settle.
     */
    async expectProgress({ answered, total }: { answered: number; total: number }): Promise<void> {
      const bar = page.getByRole('progressbar');
      await expect(bar).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(bar).toHaveAttribute('max', String(total), { timeout: TIMEOUTS.page });
      await expect(bar).toHaveJSProperty('value', answered, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert that the card of the question matching `label` holds `text`. Every category is expanded first, so the card is read whichever category it is in.
     */
    async expectCardText(label: string | RegExp, text: string | RegExp): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible({ timeout: TIMEOUTS.page });
      await expandAllCategories();
      await expect(cardByLabel(label).first()).toContainText(text, { timeout: TIMEOUTS.page });
    },

    /**
     * Assert which questions the list holds: one card for each of `labels`, and as many cards as labels. Every category is expanded first, so a card is counted whichever category it is in. The list shows its cards once one question is answered, so the step is for an entity with a saved answer.
     * @param labels - The label of each question the entity is asked, in any order.
     */
    async expectQuestionsListed(labels: ReadonlyArray<string>): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible({ timeout: TIMEOUTS.page });
      await expandAllCategories();
      for (const label of labels) {
        await expect(cardByLabel(label), `the list holds one card of the question ${label}`).toHaveCount(1, {
          timeout: TIMEOUTS.page
        });
      }
      await expect(page.getByTestId(testIds.contestant.questions.card)).toHaveCount(labels.length);
    }
  };
}

export type ContestantQuestionsOverviewPageFixture = ReturnType<typeof createContestantQuestionsOverviewPage>;
