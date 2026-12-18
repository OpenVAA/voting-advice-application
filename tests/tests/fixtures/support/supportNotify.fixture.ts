/**
 * @file supportNotify fixture.
 *
 * The `support-notify` spec's access to the filing RPC, a ticket's notification state and the mail catcher.
 *
 * Surface:
 *  - fileTicket(input)                      — file a ticket through the publishable key, as anon or as a signed-in reporter, with a fill time past the minimum, an empty trap and a `cf-connecting-ip` of its own; answers the reference.
 *  - expectNotifyState(...)                 — poll a ticket, through the service role, until its notification state is the one expected.
 *  - noticesFor(recipient, reference)       — the messages Mailpit holds for a recipient whose subject holds a ticket's reference, each read whole by id.
 *  - noticesWithReference(reference)        — every message Mailpit holds whose subject holds a ticket's reference, whoever it went to.
 *  - headerValues(id)                       — every header value of one message, as Mailpit read them.
 *
 * A message is kept only when its subject holds the ticket's reference, so a notice of another spec's ticket, whose claim may run late, never counts. An unreadable mail catcher is an error, never an empty list: the spec concludes from a message's absence.
 *
 * **Rigidity contract**: NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { rpcAs } from './supportQueue.fixture';
import { serverAnswersTimeout } from '../../helpers';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The Mailpit REST API, resolved as the shared mail fixture resolves it. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:54324';

/** How long a notification may take to be claimed and sent after a filing: the trigger's request, the claim, the mails and the report. */
export const NOTIFY_TIMEOUT = serverAnswersTimeout(4);

/** One address of a Mailpit message. */
interface MailpitAddress {
  Name: string;
  Address: string;
}

/** A message as Mailpit's message API answers it, in the fields the spec reads. */
export interface Notice {
  ID: string;
  Subject: string;
  From: MailpitAddress;
  To: Array<MailpitAddress>;
  Cc: Array<MailpitAddress> | null;
  Bcc: Array<MailpitAddress> | null;
  ReplyTo: Array<MailpitAddress> | null;
  Text: string;
}

/** What a filing carries. */
export interface TicketInput {
  projectId: string;
  category: string;
  message: string;
  replyEmail?: string;
  context?: Record<string, unknown>;
  /** A signed-in reporter's access token; absent, the ticket is filed anonymously. */
  accessToken?: string;
}

/**
 * File a ticket through the publishable key and answer its reference.
 *
 * @param input - The ticket.
 * @throws Error naming the status when the RPC does not answer a reference.
 */
export async function fileTicket(input: TicketInput): Promise<string> {
  const answer = await rpcAs(
    'file_support_ticket',
    {
      p_project_id: input.projectId,
      p_client_token: crypto.randomUUID(),
      p_category: input.category,
      p_message: input.message,
      p_reply_email: input.replyEmail ?? null,
      p_entity_type: null,
      p_entity_id: null,
      p_user_agent: null,
      p_context: input.context ?? {},
      p_trap: '',
      p_fill_ms: 5000
    },
    input.accessToken,
    { 'cf-connecting-ip': `203.0.113.${Math.floor(Math.random() * 254) + 1}` }
  );
  const reference = (answer.body as { reference?: unknown } | null)?.reference;
  if (answer.status !== 200 || typeof reference !== 'string') {
    throw new Error(`fileTicket: status ${answer.status}`);
  }
  return reference;
}

/**
 * Poll a ticket through the service role until its notification state is the one expected, and answer its status.
 *
 * @param service - A service-role client.
 * @param ticketId - The ticket.
 * @param state - The notification state awaited.
 */
export async function expectNotifyState(service: SupabaseClient, ticketId: string, state: string): Promise<string> {
  let status = '';
  await expect
    .poll(
      async () => {
        const { data, error } = await service
          .from('support_tickets')
          .select('notify_state, status')
          .eq('id', ticketId)
          .single();
        if (error) throw new Error(`expectNotifyState: ${error.code ?? 'unknown'}`);
        status = String(data.status);
        return data.notify_state;
      },
      { message: `the ticket's notification state becomes ${state}`, timeout: NOTIFY_TIMEOUT }
    )
    .toBe(state);
  return status;
}

/**
 * Search Mailpit and answer the summaries, or throw when it cannot be read.
 *
 * @param query - The search.
 */
async function search(query: string): Promise<Array<{ ID: string; Subject: string }>> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}&limit=200`);
  if (!response.ok) throw new Error(`the mail catcher answered status ${response.status} to a search`);
  const data = (await response.json()) as { messages?: Array<{ ID: string; Subject: string }> };
  return data.messages ?? [];
}

/**
 * Read one message whole by its id. The text body's line ends are the CRLF of the mail as sent, and are answered as `\n`.
 *
 * @param id - The message's id.
 */
async function readNotice(id: string): Promise<Notice> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  if (!response.ok) throw new Error(`the mail catcher answered status ${response.status} to a message read`);
  const notice = (await response.json()) as Notice;
  return { ...notice, Text: notice.Text.replace(/\r\n/g, '\n') };
}

/**
 * The messages Mailpit holds for a recipient whose subject holds the reference, each read whole.
 *
 * @param recipient - The recipient's address.
 * @param reference - The ticket's reference.
 */
export async function noticesFor(recipient: string, reference: string): Promise<Array<Notice>> {
  const kept = (await search(`to:${recipient}`)).filter((summary) => summary.Subject.includes(reference));
  return Promise.all(kept.map((summary) => readNotice(summary.ID)));
}

/**
 * Every message Mailpit holds whose subject holds the reference, whoever it went to, each read whole.
 *
 * @param reference - The ticket's reference.
 */
export async function noticesWithReference(reference: string): Promise<Array<Notice>> {
  const kept = (await search(`subject:${reference}`)).filter((summary) => summary.Subject.includes(reference));
  return Promise.all(kept.map((summary) => readNotice(summary.ID)));
}

/**
 * Every header value of one message, as Mailpit read them, joined with its header's name.
 *
 * @param id - The message's id.
 */
export async function headerValues(id: string): Promise<Array<string>> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/message/${id}/headers`);
  if (!response.ok) throw new Error(`the mail catcher answered status ${response.status} to a header read`);
  const headers = (await response.json()) as Record<string, Array<string>>;
  return Object.entries(headers).flatMap(([name, values]) => values.map((value) => `${name}: ${value}`));
}

/**
 * The addresses of a message's address list, lower-cased.
 *
 * @param list - The list, or null.
 */
export function addressesOf(list: Array<MailpitAddress> | null): Array<string> {
  return (list ?? []).map((entry) => entry.Address.toLowerCase());
}
