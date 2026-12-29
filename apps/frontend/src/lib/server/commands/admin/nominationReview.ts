import { fail } from '@sveltejs/kit';
import { adminRpcFailure } from '#lib/server/admin/actionFailures.ts';
import { mailNominationOutcome } from '#lib/server/admin/mailNominationOutcome.ts';
import type { NOMINATION_REVIEW_COMMANDS } from '#lib/commands/admin/nominationReview.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const TASKS_LOG_PREFIX = '[Admin App pending tasks]';
const LIST_LOG_PREFIX = '[Admin App official list]';

/**
 * The Commands that settle nominations.
 *
 * - `resolvePendingTasks`: `{ type: 'done', results, noticeFailed }`, one result per action in its order, each decided by the database on its own. The people concerned are mailed; `noticeFailed` tells that a mail did not go out, which undoes nothing.
 * - `matchIdentifiers`: `{ type: 'matched', matches, unidentified }`. An identifier is neither logged nor answered.
 * - `applyOfficialList`: `{ type: 'applied', written, created }`, or `fail(422, { type: 'refused', index, reason })` for the change that kept them all from being written.
 *
 * Any of them can also answer a 400, a 403 or a 500 with `{ type: 'error', error }`.
 */
export const nominationReviewCommands = {
  resolvePendingTasks: async ({ writer }, { actions }) => {
    const outcome = await writer.applyNominationActions(actions);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, TASKS_LOG_PREFIX, 'applyNominationActions');
    const { batchId, results } = outcome;
    const noticeFailed = batchId !== null && !(await mailNominationOutcome(writer, batchId, TASKS_LOG_PREFIX));
    return { type: 'done' as const, results, noticeFailed };
  },

  matchIdentifiers: async ({ writer }, { kind, values, electionId }) => {
    const outcome = await writer.matchIdentifiers(kind, values, electionId);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LIST_LOG_PREFIX, 'matchIdentifiers');
    const { matches, unidentified } = outcome;
    return { type: 'matched' as const, matches, unidentified };
  },

  applyOfficialList: async ({ writer }, { changes }) => {
    const outcome = await writer.applyOfficialList(changes);
    if (outcome.type === 'success')
      return { type: 'applied' as const, written: outcome.written, created: outcome.created };
    if (outcome.type === 'refused')
      return fail(422, { type: 'refused' as const, index: outcome.index, reason: outcome.reason });
    return adminRpcFailure(outcome, LIST_LOG_PREFIX, 'applyOfficialList');
  }
} satisfies CommandHandlers<typeof NOMINATION_REVIEW_COMMANDS, AdminCommandContext>;
