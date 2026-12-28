/**
 * The notice of a new support ticket, as the flow of `_shared/claimedNotice.ts` sends it: what is read from the claim, and the reporter's address as the Reply-To only when it is verified.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest. `index.ts` wires the effects.
 */

import { renderSupportTicketNotice } from './ticketNotice.ts';
import { handleNotice } from '../_shared/claimedNotice.ts';
import { isPlainObject } from '../_shared/guards.ts';
import type { NoticeAnswer, NoticeDeps, NoticeKind } from '../_shared/claimedNotice.ts';
import type { SupportTicketNoticeTicket } from './ticketNotice.ts';

/** What the notice says: the ticket, and how many earlier ones wait without a notice. */
interface TicketNotice {
  id: string;
  waiting: number;
  ticket: SupportTicketNoticeTicket;
}

const TICKET_NOTICE: NoticeKind<TicketNotice> = {
  key: 'ticket_id',
  mail: 'supportTicketNotice',
  read: ticketNoticeOf,
  render: ({ id, ticket, waiting }, { locale, appName, projectUrl }) =>
    renderSupportTicketNotice({ locale, appName, ticket, waiting, link: `${projectUrl}/support?ticket=${id}` }),
  replyTo: ({ ticket }) => (ticket.reply_verified && ticket.reply_email ? ticket.reply_email : null)
};

/**
 * Answer one request with {@link handleNotice}.
 *
 * @param readBody - Reads the request's body as JSON
 * @param deps - The request's effects
 */
export function handleNotify(readBody: () => Promise<unknown>, deps: NoticeDeps): Promise<NoticeAnswer> {
  return handleNotice(readBody, deps, TICKET_NOTICE);
}

/** The notice read from the claim's answer, or null when the answer is out of shape. */
function ticketNoticeOf({ waiting, ticket }: Record<string, unknown>): TicketNotice | null {
  if (!isPlainObject(ticket) || typeof ticket.id !== 'string') return null;
  if (typeof ticket.reference !== 'string' || typeof ticket.message !== 'string') return null;
  return {
    id: ticket.id,
    waiting: typeof waiting === 'number' && Number.isInteger(waiting) && waiting > 0 ? waiting : 0,
    ticket: {
      reference: ticket.reference,
      category: typeof ticket.category === 'string' ? ticket.category : 'other',
      message: ticket.message,
      reply_email: textOrNull(ticket.reply_email),
      reply_verified: ticket.reply_verified === true,
      app: textOrNull(ticket.app),
      route_id: textOrNull(ticket.route_id),
      locale: textOrNull(ticket.locale),
      build: textOrNull(ticket.build),
      entity_type: textOrNull(ticket.entity_type),
      entity_id: textOrNull(ticket.entity_id)
    }
  };
}

/** A non-empty string as it is, else null. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}
