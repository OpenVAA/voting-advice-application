import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createContestantForgotPasswordPage } from '../../fixtures/contestant/contestantForgotPasswordPage.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createFeedbackDialog, isolateFeedbackRateLimit } from '../../fixtures/shared/feedbackDialog.fixture';
import {
  createSupportForm,
  expectOpensSupportForm,
  routeSupportFilings,
  supportDialog
} from '../../fixtures/support/supportForm.fixture';
import { expectNoAddressIn, expectNoAddressInPage } from '../../fixtures/support/supportLeakScan.fixture';
import {
  createSupportPage,
  deleteTicketsAs,
  setContactOptIn,
  ticketByReference,
  ticketsByMarker
} from '../../fixtures/support/supportQueue.fixture';
import { createVoterNav } from '../../fixtures/voter/voterNavFixture.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { rpcAs, signInWithPassword } from '../../utils/authApi';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { freshPassword, SUPPORT_TICKETS_ADDRESS_PREFIX as ADDRESS_PREFIX } from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Browser, Locator, Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * # Support tickets: filed, queued, resolved, and never leaking an opted-in address
 *
 * 1. An anonymous voter files a ticket from the Voter App's menu and is shown its reference; a signed-in contestant files one from the Help page, reached as a contestant page's support link reaches it, with the entity in the query and the reply address prefilled. Each is stored in the suite's project with its app, route id, locale, build and category, and the contestant's with the reporter and the entity.
 * 2. An admin of the project finds both on the Support page by searching, with their details; a page past the last shows the empty page with a link back to the first. The paging itself is proven by the unit and pgTAP tests.
 * 3. The admin resolves both tickets at once with the versions the page listed, and each resolve leaves an audit row that holds no address.
 * 4. A contestant gets no Support page, and the RPC refuses their session.
 *    The admin turns the mails of new tickets on and off with the page's switch, opens the voter's ticket by the address such a mail holds, and deletes it.
 * 5. The error page, the admin sign-in screen, both forgot-password screens and the email-sent screen each open the support form; the contestant login screen has no support button and leads to the help page.
 * 6. Sending feedback keeps the page's address.
 * 7. With two admins of the project opted in to the ticket notifications, neither address is in the settings, the form's answer, the HTML of the Voter App's front page, the contestant login, the Help page or the error page, or any `mailto:` link, read signed out and as the reporter, from the server's answer and from the hydrated page. It runs last, so that a failure of it skips nothing after it.
 *
 * ## The axe scans
 *
 * Six surfaces are scanned in the light theme and in a browser context created dark, declared through `declareLightAndDarkScans`:
 *
 * - `support-queue-ticket-open`: the Support page with the contestant's ticket found and opened, under the bar of bulk actions. It stands between the test that lists both tickets and the one that resolves them, because it needs an open ticket.
 * - `error-page-support-form`: the root error page with its support disclosure opened.
 * - `support-form-default` and `support-form-error`: the support dialog as it opens from the Voter App's menu, and after an aborted filing.
 * - `feedback-form-default` and `feedback-form-error`: the feedback dialog as it opens from the same menu, and after an aborted request.
 *
 * The support form's sent state is scanned in the voter's test, in the light theme alone, so that no further ticket is filed. No other scan files a ticket or stores a feedback row.
 *
 * ## What it writes, and its budget
 *
 * Three tickets per run reach the database: the voter's, the contestant's and the leak test's. Only the leak test's is filed while admins are opted in, so it is the one ticket mailed, one claim of the project's ten notifications an hour. Each filing carries a `cf-connecting-ip` of its own; the per-project ceiling and the mail ceiling are shared with `support-fallback`, which runs before it, and `support-notify`, which runs after it, and the run is started with the suite project's support throttle rows cleared (`tests/scripts/fixtures/support-throttle-clear.psql`). One feedback row is sent and deleted.
 *
 * Users under the spec's address prefix: an admin of the project, who reads the Support page and deletes the spec's tickets through `admin_delete_support_tickets`; two admins who opt in for the leak test alone, which ends their opt-ins in a `finally`; and a contestant who edits a candidate the spec creates. `beforeAll` and `afterAll` end any opt-in left, delete every marked ticket and the marked feedback, remove the contestant's candidate and the users, and `afterAll` asserts that nothing is left.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No expectation takes an address, a token or a password as its subject, and no failure prints an address.
 */

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: 'serial' });

/** Text every message and feedback the spec sends holds, which its cleanup finds them by. */
const MARKER = 'e2e-support-tickets';

/** This run's tag, in every address and message. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** A path no route serves, which renders the root error page as a 404. */
const MISSING_PATH = '/e2e-support-no-such-page';

/** The test id of the feedback form. */
const FEEDBACK_FORM = 'feedback-form';

const projectId = resolveE2eProjectId();

/** An address of the spec in this run. */
function addressOf(role: string): string {
  return `${ADDRESS_PREFIX}${RUN_TAG}-${role}@test.openvaa.local`;
}

const admin = { email: addressOf('admin'), password: freshPassword() };
const contestant = { email: addressOf('contestant'), password: freshPassword() };
const optedIn = [
  { email: addressOf('opted-in-1'), password: freshPassword() },
  { email: addressOf('opted-in-2'), password: freshPassword() }
];

let service: SupabaseClient;
let candidateId = '';
let contestantUserId = '';
const references = { voter: '', contestant: '' };

/**
 * A message of the spec: its marker, this run's tag and the test's words.
 * @param words - What the test writes.
 */
function messageFor(words: string): string {
  return `${MARKER} ${RUN_TAG}\n${words}`;
}

/** End the opt-ins of the two opted-in admins, as themselves. Ending one that is not held changes nothing. */
async function endOptIns(): Promise<void> {
  for (const user of optedIn) {
    const { accessToken } = await signInWithPassword(user);
    await setContactOptIn(accessToken, projectId, false);
  }
}

/** Delete every marked ticket and every marked feedback row, whatever run made them. */
async function deleteMarkedRows(): Promise<void> {
  const tickets = await ticketsByMarker(service, projectId, MARKER);
  if (tickets.length > 0) {
    const { accessToken } = await signInWithPassword(admin);
    await deleteTicketsAs(
      accessToken,
      projectId,
      tickets.map((ticket) => ticket.id)
    );
  }
  const { error } = await service
    .from('feedback')
    .delete()
    .eq('project_id', projectId)
    .like('description', `%${MARKER}%`);
  if (error) throw new Error(`deleteMarkedRows: feedback delete failed: ${error.code ?? 'unknown'}`);
}

/** Remove the contestant's candidate and every user under the prefix. */
async function removeUsers(): Promise<void> {
  const svc = new SupabaseAdminClient();
  await svc.removeOwnEntitiesOfUsersByEmailPrefix(ADDRESS_PREFIX);
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
}

/**
 * Open the Voter App's front page and press an item of its menu.
 * @param page - A page.
 * @param name - The item's text.
 */
async function pressVoterMenuItem(page: Page, name: string): Promise<void> {
  await page.goto(buildRoute({ route: 'Home', locale: 'en' }), { waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
  await createVoterNav(page).open();
  await page.getByTestId(testIds.shared.navigation.menu).getByRole('button', { name, exact: true }).click();
}

/**
 * Route the page's filings and open the support dialog from the Voter App's menu.
 * @param page - A page.
 */
async function openVoterSupport(page: Page) {
  const filings = await routeSupportFilings(page);
  await pressVoterMenuItem(page, messageOf('support', 'contactSupport'));
  const form = createSupportForm(supportDialog(page));
  await form.expectShown();
  return { form, filings };
}

/**
 * Open the feedback dialog from the Voter App's menu.
 * @param page - A page.
 */
async function openVoterFeedback(page: Page) {
  await pressVoterMenuItem(page, messageOf('feedback', 'send'));
  const feedback = createFeedbackDialog(page);
  await feedback.expectVisible();
  return feedback;
}

/**
 * Open a path no route serves and the support disclosure of the error page it renders.
 * @param page - A page.
 * @returns The opened disclosure.
 */
async function openErrorPageSupport(page: Page): Promise<Locator> {
  const response = await page.goto(MISSING_PATH, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(404);
  const disclosure = page.getByTestId(testIds.shared.support.errorPage);
  await expect(disclosure).toBeVisible({ timeout: TIMEOUTS.slowPage });
  // A disclosure opened before hydration is closed again by its bound state.
  await waitForNavigationFocusReset(page);
  await disclosure.click();
  await expect(disclosure).toHaveAttribute('open', '');
  return disclosure;
}

/**
 * Sign the contestant in on the page.
 * @param page - A page with no session.
 */
async function signInAsContestant(page: Page): Promise<void> {
  await createContestantLoginPage(page).signInFromCold(contestant.email, contestant.password);
  await expect(page).not.toHaveURL(/\/login/, { timeout: TIMEOUTS.slowPage });
}

/**
 * A press on the page's one support button opens the support form in its dialog, and Escape closes it.
 * @param page - The page, showing the button.
 * @param where - The screen, named in a failure.
 */
async function expectButtonOpensForm(page: Page, where: string): Promise<void> {
  const button = page.getByTestId(testIds.contestant.common.contactSupport);
  await expect(button, `${where} shows one support button`).toHaveCount(1);
  // A press before hydration reaches no handler.
  await waitForNavigationFocusReset(page);
  await expectOpensSupportForm(page, button);
}

/**
 * The text of a table row read with the publishable key, as anon or as the user whose token is given.
 * @param path - The REST path after `/rest/v1/`.
 * @param accessToken - A user's access token.
 */
async function restText(path: string, accessToken?: string): Promise<string> {
  const key = supabasePublishableKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${accessToken ?? key}` }
  });
  expect(response.status, `the read of ${path.split('?')[0]}`).toBe(200);
  return response.text();
}

/**
 * A new browser context with the contestant signed in, and its page.
 * @param browser - The browser.
 */
async function reporterPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signInAsContestant(page);
  return page;
}

test.beforeAll(async () => {
  service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
  await removeUsers();
  const svc = new SupabaseAdminClient();
  await svc.forceRegisterAdmin(admin.email, admin.password);
  for (const user of optedIn) await svc.forceRegisterAdmin(user.email, user.password);
  await svc.forceRegisterUser(contestant.email, contestant.password);
  const user = await svc.getAuthUserByEmail(contestant.email);
  if (!user) throw new Error('beforeAll: the contestant was not created');
  contestantUserId = user.id;
  candidateId = await svc.createCandidateEditedBy(user.id, { firstName: 'Support', lastName: `Reporter ${RUN_TAG}` });
  await deleteMarkedRows();
});

test.afterAll(async () => {
  if (!service) return;
  await endOptIns();
  await deleteMarkedRows();
  await removeUsers();
  expect(await ticketsByMarker(service, projectId, MARKER), 'no marked ticket is left').toHaveLength(0);
  expect(await new SupabaseAdminClient().countUsersByEmailPrefix(ADDRESS_PREFIX)).toBe(0);
});

test('voter: files a ticket from the navigation, is shown its reference, and the sent state passes axe', async ({
  page
}) => {
  const { form } = await openVoterSupport(page);
  const address = page.url();
  await form.chooseCategory('results');
  await form.fillMessage(messageFor('voter'));
  await form.send();
  references.voter = await form.expectSent();
  expect(page.url(), 'sending kept the page’s address').toBe(address);
  await assertAxeScan(
    page,
    { name: 'support-form-sent', fixture: 'raw', routeId: 'Home', contentTestId: testIds.shared.support.reference },
    test.info(),
    'support-form-sent'
  );

  const ticket = await ticketByReference(service, projectId, references.voter);
  expect(ticket.project_id).toBe(projectId);
  expect(ticket.category).toBe('results');
  expect(ticket.reporter_user_id).toBeNull();
  expect(ticket.entity_id).toBeNull();
  expect(ticket.context.app).toBe('voter');
  expect(ticket.context.route_id).toBe('/(voters)');
  expect(ticket.context.locale).toBe('en');
  expect(typeof ticket.context.build).toBe('string');
});

test('contestant: files a ticket from the Help page with the reply address prefilled and the entity of the page it came from', async ({
  page
}) => {
  await signInAsContestant(page);
  const filings = await routeSupportFilings(page);
  const help = buildRoute({ route: 'ContestantAppHelp', locale: 'en' });
  await page.goto(`${help}?entityType=candidate&entityId=${candidateId}#support`, { waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
  const form = createSupportForm(page.getByRole('region', { name: messageOf('support', 'title') }));
  await form.expectShown();
  await form.expectReplyEmail(contestant.email);
  await form.chooseCategory('profile');
  await form.fillMessage(messageFor('contestant'));
  await form.send();
  references.contestant = await form.expectSent();
  expect(filings.passed).toBe(1);

  const ticket = await ticketByReference(service, projectId, references.contestant);
  expect(ticket.project_id).toBe(projectId);
  expect(ticket.category).toBe('profile');
  expect(ticket.reporter_user_id).toBe(contestantUserId);
  expect(ticket.reply_verified, 'the typed address is the account’s own').toBe(true);
  expect({ type: ticket.entity_type, id: ticket.entity_id }).toEqual({ type: 'candidate', id: candidateId });
  expect(ticket.context.app).toBe('contestant');
  expect(ticket.context.route_id).toBe('/contestant/help');
  expect(ticket.context.locale).toBe('en');
  expect(ticket.context.signed_in).toBe(true);
});

test('admin: the Support page lists and searches both tickets with their context, and keeps the page in the address', async ({
  page
}) => {
  const { count, error } = await service
    .from('support_tickets')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .eq('status', 'open');
  expect(error).toBeNull();
  expect(count ?? 0, 'the open tickets fit on one page').toBeLessThan(51);

  await signInToAdminApp(page, admin);
  const support = createSupportPage(page);
  await support.open();

  await support.search(references.voter);
  await support.expectTotal(1);
  const voter = await support.openDetails(references.voter);
  await expect(support.row(references.voter).getByTestId(`${testIds.admin.support.cellPrefix}-category`)).toHaveText(
    messageOf('support', 'category.results')
  );
  await expect(voter.getByTestId(testIds.admin.support.message)).toHaveText(messageFor('voter'));
  await expect(voter.getByTestId(testIds.admin.support.reply)).toHaveText(
    messageOf('adminApp.support', 'details.noReply')
  );
  await expect(voter.getByTestId(testIds.admin.support.signedIn)).toHaveCount(0);
  await support.expectContext(voter, { app: 'voter', routeId: '/(voters)', locale: 'en' });

  await support.search(references.contestant);
  await support.expectTotal(1);
  const contestantTicket = await support.openDetails(references.contestant);
  await expect(
    support.row(references.contestant).getByTestId(`${testIds.admin.support.cellPrefix}-category`)
  ).toHaveText(messageOf('support', 'category.profile'));
  await expect(contestantTicket.getByTestId(testIds.admin.support.signedIn)).toBeVisible();
  await expect(contestantTicket.getByTestId(testIds.admin.support.entity)).toContainText(`Support Reporter ${RUN_TAG}`);
  await expect(contestantTicket.getByTestId(testIds.admin.support.reply)).toContainText(
    messageOf('adminApp.support', 'details.verified')
  );
  await support.expectContext(contestantTicket, { app: 'contestant', routeId: '/contestant/help', locale: 'en' });

  await support.open('page=2');
  await expect(page.getByTestId(testIds.admin.support.outOfRange)).toBeVisible();
  await page.getByTestId(testIds.admin.support.firstPage).click();
  await expect(page).toHaveURL((url) => (url.searchParams.get('page') ?? '1') === '1', {
    timeout: TIMEOUTS.slowPage
  });
  await support.open('page=1');
  await expect(support.row(references.voter)).toBeVisible();
  await expect(support.row(references.contestant)).toBeVisible();
});

declareLightAndDarkScans({
  name: 'support-queue-ticket-open',
  routeId: 'AdminAppSupport',
  contentTestId: testIds.admin.support.message,
  open: async (page) => {
    await signInToAdminApp(page, admin);
    await createSupportPage(page).open();
  },
  reach: async (page) => {
    const support = createSupportPage(page);
    await support.search(references.contestant);
    await support.expectTotal(1);
    await support.openDetails(references.contestant);
    await support.select(references.contestant);
  },
  proveReach: async (page, label) => {
    await expect(
      page.getByTestId(testIds.admin.support.message),
      `"${label}" shows the ticket's message`
    ).toBeVisible();
    await expect(page.getByTestId(testIds.admin.support.bulk), `"${label}" shows the bulk bar`).toBeVisible();
  }
});

test('admin: bulk-resolves two tickets and each leaves an audit row without an address', async ({ page }) => {
  await signInToAdminApp(page, admin);
  const support = createSupportPage(page);
  await support.open();
  await support.search(`${MARKER} ${RUN_TAG}`);
  await support.expectTotal(2);
  await support.select(references.voter);
  await support.select(references.contestant);
  await support.resolveSelected(2);

  const ids: Array<string> = [];
  for (const reference of [references.voter, references.contestant]) {
    const ticket = await ticketByReference(service, projectId, reference);
    expect(ticket.status, `ticket ${reference} is resolved`).toBe('resolved');
    ids.push(ticket.id);
  }
  const { data: audit, error } = await service
    .from('admin_audit_log')
    .select('action, details, fields, subject_user_id')
    .eq('project_id', projectId)
    .eq('action', 'support.update')
    .in('details->>ticket_id', ids);
  expect(error).toBeNull();
  expect(audit ?? [], 'one resolve row per ticket').toHaveLength(2);
  expect(JSON.stringify(audit).includes('@'), 'the resolve rows hold no address').toBe(false);
});

test('refusal: a user without feedback.read gets no Support page and no ticket', async ({ page }) => {
  await signInAsContestant(page);
  await page.goto(buildRoute({ route: 'AdminAppSupport', locale: 'en' }), { waitUntil: 'domcontentloaded' });
  await expect(page).not.toHaveURL(/\/admin\//, { timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId(testIds.admin.support.total)).toHaveCount(0);

  const { accessToken } = await signInWithPassword(contestant);
  const answer = await rpcAs(
    'admin_support_tickets',
    { p_project_id: projectId, p_status: null, p_category: null, p_search: null, p_offset: 0, p_limit: 50 },
    accessToken
  );
  expect(answer.status, 'the queue refuses a contestant').toBe(403);
  expect(JSON.stringify(answer.body).includes(references.voter), 'the refusal lists no ticket').toBe(false);
});

test('admin: the switch for the mails of new tickets is stored, and the address in such a mail opens its ticket, which is then deleted', async ({
  page
}) => {
  await signInToAdminApp(page, admin);
  const support = createSupportPage(page);
  const optIn = page.getByTestId(testIds.admin.support.optIn);
  const status = page.getByTestId(testIds.admin.support.status);
  await support.open();
  await expect(optIn).not.toBeChecked();
  await optIn.click();
  await expect(status).toContainText(messageOf('adminApp.support', 'optIn.on'));
  await support.open();
  await expect(optIn).toBeChecked();
  await optIn.click();
  await expect(status).toContainText(messageOf('adminApp.support', 'optIn.off'));

  const { id } = await ticketByReference(service, projectId, references.voter);
  await support.open(`ticket=${id}`);
  const details = support.row(references.voter).getByTestId(testIds.admin.support.details);
  await expect(details).toHaveAttribute('open', '');
  await expect(details.getByTestId(testIds.admin.support.message)).toContainText(RUN_TAG);

  // Resolved, it is among the tickets that a search of every state lists.
  await support.select(references.voter);
  await support.deleteSelected(1);
  expect((await ticketsByMarker(service, projectId, RUN_TAG)).map((ticket) => ticket.reference)).not.toContain(
    references.voter
  );
});

test('entry points: the error page, the admin sign-in screen, both forgot-password screens and the email-sent screen open the support form, and the contestant login screen leads to the help page', async ({
  page
}) => {
  const disclosure = await openErrorPageSupport(page);
  await expect(disclosure.getByTestId(testIds.shared.support.form), 'the error page opens the form').toBeVisible();

  await page.goto(buildRoute({ route: 'ContestantAppLogin', locale: 'en' }), { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId(testIds.contestant.login.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId(testIds.contestant.common.contactSupport)).toHaveCount(0);
  await expect(page.getByTestId(testIds.contestant.login.helpLink)).toHaveAttribute(
    'href',
    buildRoute({ route: 'ContestantAppHelp', locale: 'en' })
  );

  await createAdminLoginPage(page).goToPage();
  await expectButtonOpensForm(page, 'the admin sign-in screen');

  const contestantForgot = createContestantForgotPasswordPage(page);
  await contestantForgot.open();
  await expectButtonOpensForm(page, 'the contestant forgot-password screen');

  await createContestantForgotPasswordPage(page, {
    route: 'AdminAppForgotPassword',
    container: testIds.admin.forgotPassword.page,
    emailSentContainer: testIds.admin.emailSent.page
  }).open();
  await expectButtonOpensForm(page, 'the admin forgot-password screen');

  const nobody = addressOf('nobody');
  await contestantForgot.open();
  await contestantForgot.submit(nobody);
  await contestantForgot.expectLedToEmailSent(nobody);
  const sentence = page.getByTestId(testIds.shared.account.emailSent.support);
  await expectOpensSupportForm(page, sentence.getByRole('button'));
});

declareLightAndDarkScans({
  name: 'error-page-support-form',
  // The path belongs to no route, and the scan opens the page itself: the front page stands in for it.
  routeId: 'Home',
  contentTestId: testIds.shared.support.form,
  reach: async (page) => {
    await openErrorPageSupport(page);
  },
  proveReach: async (page, label) => {
    const disclosure = page.getByTestId(testIds.shared.support.errorPage);
    await expect(disclosure.getByTestId(testIds.shared.support.form), `"${label}" shows the form`).toBeVisible();
  },
  // The root error page has no header.
  layoutChrome: false
});

declareLightAndDarkScans({
  name: 'support-form-default',
  routeId: 'Home',
  contentTestId: testIds.shared.support.form,
  reach: async (page) => {
    await openVoterSupport(page);
  },
  proveReach: async (page, label) => {
    const dialog = supportDialog(page);
    await expect(dialog.getByTestId(testIds.shared.support.form), `"${label}" shows the form`).toBeVisible();
    await expect(dialog.getByTestId(testIds.shared.support.submit), `"${label}" offers Send`).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'support-form-error',
  routeId: 'Home',
  contentTestId: testIds.shared.support.error,
  reach: async (page) => {
    const { form, filings } = await openVoterSupport(page);
    filings.set('abort');
    await form.fillMessage(messageFor('axe'));
    await form.send();
    await form.expectError();
    expect(filings.passed, 'no ticket was filed').toBe(0);
  },
  proveReach: async (page, label) => {
    await expect(
      supportDialog(page).getByTestId(testIds.shared.support.error),
      `"${label}" shows the error state`
    ).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'feedback-form-default',
  routeId: 'Home',
  contentTestId: FEEDBACK_FORM,
  reach: async (page) => {
    await openVoterFeedback(page);
  },
  proveReach: async (page) => {
    const feedback = createFeedbackDialog(page);
    await feedback.expectVisible();
    await feedback.expectSendDisabled();
  }
});

declareLightAndDarkScans({
  name: 'feedback-form-error',
  routeId: 'Home',
  contentTestId: testIds.shared.support.fallback,
  reach: async (page) => {
    await page.route('**/rest/v1/feedback', (route) => route.abort('failed'));
    const feedback = await openVoterFeedback(page);
    await feedback.setRating(2);
    await feedback.setComment(messageFor('axe'));
    await feedback.submit();
  },
  proveReach: async (page, label) => {
    const fallback = createFeedbackDialog(page).dialog.getByTestId(testIds.shared.support.fallback);
    await expect(fallback, `"${label}" shows the error state`).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(fallback.getByRole('alert')).toBeFocused();
  }
});

test('feedback: sending feedback keeps the page’s URL', async ({ page }) => {
  await isolateFeedbackRateLimit(page);
  const feedback = await openVoterFeedback(page);
  const address = page.url();
  await feedback.setRating(4);
  await feedback.setComment(messageFor('feedback'));
  await feedback.submit();
  await feedback.expectSuccess();
  expect(page.url(), 'sending feedback kept the page’s address').toBe(address);
});

test('leak: no opted-in admin’s address in the settings, the form’s response, the pages’ HTML or any mailto href', async ({
  page,
  browser
}) => {
  const addresses = optedIn.map((user) => user.email);
  const tokens: Array<string> = [];
  for (const user of optedIn) tokens.push((await signInWithPassword(user)).accessToken);
  const reporterToken = (await signInWithPassword(contestant)).accessToken;
  try {
    for (const token of tokens) await setContactOptIn(token, projectId, true);

    const settingsPath = `app_settings?project_id=eq.${projectId}&select=settings`;
    for (const [who, token] of [
      ['signed out', undefined],
      ['the reporter', reporterToken]
    ] as const) {
      expectNoAddressIn(await restText(settingsPath, token), addresses, `the settings read ${who}`);
      const contact = await rpcAs('project_admin_contact', { p_project_id: projectId }, token);
      expect(contact.status).toBe(200);
      expectNoAddressIn(JSON.stringify(contact.body), addresses, `the published contact read ${who}`);
    }

    const { form, filings } = await openVoterSupport(page);
    filings.set('abort');
    await form.fillMessage(messageFor('leak'));
    await form.send();
    await form.expectError();
    await expect(form.mailto(), 'the failed form offers an email link to read').toHaveAttribute('href', /^mailto:/);
    await expectNoAddressInPage(page, addresses, 'the Voter App with the form failed');
    filings.set('pass');
    await form.retry();
    await form.expectSent();
    expect(filings.answers).toHaveLength(1);
    expectNoAddressIn(JSON.stringify(filings.answers), addresses, 'the form’s response');

    const paths = [
      { path: buildRoute({ route: 'Home', locale: 'en' }), status: 200 },
      { path: buildRoute({ route: 'ContestantAppLogin', locale: 'en' }), status: 200 },
      { path: buildRoute({ route: 'ContestantAppHelp', locale: 'en' }), status: 200 },
      { path: MISSING_PATH, status: 404 }
    ];
    const reporter = await reporterPage(browser);
    for (const { path, status } of paths) {
      const signedOut = await page.request.get(path);
      expect(signedOut.status(), `the status of ${path} signed out`).toBe(status);
      expectNoAddressIn(await signedOut.text(), addresses, `the HTML of ${path} signed out`);
      const asReporter = await reporter.request.get(path);
      expect(asReporter.status(), `the status of ${path} as the reporter`).toBe(status);
      expectNoAddressIn(await asReporter.text(), addresses, `the HTML of ${path} as the reporter`);

      // The document is read once it has hydrated, so that what the browser adds to the server's HTML is read too.
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await waitForNavigationFocusReset(page);
      await expectNoAddressInPage(page, addresses, `${path} signed out`);
      await reporter.goto(path, { waitUntil: 'domcontentloaded' });
      await waitForNavigationFocusReset(reporter);
      await expectNoAddressInPage(reporter, addresses, `${path} as the reporter`);
    }
    await reporter.context().close();
  } finally {
    for (const token of tokens) await setContactOptIn(token, projectId, false);
  }
});
