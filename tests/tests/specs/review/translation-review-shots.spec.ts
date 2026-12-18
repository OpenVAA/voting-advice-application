/**
 * @file Screenshots of the Contestant App's entry flow in Finnish and Swedish for the native speakers' translation review, and the widths of the label boxes the review sheet's width limits are computed from.
 *
 * ## What it captures
 *
 * Each screen `contestant-entry-phone.spec.ts` measures, at 390 pixels wide under the suite's phone emulation, in Finnish and in Swedish: the login screen, the sign-in screen, the registration screen with the email and with the code option open, the screens a valid and a used code lead to, the screen that says an email was sent, the forgot-password page, the identity provider's error screen in its no-retry class, the set-password view alone and with the error of a password that fails the rules, the password-reset page, the base candidate's profile alone and with a question's translations shown, the questions overview, the page of the question with the longest text, the preview and the nominations view. Each is reached through the same page-object steps and written as a full-page PNG named `<locale>/<nn>-<screen>.png` in the test's output directory, `nn` being the screen's place in the flow. The nomination editor's steps are captured by the `locales:` tests of `perm-contestant-nominations` in a run that sets the same variable.
 *
 * One more test, at 320 pixels wide, measures the boxes a word of a label must fit in, in both languages: the label of a full-width button with and without an icon, a tab of the preview, a radio option's label and a screen's `h1`, on the login, sign-in and registration screens, the preview, the questions overview and the nominations view, with the average glyph width of each one's font. It writes `label-widths.json` to its output directory in the shape `translation-review:export --widths` reads, taking the narrowest box of each kind.
 *
 * ## How to run it
 *
 * Opt-in: no project collects `tests/specs/review/` unless `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS` is set. Run it alone, since it writes on the two candidates `contestant-entry-scan` and `contestant-entry-phone` reserve:
 *
 *   PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project translation-review-shots
 *
 * The files land under the config's `outputDir`, which the next run empties: copy them out first.
 *
 * It asserts only that each screen was reached, through the page objects' own frame assertions. The screenshots are artefacts for reviewers, not baselines: nothing compares them.
 *
 * ## What it writes
 *
 * One open and one used code invitation on the two candidates the base dataset reserves for the entry scans, under an address prefix of its own; `beforeAll` first removes what an earlier run may have left, and `afterAll` removes the users under the prefix with their grants and invitations, the invitations on both candidates, makes both unconfirmed again and asserts that nothing is left. A protected page served in a locale stores that locale for its user, so the stored language of the base candidate's user and of the user without a password is read first, written back after each signed-in group and at the end, and asserted not to be left Finnish or Swedish.
 */

import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { STORAGE_STATE } from '../../../playwright.config';
import { createContestantEmailSentPage } from '../../fixtures/contestant/contestantEmailSentPage.fixture';
import { createContestantForgotPasswordPage } from '../../fixtures/contestant/contestantForgotPasswordPage.fixture';
import { createContestantIdentityProviderErrorPage } from '../../fixtures/contestant/contestantIdentityProviderError.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantNominationsPage } from '../../fixtures/contestant/contestantNominationsPage.fixture';
import { createContestantPasswordResetPage } from '../../fixtures/contestant/contestantPasswordResetPage.fixture';
import { createContestantPreviewPage } from '../../fixtures/contestant/contestantPreviewPage.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createContestantQuestionsOverviewPage } from '../../fixtures/contestant/contestantQuestionsOverviewPage.fixture';
import { createContestantRegisterPage } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import { createContestantSetPasswordGate } from '../../fixtures/contestant/contestantSetPasswordGate.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import {
  ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID,
  ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID,
  freshInvitationAddress,
  TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX
} from '../../utils/invitationConstants';
import { COMMON_PHONE, NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import {
  PASSWORDLESS_STORAGE_STATE,
  TEST_CANDIDATE_EMAIL,
  TEST_CANDIDATE_EXTERNAL_ID,
  TEST_PASSWORDLESS_EMAIL
} from '../../utils/testCredentials';
import { captureForTranslationReview } from '../../utils/translationReviewShots';
import type { Page } from '@playwright/test';

/** The languages the review covers. */
const REVIEW_LOCALES = ['fi', 'sv'] as const;

/** The displayed label of the base dataset's multiple-text info question, whose answer rows carry buttons beside each field. */
const MULTIPLE_TEXT_QUESTION_LABEL = /\[qu-info-multipleText\]/;

/** The displayed label of the base candidate's opinion question with the longest text. */
const LONGEST_OPINION_QUESTION_LABEL = /\[qu-opin-base-8-multichoice-exact\]/;

/** A password of seven lowercase letters: one character shorter than the rules ask for. */
const PASSWORD_FAILING_THE_RULES = 'abcdefg';

/** Letters the glyph width is averaged over: the Latin lowercase alphabet with the letters Finnish and Swedish add. */
const GLYPH_SAMPLE = 'abcdefghijklmnopqrstuvwxyzåäö';

/** The flow that holds the open code, naming the candidate that code promises, and the flow that holds the used code, naming the other candidate. Made in `beforeAll`: the admin client's constructor throws when `SUPABASE_URL` is unset, which at module load would fail `playwright test --list`. */
let openCodeFlow: ReturnType<typeof createInvitationFlow>;
let usedCodeFlow: ReturnType<typeof createInvitationFlow>;

/** The codes `beforeAll` seeds, held in the memory of the worker that runs this file. */
const seeded: { open?: string; used?: string } = {};

/**
 * The code `beforeAll` seeded.
 *
 * @throws Error when the hook has not seeded it. The message names which code, never the code.
 */
function seededCode(which: 'open' | 'used'): string {
  const code = seeded[which];
  if (code === undefined) throw new Error(`translation-review-shots: the ${which} code was not seeded`);
  return code;
}

/**
 * Open the registration screen in a locale, choose the code mode and continue with a code.
 */
async function continueWithCode(page: Page, code: string, locale: string) {
  const registerPage = createContestantRegisterPage(page);
  await registerPage.open(locale);
  await registerPage.chooseMode('code');
  await registerPage.expectPanelOpen('code');
  await registerPage.typeCode(code);
  await registerPage.pressContinue();
  return registerPage;
}

/** One screen the review is shown: its file name after the flow index, and the page-object steps that reach it and assert its frame. */
interface ReviewScreen {
  readonly name: string;
  readonly expectReached: (page: Page, locale: string) => Promise<void>;
}

/** The signed-out screens, opened with no session. */
const SIGNED_OUT_SCREENS: ReadonlyArray<ReviewScreen> = [
  {
    name: 'login',
    async expectReached(page, locale) {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly(locale);
      await loginPage.expectEntryShown();
    }
  },
  {
    name: 'sign-in',
    async expectReached(page, locale) {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openSignIn({ locale });
      await loginPage.signInScriptLoaded();
    }
  },
  {
    name: 'register-email-option',
    async expectReached(page, locale) {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open(locale);
      await registerPage.chooseMode('email');
      await registerPage.expectPanelOpen('email');
    }
  },
  {
    name: 'register-code-option',
    async expectReached(page, locale) {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open(locale);
      await registerPage.chooseMode('code');
      await registerPage.expectPanelOpen('code');
    }
  },
  {
    name: 'code-address',
    async expectReached(page, locale) {
      const registerPage = await continueWithCode(page, seededCode('open'), locale);
      await registerPage.expectEmailEntryShown();
    }
  },
  {
    name: 'used-code-sign-in',
    async expectReached(page, locale) {
      const registerPage = await continueWithCode(page, seededCode('used'), locale);
      await registerPage.expectCodeSignInShown();
    }
  },
  {
    name: 'email-sent',
    async expectReached(page, locale) {
      const address = freshInvitationAddress(TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX);
      const loginPage = createContestantLoginPage(page);
      await loginPage.openSignIn({ locale });
      await loginPage.signInScriptLoaded();
      await loginPage.typeEmail(address);
      await loginPage.followNoPasswordYet(locale);
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.expectEmail(address);
      await forgotPasswordPage.pressSubmit();
      await createContestantEmailSentPage(page, new SupabaseAdminClient()).expectShown({
        wording: 'recovery',
        address
      });
    }
  },
  {
    name: 'forgot-password',
    async expectReached(page, locale) {
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.open(locale);
      await forgotPasswordPage.expectShown();
    }
  },
  {
    name: 'identity-provider-error',
    async expectReached(page, locale) {
      const identityProviderErrorPage = createContestantIdentityProviderErrorPage(page);
      await identityProviderErrorPage.open('configuration_error', locale);
      await identityProviderErrorPage.expectShown('noRetry', locale);
    }
  }
];

/** The screens of the user whose account has no password, opened under that user's stored session. */
const NO_PASSWORD_SCREENS: ReadonlyArray<ReviewScreen> = [
  {
    name: 'set-password',
    async expectReached(page, locale) {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.open(locale);
      await setPasswordGate.expectAddress(TEST_PASSWORDLESS_EMAIL);
    }
  },
  {
    name: 'set-password-error',
    async expectReached(page, locale) {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.open(locale);
      await setPasswordGate.submit(PASSWORD_FAILING_THE_RULES, PASSWORD_FAILING_THE_RULES);
      await setPasswordGate.expectPasswordErrorShown(locale);
      await setPasswordGate.expectShown();
    }
  }
];

/** The base candidate's screens, opened under that user's stored session. */
const SIGNED_IN_SCREENS: ReadonlyArray<ReviewScreen> = [
  {
    name: 'password-reset',
    async expectReached(page, locale) {
      const passwordResetPage = createContestantPasswordResetPage(page);
      await passwordResetPage.openDirectly(locale);
      await passwordResetPage.expectShown();
      await passwordResetPage.expectAddress(TEST_CANDIDATE_EMAIL);
    }
  },
  {
    name: 'profile',
    async expectReached(page, locale) {
      await createContestantProfilePage(page).open(locale);
    }
  },
  {
    name: 'profile-translations',
    async expectReached(page, locale) {
      const profilePage = createContestantProfilePage(page);
      await profilePage.open(locale);
      await profilePage.openQuestionTranslations(MULTIPLE_TEXT_QUESTION_LABEL);
    }
  },
  {
    name: 'questions-overview',
    async expectReached(page, locale) {
      await createContestantQuestionsOverviewPage(page).goToPage(locale);
    }
  },
  {
    name: 'question-longest-text',
    async expectReached(page, locale) {
      const overviewPage = createContestantQuestionsOverviewPage(page);
      await overviewPage.goToPage(locale);
      await overviewPage.goToQuestion(LONGEST_OPINION_QUESTION_LABEL);
      await createContestantQuestionPage(page).expectQuestionText(LONGEST_OPINION_QUESTION_LABEL);
    }
  },
  {
    name: 'preview',
    async expectReached(page, locale) {
      await createContestantPreviewPage(page).open(locale);
    }
  },
  {
    name: 'nominations',
    async expectReached(page, locale) {
      const nominationsPage = createContestantNominationsPage(page, new SupabaseAdminClient());
      await nominationsPage.openInLocale({ entityType: 'candidate', externalId: TEST_CANDIDATE_EXTERNAL_ID }, locale);
    }
  }
];

/** The two-digit place of a screen in the flow, counted from 1 over the signed-out, no-password and signed-in screens in that order. */
function flowIndex(screen: ReviewScreen): string {
  const index = [...SIGNED_OUT_SCREENS, ...NO_PASSWORD_SCREENS, ...SIGNED_IN_SCREENS].indexOf(screen) + 1;
  return String(index).padStart(2, '0');
}

/** The languages the two accounts had stored when the file began, read by `beforeAll`. */
const storedLocales: { candidate?: string | null; passwordless?: string | null } = {};

/**
 * Store again the language each of the two accounts had when the file began.
 *
 * @throws Error when `beforeAll` has not read the stored languages.
 */
async function restoreStoredLocales(): Promise<void> {
  const { candidate, passwordless } = storedLocales;
  if (candidate === undefined || passwordless === undefined)
    throw new Error('translation-review-shots: the stored languages were not read');
  const admin = new SupabaseAdminClient();
  await admin.setPreferredLocale(TEST_CANDIDATE_EMAIL, candidate);
  await admin.setPreferredLocale(TEST_PASSWORDLESS_EMAIL, passwordless);
}

test.beforeAll(async () => {
  openCodeFlow = createInvitationFlow(new SupabaseAdminClient(), {
    addressPrefix: TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX,
    dedicatedRows: { candidate: ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID }
  });
  usedCodeFlow = createInvitationFlow(new SupabaseAdminClient(), {
    addressPrefix: TRANSLATION_REVIEW_SHOTS_ADDRESS_PREFIX,
    dedicatedRows: { candidate: ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID }
  });
  const admin = new SupabaseAdminClient();
  storedLocales.candidate = await admin.getPreferredLocale(TEST_CANDIDATE_EMAIL);
  storedLocales.passwordless = await admin.getPreferredLocale(TEST_PASSWORDLESS_EMAIL);
  await openCodeFlow.removeEverythingUnderPrefix();
  await openCodeFlow.resetDedicatedRows();
  await usedCodeFlow.resetDedicatedRows();
  seeded.open = (await openCodeFlow.seedCodeInvitation('candidate', { confirmEntity: true })).code;
  seeded.used = (await usedCodeFlow.seedUsedCode('candidate', { confirmEntity: true })).code;
});

test.afterAll(async () => {
  await restoreStoredLocales();
  const admin = new SupabaseAdminClient();
  for (const email of [TEST_CANDIDATE_EMAIL, TEST_PASSWORDLESS_EMAIL]) {
    const stored = await admin.getPreferredLocale(email);
    expect(stored, `the language stored for ${email}`).not.toBe('fi');
    expect(stored, `the language stored for ${email}`).not.toBe('sv');
  }
  await openCodeFlow.resetDedicatedRows();
  await usedCodeFlow.resetDedicatedRows();
  await openCodeFlow.removeEverythingUnderPrefix();
  expect(await openCodeFlow.leftovers()).toEqual({ invitations: 0, users: 0 });
  expect(await usedCodeFlow.leftovers()).toEqual({ invitations: 0, users: 0 });
  expect(await openCodeFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
});

for (const locale of REVIEW_LOCALES) {
  test.describe(`the entry flow in ${locale}, ${COMMON_PHONE.width}px wide`, () => {
    test.describe('signed out', () => {
      test.use(phoneUse(COMMON_PHONE));

      for (const screen of SIGNED_OUT_SCREENS) {
        test(`review ${locale}: ${flowIndex(screen)}-${screen.name}`, async ({ page }, testInfo) => {
          await screen.expectReached(page, locale);
          await captureForTranslationReview(page, testInfo, `${locale}/${flowIndex(screen)}-${screen.name}`);
        });
      }
    });

    test.describe('with no password', () => {
      test.use({ ...phoneUse(COMMON_PHONE), storageState: PASSWORDLESS_STORAGE_STATE });

      test.afterAll(restoreStoredLocales);

      for (const screen of NO_PASSWORD_SCREENS) {
        test(`review ${locale}: ${flowIndex(screen)}-${screen.name}`, async ({ page }, testInfo) => {
          await screen.expectReached(page, locale);
          await captureForTranslationReview(page, testInfo, `${locale}/${flowIndex(screen)}-${screen.name}`);
        });
      }
    });

    test.describe('signed in', () => {
      test.use({ ...phoneUse(COMMON_PHONE), storageState: STORAGE_STATE });

      test.afterAll(restoreStoredLocales);

      for (const screen of SIGNED_IN_SCREENS) {
        test(`review ${locale}: ${flowIndex(screen)}-${screen.name}`, async ({ page }, testInfo) => {
          await screen.expectReached(page, locale);
          await captureForTranslationReview(page, testInfo, `${locale}/${flowIndex(screen)}-${screen.name}`);
        });
      }
    });
  });
}

/** A measured box of one kind of label: the width a word of the label has to fit in, and the average glyph width of the label's font, both in CSS pixels. */
interface MeasuredBox {
  boxPx: number;
  avgGlyphPx: number;
}

/** The kinds of label box the review sheet gives width limits for. */
type WidthKind = 'button' | 'tab' | 'radio' | 'h1';

/**
 * Measure the label boxes of each kind on the page as it is now. A button's box is its content box less its icon, the gaps beside it and the label's margins; a tab's is its content box; a radio option's is its label's content box less the radio and the gap; an `h1`'s is its content box. Each kind's box is the narrowest of its kind on the page.
 *
 * @returns The narrowest box of each kind found, with the average glyph width of its font; buttons are reported apart as with and without an icon.
 */
async function measureLabelBoxes(
  page: Page
): Promise<Partial<Record<WidthKind | 'buttonWithIcon' | 'buttonWithoutIcon', MeasuredBox>>> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate((sample) => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('translation-review-shots: no 2d canvas context');
    function glyphWidth(element: Element): number {
      const style = getComputedStyle(element);
      context!.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return context!.measureText(sample).width / sample.length;
    }
    function contentWidth(element: Element): number {
      const style = getComputedStyle(element);
      return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }
    function visible(element: Element): boolean {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
    }
    const found: Record<string, { boxPx: number; avgGlyphPx: number }> = {};
    function keep(kind: string, boxPx: number, avgGlyphPx: number): void {
      const rounded = { boxPx: Math.round(boxPx * 10) / 10, avgGlyphPx: Math.round(avgGlyphPx * 100) / 100 };
      if (!found[kind] || rounded.boxPx < found[kind].boxPx) found[kind] = rounded;
    }
    const scope = document.querySelector('main') ?? document.body;
    for (const button of scope.querySelectorAll('.btn.w-full')) {
      if (!visible(button)) continue;
      const label = [...button.children].find((child) => child.querySelector(':scope > span.uc-first'));
      if (!label) continue;
      const others = [...button.children].filter((child) => child !== label && visible(child));
      const style = getComputedStyle(button);
      const gap = parseFloat(style.columnGap) || 0;
      const labelStyle = getComputedStyle(label);
      const box =
        contentWidth(button) -
        others.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) -
        gap * others.length -
        parseFloat(labelStyle.marginLeft) -
        parseFloat(labelStyle.marginRight);
      const withIcon = others.some((child) => child.querySelector('svg'));
      keep(withIcon ? 'buttonWithIcon' : 'buttonWithoutIcon', box, glyphWidth(label));
      keep('button', box, glyphWidth(label));
    }
    for (const tab of scope.querySelectorAll('[role="tab"]')) {
      if (!visible(tab)) continue;
      keep('tab', contentWidth(tab), glyphWidth(tab.querySelector('span') ?? tab));
    }
    for (const radio of scope.querySelectorAll('label input[type="radio"]')) {
      const label = radio.closest('label');
      if (!label || !visible(label)) continue;
      const gap = parseFloat(getComputedStyle(label).columnGap) || 0;
      const text = [...label.children].find((child) => child !== radio) ?? label;
      keep('radio', contentWidth(label) - radio.getBoundingClientRect().width - gap, glyphWidth(text));
    }
    for (const heading of scope.querySelectorAll('h1')) {
      if (!visible(heading)) continue;
      keep('h1', contentWidth(heading), glyphWidth(heading));
    }
    return found;
  }, GLYPH_SAMPLE);
}

/**
 * The narrowest box of each kind over several measurements.
 */
function narrowestOfEach(measured: ReadonlyArray<Partial<Record<string, MeasuredBox>>>): Record<string, MeasuredBox> {
  const narrowest: Record<string, MeasuredBox> = {};
  for (const found of measured)
    for (const [kind, box] of Object.entries(found))
      if (box && (!narrowest[kind] || box.boxPx < narrowest[kind].boxPx)) narrowest[kind] = box;
  return narrowest;
}

test.describe(`the label boxes, ${NARROW_PHONE.width}px wide`, () => {
  test.use(phoneUse(NARROW_PHONE));

  test(`review widths: the label boxes at ${NARROW_PHONE.width}px`, async ({ page, browser }, testInfo) => {
    const measured: Array<Awaited<ReturnType<typeof measureLabelBoxes>>> = [];
    const signedIn = await browser.newContext({ ...phoneUse(NARROW_PHONE), storageState: STORAGE_STATE });
    try {
      const signedInPage = await signedIn.newPage();
      for (const locale of REVIEW_LOCALES) {
        const loginPage = createContestantLoginPage(page);
        await loginPage.openEntryDirectly(locale);
        await loginPage.expectEntryShown();
        measured.push(await measureLabelBoxes(page));
        await loginPage.openSignIn({ locale });
        await loginPage.signInScriptLoaded();
        measured.push(await measureLabelBoxes(page));
        const registerPage = createContestantRegisterPage(page);
        await registerPage.open(locale);
        await registerPage.chooseMode('email');
        await registerPage.expectPanelOpen('email');
        measured.push(await measureLabelBoxes(page));
        await createContestantPreviewPage(signedInPage).open(locale);
        measured.push(await measureLabelBoxes(signedInPage));
        await createContestantQuestionsOverviewPage(signedInPage).goToPage(locale);
        measured.push(await measureLabelBoxes(signedInPage));
        await createContestantNominationsPage(signedInPage, new SupabaseAdminClient()).openInLocale(
          { entityType: 'candidate', externalId: TEST_CANDIDATE_EXTERNAL_ID },
          locale
        );
        measured.push(await measureLabelBoxes(signedInPage));
      }
    } finally {
      await signedIn.close();
      await restoreStoredLocales();
    }

    const narrowest = narrowestOfEach(measured);
    for (const kind of ['button', 'buttonWithIcon', 'buttonWithoutIcon', 'tab', 'radio', 'h1'])
      expect(narrowest[kind], `a ${kind} label box was measured`).toBeDefined();

    const { buttonWithIcon, buttonWithoutIcon, ...kinds } = narrowest;
    const widths = {
      viewportWidth: NARROW_PHONE.width,
      measuredAt: new Date().toISOString(),
      kinds,
      buttons: { withIcon: buttonWithIcon, withoutIcon: buttonWithoutIcon }
    };
    fs.writeFileSync(testInfo.outputPath('label-widths.json'), `${JSON.stringify(widths, null, 2)}\n`);
  });
});
