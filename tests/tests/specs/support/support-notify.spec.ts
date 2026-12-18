import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServiceRoleClient, E2E_ACCOUNT_ID } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import {
  addressesOf,
  expectNotifyState,
  fileTicket,
  headerValues,
  noticesFor,
  noticesWithReference,
  NOTIFY_TIMEOUT
} from '../../fixtures/support/supportNotify.fixture';
import {
  deleteTicketsAs,
  setContactOptIn,
  ticketByReference,
  ticketsByMarker
} from '../../fixtures/support/supportQueue.fixture';
import { signInWithPassword } from '../../utils/authApi';
import { freshPassword } from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Notice } from '../../fixtures/support/supportNotify.fixture';

/**
 * # A filed ticket mails each opted-in admin once, and nobody else
 *
 * Observes, on the running stack with the functions served by `tests/scripts/e2e-run.sh`, the whole path of a ticket's notification: the filing through the publishable key, the `support_ticket_notify` trigger's `pg_net` request, the `support-notify` Edge Function and the mail catcher. No test calls the function to make a notification; the one direct call is the second delivery attempt, which must send nothing.
 *
 * 1. A ticket in the suite's project, where two admins opted in, one admin did not and one opted in and then lost their grant, is mailed to exactly the two, one message each with that admin alone in `To`, no Cc or Bcc, no Reply-To for a typed address, and the ticket's reference, category, app, route id, the typed address marked as not verified and the link to it in the Admin App.
 * 2. A signed-in reporter's own confirmed address is the Reply-To.
 * 3. A second delivery attempt for a sent ticket is answered `done` and sends nothing.
 * 4. A ticket in a project with no recipient sends nothing and stays open, with `notify_state = 'no-recipient'`.
 * 5. No message's headers name an opted-in admin other than its recipient.
 *
 * The functions serve the suite's project in single mode, the project the wrapper's Edge file names, so the suite's tickets are mailed; the second project needs no serving, because its claim answers `no-recipient` before the function asks.
 *
 * ## What it writes, and its budget
 *
 * Two tickets in the suite's project, each mailed to the two opted-in admins, so two claims of the project's ten notifications an hour, and one ticket in the second project. The suite project's per-project ceiling and mail ceiling are shared with `support-fallback` and `support-tickets`, which run before it, and the run is started with the suite project's support throttle rows cleared (`tests/scripts/fixtures/support-throttle-clear.psql`). A message counts only when its subject holds its ticket's reference, so a late notice of another spec's ticket never counts.
 *
 * Under the spec's address prefix: four admins of the suite's project, two of whom opt in through `set_admin_contact_opt_in` with their own sessions, one who does not, and one who opts in and whose grant the service role then deletes; a reporter with no grant; and a second project with a fixed id under the suite's account, made through the service role. `beforeAll` and `afterAll` end the opt-ins, delete the marked tickets of the suite's project through `admin_delete_support_tickets` as an opted-in admin, delete the second project with its ticket, and remove the users; `afterAll` asserts that nothing is left.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No expectation takes an address, a token or a password as its subject, and no failure prints an address.
 */

test.describe.configure({ mode: 'serial' });

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

/** The deployment's sending address in this run, the functions' template's. */
const SMTP_FROM = (() => {
  const line = fs
    .readFileSync(path.join(REPO_ROOT, 'apps/supabase/supabase/functions/.env.example'), 'utf8')
    .split('\n')
    .find((entry) => entry.startsWith('SMTP_FROM='));
  if (!line) throw new Error('the functions template has no SMTP_FROM');
  return line.slice('SMTP_FROM='.length).trim();
})();

/** The beginning of every address the spec writes. */
const ADDRESS_PREFIX = 'e2e-support-notify-';

/** Text every message the spec files holds, which its cleanup finds the tickets by. */
const MARKER = 'e2e-support-notify';

/** This run's tag, in every address and message. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The second project: no opt-in and no explicit contact, so no recipient. */
const PROJECT_N = '00000000-0000-0000-0000-0000270e2b01';

/** The English sentence of a typed, unverified reply address, the suite project's default locale's. */
const REPLY_UNVERIFIED = 'Reply address (not verified, the sender may not own it): {email}';

const projectId = resolveE2eProjectId();

/** An address of the spec in this run. */
function addressOf(role: string): string {
  return `${ADDRESS_PREFIX}${RUN_TAG}-${role}@test.openvaa.local`;
}

const users = {
  o1: { email: addressOf('o1'), password: freshPassword() },
  o2: { email: addressOf('o2'), password: freshPassword() },
  m: { email: addressOf('m'), password: freshPassword() },
  r: { email: addressOf('r'), password: freshPassword() },
  reporter: { email: addressOf('reporter'), password: freshPassword() }
};
const optedIn = [users.o1, users.o2];
const notOptedIn = [users.m, users.r];

/** The context every ticket of the spec carries. */
const CONTEXT = { app: 'voter', route_id: '/(voters)', locale: 'en', build: 'e2e-support-notify' };

let service: SupabaseClient;
const tickets = { a: { reference: '', id: '' }, b: { reference: '', id: '' } };
/** Every notice the spec kept, with the recipient it was sent to. */
const kept: Array<{ recipient: string; notice: Notice }> = [];

/**
 * A message of the spec: its marker, this run's tag and the test's words.
 * @param words - What the test writes.
 */
function messageFor(words: string): string {
  return `${MARKER} ${RUN_TAG}\n${words}`;
}

/**
 * Assert that a header's addresses are exactly the expected ones, in order, without printing either list.
 * @param list - The addresses read from the header.
 * @param expected - The addresses it must hold.
 * @param what - The assertion, named in a failure.
 */
function expectAddresses(list: Array<string>, expected: Array<string>, what: string): void {
  const wanted = expected.map((address) => address.toLowerCase());
  expect(list.length === wanted.length && list.every((address, i) => address === wanted[i]), what).toBe(true);
}

/** End the opt-ins of the admins who may still hold one, as themselves. Ending one that is not held changes nothing. */
async function endOptIns(): Promise<void> {
  for (const user of optedIn) {
    const { accessToken } = await signInWithPassword(user);
    await setContactOptIn(accessToken, projectId, false);
  }
}

/** Delete the marked tickets of the suite's project as an opted-in admin, and the second project with every row in it. */
async function deleteEverything(): Promise<void> {
  const marked = await ticketsByMarker(service, projectId, MARKER);
  if (marked.length > 0) {
    const { accessToken } = await signInWithPassword(users.o1);
    await deleteTicketsAs(
      accessToken,
      projectId,
      marked.map((ticket) => ticket.id)
    );
  }
  const { error } = await service.from('projects').delete().eq('id', PROJECT_N);
  if (error) throw new Error(`deleteEverything: projects delete failed: ${error.code ?? 'unknown'}`);
}

/**
 * Wait until each opted-in admin has the ticket's notice, and answer the notices, one per admin.
 * @param reference - The ticket's reference.
 */
async function noticesOfOptedIn(reference: string): Promise<Array<{ recipient: string; notice: Notice }>> {
  const found: Array<{ recipient: string; notice: Notice }> = [];
  for (const user of optedIn) {
    await expect
      .poll(async () => (await noticesFor(user.email, reference)).length, {
        message: `an opted-in admin's notice of ticket ${reference} arrives`,
        timeout: NOTIFY_TIMEOUT
      })
      .toBeGreaterThan(0);
    const notices = await noticesFor(user.email, reference);
    expect(notices, `one notice of ticket ${reference} per opted-in admin`).toHaveLength(1);
    found.push({ recipient: user.email, notice: notices[0] });
  }
  return found;
}

test.beforeAll(async () => {
  service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
  const svc = new SupabaseAdminClient();
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  for (const user of [...optedIn, ...notOptedIn]) await svc.forceRegisterAdmin(user.email, user.password);
  await svc.forceRegisterUser(users.reporter.email, users.reporter.password);
  await deleteEverything();

  const { error: projectError } = await service
    .from('projects')
    .insert({ id: PROJECT_N, account_id: E2E_ACCOUNT_ID, name: `${MARKER} N`, default_locale: 'en' });
  if (projectError) throw new Error(`beforeAll: projects insert failed: ${projectError.code ?? 'unknown'}`);
  const { error: settingsError } = await service.from('app_settings').insert({ project_id: PROJECT_N, settings: {} });
  if (settingsError) throw new Error(`beforeAll: app_settings insert failed: ${settingsError.code ?? 'unknown'}`);

  for (const user of [users.o1, users.o2, users.r]) {
    await setContactOptIn((await signInWithPassword(user)).accessToken, projectId, true);
  }
  const revoked = await svc.getAuthUserByEmail(users.r.email);
  if (!revoked) throw new Error('beforeAll: the revoked admin was not created');
  const { error: grantError } = await service
    .from('grants')
    .delete()
    .eq('user_id', revoked.id)
    .eq('scope', 'project')
    .eq('target_id', projectId);
  if (grantError) throw new Error(`beforeAll: grant delete failed: ${grantError.code ?? 'unknown'}`);
});

test.afterAll(async () => {
  if (!service) return;
  await endOptIns();
  await deleteEverything();
  const svc = new SupabaseAdminClient();
  await svc.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  expect(await ticketsByMarker(service, projectId, MARKER), 'no marked ticket is left').toHaveLength(0);
  const { count, error } = await service
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('id', PROJECT_N);
  expect(error).toBeNull();
  expect(count, 'the second project is gone').toBe(0);
  expect(await svc.countUsersByEmailPrefix(ADDRESS_PREFIX)).toBe(0);
});

test('notify: two opted-in admins each receive one message, alone in To, with the ticket’s details', async () => {
  const typed = addressOf('typed');
  tickets.a.reference = await fileTicket({
    projectId,
    category: 'sign-in',
    message: messageFor('ticket A'),
    replyEmail: typed,
    context: CONTEXT
  });
  const ticket = await ticketByReference(service, projectId, tickets.a.reference);
  tickets.a.id = ticket.id;
  expect(ticket.reply_verified).toBe(false);
  expect(await expectNotifyState(service, ticket.id, 'sent')).toBe('open');

  const notices = await noticesOfOptedIn(tickets.a.reference);
  kept.push(...notices);
  for (const { recipient, notice } of notices) {
    expectAddresses(addressesOf(notice.To), [recipient], 'the notice is addressed to its admin alone');
    expectAddresses(addressesOf(notice.Cc), [], 'the notice has no Cc');
    expectAddresses(addressesOf(notice.Bcc), [], 'the notice has no Bcc');
    expectAddresses(addressesOf(notice.ReplyTo), [], 'a typed address is no Reply-To');
    expectAddresses([notice.From.Address.toLowerCase()], [SMTP_FROM], 'the notice comes from the sending address');
    const text = notice.Text;
    expect(text.includes(tickets.a.reference), 'the notice holds the reference').toBe(true);
    expect(text.includes(messageOf('support', 'category.signIn')), 'the notice holds the category').toBe(true);
    expect(text.includes(CONTEXT.app), 'the notice holds the app').toBe(true);
    expect(text.includes(CONTEXT.route_id), 'the notice holds the route id').toBe(true);
    expect(text.includes(messageFor('ticket A')), 'the notice holds the message').toBe(true);
    expect(
      text.includes(REPLY_UNVERIFIED.replace('{email}', typed)),
      'the typed address is shown as not verified'
    ).toBe(true);
    expect(
      new RegExp(`/admin/${projectId}/support\\?ticket=${ticket.id}\\b`).test(text),
      'the notice links to the ticket in the Admin App'
    ).toBe(true);
  }
  for (const user of notOptedIn) {
    expect(
      await noticesFor(user.email, tickets.a.reference),
      'an admin who is not opted in, or lost their grant, has no notice'
    ).toHaveLength(0);
  }
});

test('notify: a verified reporter’s address is the Reply-To', async () => {
  const { accessToken } = await signInWithPassword(users.reporter);
  tickets.b.reference = await fileTicket({
    projectId,
    category: 'other',
    message: messageFor('ticket B'),
    replyEmail: users.reporter.email,
    context: CONTEXT,
    accessToken
  });
  const ticket = await ticketByReference(service, projectId, tickets.b.reference);
  tickets.b.id = ticket.id;
  expect(ticket.reply_verified, 'the typed address is the reporter’s own').toBe(true);
  await expectNotifyState(service, ticket.id, 'sent');

  const notices = await noticesOfOptedIn(tickets.b.reference);
  kept.push(...notices);
  for (const { recipient, notice } of notices) {
    expectAddresses(addressesOf(notice.To), [recipient], 'the notice is addressed to its admin alone');
    expectAddresses(addressesOf(notice.ReplyTo), [users.reporter.email], 'the Reply-To is the reporter’s own address');
  }
});

test('notify: a second delivery attempt for the same ticket sends nothing', async () => {
  const response = await fetch(`${supabaseUrl()}/functions/v1/support-notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: supabaseSecretKey() },
    body: JSON.stringify({ ticket_id: tickets.a.id })
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'done' });
  for (const user of optedIn) {
    expect(await noticesFor(user.email, tickets.a.reference), 'still one notice per admin').toHaveLength(1);
  }
  expect(await noticesWithReference(tickets.a.reference), 'two notices of the ticket in all').toHaveLength(2);
});

test('notify: a project with no recipient sends nothing and the ticket stays open', async () => {
  const reference = await fileTicket({
    projectId: PROJECT_N,
    category: 'technical-error',
    message: messageFor('ticket N'),
    context: CONTEXT
  });
  const ticket = await ticketByReference(service, PROJECT_N, reference);
  expect(await expectNotifyState(service, ticket.id, 'no-recipient'), 'the ticket stays open').toBe('open');
  expect(await noticesWithReference(reference), 'no notice of the ticket').toHaveLength(0);
});

test('notify: no message’s headers name an opted-in admin other than its recipient', async () => {
  expect(kept, 'the two tickets’ notices, two each').toHaveLength(4);
  for (const { recipient, notice } of kept) {
    const others = optedIn.map((user) => user.email.toLowerCase()).filter((email) => email !== recipient.toLowerCase());
    const headers = (await headerValues(notice.ID)).join('\n').toLowerCase();
    expect(
      others.some((email) => headers.includes(email)),
      `the headers of the notice of ${notice.Subject} name another opted-in admin`
    ).toBe(false);
    expect(headers.includes(recipient.toLowerCase()), 'the headers name the recipient').toBe(true);
  }
});
