import { adminRpcFailure } from '#lib/server/admin/actionFailures.ts';
import type { SUPPORT_COMMANDS } from '#lib/commands/admin/support.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const LOG_PREFIX = '[Admin App support]';

/**
 * The Commands on the requests people send through the support form. The database decides each request on its own.
 *
 * - `resolveTickets`: `{ type: 'resolved', results }`, one result per request.
 * - `deleteTickets`: `{ type: 'deleted', count }`.
 * - `setSupportNotices`: `{ type: 'saved' }`.
 *
 * Any of them can also answer a 400, a 403 or a 500 with `{ type: 'error', error }`.
 */
export const supportCommands = {
  resolveTickets: async ({ writer }, { tickets, status, note }) => {
    const outcome = await writer.resolveSupportTickets(tickets, status, note || undefined);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'resolveSupportTickets');
    return { type: 'resolved' as const, results: outcome.results };
  },

  deleteTickets: async ({ writer }, { ids }) => {
    const outcome = await writer.deleteSupportTickets(ids);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'deleteSupportTickets');
    return { type: 'deleted' as const, count: outcome.deleted };
  },

  setSupportNotices: async ({ writer }, { wanted }) => {
    const outcome = await writer.setAdminContactOptIn(wanted);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'setAdminContactOptIn');
    return { type: 'saved' as const };
  }
} satisfies CommandHandlers<typeof SUPPORT_COMMANDS, AdminCommandContext>;
