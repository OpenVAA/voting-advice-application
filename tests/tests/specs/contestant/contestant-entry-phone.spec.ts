/**
 * @file The screens of the Contestant App's entry flow, its answers and its preview at phone widths, in English, Finnish and Swedish: none of them is wider than the viewport, and no text on them is clipped.
 *
 * ## What it measures
 *
 * Eleven screens, each at 320 and at 390 pixels wide under the suite's phone emulation, `phoneUse` of `utils/phoneViewports.ts` (`isMobile` and `hasTouch` over desktop Chrome), in English: the login screen; the sign-in screen; the registration screen with the email option open and with the code option open; the screen that asks for the address of a valid code; the screen that signs in the holder of a used code; the screen that says an email was sent, for an address whose local part is as long as a local part can be; the forgot-password page; the identity provider's error screen in its no-retry class, whose sentence is the longest of the three; the set-password view; and the password-reset page. The set-password view is measured a second time at both widths with the error it shows at the password field after a password that fails the rules is submitted. The base candidate's profile is measured at the same two widths, once as it opens and once with the translations of its multiple-text info question shown, whose rows carry their buttons beside each field. At 320 pixels the base candidate's questions overview, the page of the opinion question with the longest text and the preview are measured too.
 *
 * Every one of those screens at 320 pixels is measured again in Finnish and in Swedish, one `describe` per language, with the same title after the width and the language. The seed's question texts have no Finnish or Swedish version and are shown in English there; the application's own text around them is in the language measured.
 *
 * Each test reaches its screen in page-object steps, which assert the screen's own frame, then asserts that the document is no wider than its viewport, and last that no text on the screen is wider than its box or cut by the viewport or a clipping ancestor. On the two screens that show an address, the "email sent" screen and the set-password view, the address is also asserted to lie inside the screen's frame and to show its whole text in its box; the sign-in screen's link for a user without a password, the "email sent" screen's link back to the address, and the set-password view's error each show their whole text in their box.
 *
 * Two checks of the layout the entry screens share with the Admin App's login page, each at the one width where it was seen to fail: at 390 pixels, the email and password labels of the sign-in screen and of the Admin App's login page are each drawn on one line, the password's beside the toggle that shows what was typed, with the password label replaced in the page by the multi-word French `Mot de passe` (the locale itself is served only where a project offers it); and at 320 pixels wide, at two heights, the illustration the header paints on the Admin App's login page leaves the header's logo clear, counted in the page as the image's opaque pixels under the logo's box.
 *
 * ## The sessions
 *
 * The signed-out screens are opened with no session. The set-password view is opened under the stored session of the user whose account has no password (`PASSWORDLESS_STORAGE_STATE`), whose address is as long as a local part can be; nothing here saves a password or signs out, because the axe scans of the same view load the same file, and the password that fails the rules is refused in the page before anything is sent. The password-reset page is opened under the stored session of the base candidate's user, as it is shown after a mailed recovery link, and so are the profile, the answers and the preview; nothing on them is saved.
 *
 * ## What it writes
 *
 * Two code invitations, one on each of the two candidates the base dataset reserves for the scans of the signed-out screens, under that spec's address prefix: the project runs after that spec, whose last hook removes everything it made. One code stays open, and the other is used by a user the flow registers with it. Neither candidate has a nomination, so nothing the spec writes is read by a voter. `beforeAll` first removes everything an earlier run may have left, and `afterAll` removes the users under the prefix with their grants and invitations, the invitations on both candidates, makes both unconfirmed again, and asserts that nothing is left.
 *
 * A protected page served in a locale stores that locale as its user's language, which the mail sent to the user is written in. `beforeAll` reads the language stored for the base candidate's user and for the user without a password; each Finnish and Swedish group of signed-in screens writes those values back when it ends, and so does `afterAll`, which then asserts that neither user's stored language is Finnish or Swedish. Other projects that use the same sessions may store English meanwhile, so the value read is not asserted exactly.
 *
 * ## How much it asks of the server
 *
 * No password sign-in, and one mailed link verified by the seeding. Each seeded code is checked four times, twice in English and once each in Finnish and Swedish, inside the server's ten look-ups of one code in fifteen minutes. The link requests for the long addresses name addresses nobody was invited with and nobody holds, which are mailed nothing.
 *
 * Rigidity contract: hard assertions only, no soft assertion, no try/catch around an expectation, no fixed wait, and no locator: every element is reached through a page object or the geometry fixture.
 */

import { expect, test } from '@playwright/test';
import { STORAGE_STATE } from '../../../playwright.config';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createContestantEmailSentPage } from '../../fixtures/contestant/contestantEmailSentPage.fixture';
import { createContestantForgotPasswordPage } from '../../fixtures/contestant/contestantForgotPasswordPage.fixture';
import { createContestantIdentityProviderErrorPage } from '../../fixtures/contestant/contestantIdentityProviderError.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantPasswordResetPage } from '../../fixtures/contestant/contestantPasswordResetPage.fixture';
import { createContestantPreviewPage } from '../../fixtures/contestant/contestantPreviewPage.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createContestantQuestionsOverviewPage } from '../../fixtures/contestant/contestantQuestionsOverviewPage.fixture';
import { createContestantRegisterPage } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import { createContestantSetPasswordGate } from '../../fixtures/contestant/contestantSetPasswordGate.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import {
  ENTRY_SCAN_ADDRESS_PREFIX,
  ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID,
  ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID
} from '../../utils/invitationConstants';
import { COMMON_PHONE, NARROW_PHONE, PHONE_VIEWPORTS, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { PASSWORDLESS_STORAGE_STATE, TEST_CANDIDATE_EMAIL, TEST_PASSWORDLESS_EMAIL } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { ContestantRegisterPageFixture } from '../../fixtures/contestant/contestantRegisterPage.fixture';

/** The displayed label of the base dataset's multiple-text info question, whose answer rows carry buttons beside each field. */
const MULTIPLE_TEXT_QUESTION_LABEL = /\[qu-info-multipleText\]/;

/** The displayed label of the base candidate's opinion question with the longest text. */
const LONGEST_OPINION_QUESTION_LABEL = /\[qu-opin-base-8-multichoice-exact\]/;

/** A password of seven lowercase letters: one character shorter than the rules ask for. */
const PASSWORD_FAILING_THE_RULES = 'abcdefg';

/** A password label of several words, the French catalogue's, which the row once laid out on two lines beside the reveal toggle. */
const MULTI_WORD_PASSWORD_LABEL = 'Mot de passe';

/** The languages measured beside English. */
const FIT_LOCALES = ['fi', 'sv'] as const;

/** The longest local part an email address can have, in characters. */
const LOCAL_PART_MAX_LENGTH = 64;

/** The flow that holds the open code: it names the candidate that code promises. */
const openCodeFlow = createInvitationFlow(undefined, {
  addressPrefix: ENTRY_SCAN_ADDRESS_PREFIX,
  dedicatedRows: { candidate: ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID }
});

/** The flow that holds the used code: it names the other candidate. A flow names one row of each kind, so the two candidates take two flows under the one prefix. */
const usedCodeFlow = createInvitationFlow(undefined, {
  addressPrefix: ENTRY_SCAN_ADDRESS_PREFIX,
  dedicatedRows: { candidate: ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID }
});

/** The codes `beforeAll` seeds, held in the memory of the worker that runs this file. */
const seeded: { open?: string; used?: string } = {};

/**
 * The code `beforeAll` seeded.
 *
 * @throws Error when the hook has not seeded it. The message names which code, never the code.
 */
function seededCode(which: 'open' | 'used'): string {
  const code = seeded[which];
  if (code === undefined) throw new Error(`contestant-entry-phone: the ${which} code was not seeded`);
  return code;
}

/**
 * Replace the text of the password field's label in this page only, so the row is measured with a label of the given words whatever locale the page is in.
 *
 * @param text - The label's new text.
 */
async function relabelPasswordField(page: Page, text: string): Promise<void> {
  await page.getByTestId(testIds.shared.account.password.field).evaluate((element, labelText) => {
    const label = (element as HTMLInputElement).labels?.[0];
    if (!label) throw new Error('the password field has no label');
    label.textContent = labelText;
  }, text);
}

/**
 * An address nobody was invited with and nobody holds, under the prefix, with a local part of exactly {@link LOCAL_PART_MAX_LENGTH} characters. Unique per call. After the prefix the local part has no hyphen or dot, so nothing in it offers a line break.
 */
function longFreshAddress(): string {
  const unique = crypto.randomUUID().replaceAll('-', '');
  return `${`${ENTRY_SCAN_ADDRESS_PREFIX}${unique}`.padEnd(LOCAL_PART_MAX_LENGTH, 'x')}@test.openvaa.local`;
}

/**
 * Open the registration screen, choose the code mode and continue with a code. The caller asserts the screen the code leads to.
 *
 * @param locale - The locale to open the screen in, English by default.
 */
async function continueWithCode(page: Page, code: string, locale = 'en'): Promise<ContestantRegisterPageFixture> {
  const registerPage = createContestantRegisterPage(page);
  await registerPage.open(locale);
  await registerPage.chooseMode('code');
  await registerPage.expectPanelOpen('code');
  await registerPage.typeCode(code);
  await registerPage.pressContinue();
  return registerPage;
}

/** One screen the file measures: the words of its tests' titles after the width, and the steps that reach it and measure it. */
interface MeasuredScreen {
  /** The words of the title after `phone <width>:`, the same in every locale. */
  readonly phrase: string;
  /**
   * Reach the screen in a locale through page-object steps, which assert its frame, then assert that the document is no wider than its viewport, what the screen asks of its own boxes, and last that no text on it is clipped.
   */
  readonly expectFits: (page: Page, locale: string) => Promise<void>;
}

/** The signed-out screens, opened with no session. */
const SIGNED_OUT_SCREENS: ReadonlyArray<MeasuredScreen> = [
  {
    phrase: 'the login screen does not overflow',
    async expectFits(page, locale) {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly(locale);
      await loginPage.expectEntryShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the sign-in screen does not overflow',
    async expectFits(page, locale) {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openSignIn({ locale });
      await loginPage.signInScriptLoaded();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await loginPage.expectNoPasswordYetShowsWholeText();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the registration screen with the email option open does not overflow',
    async expectFits(page, locale) {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open(locale);
      await registerPage.chooseMode('email');
      await registerPage.expectPanelOpen('email');
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the registration screen with the code option open does not overflow',
    async expectFits(page, locale) {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open(locale);
      await registerPage.chooseMode('code');
      await registerPage.expectPanelOpen('code');
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the screen that asks for the address of a valid code does not overflow',
    async expectFits(page, locale) {
      const registerPage = await continueWithCode(page, seededCode('open'), locale);
      await registerPage.expectEmailEntryShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the screen that signs in the holder of a used code does not overflow',
    async expectFits(page, locale) {
      const registerPage = await continueWithCode(page, seededCode('used'), locale);
      await registerPage.expectCodeSignInShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the "email sent" screen with the longest address does not overflow, and the address stays inside it',
    async expectFits(page, locale) {
      const address = longFreshAddress();
      const loginPage = createContestantLoginPage(page);
      await loginPage.openSignIn({ locale });
      await loginPage.signInScriptLoaded();
      await loginPage.typeEmail(address);
      await loginPage.followNoPasswordYet(locale);
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.expectEmail(address);
      await forgotPasswordPage.pressSubmit();
      const emailSentPage = createContestantEmailSentPage(page, new SupabaseAdminClient());
      await emailSentPage.expectShown({ wording: 'recovery', address });
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await emailSentPage.expectAddressInsideScreen();
      await emailSentPage.expectChangeAddressShowsWholeText();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the forgot-password page does not overflow',
    async expectFits(page, locale) {
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.open(locale);
      await forgotPasswordPage.expectShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: "the identity provider's error screen in its no-retry class does not overflow",
    async expectFits(page, locale) {
      const identityProviderErrorPage = createContestantIdentityProviderErrorPage(page);
      await identityProviderErrorPage.open('configuration_error', locale);
      await identityProviderErrorPage.expectShown('noRetry', locale);
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  }
];

/** The screens of the user whose account has no password, opened under that user's stored session. */
const NO_PASSWORD_SCREENS: ReadonlyArray<MeasuredScreen> = [
  {
    phrase: 'the set-password view does not overflow, and the address stays inside it',
    async expectFits(page, locale) {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.open(locale);
      await setPasswordGate.expectAddress(TEST_PASSWORDLESS_EMAIL);
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await setPasswordGate.expectAddressInsideView();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: "the set-password view's error for a password that fails the rules is shown whole",
    async expectFits(page, locale) {
      const setPasswordGate = createContestantSetPasswordGate(page);
      await setPasswordGate.open(locale);
      await setPasswordGate.submit(PASSWORD_FAILING_THE_RULES, PASSWORD_FAILING_THE_RULES);
      await setPasswordGate.expectPasswordErrorShown(locale);
      await setPasswordGate.expectShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await setPasswordGate.expectPasswordErrorShowsWholeText();
      await createPageGeometry(page).expectNothingClipped();
    }
  }
];

/** The base candidate's account screens, opened under that user's stored session. */
const SIGNED_IN_SCREENS: ReadonlyArray<MeasuredScreen> = [
  {
    phrase: 'the password-reset page does not overflow',
    async expectFits(page, locale) {
      const passwordResetPage = createContestantPasswordResetPage(page);
      await passwordResetPage.openDirectly(locale);
      await passwordResetPage.expectShown();
      await passwordResetPage.expectAddress(TEST_CANDIDATE_EMAIL);
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the profile does not overflow',
    async expectFits(page, locale) {
      const profilePage = createContestantProfilePage(page);
      await profilePage.open(locale);
      await profilePage.expectFitsViewport();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: "the profile does not overflow with a multiple-text question's translations shown",
    async expectFits(page, locale) {
      const profilePage = createContestantProfilePage(page);
      await profilePage.open(locale);
      await profilePage.openQuestionTranslations(MULTIPLE_TEXT_QUESTION_LABEL);
      await profilePage.expectFitsViewport();
      await createPageGeometry(page).expectNothingClipped();
    }
  }
];

/** The base candidate's answers and preview, opened under that user's stored session and measured at the narrowest width. */
const ANSWER_SCREENS: ReadonlyArray<MeasuredScreen> = [
  {
    phrase: 'the questions overview does not overflow',
    async expectFits(page, locale) {
      await createContestantQuestionsOverviewPage(page).goToPage(locale);
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the page of the question with the longest text does not overflow',
    async expectFits(page, locale) {
      const overviewPage = createContestantQuestionsOverviewPage(page);
      await overviewPage.goToPage(locale);
      await overviewPage.goToQuestion(LONGEST_OPINION_QUESTION_LABEL);
      await createContestantQuestionPage(page).expectQuestionText(LONGEST_OPINION_QUESTION_LABEL);
      await createPageGeometry(page).expectNoHorizontalOverflow();
      await createPageGeometry(page).expectNothingClipped();
    }
  },
  {
    phrase: 'the preview does not overflow',
    async expectFits(page, locale) {
      const previewPage = createContestantPreviewPage(page);
      await previewPage.open(locale);
      await previewPage.expectFitsViewport();
      await createPageGeometry(page).expectNothingClipped();
    }
  }
];

/** The languages the two accounts had stored when the file began, read by `beforeAll`. */
const storedLocales: { candidate?: string | null; passwordless?: string | null } = {};

/**
 * Store again the language each of the two accounts had when the file began. A protected page served in a locale stores that locale for its user, so the visits in Finnish and Swedish change it.
 *
 * @throws Error when `beforeAll` has not read the stored languages.
 */
async function restoreStoredLocales(): Promise<void> {
  const { candidate, passwordless } = storedLocales;
  if (candidate === undefined || passwordless === undefined)
    throw new Error('contestant-entry-phone: the stored languages were not read');
  const admin = new SupabaseAdminClient();
  await admin.setPreferredLocale(TEST_CANDIDATE_EMAIL, candidate);
  await admin.setPreferredLocale(TEST_PASSWORDLESS_EMAIL, passwordless);
}

test.beforeAll(async () => {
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

for (const viewport of PHONE_VIEWPORTS) {
  const width = viewport.width;

  test.describe(`signed out, ${width}px wide`, () => {
    test.use(phoneUse(viewport));

    for (const screen of SIGNED_OUT_SCREENS) {
      test(`phone ${width}: ${screen.phrase}`, async ({ page }) => {
        await screen.expectFits(page, 'en');
      });
    }
  });

  test.describe(`with no password, ${width}px wide`, () => {
    test.use({ ...phoneUse(viewport), storageState: PASSWORDLESS_STORAGE_STATE });

    for (const screen of NO_PASSWORD_SCREENS) {
      test(`phone ${width}: ${screen.phrase}`, async ({ page }) => {
        await screen.expectFits(page, 'en');
      });
    }
  });

  test.describe(`signed in, ${width}px wide`, () => {
    test.use({ ...phoneUse(viewport), storageState: STORAGE_STATE });

    for (const screen of SIGNED_IN_SCREENS) {
      test(`phone ${width}: ${screen.phrase}`, async ({ page }) => {
        await screen.expectFits(page, 'en');
      });
    }
  });
}

test.describe(`the answers and the preview, ${NARROW_PHONE.width}px wide`, () => {
  test.use({ ...phoneUse(NARROW_PHONE), storageState: STORAGE_STATE });

  for (const screen of ANSWER_SCREENS) {
    test(`phone ${NARROW_PHONE.width}: ${screen.phrase}`, async ({ page }) => {
      await screen.expectFits(page, 'en');
    });
  }
});

test.describe(`the entry screens in Finnish and Swedish, ${NARROW_PHONE.width}px wide`, () => {
  for (const locale of FIT_LOCALES) {
    test.describe(`in ${locale}`, () => {
      test.describe('signed out', () => {
        test.use(phoneUse(NARROW_PHONE));

        for (const screen of SIGNED_OUT_SCREENS) {
          test(`phone ${NARROW_PHONE.width} in ${locale}: ${screen.phrase}`, async ({ page }) => {
            await screen.expectFits(page, locale);
          });
        }
      });

      test.describe('with no password', () => {
        test.use({ ...phoneUse(NARROW_PHONE), storageState: PASSWORDLESS_STORAGE_STATE });

        test.afterAll(restoreStoredLocales);

        for (const screen of NO_PASSWORD_SCREENS) {
          test(`phone ${NARROW_PHONE.width} in ${locale}: ${screen.phrase}`, async ({ page }) => {
            await screen.expectFits(page, locale);
          });
        }
      });

      test.describe('signed in', () => {
        test.use({ ...phoneUse(NARROW_PHONE), storageState: STORAGE_STATE });

        test.afterAll(restoreStoredLocales);

        for (const screen of [...SIGNED_IN_SCREENS, ...ANSWER_SCREENS]) {
          test(`phone ${NARROW_PHONE.width} in ${locale}: ${screen.phrase}`, async ({ page }) => {
            await screen.expectFits(page, locale);
          });
        }
      });
    });
  }
});

test.describe('the layout the entry screens share with the Admin App, at phone widths', () => {
  test.describe(`${COMMON_PHONE.width}px wide`, () => {
    test.use(phoneUse(COMMON_PHONE));

    test(`phone ${COMMON_PHONE.width}: a multi-word password label stays on one line beside the reveal toggle`, async ({
      page
    }) => {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openSignIn();
      await loginPage.signInScriptLoaded();
      await relabelPasswordField(page, MULTI_WORD_PASSWORD_LABEL);
      await loginPage.expectFieldLabelsOnOneLine();

      const adminLoginPage = createAdminLoginPage(page);
      await adminLoginPage.goToPage();
      await adminLoginPage.pageScriptLoaded();
      await relabelPasswordField(page, MULTI_WORD_PASSWORD_LABEL);
      await adminLoginPage.expectFieldLabelsOnOneLine();
    });
  });

  test.describe(`${NARROW_PHONE.width}px wide`, () => {
    test.use(phoneUse(NARROW_PHONE));

    test(`phone ${NARROW_PHONE.width}: the Admin App's login illustration is drawn below the header, leaving its logo clear`, async ({
      page
    }) => {
      const adminLoginPage = createAdminLoginPage(page);
      await adminLoginPage.goToPage();
      await adminLoginPage.pageScriptLoaded();
      await adminLoginPage.expectIllustrationBelowHeader();

      await page.setViewportSize({ width: NARROW_PHONE.width, height: COMMON_PHONE.height });
      await adminLoginPage.expectIllustrationBelowHeader();
    });
  });
});
