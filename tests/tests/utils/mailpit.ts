/**
 * The mail catcher's REST API: a search, one message by id, one message's headers, and the deletion of messages.
 *
 * Every request throws on a failed answer, so a caller that concludes something from a mail's absence never takes an unreadable catcher for an empty one.
 */

/** The address of the Mailpit REST API, started by `supabase start` from the `[local_smtp]` section of `config.toml`. Overridden by the `MAILPIT_URL` environment variable. */
export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:54324';

/** How many messages a search answers at most. */
const SEARCH_LIMIT = 200;

/** One address of a Mailpit message. */
export interface MailpitAddress {
  Name: string;
  Address: string;
}

/** A message as a search lists it. */
export interface MailpitMessageSummary {
  ID: string;
  From: MailpitAddress;
  To: Array<MailpitAddress>;
  Subject: string;
  Created: string;
}

/** A message as read whole by its id. */
export interface MailpitMessage extends MailpitMessageSummary {
  Cc: Array<MailpitAddress> | null;
  Bcc: Array<MailpitAddress> | null;
  ReplyTo: Array<MailpitAddress> | null;
  HTML: string;
  Text: string;
}

/** The mail catcher answered a request with a status outside 2xx. A request it did not answer at all fails with the error of `fetch` instead. */
export class MailpitStatusError extends Error {}

/**
 * One request to the API.
 *
 * @param route - The route under `/api/v1/`.
 * @param what - What is asked, named in an error.
 * @param init - The request's method, headers and body; a plain read when omitted.
 * @throws MailpitStatusError naming the status when the answer is not 2xx.
 */
async function request(route: string, what: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/${route}`, init);
  if (!response.ok) throw new MailpitStatusError(`the mail catcher answered status ${response.status} to ${what}`);
  return response;
}

/**
 * One read of the API.
 *
 * @param route - The route under `/api/v1/`.
 * @param what - What is read, named in an error.
 * @throws MailpitStatusError naming the status when the answer is not 2xx.
 */
async function read(route: string, what: string): Promise<unknown> {
  return (await request(route, what)).json();
}

/**
 * The messages a search finds, newest first.
 *
 * @param query - The search, in Mailpit's syntax, such as `to:<address>`.
 * @throws MailpitStatusError when the answer is not 2xx.
 */
export async function searchMessages(query: string): Promise<Array<MailpitMessageSummary>> {
  const data = await read(`search?query=${encodeURIComponent(query)}&limit=${SEARCH_LIMIT}`, 'a search');
  return (data as { messages?: Array<MailpitMessageSummary> | null }).messages ?? [];
}

/**
 * One message, read whole.
 *
 * @param id - The message's id.
 * @throws MailpitStatusError when the answer is not 2xx.
 */
export async function readMessage(id: string): Promise<MailpitMessage> {
  return (await read(`message/${id}`, 'a message read')) as MailpitMessage;
}

/**
 * The headers of one message: each header's name and its values.
 *
 * @param id - The message's id.
 * @throws MailpitStatusError when the answer is not 2xx.
 */
export async function messageHeaders(id: string): Promise<Record<string, Array<string>>> {
  return (await read(`message/${id}/headers`, 'a header read')) as Record<string, Array<string>>;
}

/**
 * Deletes messages.
 *
 * @param ids - The messages' ids. With none nothing is asked, because the catcher reads an empty list as every message.
 * @throws MailpitStatusError when the answer is not 2xx.
 */
export async function deleteMessages(ids: Array<string>): Promise<void> {
  if (ids.length === 0) return;
  await request('messages', 'a deletion', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ IDs: ids })
  });
}
