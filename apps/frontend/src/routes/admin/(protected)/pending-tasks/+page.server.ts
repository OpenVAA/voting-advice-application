/**
 * Load one page of the Admin App's pending-tasks queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the kind, the election, the search and the page are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; `admin_pending_tasks` refuses a caller without `project.edit_entities` on its own as well, which the page shows as a read that failed.
 *
 * The load returns the parsed query, the page and which rows the caller may resolve, as the database answered it: the nomination rows and the name changes each by their own permission. It returns no page, no rights and `error` when the queue could not be read. The parties and alliances a link or a merge chooses from are the layout's `parents`, which a change of the query does not read again. It never returns any part of the session.
 *
 * The `apply` action takes a list of nomination actions, a bulk selection's or a single row's, as JSON in its `actions` field. It opens with the admin gate, before the form is read; the list is then validated and bounded, and every action is decided by the database on its own. A call that recorded notices is followed by the mail of its batch, whose failure is reported but undoes nothing. It answers:
 *
 * - `{ type: 'done', results, noticeFailed }`, one result per action in its order;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 *
 * The `uploadPartyImage` action uploads the logo of a party the create dialog has just created. It opens with the same gate, before the form is read; the party's id must be a uuid, its version present and the file an accepted image. The entity type is always organization, and the write is guarded by the version, so a party written since is refused. It answers `{ type: 'saved', version }`, or `fail(400 | 401 | 403 | 409 | 500, { type: 'error', error })`.
 */

import { NominationActionsSchema } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { isAcceptedImage } from '#lib/admin/imageUpload.ts';
import { parsePendingTasksQuery } from '#lib/admin/pendingTasks/listQuery.ts';
import { NO_RESOLVE_RIGHTS, resolveRightsOf } from '#lib/admin/pendingTasks/resolveRights.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { mailNominationOutcome } from '#lib/server/admin/mailNominationOutcome.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { NominationActionResult } from '@openvaa/app-shared';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App pending tasks]';

/** The longest `actions` field the action reads, in characters: far above a page's worth of actions, far below what would strain the parse. */
const MAX_ACTIONS_LENGTH = 512 * 1024;

export async function load({ fetch, locals, parent, url }) {
  const query = parsePendingTasksQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listPendingTasks(query);
  if (outcome.type !== 'success') return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: true };
  return { query, page: outcome.page, mayResolve: resolveRightsOf(outcome.page), error: false };
}

export const actions = {
  apply: adminFormAction(async (_event, form, writer) => {
    const field = form.get('actions');
    if (typeof field !== 'string' || field.length > MAX_ACTIONS_LENGTH) return badInput();
    const parsed = NominationActionsSchema.safeParse(jsonOf(field));
    if (!parsed.success) return badInput();

    const outcome = await writer.nominationActions(parsed.data);
    switch (outcome.type) {
      case 'forbidden':
        return forbidden();
      case 'invalid':
        return badInput();
      case 'failure':
        return internalError(LOG_PREFIX, 'nominationActions');
      case 'success': {
        const noticeFailed =
          outcome.batchId === null ? false : !(await mailNominationOutcome(writer, outcome.batchId, LOG_PREFIX));
        const results: Array<NominationActionResult> = outcome.results;
        return { type: 'done' as const, results, noticeFailed };
      }
    }
  }),

  uploadPartyImage: adminFormAction(async (_event, form, writer) => {
    const id = form.get('id');
    const expectedVersion = versionOf(form);
    const file = form.get('image');
    if (!isCanonicalUuid(id) || !expectedVersion || !isAcceptedImage(file)) return badInput();

    const outcome = await writer.uploadEntityImage('organization', id, file, expectedVersion);
    switch (outcome.type) {
      case 'saved':
        return { type: 'saved' as const, version: outcome.version };
      case 'changed':
        return fail(409, { type: 'error' as const, error: 'Changed since read' });
      case 'forbidden':
        return forbidden();
      case 'failure':
        return internalError(LOG_PREFIX, 'uploadEntityImage');
    }
  })
} satisfies Actions;

/** The parsed JSON of a field, or undefined when it is none. */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
