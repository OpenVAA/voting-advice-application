/**
 * @file perm-interactive-info.spec.ts — perm-chain spec.
 *
 * Asserts the `questions.interactiveInfo.enabled` matrix IN FULL plus the advanced question-info content, against the `perm-interactive-info` dataset (seeded by the data-setup-perm-interactive-info project). The spec consumes the `questionInfo` fixture (`createQuestionInfo`, views.ts:27).
 *
 * Coverage:
 *   1. POPUP mode (shipped default `interactiveInfo.enabled=true`): on qu-popup the info affordance opens a MODAL dialog (dismissable, NOT inline), and its customData.infoSections render (title + html). Per-type arguments render for the Likert / Boolean / Categorical carriers separately (categorical grouped by choiceId).
 *   2. AXE SCANS of the open drawer in popup mode, in the light and the dark theme (`voter-question-info-drawer`): on qu-popup, with the first info section and the terms list expanded.
 *   3. EXPANDER mode (re-seeded `interactiveInfo.enabled=false`): on qu-default the info affordance reveals the body INLINE (no modal), collapsible. Both modes coexist per the SAME seed (the flag is app-level; the spec re-seeds the singleton per mode and restores it in afterAll).
 *   4. THE CONTESTANT APP (popup mode): the question page opens the same info in its own drawer, and Escape returns to the question.
 *
 * The seed (`perm-interactive-info.ts`) ships ONE category (qc-opin) with five opinion questions in sort order: qu-popup (0, popup carrier + infoSections + terms), qu-default (1, expander carrier), qu-likert (2), qu-boolean (3), qu-categorical (4). With MINIMAL_BASE_APP_SETTINGS both questionsIntro.show and categoryIntros.show are false, so walkUntilQuestionsIntro lands straight on the first question (qu-popup); intra-category advances use `question-next`.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch); testid-only via `testIds` (getByRole permitted for the modal dialog body).
 */

import { createContestantEntityPages } from '../../fixtures/contestant/contestantEntityPages.fixture';
import { createQuestionInfo } from '../../fixtures/voter/questionInfo.fixture';
import { expect, test } from '../../fixtures/voter/views';
import { walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { expandDisclosure } from '../../utils/disclosure';
import { INFO_QUESTION_EXTERNAL_ID, INTERACTIVE_INFO_EDITOR } from '../../utils/permInteractiveInfoData';
import { COMMON_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Locator, Page } from '@playwright/test';

/**
 * Dismiss the open popup-info overlay so it stops intercepting pointer events on the page-level controls (the `question-next` button sits behind the modal scrim while it is open). The overlay is the voter app's drawer host (`#lib/components/modal/drawerHost/index.ts`): Escape is caught by the host's document-level key handler, which runs the payload's dismissal and then holds the payload mounted for the length of the out-animation before `dialog.close()`. The generous waiting timeout below is what absorbs that animation — a one-shot visibility read here would race it, and this project treats an intermittent failure as a real defect rather than as flakiness.
 */
async function dismissInfoModal(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(testIds.voter.questions.popupInfoModal)).toBeHidden({ timeout: 15_000 });
}

/**
 * Every element the page currently exposes in the open-dialog state. Playwright's role engine only matches elements present in the accessibility tree, and the drawer host's `<dialog>` is `display: none` while closed — so this locator counts OPEN dialogs, which is what the through-the-host assertions below need. `getByRole` for the modal dialog is the one exemption the file's testid-only rigidity contract grants.
 */
function openDialogs(page: Page): Locator {
  return page.getByRole('dialog');
}

/**
 * Advance from the current question to the next via the stable `question-next` button, anchoring on the next question's heading text to settle the nav.
 */
async function advanceToQuestion(page: Page, nextHeading: RegExp): Promise<void> {
  const nextButton = page.getByTestId(testIds.voter.questions.nextButton);
  await expect(nextButton).toBeVisible({ timeout: 15_000 });
  await nextButton.click();
  await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(nextHeading, { timeout: 15_000 });
}

const HEADINGS = {
  popup: /\[QU-POPUP\]/i,
  default: /\[QU-DEFAULT\]/i,
  likert: /\[QU-LIKERT\]/i,
  boolean: /\[QU-BOOLEAN\]/i,
  categorical: /\[QU-CATEGORICAL\]/i
} as const;

test.describe('perm-interactive-info (EPERM-07)', () => {
  test.describe.configure({ mode: 'serial' });

  test('popup mode: modal info disclosure + infoSections + per-type arguments', async ({ page, questionInfo }) => {
    // questionsIntro.show=false → walkUntilQuestionsIntro lands directly on the first question (qu-popup, sort_order 0).
    await walkUntilQuestionsIntro(page);
    await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });

    // POPUP mode (interactiveInfo.enabled=true): the info affordance opens a MODAL dialog body (NOT an inline reveal). expectInfoMode clicks the popup info button and asserts the modal body is visible.
    await questionInfo.expectInfoMode(undefined, 'popup');

    // The customData.infoSections render inside the modal (two sections seeded).
    await questionInfo.expectInfoSections([0, 1]);
    // Close the modal before navigating — the open Drawer scrim intercepts the page-level question-next pointer events.
    await dismissInfoModal(page);

    // ARGUMENTS render per-type. Each carrier (qu-likert/boolean/categorical) is a SEPARATE question because argument rendering is type-dependent and the categorical layout groups by choiceId. Reach each via question-next, open its popup-info disclosure, assert its argument group, then dismiss the modal before the next nav.
    await advanceToQuestion(page, HEADINGS.default);
    await advanceToQuestion(page, HEADINGS.likert);
    await questionInfo.expectInfoMode(undefined, 'popup');
    await questionInfo.expectArguments(undefined, 'ordinal');
    await dismissInfoModal(page);

    await advanceToQuestion(page, HEADINGS.boolean);
    await questionInfo.expectInfoMode(undefined, 'popup');
    await questionInfo.expectArguments(undefined, 'boolean');
    await dismissInfoModal(page);

    await advanceToQuestion(page, HEADINGS.categorical);
    await questionInfo.expectInfoMode(undefined, 'popup');
    await questionInfo.expectArguments(undefined, 'categorical');
    await dismissInfoModal(page);
  });

  // THROUGH THE HOST. The three assertions below are what turn "the question-info path works" into "the question-info path is served by the app's ONE drawer host". Containment is the load-bearing half: asserting only that the info body is visible somewhere on the page cannot tell the host apart from any other overlay that might render it.
  test('the info overlay opens inside the drawer host, closes on dismissal, and closes on a question → question navigation', async ({
    page,
    questionInfo
  }) => {
    await walkUntilQuestionsIntro(page);
    await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });

    const dialogs = openDialogs(page);
    const infoBody = page.getByTestId(testIds.voter.questions.popupInfoModal);

    // OPENED THROUGH THE HOST: exactly one element is in the open-dialog state, and the info body is INSIDE it. The host is mounted once in the voter app's root layout, so a second open dialog here would mean a second overlay implementation is still live.
    await questionInfo.expectInfoMode(undefined, 'popup');
    await expect(dialogs).toHaveCount(1, { timeout: 15_000 });
    await expect(dialogs.getByTestId(testIds.voter.questions.popupInfoModal)).toBeVisible({ timeout: 15_000 });

    // CLOSED THROUGH THE HOST: after dismissal nothing remains in the open-dialog state. `toHaveCount` is auto-retrying, which is what absorbs the host's out-animation; the host deliberately keeps the payload mounted until it finishes.
    await dismissInfoModal(page);
    await expect(dialogs).toHaveCount(0, { timeout: 15_000 });

    // QUESTION → QUESTION WHILE OPEN: the teardown path QuestionExtendedInfoButton's close-by-key effect exists for, where a throw inside the host's render flush can leave the dialog hung (see spike 034). The navigation is a browser Back over the `goto` the question-next button performed — a real, user-reachable client-side question → question navigation that does not have to click through the modal scrim.
    await advanceToQuestion(page, HEADINGS.default);
    await questionInfo.expectInfoMode(undefined, 'popup');
    await expect(dialogs).toHaveCount(1, { timeout: 15_000 });
    await expect(dialogs.getByTestId(testIds.voter.questions.popupInfoModal)).toBeVisible({ timeout: 15_000 });

    await page.goBack();
    await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });
    await expect(dialogs).toHaveCount(0, { timeout: 15_000 });
    // Belt and braces: the previous question's body must not be left on screen either, which is the user-visible form of the same failure.
    await expect(infoBody).toBeHidden({ timeout: 15_000 });
  });

  // Declared before the expander describe, whose `beforeAll` turns the drawer off, and through this file's `test`, so that the scans run in the same worker.
  declareLightAndDarkScans(
    {
      name: 'voter-question-info-drawer',
      routeId: 'Question',
      contentTestId: testIds.voter.questions.popupInfoModal,
      reach: async (page) => {
        await walkUntilQuestionsIntro(page);
        await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });
        await createQuestionInfo(page).expectInfoMode(undefined, 'popup');
        const drawer = page.getByTestId(testIds.voter.questions.popupInfoModal);
        await expandDisclosure(drawer.getByTestId(`${testIds.voter.questions.infoSection}-0`));
        await expandDisclosure(drawer.getByTestId(testIds.voter.questions.termsExpander));
      },
      proveReach: async (page) => {
        await expect(
          page.getByTestId(testIds.voter.questions.termsExpander).getByRole('definition'),
          "the term's definition, in the open drawer"
        ).toContainText('[TERM-1-CONTENT]');
      }
    },
    test
  );

  test.describe('the Contestant App', () => {
    test.use({ storageState: INTERACTIVE_INFO_EDITOR.storageStatePath });

    test('popup mode: the info of a question opens in the drawer and closes back to the question', async ({
      page,
      questionInfo
    }) => {
      const question = { externalId: INFO_QUESTION_EXTERNAL_ID };
      const pages = createContestantEntityPages(page, new SupabaseAdminClient());
      await pages.openQuestion(INTERACTIVE_INFO_EDITOR.grant, question);
      await questionInfo.expectInfoMode(undefined, 'popup');
      await questionInfo.expectInfoSections([0, 1]);
      await expect(openDialogs(page)).toHaveCount(1);
      await dismissInfoModal(page);
      await expect(openDialogs(page)).toHaveCount(0);
      await pages.expectOnQuestion(INTERACTIVE_INFO_EDITOR.grant, question);
    });
  });

  test.describe('expander mode (interactiveInfo.enabled=false re-seed)', () => {
    let client: SupabaseAdminClient;

    test.beforeAll(async () => {
      client = new SupabaseAdminClient();
      // Re-seed the app_settings singleton to the static-expander posture. The seed ships interactiveInfo.enabled=true (popup); flipping to false makes the SAME questions reveal their info body inline (QuestionBasicInfo).
      await client.updateAppSettings({
        questions: { interactiveInfo: { enabled: false } }
      });
    });

    test.afterAll(async () => {
      if (client) {
        // Restore the shipped popup-modal posture so the seed is not left mutated for any downstream perm node.
        await client.updateAppSettings({
          questions: { interactiveInfo: { enabled: true } }
        });
      }
    });

    test('expander mode: inline info reveal, NO modal', async ({ page, questionInfo }) => {
      await walkUntilQuestionsIntro(page);
      await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });

      // qu-popup carries `info` text → under enabled=false it renders the QuestionBasicInfo expander (voter-questions-info-button). expectInfoMode 'expander' clicks it and asserts the inline body reveals WITHOUT a modal.
      await questionInfo.expectInfoMode(undefined, 'expander');
    });
  });
});

// interactive-info works on mobile.
//
// A SCOPED mobile-viewport sub-test — `test.use` is INSIDE its own describe so the 390×844 isMobile/hasTouch descriptor NEVER leaks to the slices above (a file-scope test.use would flip the whole spec to mobile). Asserts the popup-modal info disclosure (the shipped interactiveInfo.enabled=true default) opens on mobile, reusing the popup assertion adapted to mobile.
test.describe('mobile viewport smoke', () => {
  test.describe.configure({ mode: 'serial' });
  test.use(phoneUse(COMMON_PHONE));

  test('popup info disclosure opens on mobile', async ({ page, questionInfo }) => {
    const consentDialog = page.getByRole('dialog');

    // questionsIntro.show=false + categoryIntros.show=false → walkUntilQuestionsIntro lands directly on the first question (qu-popup, sort_order 0). The shared walk installs the DataConsentPopup auto-grant handler, so the mobile-only full-width consent modal is dismissed during the walk.
    await walkUntilQuestionsIntro(page);
    await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId(testIds.voter.questions.heading)).toHaveText(HEADINGS.popup, { timeout: 15_000 });

    // The walk's consent handler has granted + closed the popup; assert it is gone so the consent modal scrim cannot intercept the in-question popup-info button driven below.
    await expect(consentDialog).toBeHidden({ timeout: 15_000 });

    // POPUP mode (interactiveInfo.enabled=true): the info affordance opens the MODAL dialog body on mobile. expectInfoMode clicks the popup info button and hard-asserts the modal body is visible.
    await questionInfo.expectInfoMode(undefined, 'popup');
    await expect(page.getByTestId(testIds.voter.questions.popupInfoModal)).toBeVisible({ timeout: 15_000 });
  });
});
