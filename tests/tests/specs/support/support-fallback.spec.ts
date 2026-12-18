import { staticSettings } from '@openvaa/app-shared';
import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createSupportForm, routeSupportFilings } from '../../fixtures/support/supportForm.fixture';
import {
  deleteTicketsAs,
  rpcAs,
  ticketByReference,
  ticketsByMarker
} from '../../fixtures/support/supportQueue.fixture';
import { serverAnswersTimeout, TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { freshPassword } from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupportFormFixture, SupportRouteControl } from '../../fixtures/support/supportForm.fixture';

/**
 * # A support message survives a failed, refused or slow write
 *
 * The support form on the Contestant App's Help page, signed out, with its filing (`rpc/file_support_ticket`) routed by the test: aborted as a network failure, answered 500, or held past the form's 8-second timeout. In each case the typed text stays in its field, Retry files it with the same client token, so at most one ticket, Copy copies exactly the text, and the email link goes to the published contact with a body that begins with the text. A reload keeps the draft until a ticket is filed, and a message too long for an email link is announced as shortened, with Copy offered.
 *
 * The suite's project has no explicit contact, so the published contact is the static `admin.email`; `beforeAll` asserts that `project_admin_contact` answers null, failing by name otherwise.
 *
 * ## What it writes, and its budget
 *
 * Three tickets per run reach the database: the 500 test's, the slow test's and the reload test's. An aborted or refused filing never reaches it, and a Retry with the same client token is answered by the dedupe, which takes nothing from any limit. No admin is opted in, so no ticket is mailed: each waits with `notify_state = 'no-recipient'`. Each filing carries a `cf-connecting-ip` of its own, so the per-caller limit never fills; the per-project ceiling (30 an hour) and the mail ceiling are shared with `support-tickets` and `support-notify`, which run after this one, and the run is started with the suite project's support throttle rows cleared (`tests/scripts/fixtures/support-throttle-clear.psql`).
 *
 * The tests do not depend on each other. Every message carries the spec's marker. One admin of the suite's project, under the spec's address prefix, deletes the marked tickets through `admin_delete_support_tickets` before the first test and after the last; the users under the prefix are removed then too, and `afterAll` asserts that no marked ticket and no such user is left.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No expectation takes an address, a token or a password as its subject.
 */

test.use({ storageState: { cookies: [], origins: [] } });

/** The beginning of every address the spec writes. */
const ADDRESS_PREFIX = 'e2e-support-fallback-';

/** Text every message the spec files holds, which its cleanup finds the tickets by. */
const MARKER = 'e2e-support-fallback';

/** This run's tag, in every message. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The form's own timeout, after which it gives up on a filing. */
const FORM_TIMEOUT_MS = 8000;

/** How long the slow test holds its filing: past the form's timeout. */
const SLOW_FILING_MS = FORM_TIMEOUT_MS + 2000;

const projectId = resolveE2eProjectId();
const admin = { email: `${ADDRESS_PREFIX}${RUN_TAG}-admin@test.openvaa.local`, password: freshPassword() };
let service: SupabaseClient;

/**
 * A message of the spec: its marker, this run's tag and the test's words, on more than one line.
 * @param words - What the test writes.
 */
function messageFor(words: string): string {
  return `${MARKER} ${RUN_TAG}\n${words}\nSecond line, indented:\n  with a tab\tand an ampersand & a question mark?`;
}

/** Delete every marked ticket, whatever run filed it, as the spec's admin. */
async function deleteMarkedTickets(): Promise<void> {
  const tickets = await ticketsByMarker(service, projectId, MARKER);
  if (tickets.length === 0) return;
  const { accessToken } = await signInWithPassword(admin);
  await deleteTicketsAs(
    accessToken,
    projectId,
    tickets.map((ticket) => ticket.id)
  );
}

/**
 * Open the Help page signed out, route its filings and answer the inline form.
 * @param page - A page with no session.
 */
async function openHelpForm(page: Page): Promise<{ form: SupportFormFixture; filings: SupportRouteControl }> {
  const filings = await routeSupportFilings(page);
  await page.goto(buildRoute({ route: 'ContestantAppHelp', locale: 'en' }), { waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
  const form = createSupportForm(page.getByRole('region', { name: messageOf('support', 'title') }));
  await form.expectShown();
  return { form, filings };
}

/**
 * The recipient and the decoded body of a `mailto:` link.
 * @param href - The link.
 */
function mailtoParts(href: string): { to: string; body: string } {
  const [address, query = ''] = href.replace(/^mailto:/, '').split('?', 2);
  const body = query.split('&').find((part) => part.startsWith('body=')) ?? 'body=';
  return { to: decodeURIComponent(address), body: decodeURIComponent(body.slice('body='.length)) };
}

test.beforeAll(async () => {
  service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
  const svc = new SupabaseAdminClient();
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  await svc.forceRegisterAdmin(admin.email, admin.password);
  await deleteMarkedTickets();
  const contact = await rpcAs('project_admin_contact', { p_project_id: projectId });
  expect(contact.status).toBe(200);
  expect(
    contact.body === null,
    'the suite project has no explicit contact, so its published contact is the static admin.email'
  ).toBe(true);
});

test.afterAll(async () => {
  if (!service) return;
  await deleteMarkedTickets();
  const svc = new SupabaseAdminClient();
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  expect(await ticketsByMarker(service, projectId, MARKER), 'no marked ticket is left').toHaveLength(0);
  expect(await svc.countUsersByEmailPrefix(ADDRESS_PREFIX)).toBe(0);
});

test('aborted: the text stays selectable, Copy copies exactly the text, the mailto starts with it', async ({
  page
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const { form, filings } = await openHelpForm(page);
  const text = messageFor('aborted');
  filings.set('abort');
  await form.chooseCategory('sign-in');
  await form.fillMessage(text);
  await form.send();
  await form.expectError();
  expect(filings.passed, 'no filing reached the database').toBe(0);

  await form.expectMessage(text);
  await expect(form.messageField()).toBeEditable();
  await form.messageField().selectText();
  expect(
    await form
      .messageField()
      .evaluate((field: HTMLTextAreaElement) => field.value.slice(field.selectionStart, field.selectionEnd)),
    'the whole text can be selected'
  ).toBe(text);

  await form.copyButton().click();
  await expect(
    form.form.getByRole('status').filter({ hasText: messageOf('components', 'sendFallback.copied') })
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);

  const href = (await form.mailto().getAttribute('href')) ?? '';
  const { to, body } = mailtoParts(href);
  expect(to).toBe(staticSettings.admin.email);
  expect(body.startsWith(text), 'the email body begins with the message').toBe(true);
  expect(await ticketsByMarker(service, projectId, `${MARKER} ${RUN_TAG}\naborted`)).toHaveLength(0);
});

test('500: Retry after the block is lifted files exactly one ticket', async ({ page }) => {
  const before = (await ticketsByMarker(service, projectId, MARKER)).length;
  const { form, filings } = await openHelpForm(page);
  const text = messageFor('refused with 500');
  filings.set('error');
  await form.fillMessage(text);
  await form.send();
  await form.expectError();
  await form.expectMessage(text);
  expect(await ticketsByMarker(service, projectId, MARKER), 'the refused filing wrote nothing').toHaveLength(before);

  filings.set('pass');
  await form.retry();
  const reference = await form.expectSent();
  expect(filings.passed).toBe(1);
  expect(await ticketsByMarker(service, projectId, MARKER), 'Retry filed exactly one ticket').toHaveLength(before + 1);
  const ticket = await ticketByReference(service, projectId, reference);
  expect(ticket.message).toBe(text);
});

test('slow: past the timeout the form shows the fallback, and a late success files once', async ({ page }) => {
  const before = (await ticketsByMarker(service, projectId, MARKER)).length;
  const { form, filings } = await openHelpForm(page);
  const text = messageFor('slow');
  filings.set('slow', SLOW_FILING_MS);
  await form.fillMessage(text);
  await form.send();
  await form.expectError(FORM_TIMEOUT_MS + TIMEOUTS.slowPage);
  await expect(form.form.getByRole('alert')).toHaveText(messageOf('support', 'error.timeout'));
  await form.expectMessage(text);

  // Retry while the first filing is still held: both reach the database with one client token.
  await form.retry();
  const reference = await form.expectSent(serverAnswersTimeout(2));
  expect(filings.passed, 'both filings reached the database').toBe(2);
  expect(filings.answers[1], 'the retry was answered with the first filing’s reference').toEqual(filings.answers[0]);
  expect(await ticketsByMarker(service, projectId, MARKER), 'the late success filed one ticket').toHaveLength(
    before + 1
  );
  const ticket = await ticketByReference(service, projectId, reference);
  expect(ticket.message).toBe(text);
});

test('reload: the draft survives a reload and is cleared once filed', async ({ page }) => {
  const before = (await ticketsByMarker(service, projectId, MARKER)).length;
  const { form, filings } = await openHelpForm(page);
  const text = messageFor('kept over a reload');
  const reply = `${ADDRESS_PREFIX}${RUN_TAG}-reporter@test.openvaa.local`;
  filings.set('abort');
  await form.chooseCategory('results');
  await form.fillMessage(text);
  await form.fillReplyEmail(reply);
  await form.send();
  await form.expectError();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
  await form.expectShown();
  await form.expectMessage(text);
  await form.expectReplyEmail(reply);
  await expect(form.form.getByTestId('support-category-results')).toBeChecked();

  filings.set('pass');
  await form.send();
  const reference = await form.expectSent();
  const ticket = await ticketByReference(service, projectId, reference);
  expect(ticket.message).toBe(text);
  expect(ticket.category).toBe('results');
  expect(ticket.reply_verified).toBe(false);
  expect(await ticketsByMarker(service, projectId, MARKER)).toHaveLength(before + 1);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
  await form.expectShown();
  await form.expectMessage('');
});

test('long: a message beyond the link budget is announced as shortened and the copy is offered', async ({ page }) => {
  const { form, filings } = await openHelpForm(page);
  const text = messageFor(`long ${'This sentence makes the message longer than an email link may be. '.repeat(40)}`);
  expect(text.length, 'the message is longer than the email link budget').toBeGreaterThan(2000);
  filings.set('abort');
  await form.fillMessage(text);
  await form.send();
  await form.expectError();
  await form.expectMessage(text);
  await expect(form.truncated()).toHaveText(messageOf('components', 'sendFallback.truncated'));
  await expect(form.copyButton()).toBeVisible();
  const href = (await form.mailto().getAttribute('href')) ?? '';
  expect(href.length, 'the email link keeps to its budget').toBeLessThanOrEqual(1900);
  const { body } = mailtoParts(href);
  expect(body.length).toBeGreaterThan(0);
  expect(text.startsWith(body), 'the email holds the beginning of the message').toBe(true);
});

test('mailto: goes to the published contact, never to an opted-in admin', async ({ page }) => {
  const { form, filings } = await openHelpForm(page);
  const text = messageFor('mailto');
  filings.set('error');
  await form.fillMessage(text);
  await form.send();
  await form.expectError();
  const mailto = form.mailto();
  await expect(mailto).toHaveText(staticSettings.admin.email);
  const { to, body } = mailtoParts((await mailto.getAttribute('href')) ?? '');
  expect(to).toBe(staticSettings.admin.email);
  expect(body.startsWith(text), 'the email body begins with the message').toBe(true);
  await expect(form.form.getByRole('link')).toHaveCount(1);
  expect(
    (await rpcAs('project_admin_contact', { p_project_id: projectId })).body === null,
    'the project still publishes no explicit contact'
  ).toBe(true);
});
