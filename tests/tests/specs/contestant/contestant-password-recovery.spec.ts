import { createRegistrationTest, expect } from '../../fixtures/contestant/contestant-registration';
import { createContestantSettingsPage } from '../../fixtures/contestant/contestantSettingsPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { createHeaderLogout } from '../../fixtures/shared/headerLogout.fixture';
import { SIGN_IN_REDIRECT_TIMEOUT } from '../../helpers';
import { PASSWORD_RECOVERY_ADDRESS_PREFIX, RECOVERY_CANDIDATE_EXTERNAL_ID } from '../../utils/invitationConstants';
import { openMailedLink } from '../../utils/mailedLink';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { EntityGrantTarget } from '../../utils/supabaseAdminClient';

/**
 * # Recovering a password through a mailed link
 *
 * A user who has forgotten their password asks for a link on the forgot-password page, opens the mailed link in a browser that never asked for it, sets a new password and is signed in.
 *
 * ## What it covers
 *
 * - The sign-in screen leads to the forgot-password page. Submitting an address there makes one request and leads to the screen that says an email was sent, in the wording of a password recovery, with the address typed. The address is kept nowhere outside the page's memory.
 * - The mailed recovery link, opened as received in a browser context of its own with no session, signs the user in and lands on the password-reset page. The page names the account by its address, as text and in a field a password manager reads.
 * - A password saved there leaves the user signed in and on the home of the candidate they edit, also after a reload. A visitor with no session is then refused the old password with the sentence of wrong credentials, and signs in with the new one.
 * - The forgot-password page tells an outsider nothing about an address: for the address of a user who edits the candidate and for an address nobody holds, the screen that follows has the same states, text, count and controls. Only the first is mailed, which is read once each request's work is over, and the second has no account afterwards.
 * - An address that has an invitation and no account meets the same screen and is mailed the sign-in link. That link signs the user in, and the user is asked to choose a password before anything else.
 * - The password-reset page opened by its address with no session ends on the login screen, which says nothing about why the visitor is there.
 * - A signed-in user is sent home from the screen that says an email was sent when they asked for nothing in this tab, sees it with the mail sent when they ask for a link on the forgot-password page, and a sign-out that fails there says so.
 * - After a sign-out that failed with the cookies gone, Back to that screen still shows the message, the next entry route withdraws it, and signing in again shows none.
 * - In the settings a wrong current password is refused at its field and the right one changes the password, of which the user is told by a mail that holds no link. A user who deletes their account there is signed out and signs in no more, and the candidate they edited stays.
 *
 * ## What it writes
 *
 * Users made with a password as the editor of the candidate the base dataset reserves for password-recovery tests, the new password one of them saves, an invitation on that candidate with the user its mailed link creates and the grant that user's claim writes. Every address begins with the spec's own prefix. `beforeAll` and `afterEach` remove every user under the prefix, with their grants and invitations, and every invitation on the reserved candidate, and make the candidate unconfirmed again; `afterAll` asserts that nothing is left. The candidate has no nomination, so nothing the spec writes is read by a voter.
 *
 * ## How much it asks of the auth service
 *
 * Two mailed links are opened. Two password sign-ins are refused and six are accepted. The auth service admits thirty link verifications and thirty password sign-ins in five minutes from one address of origin.
 *
 * Each test makes its own users and invitations, so the tests do not depend on each other. They run in the order written, in one worker, because they write on the one reserved candidate.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a link, a token or a password as its subject.
 */

const test = createRegistrationTest({
  addressPrefix: PASSWORD_RECOVERY_ADDRESS_PREFIX,
  dedicatedRows: { candidate: RECOVERY_CANDIDATE_EXTERNAL_ID }
});

/** The candidate the spec's users edit, as the dataset names it. */
const RECOVERED_CANDIDATE: EntityGrantTarget = {
  entityType: 'candidate',
  externalId: RECOVERY_CANDIDATE_EXTERNAL_ID
};

/** The password the user chooses on the password-reset page. It meets every rule the page lists. */
const NEW_PASSWORD = 'Fr3sh!Start-Kv8z';

/** What the subject of the mail that tells of a changed password says, in the locale the users of the spec are mailed in. */
const PASSWORD_CHANGED_SUBJECT = /Your password was set or changed/;

// Every visitor starts signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeAll(async ({ invitationFlow }) => {
  await invitationFlow.resetDedicatedRows();
});

test.afterEach(async ({ invitationFlow }) => {
  await invitationFlow.resetDedicatedRows();
});

test.afterAll(async ({ invitationFlow }) => {
  expect(await invitationFlow.leftovers()).toEqual({ invitations: 0, users: 0 });
  expect(await invitationFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
});

test.describe('recovering a password through a mailed link', () => {
  test('recovery: a reset link asked for inside the app, opened in a browser that never asked for it, signs the user in and sets a new password', async ({
    page,
    invitationFlow,
    contestantLoginPage,
    contestantForgotPasswordPage,
    flowState,
    freshVisitor
  }) => {
    // A user who has a password, edits the reserved candidate and has accepted the terms of use, so that a sign-in is followed by no other view.
    const user = await invitationFlow.createUserWithPassword({ editorOf: 'candidate', acceptTermsOfUse: true });

    // The sign-in screen leads to the forgot-password page.
    await contestantLoginPage.openSignIn();
    await contestantLoginPage.followForgotPassword();

    // The address is submitted. The page's one request carries a completion witness, which says what its background work did. The screen that follows says an email was sent, in the wording of a recovery.
    const outcome = await invitationFlow.witnessPageRequest(page, async () => {
      await contestantForgotPasswordPage.submit(user.email);
      await contestantForgotPasswordPage.expectLedToEmailSent(user.email);
    });
    expect(outcome, 'the recovery request handed a mail over').toBe('sent');
    await flowState.expectNothingOutsideMemory([user.email]);

    // The mailed link is opened as received, on the run's origin, in a browser context that has asked for nothing and holds no session, and confirmed on the confirm page.
    const elsewhere = await freshVisitor();
    await openMailedLink(elsewhere.page, await invitationFlow.recoveryLinkToOpen(user.email, { locale: 'en' }));

    // The link signs the user in and lands on the password-reset page, which says which account the password is for.
    await elsewhere.contestantPasswordResetPage.expectShown();
    await elsewhere.contestantPasswordResetPage.expectAddress(user.email);
    await elsewhere.contestantPasswordResetPage.expectUsernameField(user.email);

    // A saved password leads to the home of the candidate the user edits, and the user is still signed in after a reload.
    await elsewhere.contestantPasswordResetPage.setPassword(NEW_PASSWORD);
    await elsewhere.contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
    await elsewhere.contestantEntityHomePage.reload();
    await elsewhere.contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);

    // A visitor with no session is refused the old password, and signs in with the new one.
    const returning = await freshVisitor();
    await returning.contestantLoginPage.openSignIn();
    await returning.contestantLoginPage.signInScriptLoaded();
    await returning.contestantLoginPage.login(user.email, user.password);
    await returning.contestantLoginPage.expectWrongCredentials();
    await returning.contestantLoginPage.enterPassword(NEW_PASSWORD);
    await returning.contestantLoginPage.submit();
    await returning.contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
  });

  test('oracle: forgot-password for an address nobody holds meets the same screen and sends nothing', async ({
    invitationFlow,
    freshVisitor
  }) => {
    // The address of a user who edits the reserved candidate, and an address nobody holds and nobody invited.
    const user = await invitationFlow.createUserWithPassword({ editorOf: 'candidate' });
    const unheld = invitationFlow.freshAddress();

    // One visitor in a browser context of their own asks for a recovery of an address. Each is followed by the same steps: the screen that says an email was sent, in the wording of a recovery and with the address, the control that asks again waiting behind its count, and no sentence about asking again. The clock stands still, so the count read is the one the screen opened with.
    const askForRecovery = async (address: string) => {
      const visitor = await freshVisitor();
      await visitor.contestantEmailSentPage.holdClockStill();
      await visitor.contestantForgotPasswordPage.open();
      const outcome = await invitationFlow.witnessPageRequest(visitor.page, async () => {
        await visitor.contestantForgotPasswordPage.submit(address);
        await visitor.contestantForgotPasswordPage.expectLedToEmailSent(address);
      });
      await visitor.contestantEmailSentPage.expectResendWaiting();
      await visitor.contestantEmailSentPage.expectAskedAgain(false);
      await visitor.flowState.expectNothingOutsideMemory([address]);
      return { outcome, shown: await visitor.contestantEmailSentPage.shape(address) };
    };

    const forHeld = await askForRecovery(user.email);
    const forUnheld = await askForRecovery(unheld);

    // What each request's work did, read from its own witness. Only then the mail catcher and the accounts: the user's address alone was mailed, and the other address has no account.
    expect(forHeld.outcome, 'the request for the address of a user handed a mail over').toBe('sent');
    await invitationFlow.expectMailCount(user.email, 1);
    await invitationFlow.expectNoMailAfter(forUnheld.outcome, { address: unheld, noAccount: true });

    // The two visitors were shown the same screen: its states, its text with the count, and its controls.
    expect(forUnheld.shown, 'the screen for an address nobody holds, beside the one for the address of a user').toEqual(
      forHeld.shown
    );
  });

  test('first-time user: an address with an invitation only is mailed the sign-in link, and is asked to choose a password', async ({
    page,
    invitationFlow,
    contestantForgotPasswordPage,
    contestantSetPasswordGate
  }) => {
    // An email invitation for the reserved candidate, for an address that has no account.
    const address = invitationFlow.freshAddress();
    await invitationFlow.seedEmailInvitation('candidate', address, { confirmEntity: true });

    // The forgot-password page, opened by its address, leads to the same screen for this address.
    await contestantForgotPasswordPage.open();
    const outcome = await invitationFlow.witnessPageRequest(page, async () => {
      await contestantForgotPasswordPage.submit(address);
      await contestantForgotPasswordPage.expectLedToEmailSent(address);
    });
    expect(outcome, 'the recovery request handed a mail over').toBe('sent');

    // The mail is the sign-in mail. Its link, opened as received and confirmed, signs the user in, and a user with no password is asked to choose one before anything else.
    await openMailedLink(page, await invitationFlow.signInLinkToOpen(address, { locale: 'en' }));
    await contestantSetPasswordGate.expectShown();
    await contestantSetPasswordGate.expectAddress(address);
    await contestantSetPasswordGate.expectLabelsInFields();
  });

  test('no session: the reset page opened without a session ends on the login screen', async ({
    contestantLoginPage,
    contestantPasswordResetPage
  }) => {
    // The page's own address, opened by a visitor with no session: the login screen, with no notice.
    await contestantPasswordResetPage.openDirectly();
    await contestantLoginPage.expectEndedOnEntry();
  });

  test('a signed-in user who asks for a link on the forgot-password page sees the screen that says it was sent, the mail goes, and a sign-out that fails there says so', async ({
    page,
    invitationFlow,
    contestantEmailSentPage,
    contestantEntityHomePage,
    contestantForgotPasswordPage,
    contestantLoginPage
  }) => {
    const headerLogout = createHeaderLogout(page);
    const user = await invitationFlow.createUserWithPassword({ editorOf: 'candidate', acceptTermsOfUse: true });

    await test.step('a user signs in', async () => {
      await contestantLoginPage.openSignIn();
      await contestantLoginPage.signInScriptLoaded();
      await contestantLoginPage.login(user.email, user.password);
      await contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
    });

    await test.step('by its address, with nothing asked for, the screen leads home', async () => {
      await contestantEmailSentPage.openDirectly();
      await contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
    });

    await test.step('asking for a link on the forgot-password page leads to the screen, with the mail handed over', async () => {
      await contestantForgotPasswordPage.open();
      const outcome = await invitationFlow.witnessPageRequest(page, async () => {
        await contestantForgotPasswordPage.submit(user.email);
        await contestantForgotPasswordPage.expectLedToEmailSent(user.email);
      });
      expect(outcome, 'the recovery request handed a mail over').toBe('sent');
    });

    await test.step('with the sign-out failing, a press on the screen shows the message, with the session alive', async () => {
      await headerLogout.expectShown();
      await headerLogout.failSignOut();
      await headerLogout.press();
      await headerLogout.expectFailureMessage();
      await headerLogout.expectStillSignedIn();
    });

    await test.step('with the sign-out working, a press ends on the login screen, with no message', async () => {
      await headerLogout.restoreSignOut();
      await headerLogout.press();
      await contestantLoginPage.expectEndedOnEntry();
      await headerLogout.expectAbsent();
      await headerLogout.expectNoFailureMessage();
    });
  });

  test('after a sign-out that failed with the cookies gone, Back to the screen that says a link was sent still shows the message, and the next entry route withdraws it: signing in again shows none', async ({
    page,
    invitationFlow,
    contestantEmailSentPage,
    contestantEntityHomePage,
    contestantForgotPasswordPage,
    contestantLoginPage
  }) => {
    const headerLogout = createHeaderLogout(page);
    const user = await invitationFlow.createUserWithPassword({ editorOf: 'candidate', acceptTermsOfUse: true });

    await test.step('a user signs in', async () => {
      await contestantLoginPage.openSignIn();
      await contestantLoginPage.signInScriptLoaded();
      await contestantLoginPage.login(user.email, user.password);
      await contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
    });

    await test.step('asking for a link on the forgot-password page leads to the screen, with the mail handed over', async () => {
      await contestantForgotPasswordPage.open();
      const outcome = await invitationFlow.witnessPageRequest(page, async () => {
        await contestantForgotPasswordPage.submit(user.email);
        await contestantForgotPasswordPage.expectLedToEmailSent(user.email);
      });
      expect(outcome, 'the recovery request handed a mail over').toBe('sent');
    });

    await test.step("the screen's way back leads through the login route to the home", async () => {
      await contestantEmailSentPage.followReturn();
      await contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
    });

    await test.step('a press shows the message, with the session over on the server', async () => {
      await headerLogout.failSignOutAfterClearingCookies();
      await headerLogout.press();
      await headerLogout.expectFailureMessage();
      await headerLogout.expectSignedOut();
    });

    await test.step('on Back to the screen the message still stands, until the next entry route ends it', async () => {
      await headerLogout.goBackAndSettle();
      await contestantForgotPasswordPage.expectLedToEmailSent(user.email);
      await headerLogout.expectFailureMessage();
    });

    await test.step("the screen's way back, by keyboard, leads to the login screen, which withdraws the message", async () => {
      await contestantEmailSentPage.followReturnByKeyboard();
      await contestantLoginPage.expectEntryShown();
      await headerLogout.expectNoFailureMessage();
    });

    await test.step('signing in again shows no message', async () => {
      await contestantLoginPage.followSignIn();
      await contestantLoginPage.expectSignInShown();
      await contestantLoginPage.login(user.email, user.password);
      await contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);
      await headerLogout.expectNoFailureMessage();
      await headerLogout.expectStillSignedIn();
    });
  });
});

test.describe('changing a password and deleting the account in the settings', () => {
  test('settings: a new password needs the current one, and a deleted account signs in no more while its candidate stays', async ({
    page,
    invitationFlow,
    contestantLoginPage,
    freshVisitor
  }) => {
    const user = await invitationFlow.createUserWithPassword({ editorOf: 'candidate', acceptTermsOfUse: true });
    const settings = createContestantSettingsPage(page);
    await contestantLoginPage.openSignIn();
    await contestantLoginPage.signInScriptLoaded();
    await contestantLoginPage.login(user.email, user.password);
    await expect(page).not.toHaveURL(/login/, { timeout: SIGN_IN_REDIRECT_TIMEOUT });

    await settings.open();
    await settings.changePassword({ current: `${user.password}x`, next: NEW_PASSWORD });
    await settings.expectCurrentPasswordRefused();
    await settings.changePassword({ current: user.password, next: NEW_PASSWORD });
    await settings.expectPasswordChanged();

    // The database asks for the notice as the password changes, and the mail follows on its own; the bucket waits for it.
    const mail = createEmailBucket(null, user.email);
    await mail.expectEmail(PASSWORD_CHANGED_SUBJECT);
    expect(await mail.getLinksInEmail(PASSWORD_CHANGED_SUBJECT), 'the links of the notice').toEqual([]);

    const returning = await freshVisitor();
    await returning.contestantLoginPage.openSignIn();
    await returning.contestantLoginPage.signInScriptLoaded();
    await returning.contestantLoginPage.login(user.email, NEW_PASSWORD);
    await returning.contestantEntityHomePage.expectLanded(RECOVERED_CANDIDATE);

    await settings.deleteAccount();
    await expect(page).toHaveURL(/login/, { timeout: SIGN_IN_REDIRECT_TIMEOUT });
    const dataset = new SupabaseAdminClient();
    expect(await dataset.getAuthUserByEmail(user.email), 'the deleted account').toBeFalsy();
    expect(await dataset.idByExternalId('candidates', RECOVERY_CANDIDATE_EXTERNAL_ID)).toBeTruthy();

    const later = await freshVisitor();
    await later.contestantLoginPage.openSignIn();
    await later.contestantLoginPage.signInScriptLoaded();
    await later.contestantLoginPage.login(user.email, NEW_PASSWORD);
    await later.contestantLoginPage.expectWrongCredentials();
  });
});
