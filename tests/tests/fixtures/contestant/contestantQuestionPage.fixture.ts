/**
 * @file contestantQuestionPage fixture.
 *
 * Function-fixture for the candidate per-question editor page (`apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte`).
 *
 * Surface:
 *  - expectHeroVisible('emoji' | 'image') — assert the contestant-questions-hero figure contains an emoji glyph or an `<img>` descendant.
 *  - expectContinueDisabled()              — assert contestant-questions-save is disabled.
 *  - expectContinueEnabled()               — assert contestant-questions-save is enabled.
 *  - choicesFor(questionId, inputType?)    — the question-choice inputs of the question `questionId`, optionally only those of the native input type `'checkbox'` or `'radio'`.
 *  - selectChoice(value)                   — pick an answer choice. Number = 0-indexed nth choice; string = choice label (substring match).
 *  - enterInfo(text)                       — fill the contestant-questions-comment open-answer textarea.
 *  - commitInfo(text)                      — fill the open answer and leave it, so that the page takes it into the draft.
 *  - expectInfoEditable()                  — assert the open answer can be written in.
 *  - expectSaveReason(shown, locale?)      — assert whether the sentence that says why Save is disabled is shown beside it and describes it.
 *  - clickContinue()                       — click contestant-questions-save.
 *  - expectNoSaveFailure()                 — assert the page shows no error message, so no save failure is said.
 *  - saveAndLeave()                        — click contestant-questions-save and wait until the question's page has been left.
 *  - saveAndExpect(destination)            — click contestant-questions-save and assert which page the save leads to: the list of questions or the entity's home.
 *  - expectSaveLabel(kind)                 — assert that contestant-questions-save reads as a button that continues or as one that returns.
 *  - expectQuestionText(textOrRegex)       — assert the page heading matches.
 *  - expectSelectedChoice(index)           — assert the 0-indexed nth choice is the checked one.
 *  - clickCancel()                         — click contestant-questions-cancel, which discards the unsaved edit and returns to the overview.
 *  - typeInfo(text)                        — type `text` into the open answer of the displayed locale, key by key, without leaving it.
 *  - expectInfoAutosaveStatus(status)      — the status line under the open answer says `status`.
 *  - selectOtherChoice()                   — choose the first choice that is not the checked one, so the draft's choice differs from the stored one.
 *  - leaveThroughMenu({ answer })          — try to leave through the menu's home item: `unasked` asserts that nothing is asked and the home is reached; `stay` dismisses the question the page asks and stays.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { contestantHomeUrlRe, contestantUrlOutsideRe, contestantUrlRe } from '../../utils/contestantEntityUrl';
import { messageOf } from '../../utils/messages';
import { selectSmallestValidMultiChoice } from '../../utils/multiChoice';
import { rankSmallestValid } from '../../utils/ranking';
import { testIds } from '../../utils/testIds';
import { createNavMenu } from '../shared/navMenu.fixture';
import type { Dialog, Locator, Page } from '@playwright/test';

/** A page a save of a question can lead to, other than another question. */
export type QuestionSaveDestination = 'home' | 'list';

/** What a save button's label says the save leads to: onward, or back. */
export type QuestionSaveLabel = 'continue' | 'return';

/** The word of the English label that tells the two kinds apart: "Save and Continue" from "Save and Return" or "Return". */
const SAVE_LABEL_TEXT: Readonly<Record<QuestionSaveLabel, RegExp>> = Object.freeze({
  continue: /Continue/,
  return: /Return/
});

/** How long one attempt of `answerCurrentQuestion` waits for the number slider to show its max after End before pressing again. The native slider moves on the key press itself, so an attempt that sees no move within this time is not going to see one. */
const SLIDER_SETTLE_ATTEMPT_MS = 500;

/** The native input type of an answer choice: checkboxes for a multi-choice question, radios for every other choice question. */
export type ChoiceInputType = 'checkbox' | 'radio';

export function createContestantQuestionPage(page: Page) {
  /**
   * The `question-choice` inputs of the question `questionId`, optionally only those of the native input type `inputType`. Scoping by the question's id keeps a read from touching the choices of a question that is leaving the page. The conjunction of the testid with the `name` and `type` attributes is not expressible via getByTestId, so a raw attribute locator is used.
   */
  function choicesFor(questionId: string, inputType?: ChoiceInputType): Locator {
    const typeSelector = inputType ? `[type="${inputType}"]` : '';
    // eslint-disable-next-line playwright/no-restricted-locators -- testid+name(+type) conjunction not expressible via getByTestId
    return page.locator(`[data-testid="question-choice"][name="questionChoices-${questionId}"]${typeSelector}`);
  }

  /** The `aria-labelledby` of the number slider `answerCurrentQuestion` answered last. Each mount of the number input labels its slider with a fresh id, and the question page remounts its input for every question, so a slider still carrying this id belongs to the answered question, not the current one. */
  let answeredSliderLabel: string | null = null;

  /**
   * The number sliders on the page, except the one `answerCurrentQuestion` answered last. The slider carries no question id, so this is how a read tells the current question's slider from one still mounted for the question that is leaving. The negated attribute is not expressible via getByTestId, so a raw attribute locator is used.
   */
  function currentSliders(): Locator {
    const notAnswered = answeredSliderLabel ? `:not([aria-labelledby="${answeredSliderLabel}"])` : '';
    // eslint-disable-next-line playwright/no-restricted-locators -- testid+attribute negation not expressible via getByTestId
    return page.locator(`[data-testid="${testIds.voter.questions.numberSlider}"]${notAnswered}`);
  }

  /** The `aria-label` of the ranking input `answerCurrentQuestion` answered last. The ranking input is a group named by its question, so a group still carrying this name belongs to the answered question, not the current one. */
  let answeredRankingName: string | null = null;

  /**
   * The ranking inputs on the page, except the one `answerCurrentQuestion` answered last. A question page can keep the input of the question it is leaving mounted until the next question renders, so this is how a read tells the current question's ranking input from that one. The negated attribute is not expressible via getByTestId, so a raw attribute locator is used.
   */
  function currentRankings(): Locator {
    const notAnswered = answeredRankingName ? `:not([aria-label=${JSON.stringify(answeredRankingName)}])` : '';
    // eslint-disable-next-line playwright/no-restricted-locators -- testid+role+attribute negation not expressible via getByTestId
    return page.locator(`[data-testid="${testIds.contestant.questions.answerInput}"][role="group"]${notAnswered}`);
  }

  return {
    choicesFor,

    /**
     * Assert the hero figure carries the expected content variant.
     *
     * `'emoji'` → the hero figure contains a non-empty text glyph. Hero.svelte renders emoji content as inline text inside `<HeroEmoji>` so a non-empty hero text is the canonical signal.
     *
     * `'image'` → the hero figure contains an `<img>` descendant. Hero.svelte renders image content as `<img src=...>` directly.
     */
    async expectHeroVisible(content: 'emoji' | 'image'): Promise<void> {
      const hero = page.getByTestId(testIds.contestant.questions.hero);
      await expect(hero).toBeVisible();
      if (content === 'image') {
        await expect(hero.getByRole('img').first()).toBeVisible();
      } else {
        // emoji: the hero must render visible text content (Hero.svelte renders emoji via <HeroEmoji> which emits the glyph as inline text). Assert the rendered text is non-empty.
        await expect(hero).not.toHaveText('');
      }
    },

    /**
     * Assert the contestant-questions-save button is disabled.
     */
    async expectContinueDisabled(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.saveButton)).toBeDisabled();
    },

    /**
     * Assert the contestant-questions-save button is enabled.
     */
    async expectContinueEnabled(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.saveButton)).toBeEnabled();
    },

    /**
     * Pick an answer choice on the OpinionQuestionInput. Numeric `value` → 0-indexed nth answer-option in DOM order. String `value` → choice-label substring match on the contestant-questions-answer container's question-choice descendants.
     */
    async selectChoice(value: string | number): Promise<void> {
      const answerContainer = page.getByTestId(testIds.contestant.questions.answerInput);
      const choices = answerContainer.getByTestId('question-choice');
      if (typeof value === 'number') {
        await choices.nth(value).click();
        return;
      }
      await choices.filter({ hasText: value }).first().click();
    },

    /**
     * Answer the CURRENT opinion question type-aware, scoped to `questionId` (the DB id from the URL) so a mid-transition read never touches the OUTGOING question's stale (detaching) choices:
     *   - number-scale → focus the native slider + press End (exact max).
     *   - multi-choice (checkbox) → click choices from index 0 upward until Save
     *     enables (the smallest count inside the authored min/max window).
     *   - radio (single/boolean/ordinal) → click the first choice.
     *   - ranking → press the pool's first button until Save enables (the smallest ranking inside the effective bounds).
     *
     * Settles first by waiting for whichever answer control of THIS question appears: a choice belonging to it (`name=questionChoices-{questionId}`), or a number slider or ranking input other than the one answered last. Call it once per visit to a question: a second call on the same visit finds no slider or ranking it has not answered.
     */
    async answerCurrentQuestion(questionId: string): Promise<void> {
      const scopedChoices = choicesFor(questionId);
      const slider = currentSliders().first();
      const ranking = currentRankings().first();
      await expect(scopedChoices.first().or(slider).or(ranking).first()).toBeVisible();
      if ((await scopedChoices.count()) === 0 && (await ranking.isVisible())) {
        await rankSmallestValid({
          scope: ranking,
          validWhenEnabled: page.getByTestId(testIds.contestant.questions.saveButton)
        });
        answeredRankingName = await ranking.getAttribute('aria-label');
        return;
      }
      const isChoiceQuestion = (await scopedChoices.count()) > 0;
      if (isChoiceQuestion) {
        // Checkbox multi-choice needs a selection count inside the authored min/max window; radio needs 1.
        const isCheckbox = (await scopedChoices.first().getAttribute('type')) === 'checkbox';
        if (isCheckbox) {
          // Select the SMALLEST VALID count instead of a hard-coded 2.
          // The base seed carries TWO multi-choice opinion questions with DIFFERENT windows (base-7 → 2..3, base-8 → exactly
          // 1), so 2 clicks is over-max on base-8 and leaves Save permanently disabled — `walkRemainingOpinionQuestions`'s `expectContinueEnabled` would fail there. The Save button IS the validity signal (the question's `isAnswered` against its effectiveMinSelections/effectiveMaxSelections).
          const selected = await selectSmallestValidMultiChoice({
            choices: scopedChoices,
            validWhenEnabled: page.getByTestId(testIds.contestant.questions.saveButton)
          });
          // Every box the helper ticked must be checked.
          for (let i = 0; i < selected; i++) {
            await expect(scopedChoices.nth(i)).toBeChecked();
          }
        } else {
          await scopedChoices.nth(0).click();
        }
        return;
      }
      // Number question — no id-scoped choices. Wait for the slider then max it.
      await expect(slider).toBeVisible();
      const max = await slider.getAttribute('max');
      if (max === null) throw new Error('the number slider carries no max attribute');
      // An End pressed while the navigation onto this question is still settling can leave the slider where it was, so the press is repeated until the slider shows its max. Each inner step is a hard assertion; a slider that never reaches its max still fails at the outer timeout.
      await expect(async () => {
        await slider.focus();
        await page.keyboard.press('End');
        await expect(slider).toHaveValue(max, { timeout: SLIDER_SETTLE_ATTEMPT_MS });
      }).toPass({ intervals: [100, 250, 500], timeout: TIMEOUTS.page });
      answeredSliderLabel = await slider.getAttribute('aria-labelledby');
    },

    /**
     * Fill the open-answer (comment) textarea.
     */
    async enterInfo(text: string): Promise<void> {
      // For `textarea-multilingual`, the `data-testid` (passed via restProps) is spread directly onto the <textarea> element itself — which IS the textbox.
      // So fill the testid'd element directly; `.getByRole('textbox')` would look for a (non-existent) textbox DESCENDANT of the textarea and hang. When translations are collapsed only the current-locale textarea renders, but `.first()` keeps this robust if a translations panel is open.
      const commentInput = page.getByTestId(testIds.contestant.questions.commentInput).first();
      await commentInput.fill(text);
    },

    /**
     * Fill the open answer and leave it, which is when the page takes the text into the draft.
     */
    async commitInfo(text: string): Promise<void> {
      await this.enterInfo(text);
      await page.getByTestId(testIds.contestant.questions.commentInput).first().blur();
    },

    /**
     * Assert that the open answer can be written in.
     */
    async expectInfoEditable(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.commentInput).first()).toBeEditable({
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Assert whether the sentence that says the question must be answered first is shown. While it is, it is the accessible description of the Save button, in the catalogue's words for the page's locale.
     *
     * @param shown - Whether the sentence is expected.
     * @param locale - The locale the page is shown in, English by default.
     */
    async expectSaveReason(shown: boolean, locale = 'en'): Promise<void> {
      const reason = page.getByTestId(testIds.contestant.questions.saveReason);
      if (!shown) {
        await expect(reason).toHaveCount(0, { timeout: TIMEOUTS.page });
        return;
      }
      const sentence = messageOf('contestantApp.questions', 'answerQuestionFirst', locale);
      await expect(reason).toHaveText(sentence, { timeout: TIMEOUTS.page });
      await expect(page.getByTestId(testIds.contestant.questions.saveButton)).toHaveAccessibleDescription(sentence);
    },

    /**
     * Click the contestant-questions-save button.
     */
    async clickContinue(): Promise<void> {
      await page.getByTestId(testIds.contestant.questions.saveButton).click();
    },

    /**
     * Assert the page shows no error message: a save that failed is said by one. Call it after a step that proves the save has finished, since the message appears only once it has.
     */
    async expectNoSaveFailure(): Promise<void> {
      await expect(page.getByTestId(testIds.shared.errorMessage)).toHaveCount(0);
    },

    /**
     * Click the contestant-questions-save button and wait until the page of this question has been left. Where a save leads is the app's to decide — the next unanswered question, the list or the entity's home — and this step asserts none of them.
     */
    async saveAndLeave(): Promise<void> {
      const questionUrl = page.url();
      await page.getByTestId(testIds.contestant.questions.saveButton).click();
      await expect(page).not.toHaveURL(questionUrl, { timeout: TIMEOUTS.slowPage });
    },

    /**
     * Click the contestant-questions-save button and assert the page the save leads to: `list` is the list of the entity's questions, `home` the entity's home. The URL patterns exclude each other, and neither matches a question's own page.
     */
    async saveAndExpect(destination: QuestionSaveDestination): Promise<void> {
      await page.getByTestId(testIds.contestant.questions.saveButton).click();
      await expect(page).toHaveURL(destination === 'list' ? contestantUrlRe('/questions') : contestantHomeUrlRe(), {
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Assert that the contestant-questions-save button reads as one that continues or as one that returns. The label is read in English, so the page is one opened in that locale.
     */
    async expectSaveLabel(kind: QuestionSaveLabel): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.saveButton)).toHaveText(SAVE_LABEL_TEXT[kind], {
        timeout: TIMEOUTS.page
      });
    },

    /**
     * Assert the 0-indexed nth answer choice, in DOM order, is checked. Waits for the answer input first: the saved answer and the entity's draft reach the page after its first paint.
     */
    async expectSelectedChoice(index: number): Promise<void> {
      const answerContainer = page.getByTestId(testIds.contestant.questions.answerInput);
      await expect(answerContainer.getByTestId('question-choice').nth(index)).toBeChecked();
    },

    /**
     * Click the contestant-questions-cancel button: the page discards the unsaved edit and returns to the questions overview without a prompt.
     */
    async clickCancel(): Promise<void> {
      await page.getByTestId('contestant-questions-cancel').click();
    },

    /**
     * Type `text` into the open answer of the displayed locale, key by key, without leaving it.
     */
    async typeInfo(text: string): Promise<void> {
      const comment = page.getByTestId(testIds.contestant.questions.commentInput).first();
      await expect(comment).toBeEditable({ timeout: TIMEOUTS.page });
      await comment.click();
      await page.keyboard.type(text);
    },

    /**
     * Assert what the status line under the open answer says, by its state.
     */
    async expectInfoAutosaveStatus(status: 'saving' | 'saved' | 'failed'): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.autosaveStatus)).toHaveAttribute('data-status', status, {
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Choose the first choice that is not the checked one, so that the draft's choice differs from the stored one.
     */
    async selectOtherChoice(): Promise<void> {
      const choices = page.getByTestId(testIds.contestant.questions.answerInput).getByTestId('question-choice');
      await expect(choices.first()).toBeVisible({ timeout: TIMEOUTS.page });
      const count = await choices.count();
      for (let i = 0; i < count; i += 1) {
        if (await choices.nth(i).isChecked()) continue;
        await choices.nth(i).click();
        await expect(choices.nth(i)).toBeChecked();
        return;
      }
      throw new Error('selectOtherChoice: every choice is checked');
    },

    /**
     * Try to leave the page through the menu's home item. With `unasked`, assert that nothing is asked and the page is left; with `stay`, dismiss the question the page asks and assert that the page stays.
     */
    async leaveThroughMenu(opts: { answer: 'unasked' | 'stay' }): Promise<void> {
      const navMenu = createNavMenu(page);
      const raised: Array<string> = [];
      const record = async (dialog: Dialog): Promise<void> => {
        raised.push(dialog.type());
        await dialog.dismiss();
      };
      page.on('dialog', record);
      try {
        await navMenu.openMobileNav();
        await navMenu.menu.getByTestId(testIds.contestant.nav.home).click();
        if (opts.answer === 'unasked') {
          await expect(page).toHaveURL(contestantUrlOutsideRe('/questions'), { timeout: TIMEOUTS.slowPage });
          expect(raised, 'leaving the page should ask nothing').toEqual([]);
        } else {
          await expect.poll(() => raised, { timeout: TIMEOUTS.page }).toEqual(['confirm']);
          await expect(page).toHaveURL(contestantUrlRe('/questions', 'child'));
        }
      } finally {
        page.off('dialog', record);
      }
    },

    /**
     * Assert the visible page heading matches `textOrRegex`.
     */
    async expectQuestionText(textOrRegex: string | RegExp): Promise<void> {
      await expect(page.getByRole('heading').first()).toContainText(textOrRegex);
    }
  };
}

export type ContestantQuestionPageFixture = ReturnType<typeof createContestantQuestionPage>;
