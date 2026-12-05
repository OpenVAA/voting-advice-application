/**
 * Load one page of the Admin App's pending-tasks queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the kind, the election, the search and the page are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; `admin_pending_tasks` refuses a caller without `project.edit_entities` on its own as well, which the page shows as a read that failed.
 *
 * The load returns the parsed query, the page and whether the caller may resolve the tasks, as the database answered it, or no page and `error` when the queue could not be read. A caller who may resolve also gets the project's parties and alliances, which a link or a merge chooses from; `parents` is null otherwise, or when either list could not be read. It never returns any part of the session.
 *
 * The `apply` action takes a list of nomination actions, a bulk selection's or a single row's, as JSON in its `actions` field. It opens with the admin gate, before the form is read; the list is then validated and bounded, and every action is decided by the database on its own. A call that recorded notices is followed by the mail of its batch, whose failure is reported but undoes nothing. It answers:
 *
 * - `{ type: 'done', results, noticeFailed }`, one result per action in its order;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 */

import { log, NominationActionsSchema } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { parsePendingTasksQuery, writerQueryOf } from '#lib/admin/pendingTasks/queueQuery.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import type { NominationActionResult, ParentEntity } from '@openvaa/app-shared';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App pending tasks]';

/** The longest `actions` field the action reads, in characters: far above a page's worth of actions, far below what would strain the parse. */
const MAX_ACTIONS_LENGTH = 512 * 1024;

/** The parties and alliances a link or a merge chooses from. */
export type ParentLists = { organization: Array<ParentEntity>; alliance: Array<ParentEntity> };

export async function load({ fetch, locals, parent, url }) {
  const query = parsePendingTasksQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: false, parents: null, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listPendingTasks(writerQueryOf(query));
  if (outcome.type !== 'ok') return { query, page: null, mayResolve: false, parents: null, error: true };
  const mayResolve = outcome.page.may_resolve;

  let parents: ParentLists | null = null;
  if (mayResolve) {
    const [organization, alliance] = await Promise.all([
      writer.listParentEntities('organization'),
      writer.listParentEntities('alliance')
    ]);
    if (organization.type === 'ok' && alliance.type === 'ok')
      parents = { organization: organization.entities, alliance: alliance.entities };
  }
  return { query, page: outcome.page, mayResolve, parents, error: false };
}

export const actions = {
  apply: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const field = form.get('actions');
    if (typeof field !== 'string' || field.length > MAX_ACTIONS_LENGTH) return badInput();
    const parsed = NominationActionsSchema.safeParse(jsonOf(field));
    if (!parsed.success) return badInput();

    const writer = createAdminWriter({ fetch: event.fetch, locals: event.locals });
    const outcome = await writer.nominationActions(parsed.data);
    switch (outcome.type) {
      case 'forbidden':
        return fail(403, { type: 'error' as const, error: 'Administrator access required' });
      case 'bad-input':
        return badInput();
      case 'failure':
        return internalError('nominationActions');
      case 'done': {
        const noticeFailed = outcome.batchId === null ? false : !(await mailed(writer, outcome.batchId));
        const results: Array<NominationActionResult> = outcome.results;
        return { type: 'done' as const, results, noticeFailed };
      }
    }
  }
} satisfies Actions;

/** Mail a batch's outcomes. Whether every mail was accepted; a failure is logged and reported, never thrown. */
async function mailed(writer: ReturnType<typeof createAdminWriter>, batchId: string): Promise<boolean> {
  try {
    const outcome = await writer.notifyOutcome(batchId);
    if (outcome.type === 'sent' && outcome.failed === 0) return true;
  } catch {
    // Reported below as a failed mail; the resolution has landed either way.
  }
  log.warn(`${LOG_PREFIX} The outcome mail did not go out to every recipient.`, { call: 'notifyOutcome' });
  return false;
}

/** The parsed JSON of a field, or undefined when it is none. */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function badInput() {
  return fail(400, { type: 'error' as const, error: 'Invalid input' });
}

function internalError(call: string) {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return fail(500, { type: 'error' as const, error: 'Internal server error' });
}
