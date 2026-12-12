/**
 * Load one page of the Admin App's pending-tasks queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the kind, the election, the search and the page are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; `admin_pending_tasks` refuses a caller without `project.edit_entities` on its own as well, which the page shows as a read that failed.
 *
 * The load returns the parsed query, the page and which rows the caller may resolve, as the database answered it: the nomination rows and the name changes each by their own permission. It returns no page, no rights and `error` when the queue could not be read. A caller who may resolve the nomination rows also gets the project's parties and alliances, which a link or a merge chooses from; `parents` is null otherwise, or when either list could not be read. It never returns any part of the session.
 *
 * The `apply` action takes a list of nomination actions, a bulk selection's or a single row's, as JSON in its `actions` field. It opens with the admin gate, before the form is read; the list is then validated and bounded, and every action is decided by the database on its own. A call that recorded notices is followed by the mail of its batch, whose failure is reported but undoes nothing. It answers:
 *
 * - `{ type: 'done', results, noticeFailed }`, one result per action in its order;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 *
 * The `uploadPartyImage` action uploads the logo of a party the create dialog has just created. It opens with the same gate, before the form is read; the party's id must be a uuid, its version present and the file an accepted image. The entity type is always organization, and the write is guarded by the version, so a party written since is refused. It answers `{ type: 'saved', version }`, or `fail(400 | 401 | 403 | 409 | 500, { type: 'error', error })`.
 */

import { log, NominationActionsSchema } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { parsePendingTasksQuery, writerQueryOf } from '#lib/admin/pendingTasks/queueQuery.ts';
import { NO_RESOLVE_RIGHTS, resolveRightsOf } from '#lib/admin/pendingTasks/resolveRights.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { NominationActionResult, ParentEntity } from '@openvaa/app-shared';
import type { Actions } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App pending tasks]';

/** The longest `actions` field the action reads, in characters: far above a page's worth of actions, far below what would strain the parse. */
const MAX_ACTIONS_LENGTH = 512 * 1024;

/** The largest logo the upload accepts, in bytes. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The logo types the upload accepts. */
const IMAGE_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/** The parties and alliances a link or a merge chooses from. */
export type ParentLists = { organization: Array<ParentEntity>; alliance: Array<ParentEntity> };

export async function load({ fetch, locals, parent, url }) {
  const query = parsePendingTasksQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, parents: null, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listPendingTasks(writerQueryOf(query));
  if (outcome.type !== 'success')
    return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, parents: null, error: true };
  const mayResolve = resolveRightsOf(outcome.page);

  let parents: ParentLists | null = null;
  if (mayResolve.nominations) {
    const [organization, alliance] = await Promise.all([
      writer.listParentEntities('organization'),
      writer.listParentEntities('alliance')
    ]);
    if (organization.type === 'success' && alliance.type === 'success')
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
      case 'invalid':
        return badInput();
      case 'failure':
        return internalError('nominationActions');
      case 'success': {
        const noticeFailed = outcome.batchId === null ? false : !(await mailed(writer, outcome.batchId));
        const results: Array<NominationActionResult> = outcome.results;
        return { type: 'done' as const, results, noticeFailed };
      }
    }
  },

  uploadPartyImage: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const id = form.get('id');
    const expectedVersion = versionOf(form);
    const file = form.get('image');
    if (!isCanonicalUuid(id) || !expectedVersion || !isAcceptedImage(file)) return badInput();

    const writer = createAdminWriter({ fetch: event.fetch, locals: event.locals });
    const outcome = await writer.uploadEntityImage('organization', id, file, expectedVersion);
    switch (outcome.type) {
      case 'saved':
        return { type: 'saved' as const, version: outcome.version };
      case 'changed':
        return fail(409, { type: 'error' as const, error: 'Changed since read' });
      case 'forbidden':
        return fail(403, { type: 'error' as const, error: 'Administrator access required' });
      case 'failure':
        return internalError('uploadEntityImage');
    }
  }
} satisfies Actions;

/** The version the form was posted with, or null when absent or blank. */
function versionOf(form: FormData): string | null {
  const value = form.get('expectedVersion');
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** Whether a form value is an image file of an accepted type and size. */
function isAcceptedImage(value: FormDataEntryValue | null): value is File {
  return value instanceof File && IMAGE_TYPES.has(value.type) && value.size > 0 && value.size <= MAX_IMAGE_BYTES;
}

/** Mail a batch's outcomes. Whether every mail was accepted; a failure is logged and reported, never thrown. */
async function mailed(writer: ReturnType<typeof createAdminWriter>, batchId: string): Promise<boolean> {
  try {
    const outcome = await writer.notifyOutcome(batchId);
    if (outcome.type === 'success' && outcome.failed === 0) return true;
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
