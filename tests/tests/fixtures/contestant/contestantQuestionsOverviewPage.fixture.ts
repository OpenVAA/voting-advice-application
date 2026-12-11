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
 *  - clickContinuePrompt()                 — click contestant-questions-continue, and wait until the list has left the page.
 *  - expectCompletionMessage()             — assert the contestant-questions-home button is visible AND the completion ingress text is shown.
 *  - expandAllCategories()                 — open every category's disclosure button that reads aria-expanded="false", then assert every one reads "true".
 *  - getCategoryExpander(name)             — returns an object with click() + expectExpanded(state) methods scoped to the matching category's disclosure button.
 *  - getCategoryToggle(index)              — returns the disclosure button of the nth category expander.
 *  - expectCategoryOpen(index)             — assert the nth category's button reads aria-expanded="true" and its aria-controls names a visible element inside the expander.
 *  - expectCategoryClosed(index)           — assert the nth category's button reads aria-expanded="false", has no aria-controls, and the category renders no card.
 *  - getQuestionCard(label)                — returns the Locator for the matching question card (label-based per general API principle).
 *  - clickEditQuestion(textOrNth)          — click the heading link of a question card to its own page; polymorphic dispatch:
 *                                              number → 0-indexed nth card
 *                                              string|RegExp → label match.
 *  - goToQuestion(textOrNth)               — expand all categories, click the matching question's heading link, await navigation onto the per-question route. Use instead of page.goto() with an external_id (the URL is keyed on internal id).
 *  - selectChoice(label, index)            — click the choice at `index` of the card's answering input.
 *  - toggleChoice(label, choice)           — click the checkbox labelled `choice` of a multiple-choice question's card.
 *  - expectChosen(label, index)            — the choice at `index` of the card is checked.
 *  - expectAutosaveStatus(label, status)   — the status line of the card says `status`.
 *  - expectConstraint(label, { unmet })    — the card's sentence of how many choices it takes describes its group of checkboxes, drawn in the warning colour exactly while `unmet`.
 *  - expectCompactOpenAnswer(label)        — the card's open-answer field is the single row whose placeholder is its label, with no translations shown.
 *  - typeOpenAnswer(label, text)           — click the card's open-answer field, compact or full, and type `text`.
 *  - expectOpenAnswerFocused(label, text)  — the card's full open-answer field has focus and shows `text`.
 *  - expectOpenAnswerText(label, text)     — expand all categories, then assert the card's open-answer field is the full one and shows `text`.
 *  - expectReadOnly()                      — the note that answers are locked, and no enabled choice or open-answer field in any card.
 *  - expectProgress({ answered, total })    — assert the header's progress bar: how many opinion questions are answered, out of how many.
 *  - readProgress()                        — read the header's progress bar once its animation has settled: how many opinion questions are answered, out of how many.
 *  - expectCardText(label, text)           — expand all categories, then assert the matching question card holds `text`, such as the comment of a saved answer.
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

/** Longer than the animation of the header's progress bar (400 ms), so two equal reads this far apart see a settled value. */
const PROGRESS_SETTLE_MS = 600;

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
   * Click the heading link of a card to its question's own page. When passed a number, clicks the nth (0-indexed) link in DOM order; when passed a string|RegExp, clicks the link inside the label-matched card. Shared by `clickEditQuestion` and `goToQuestion`.
   */
  async function clickEdit(textOrNth: string | RegExp | number): Promise<void> {
    const link =
      typeof textOrNth === 'number'
        ? page.getByTestId(testIds.contestant.questions.cardLink).nth(textOrNth)
        : cardByLabel(textOrNth).first().getByTestId(testIds.contestant.questions.cardLink);
    await expect(link).toBeVisible();
    await link.click();
  }

  /** The choices of a card's answering input, in order. */
  function choicesOf(label: string | RegExp): Locator {
    return cardByLabel(label).first().getByTestId(testIds.voter.questions.answerOption);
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
     * Click the choice at `index` of the answering input of the card matching `label`.
     */
    async selectChoice(label: string | RegExp, index: number): Promise<void> {
      await choicesOf(label).nth(index).click();
      await expect(choicesOf(label).nth(index)).toBeChecked();
    },

    /**
     * Click the checkbox labelled `choice` of the card of a multiple-choice question.
     */
    async toggleChoice(label: string | RegExp, choice: string): Promise<void> {
      await cardByLabel(label).first().getByRole('checkbox', { name: choice }).click();
    },

    /**
     * Assert that the choice at `index` of the card matching `label` is checked.
     */
    async expectChosen(label: string | RegExp, index: number): Promise<void> {
      await expect(choicesOf(label).nth(index)).toBeChecked({ timeout: TIMEOUTS.page });
    },

    /**
     * Assert what the status line of the card matching `label` says.
     */
    async expectAutosaveStatus(
      label: string | RegExp,
      status: 'idle' | 'saving' | 'saved' | 'failed' | 'changed'
    ): Promise<void> {
      await expect(cardByLabel(label).first().getByTestId(testIds.contestant.autosaveStatus)).toHaveAttribute(
        'data-status',
        status,
        { timeout: TIMEOUTS.slowPage }
      );
    },

    /**
     * Assert that the sentence of how many choices the card's multiple-choice question takes is the description of its group of checkboxes, and that it is drawn in the warning colour exactly while `unmet`.
     */
    async expectConstraint(label: string | RegExp, { unmet }: { unmet: boolean }): Promise<void> {
      const card = cardByLabel(label).first();
      const helper = card.getByTestId(testIds.voter.questions.choiceHelper);
      await expect(helper).toBeVisible();
      const helperText = (await helper.textContent())?.trim() ?? '';
      // The heading group is a group too, so the group of checkboxes is the one holding them.
      const checkboxGroup = card.getByRole('group').filter({ has: page.getByRole('checkbox') });
      await expect(checkboxGroup).toHaveAccessibleDescription(helperText);
      if (unmet) await expect(helper).toHaveAttribute('data-unmet', 'true');
      else await expect(helper).not.toHaveAttribute('data-unmet');
    },

    /**
     * Assert that the open-answer field of the card matching `label` is the single row whose placeholder is the field's label, with no translations shown.
     */
    async expectCompactOpenAnswer(label: string | RegExp): Promise<void> {
      const card = cardByLabel(label).first();
      const compact = card.getByTestId(testIds.contestant.questions.commentCompact);
      await expect(compact).toBeVisible();
      await expect(compact).toHaveAttribute('rows', '1');
      await expect(compact).toHaveAttribute('placeholder', 'Arguments');
      await expect(compact).toHaveAccessibleName('Arguments');
      await expect(card.getByTestId(testIds.shared.multilingualToggle)).toHaveCount(0);
    },

    /**
     * Click the open-answer field of the card matching `label`, compact or full, and type `text` into it, one key at a time.
     */
    async typeOpenAnswer(label: string | RegExp, text: string): Promise<void> {
      const card = cardByLabel(label).first();
      const field = card
        .getByTestId(testIds.contestant.questions.commentCompact)
        .or(card.getByTestId(testIds.contestant.questions.commentInput));
      await field.first().click();
      await page.keyboard.type(text);
    },

    /**
     * Assert that the full open-answer field of the card matching `label` has focus and shows `text`, and that the compact one is gone.
     */
    async expectOpenAnswerFocused(label: string | RegExp, text: string): Promise<void> {
      const card = cardByLabel(label).first();
      await expect(card.getByTestId(testIds.contestant.questions.commentCompact)).toHaveCount(0);
      const field = card.getByTestId(testIds.contestant.questions.commentInput).first();
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(text);
    },

    /**
     * Assert that the open-answer field of the card matching `label` is the full one, and that it shows `text`. Every category is expanded first, so the card is read whichever category it is in.
     */
    async expectOpenAnswerText(label: string | RegExp, text: string): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible({ timeout: TIMEOUTS.page });
      await expandAllCategories();
      const card = cardByLabel(label).first();
      await expect(card.getByTestId(testIds.contestant.questions.commentCompact)).toHaveCount(0);
      await expect(card.getByTestId(testIds.contestant.questions.commentInput).first()).toHaveValue(text, {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Assert that the page shows the answers read-only: the note that answers are locked, and no enabled choice and no open-answer field in any card.
     */
    async expectReadOnly(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.common.answersLockedWarning)).toBeVisible({
        timeout: TIMEOUTS.page
      });
      await expandAllCategories();
      const cards = page.getByTestId(testIds.contestant.questions.card);
      await expect(cards.getByTestId(testIds.contestant.questions.commentCompact)).toHaveCount(0);
      await expect(cards.getByTestId(testIds.contestant.questions.commentInput)).toHaveCount(0);
      const choices = cards.getByTestId(testIds.voter.questions.answerOption);
      const count = await choices.count();
      for (let i = 0; i < count; i += 1) await expect(choices.nth(i)).toBeDisabled();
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
      await expect(page.getByTestId(testIds.contestant.questions.list)).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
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
     * Click the heading link of a question card to the question's own page. When passed a number, clicks the nth (0-indexed) link in DOM order. When passed a string or RegExp, locates the matching question card by displayed text and clicks its link.
     *
     * The card CONTAINER carries `contestant-questions-card` (filterable by the question label), and the link in its heading `contestant-questions-card-link`.
     */
    async clickEditQuestion(textOrNth: string | RegExp | number): Promise<void> {
      await clickEdit(textOrNth);
    },

    /**
     * Navigate to a question's editor by clicking through the overview (the per-question URL is keyed on the internal question id, NOT the seed external_id, so `page.goto()` with an external_id is impossible).
     *
     * Steps:
     *   1. Expand EVERY category-expander on the overview (a collapsed category hides its question cards; defaultExpanded only fires when a category has unanswered questions, so already-answered categories render collapsed). Idempotent — expanders already open are skipped.
     *   2. Click the matching question's heading link (number → nth in
     *      DOM order; string|RegExp → label match).
     *   3. Await navigation off the overview onto the per-question route (`/contestant/questions/<questionId>`).
     */
    async goToQuestion(textOrNth: string | RegExp | number): Promise<void> {
      await expandAllCategories();
      await clickEdit(textOrNth);
      await expectPageVisible(false);
    },

    /**
     * Read the progress bar of the header: how many of `total` opinion questions are `answered`. The bar's value is animated from 0 after every page load, so a single read can catch it between two counts; the value is read once two reads, further apart than the animation lasts, agree on a whole number.
     */
    async readProgress(): Promise<{ answered: number; total: number }> {
      const bar = page.getByRole('progressbar');
      await expect(bar).toBeVisible({ timeout: TIMEOUTS.page });
      let previous: number | undefined;
      await expect
        .poll(
          async () => {
            const value = await bar.evaluate((element) => (element as HTMLProgressElement).value);
            const settled = value === previous && Number.isInteger(value);
            previous = value;
            return settled;
          },
          { intervals: [PROGRESS_SETTLE_MS], timeout: TIMEOUTS.page }
        )
        .toBe(true);
      return { answered: previous!, total: Number(await bar.getAttribute('max')) };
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
     * Assert which questions the list holds: one card for each of `labels`, and as many cards as labels. Every category is expanded first, so a card is counted whichever category it is in.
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
