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
import { serverAnswersTimeout } from '../../helpers';
import { rpcAs } from '../../utils/authApi';
import { messageHeaders, readMessage, searchMessages } from '../../utils/mailpit';
import { testNetAddress } from '../../utils/testNetAddress';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MailpitAddress, MailpitMessage } from '../../utils/mailpit';

/** How long a notification may take to be claimed and sent after a filing: the trigger's request, the claim, the mails and the report. */
export const NOTIFY_TIMEOUT = serverAnswersTimeout(4);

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
    { 'cf-connecting-ip': testNetAddress() }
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
 * The messages Mailpit holds for a recipient whose subject holds the reference, each read whole.
 *
 * @param recipient - The recipient's address.
 * @param reference - The ticket's reference.
 */
export async function noticesFor(recipient: string, reference: string): Promise<Array<MailpitMessage>> {
  const kept = (await searchMessages(`to:${recipient}`)).filter((summary) => summary.Subject.includes(reference));
  return Promise.all(kept.map((summary) => readNotice(summary.ID)));
}

/**
 * Every message Mailpit holds whose subject holds the reference, whoever it went to, each read whole.
 *
 * @param reference - The ticket's reference.
 */
export async function noticesWithReference(reference: string): Promise<Array<MailpitMessage>> {
  const kept = (await searchMessages(`subject:${reference}`)).filter((summary) => summary.Subject.includes(reference));
  return Promise.all(kept.map((summary) => readNotice(summary.ID)));
}

/**
 * Read one message whole by its id. The text body's line ends are the CRLF of the mail as sent, and are answered as `\n`.
 *
 * @param id - The message's id.
 */
async function readNotice(id: string): Promise<MailpitMessage> {
  const notice = await readMessage(id);
  return { ...notice, Text: notice.Text.replace(/\r\n/g, '\n') };
}

/**
 * Every header value of one message, as Mailpit read them, joined with its header's name.
 *
 * @param id - The message's id.
 */
export async function headerValues(id: string): Promise<Array<string>> {
  return Object.entries(await messageHeaders(id)).flatMap(([name, values]) =>
    values.map((value) => `${name}: ${value}`)
  );
}

/**
 * The addresses of a message's address list, lower-cased.
 *
 * @param list - The list, or null.
 */
export function addressesOf(list: Array<MailpitAddress> | null): Array<string> {
  return (list ?? []).map((entry) => entry.Address.toLowerCase());
}
