/**
 * Load one page of the Admin App's support queue from the address bar, and act on its tickets.
 *
 * The load reads `url.searchParams` on purpose: the status, the category, the search, the page and the opened ticket are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made. `admin_support_tickets` refuses a caller without `feedback.read` on its own, which the page shows as a read that failed. The page carries `may_resolve` (the caller holds `feedback.manage`) and the caller's own contact opt-in, as the database answered them. It never returns any part of the session.
 *
 * Every action opens with the admin gate, before the form is read; each field is then validated and bounded, and the database decides each ticket on its own:
 *
 * - `resolve` takes `items`, a JSON list of 1 to 50 `{ id, version }`, a `status` and an optional `note` of at most 2,000 characters, and answers `{ type: 'done', results }`, one result per item;
 * - `remove` takes `ids`, a JSON list of 1 to 50 ticket ids, and answers `{ type: 'done', deleted }`;
 * - `optIn` takes `optIn`, `true` or `false`, and answers `{ type: 'done', optedIn }`.
 *
 * Each answers `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 */

import { SUPPORT_TICKET_STATUSES } from '@openvaa/app-shared';
import { z } from 'zod';
import { parseSupportQuery } from '#lib/admin/support/listQuery.ts';
import { createAdminWriter, SUPPORT_TICKETS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { adminRpcFailure, badInput } from '#lib/server/admin/actionFailures.ts';
import { jsonFieldOf } from '#lib/server/admin/formFields.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { CANONICAL_UUID } from '#lib/utils/uuid.ts';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App support]';

/** The longest resolution note the action passes on, in characters, the database's own cap. */
const NOTE_MAX_LENGTH = 2000;

/** The longest JSON field the actions read, in characters: far above a page's worth of items, far below what would strain the parse. */
const MAX_FIELD_LENGTH = 64 * 1024;

const TicketIdSchema = z.string().regex(CANONICAL_UUID);

/** The tickets one resolve posts: 1 to a page's worth, each with the version it was listed at. */
const ResolveItemsSchema = z
  .array(z.strictObject({ id: TicketIdSchema, version: z.string().min(1).max(100) }))
  .min(1)
  .max(SUPPORT_TICKETS_PAGE_SIZE);

/** The tickets one delete posts: 1 to a page's worth. */
const DeleteIdsSchema = z.array(TicketIdSchema).min(1).max(SUPPORT_TICKETS_PAGE_SIZE);

export async function load({ fetch, locals, parent, url }) {
  const query = parseSupportQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listSupportTickets(query);
  if (outcome.type !== 'success') return { query, page: null, error: true };
  return { query, page: outcome.page, error: false };
}

export const actions = {
  resolve: adminFormAction(async (_event, form, writer) => {
    const items = jsonFieldOf(form.get('items'), ResolveItemsSchema, MAX_FIELD_LENGTH);
    const status = SUPPORT_TICKET_STATUSES.find((candidate) => candidate === form.get('status'));
    const noteField = form.get('note') ?? '';
    if (!items || !status || typeof noteField !== 'string' || noteField.length > NOTE_MAX_LENGTH) return badInput();
    const note = noteField.trim() || undefined;

    const outcome = await writer.resolveSupportTickets(items, status, note);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'resolveSupportTickets');
    return { type: 'done' as const, results: outcome.results };
  }),

  remove: adminFormAction(async (_event, form, writer) => {
    const ids = jsonFieldOf(form.get('ids'), DeleteIdsSchema, MAX_FIELD_LENGTH);
    if (!ids) return badInput();

    const outcome = await writer.deleteSupportTickets(ids);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'deleteSupportTickets');
    return { type: 'done' as const, deleted: outcome.deleted };
  }),

  optIn: adminFormAction(async (_event, form, writer) => {
    const field = form.get('optIn');
    if (field !== 'true' && field !== 'false') return badInput();
    const optedIn = field === 'true';

    const outcome = await writer.setAdminContactOptIn(optedIn);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'setAdminContactOptIn');
    return { type: 'done' as const, optedIn };
  })
} satisfies Actions;
