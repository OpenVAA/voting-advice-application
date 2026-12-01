/**
 * @file The accessibility scans of the Contestant App's entry screens that a visitor with no session meets, and the menu such a visitor is offered.
 *
 * ## What it scans
 *
 * Twenty states, each in the light theme and in a browser context created dark, through `declareEntryScans` and so through the one shared `assertAxeScan`: the login screen with both of its entries; the sign-in screen as it opens, with its two links to the forgot-password page, after a refused sign-in and with its email field in error; the registration screen with nothing chosen, with the email option open and after a code that names nothing; the screen that asks for the address of a valid code, as it opens and with two addresses that differ; the screen that signs in the holder of a used code; the screen that says an email was sent, in its sign-in and its recovery wording; the forgot-password page, as it opens and with the address the sign-in screen's link carried to it; the identity provider's error screen in each of its three classes, opened by its address with a code, as the callback's redirect opens it; the help page; the privacy page, which in the base dataset's state, with no analytics configured, renders no usage-data section and no consent control, so neither is covered here; and the confirm page a mailed sign-in link opens, in a browser with no session, which belongs to neither app but is met by the same visitor. Each state is reached in page-object steps and proved by a marker only that state renders, together with the address of its route, before the scan runs, so no scan can pass against a loading frame or against a screen a redirect led to.
 *
 * Beside the scans, one test opens the menu on the login screen and asserts its signed-out items: Sign in, one Register item, Forgot Password? and Support, each a link to its screen, and no item that leads to a screen a registration code leads to. The menu is not scanned. Another opens the sign-in screen and asserts that its email and password controls and its sign-in button set their text at the body's size. Three more measure, in the light and the dark theme, the contrast of a control's edge against what it sits on, which axe does not check (SC 1.4.11): the sign-in screen's email and password fields and the registration screen's code field, each by the boundary of its row against the shaded frame, and the registration screen's first option radio by its border; each must be at least 3:1.
 *
 * ## What it writes
 *
 * Two code invitations, one on each of the two candidates the base dataset reserves for these scans, seeded through the invitation flow's steps in `beforeAll`: one stays open, and the other is used by a user the flow registers with it — a link asked for with the code and an address under the spec's own prefix, the mailed link verified, the invitation claimed and a password set. Neither candidate has a nomination, so nothing the spec writes is read by a voter. Each of the confirm page's two scans creates a user under the same prefix, with a project invitation, and asks for that user's sign-in link. `beforeAll` first removes everything an earlier run may have left, and `afterAll` removes the users under the prefix with their grants and invitations, the invitations on both candidates, makes both unconfirmed again, and asserts that nothing is left.
 *
 * ## What it spends
 *
 * Nothing. The confirm page's links are opened on the page and never confirmed, so no token is spent and no invitation claimed. The open code is checked and never bound to an address. The used code is checked, and its sign-in screen is scanned as it opens. The two "email sent" states that show an address are reached with addresses nobody was invited with and nobody holds, which are mailed nothing. The codes are held in this file's memory alone and are never the subject of an expectation.
 *
 * ## How much it asks of the server
 *
 * Two password sign-ins, both refused, for an address nobody holds, one mailed link verified by the seeding, and two sign-in links asked for, one for each fresh user of the confirm page's scans. Each code is checked four times, inside the server's ten look-ups of one code in fifteen minutes.
 *
 * Rigidity contract: hard assertions only, no soft assertion, no try/catch around an expectation, no fixed wait. Every element is reached through a page object; the spec names test ids only as reach markers.
 */

import { expect, test } from '@playwright/test';
import { createAuthConfirmPage } from '../../fixtures/contestant/authConfirmPage.fixture';
import { createContestantEmailSentPage } from '../../fixtures/contestant/contestantEmailSentPage.fixture';
import { createContestantForgotPasswordPage } from '../../fixtures/contestant/contestantForgotPasswordPage.fixture';
import { createContestantHelpPage } from '../../fixtures/contestant/contestantHelpPage.fixture';
import { createContestantIdentityProviderErrorPage } from '../../fixtures/contestant/contestantIdentityProviderError.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantPrivacyPage } from '../../fixtures/contestant/contestantPrivacyPage.fixture';
import { createContestantRegisterPage } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { buildRoute } from '../../utils/buildRoute';
import { declareEntryScans } from '../../utils/entryAxeScan';
import {
  ENTRY_SCAN_ADDRESS_PREFIX,
  ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID,
  ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID
} from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import {
  measureBorderContrastInSchemes,
  measureControlBoundaryContrast,
  NON_TEXT_CONTRAST_MINIMUM
} from '../../utils/nonTextContrast';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { ContestantRegisterPageFixture } from '../../fixtures/contestant/contestantRegisterPage.fixture';

/** The flow that holds the open code: it names the candidate that code promises. */
const openCodeFlow = createInvitationFlow(new SupabaseAdminClient(), {
  addressPrefix: ENTRY_SCAN_ADDRESS_PREFIX,
  dedicatedRows: { candidate: ENTRY_SCAN_OPEN_CODE_CANDIDATE_EXTERNAL_ID }
});

/** The flow that holds the used code: it names the other candidate. A flow names one row of each kind, so the two candidates take two flows under the one prefix. */
const usedCodeFlow = createInvitationFlow(new SupabaseAdminClient(), {
  addressPrefix: ENTRY_SCAN_ADDRESS_PREFIX,
  dedicatedRows: { candidate: ENTRY_SCAN_USED_CODE_CANDIDATE_EXTERNAL_ID }
});

/** A password no user of the run has. */
const WRONG_PASSWORD = 'N0t-Anyone!s-Pw9';

/** The codes `beforeAll` seeds, held in the memory of the worker that runs this file. */
const seeded: { open?: string; used?: string } = {};

/**
 * The code `beforeAll` seeded.
 *
 * @throws Error when the hook has not seeded it. The message names which code, never the code.
 */
function seededCode(which: 'open' | 'used'): string {
  const code = seeded[which];
  if (code === undefined) throw new Error(`contestant-entry-scan: the ${which} code was not seeded`);
  return code;
}

/**
 * Open the registration screen, choose the code mode and continue with a code. The caller asserts the screen the code leads to.
 */
async function continueWithCode(page: Page, code: string): Promise<ContestantRegisterPageFixture> {
  const registerPage = createContestantRegisterPage(page);
  await registerPage.open();
  await registerPage.chooseMode('code');
  await registerPage.expectPanelOpen('code');
  await registerPage.typeCode(code);
  await registerPage.pressContinue();
  return registerPage;
}

/** Open the sign-in screen and wait for its script, so that what the visitor does next is handled by the page and not posted as a new document. */
async function openSignIn(page: Page) {
  const loginPage = createContestantLoginPage(page);
  await loginPage.openSignIn();
  await loginPage.signInScriptLoaded();
  return loginPage;
}

/**
 * The sign-in link of a fresh user under the spec's prefix, who holds a project invitation so that the link is mailed. The link is mailed, read and returned unopened, as received on the run's origin; it opens the confirm page.
 */
async function freshSignInLink(): Promise<string> {
  const user = await openCodeFlow.createUserWithPassword({ acceptTermsOfUse: true });
  await openCodeFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
  const request = await openCodeFlow.askForLink({ email: user.email, locale: 'en' });
  expect(request.outcome, 'the link request handed a mail over').toBe('sent');
  return openCodeFlow.signInLinkToOpen(user.email, { locale: 'en' });
}

test.beforeAll(async () => {
  await openCodeFlow.removeEverythingUnderPrefix();
  await openCodeFlow.resetDedicatedRows();
  await usedCodeFlow.resetDedicatedRows();
  seeded.open = (await openCodeFlow.seedCodeInvitation('candidate', { confirmEntity: true })).code;
  seeded.used = (await usedCodeFlow.seedUsedCode('candidate', { confirmEntity: true })).code;
});

test.afterAll(async () => {
  await openCodeFlow.resetDedicatedRows();
  await usedCodeFlow.resetDedicatedRows();
  await openCodeFlow.removeEverythingUnderPrefix();
  expect(await openCodeFlow.leftovers()).toEqual({ invitations: 0, users: 0 });
  expect(await usedCodeFlow.leftovers()).toEqual({ invitations: 0, users: 0 });
  expect(await openCodeFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
});

declareEntryScans([
  {
    // The login screen with both entries: the base dataset lists two registration modes.
    name: 'entry-login',
    routeId: 'ContestantAppLogin',
    reach: async (page) => {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await loginPage.expectRegisterOffered(true);
    },
    marker: { testId: testIds.contestant.login.registerLink },
    alsoShown: [{ testId: testIds.contestant.login.page, state: { attribute: 'data-register-offered', value: 'true' } }]
  },
  {
    // The sign-in screen as it opens, with its link for a user without a password beside the Forgot password link.
    name: 'entry-sign-in',
    routeId: 'ContestantAppLoginEmail',
    reach: async (page) => {
      const loginPage = await openSignIn(page);
      await loginPage.expectNoPasswordYetLink(true);
    },
    marker: { testId: testIds.contestant.login.noPasswordYetLink }
  },
  {
    // The sign-in screen after a wrong password for an address nobody holds.
    name: 'entry-sign-in-failed',
    routeId: 'ContestantAppLoginEmail',
    reach: async (page) => {
      const loginPage = await openSignIn(page);
      await loginPage.typeEmail(openCodeFlow.freshAddress());
      await loginPage.enterPassword(WRONG_PASSWORD);
      await loginPage.submit();
      await loginPage.expectWrongCredentials();
    },
    marker: { testId: testIds.contestant.login.errorMessage },
    alsoShown: [
      { testId: testIds.contestant.login.signInPage, state: { attribute: 'data-sign-in-state', value: 'failed' } }
    ]
  },
  {
    // The sign-in screen after its main button was pressed with nothing typed: the email field in error, with focus on it.
    name: 'entry-sign-in-email-required',
    routeId: 'ContestantAppLoginEmail',
    reach: async (page) => {
      const loginPage = await openSignIn(page);
      await loginPage.submit();
      await loginPage.expectEmailError();
    },
    marker: { testId: testIds.contestant.login.emailError }
  },
  {
    // The registration screen with its two options and none chosen.
    name: 'entry-register',
    routeId: 'ContestantAppRegister',
    reach: async (page) => {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open();
      await registerPage.expectListedModes(['email', 'code']);
      await registerPage.expectSelectedMode(null);
    },
    marker: { testId: testIds.contestant.register.modeOption },
    alsoShown: [{ testId: testIds.contestant.register.page, state: { attribute: 'data-mode-selected', value: '' } }]
  },
  {
    // The registration screen with the email option open.
    name: 'entry-register-email',
    routeId: 'ContestantAppRegister',
    reach: async (page) => {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open();
      await registerPage.chooseMode('email');
      await registerPage.expectPanelOpen('email');
    },
    marker: { testId: testIds.contestant.register.modePanel, state: { attribute: 'data-mode', value: 'email' } }
  },
  {
    // The registration screen's code option after a code that no project holds.
    name: 'entry-register-code-unconfirmed',
    routeId: 'ContestantAppRegister',
    reach: async (page) => {
      const registerPage = await continueWithCode(page, openCodeFlow.unknownCode());
      await registerPage.expectCodeUnconfirmed();
    },
    marker: { testId: testIds.contestant.register.codeError, state: { attribute: 'data-reason', value: 'unconfirmed' } }
  },
  {
    // The screen that asks for the address of the open code, as it opens. Nothing is typed into it.
    name: 'entry-email-entry',
    routeId: 'ContestantAppRegisterCodeEmail',
    reach: async (page) => {
      const registerPage = await continueWithCode(page, seededCode('open'));
      await registerPage.expectEmailEntryShown();
    },
    marker: { testId: testIds.contestant.register.emailEntryPage }
  },
  {
    // The same screen with two different addresses, after the second lost focus. Nothing is sent.
    name: 'entry-email-entry-mismatch',
    routeId: 'ContestantAppRegisterCodeEmail',
    reach: async (page) => {
      const registerPage = await continueWithCode(page, seededCode('open'));
      await registerPage.expectEmailEntryShown();
      await registerPage.typeEmails(openCodeFlow.freshAddress(), openCodeFlow.freshAddress());
      await registerPage.leaveConfirmation();
      await registerPage.expectMismatch();
    },
    marker: { testId: testIds.shared.account.emailEntry.confirmationError }
  },
  {
    // The screen that signs in the holder of the used code, as it opens.
    name: 'entry-code-sign-in',
    routeId: 'ContestantAppRegisterCodeSignIn',
    reach: async (page) => {
      const registerPage = await continueWithCode(page, seededCode('used'));
      await registerPage.expectCodeSignInShown();
    },
    marker: { testId: testIds.contestant.register.signInPage }
  },
  {
    // The "email sent" screen after the registration screen's email option, for an address nobody was invited with: the sign-in wording, the address, and the count running.
    name: 'entry-email-sent',
    routeId: 'ContestantAppEmailSent',
    reach: async (page) => {
      const address = openCodeFlow.freshAddress();
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open();
      await registerPage.chooseMode('email');
      await registerPage.typeEmail(address);
      await registerPage.pressContinue();
      await createContestantEmailSentPage(page, new SupabaseAdminClient()).expectShown({ wording: 'signIn', address });
    },
    marker: { testId: testIds.shared.account.emailSent.countdown },
    alsoShown: [
      { testId: testIds.contestant.emailSent.page, state: { attribute: 'data-wording', value: 'signIn' } },
      { testId: testIds.contestant.emailSent.page, state: { attribute: 'data-address', value: 'shown' } }
    ]
  },
  {
    // The forgot-password page as the sign-in screen's link for a user without a password opens it, with the address typed there in its field.
    name: 'entry-forgot-password-filled',
    routeId: 'ContestantAppForgotPassword',
    reach: async (page) => {
      const address = openCodeFlow.freshAddress();
      const loginPage = await openSignIn(page);
      await loginPage.typeEmail(address);
      await loginPage.followNoPasswordYet();
      await createContestantForgotPasswordPage(page).expectEmail(address);
    },
    marker: { testId: testIds.shared.account.forgotPassword.email }
  },
  {
    // The "email sent" screen after the forgot-password page, for an address nobody holds.
    name: 'entry-email-sent-recovery',
    routeId: 'ContestantAppEmailSent',
    reach: async (page) => {
      const address = openCodeFlow.freshAddress();
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.open();
      await forgotPasswordPage.submit(address);
      await forgotPasswordPage.expectLedToEmailSent(address);
    },
    marker: { testId: testIds.contestant.emailSent.page, state: { attribute: 'data-wording', value: 'recovery' } }
  },
  {
    // The forgot-password page as it opens.
    name: 'entry-forgot-password',
    routeId: 'ContestantAppForgotPassword',
    reach: async (page) => {
      const forgotPasswordPage = createContestantForgotPasswordPage(page);
      await forgotPasswordPage.open();
      await forgotPasswordPage.expectShown();
    },
    marker: { testId: testIds.shared.account.forgotPassword.email }
  },
  {
    // The identity provider's error screen after a cancel at the provider.
    name: 'entry-identity-provider-error-cancelled',
    routeId: 'ContestantAppIdentityProviderError',
    reach: async (page) => {
      const identityProviderErrorPage = createContestantIdentityProviderErrorPage(page);
      await identityProviderErrorPage.open('cancelled');
      await identityProviderErrorPage.expectShown('cancelled');
    },
    marker: {
      testId: testIds.contestant.identityProviderError.page,
      state: { attribute: 'data-error-class', value: 'cancelled' }
    }
  },
  {
    // The same screen for a code it does not know, which it shows as a failure trying again may cure.
    name: 'entry-identity-provider-error-retry',
    routeId: 'ContestantAppIdentityProviderError',
    reach: async (page) => {
      const identityProviderErrorPage = createContestantIdentityProviderErrorPage(page);
      await identityProviderErrorPage.open('not-a-code');
      await identityProviderErrorPage.expectShown('retry');
    },
    marker: {
      testId: testIds.contestant.identityProviderError.page,
      state: { attribute: 'data-error-class', value: 'retry' }
    }
  },
  {
    // The same screen for a configuration failure, which trying again will not cure.
    name: 'entry-identity-provider-error-no-retry',
    routeId: 'ContestantAppIdentityProviderError',
    reach: async (page) => {
      const identityProviderErrorPage = createContestantIdentityProviderErrorPage(page);
      await identityProviderErrorPage.open('configuration_error');
      await identityProviderErrorPage.expectShown('noRetry');
    },
    marker: {
      testId: testIds.contestant.identityProviderError.page,
      state: { attribute: 'data-error-class', value: 'noRetry' }
    }
  },
  {
    // The help page, as a visitor with no session opens it.
    name: 'entry-help',
    routeId: 'ContestantAppHelp',
    reach: async (page) => {
      await createContestantHelpPage(page).open();
    },
    marker: { testId: testIds.contestant.help.home }
  },
  {
    // The privacy page, as a visitor with no session opens it. The base dataset configures no analytics, so the page renders neither its usage-data section nor the consent control in this state.
    name: 'entry-privacy',
    routeId: 'ContestantAppPrivacy',
    reach: async (page) => {
      await createContestantPrivacyPage(page).open();
    },
    marker: { testId: testIds.contestant.privacy.home }
  },
  {
    // The confirm page a freshly mailed sign-in link opens, in a browser with no session: Continue alone, no notice. The link is opened and never confirmed.
    name: 'auth-confirm-signed-out',
    routeId: 'AuthConfirm',
    // The mailed link names the locale it was asked for; that locale is the default, whose prefix lands on the unprefixed address.
    // The page renders under the root layout alone, with no header.
    layoutChrome: false,
    reach: async (page) => {
      const authConfirmPage = createAuthConfirmPage(page);
      await authConfirmPage.open(await freshSignInLink());
      await authConfirmPage.expectShown('magiclink');
      await authConfirmPage.expectSignedInNotice(false);
    },
    marker: { testId: testIds.auth.confirm.page, state: { attribute: 'data-type', value: 'magiclink' } },
    alsoShown: [{ testId: testIds.auth.confirm.continue }]
  }
]);

test('menu: a signed-out visitor is offered Sign in, Register and Forgot Password?', async ({ page }) => {
  const loginPage = createContestantLoginPage(page);
  const navMenu = createNavMenu(page);
  await loginPage.openEntryDirectly();
  await loginPage.expectEntryShown();
  await navMenu.openMobileNav();

  // The four items, each the one item of its name and each a link to its screen.
  await navMenu.expectItemLeadsTo(
    messageOf('common', 'login'),
    buildRoute({ route: 'ContestantAppLogin', locale: 'en' })
  );
  await navMenu.expectItemLeadsTo(
    messageOf('contestantApp.register', 'register'),
    buildRoute({ route: 'ContestantAppRegister', locale: 'en' })
  );
  await navMenu.expectItemLeadsTo(
    messageOf('common', 'account.forgotPassword'),
    buildRoute({ route: 'ContestantAppForgotPassword', locale: 'en' })
  );
  await navMenu.expectItemLeadsTo(
    messageOf('contestantApp.help', 'title'),
    buildRoute({ route: 'ContestantAppHelp', locale: 'en' })
  );

  // No item leads to either screen a registration code leads to.
  await navMenu.expectNoItemLeadsTo(buildRoute({ route: 'ContestantAppRegisterCodeEmail', locale: 'en' }));
  await navMenu.expectNoItemLeadsTo(buildRoute({ route: 'ContestantAppRegisterCodeSignIn', locale: 'en' }));
});

test("sign-in screen: the typed text and the button are at the body's size", async ({ page }) => {
  const loginPage = await openSignIn(page);
  await loginPage.expectTypedTextAtTheBodySize();
});

// axe has no rule for non-text contrast (SC 1.4.11), so a control whose edge cannot be seen against the shaded frame passes the scans above; its edge is measured instead.
test('sign-in screen: the email and password fields have an edge of at least 3:1 in the light and the dark theme', async ({
  page
}, testInfo) => {
  const email = await measureBorderContrastInSchemes(
    page,
    async () => (await openSignIn(page)).getEmailField(),
    measureControlBoundaryContrast
  );
  const password = await measureBorderContrastInSchemes(
    page,
    async () => (await openSignIn(page)).getPasswordField(),
    measureControlBoundaryContrast
  );
  for (const [scheme, ratio] of Object.entries(email))
    testInfo.annotations.push({ type: 'border-contrast', description: `email field: ${scheme}=${ratio.toFixed(2)}` });
  for (const [scheme, ratio] of Object.entries(password))
    testInfo.annotations.push({
      type: 'border-contrast',
      description: `password field: ${scheme}=${ratio.toFixed(2)}`
    });
  for (const [scheme, ratio] of Object.entries(email))
    expect(ratio, `the email field edge in the ${scheme} theme`).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
  for (const [scheme, ratio] of Object.entries(password))
    expect(ratio, `the password field edge in the ${scheme} theme`).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
});

test('registration screen: the code field has an edge of at least 3:1 in the light and the dark theme', async ({
  page
}, testInfo) => {
  const ratios = await measureBorderContrastInSchemes(
    page,
    async () => {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open();
      await registerPage.chooseMode('code');
      await registerPage.expectPanelOpen('code');
      return registerPage.getCodeField();
    },
    measureControlBoundaryContrast
  );
  for (const [scheme, ratio] of Object.entries(ratios))
    testInfo.annotations.push({ type: 'border-contrast', description: `code field: ${scheme}=${ratio.toFixed(2)}` });
  for (const [scheme, ratio] of Object.entries(ratios))
    expect(ratio, `the code field edge in the ${scheme} theme`).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
});

test('registration screen: the option radios have an edge of at least 3:1 in the light and the dark theme', async ({
  page
}, testInfo) => {
  const ratios = await measureBorderContrastInSchemes(
    page,
    async () => {
      const registerPage = createContestantRegisterPage(page);
      await registerPage.open();
      await registerPage.expectListedModes(['email', 'code']);
      return registerPage.getModeRadios().first();
    },
    measureControlBoundaryContrast
  );
  for (const [scheme, ratio] of Object.entries(ratios))
    testInfo.annotations.push({
      type: 'border-contrast',
      description: `first option radio: ${scheme}=${ratio.toFixed(2)}`
    });
  for (const [scheme, ratio] of Object.entries(ratios))
    expect(ratio, `the first option radio edge in the ${scheme} theme`).toBeGreaterThanOrEqual(
      NON_TEXT_CONTRAST_MINIMUM
    );
});
