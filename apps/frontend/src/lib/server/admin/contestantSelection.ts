/**
 * What the contestant list does with many contestants at once: find every one a search matches, make registration codes, and announce invitations.
 *
 * - `collectContestants`: `{ type: 'collected', contestants }` for the posted `query`, the search part of a list's address; `fail(422, { type: 'refused', reason: 'too-many' })` for more than an announcement can name.
 * - `createCodes`: `{ type: 'codes', codes, projectName }` for the posted `ids`. The codes are told in this answer alone and are never logged.
 * - `getAudience`: `{ type: 'audience', audience }`, whom an announcement to the posted `ids` reaches.
 * - `announce`: `{ type: 'announced', mailed, failed, more }`. It mails some of the recipients at a time: it is posted again with the same `requestId` while `more` is true, and nobody is mailed twice for one.
 * - `writeMail`: `{ type: 'created', id }`, a new draft of a mass mail to the posted `ids`, or, for a posted `query`, to everyone that search finds until the mail is sent.
 *
 * Each answers `fail(422, { type: 'refused', reason: 'mode' })` for a way of registering that the project does not allow, 400 for a malformed form, 403 or 500.
 */

import {
  EXISTING_INVITATION_CHOICES,
  MAX_ANNOUNCED_ENTITIES,
  MAX_MAILING_IDS,
  SERVED_ENTITY_TYPES
} from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { CODES_BATCH_SIZE, targetOf } from '#lib/admin/contestants/contestantTargets.ts';
import { contestantListPageCount, parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { adminRpcFailure, badInput, forbidden, internalError } from './actionFailures';
import { jsonFieldOf } from './formFields';
import { adminFormAction } from './requireAdminAction';
import type { ContestantListPage, ExistingInvitationChoice, ServedEntityType } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { ContestantTarget } from '#lib/admin/contestants/contestantTargets.ts';

const LOG_PREFIX = '[Admin App contestants]';

/** How many pages of the list are read at a time. */
const PAGES_AT_A_TIME = 5;

/** The actions of the contestant list. */
export const contestantSelectionActions = {
  collectContestants: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const search = form.get('query');
    if (typeof search !== 'string') return badInput();
    const query = parseContestantListQuery(new URLSearchParams(search));
    const locale = getLocale();
    async function read(page: number): Promise<ContestantListPage | null> {
      const outcome = await writer.listContestants({ ...query, page, locale });
      return outcome.type === 'success' ? outcome.page : null;
    }

    const first = await read(1);
    if (!first) return internalError(LOG_PREFIX, 'collectContestants');
    if (first.total > MAX_ANNOUNCED_ENTITIES)
      return fail(422, { type: 'refused' as const, reason: 'too-many' as const });
    const found = new Map<string, ContestantTarget>(first.rows.map((row) => [row.id, targetOf(row)]));
    const pageCount = contestantListPageCount(first.total);
    for (let page = 2; page <= pageCount; page += PAGES_AT_A_TIME) {
      const numbers = Array.from({ length: Math.min(PAGES_AT_A_TIME, pageCount - page + 1) }, (_, i) => page + i);
      for (const next of await Promise.all(numbers.map(read))) {
        if (!next) return internalError(LOG_PREFIX, 'collectContestants');
        for (const row of next.rows) found.set(row.id, targetOf(row));
      }
    }
    return { type: 'collected' as const, contestants: [...found.values()] };
  }),

  createCodes: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const selection = selectionOf(form, CODES_BATCH_SIZE);
    const existing = form.get('existing') as ExistingInvitationChoice;
    if (!selection || !EXISTING_INVITATION_CHOICES.includes(existing)) return badInput();
    const [outcome, projectName] = await Promise.all([
      writer.createCodes(selection.type, selection.ids, existing),
      writer.getProjectName()
    ]);
    if (outcome.type === 'mode') return fail(422, { type: 'refused' as const, reason: 'mode' as const });
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'createCodes');
    return { type: 'codes' as const, codes: outcome.codes, projectName };
  }),

  getAudience: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const selection = selectionOf(form, MAX_ANNOUNCED_ENTITIES);
    if (!selection) return badInput();
    const outcome = await writer.getInvitationAudience(selection.type, selection.ids);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'getAudience');
    return { type: 'audience' as const, audience: outcome.audience };
  }),

  announce: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const selection = selectionOf(form, MAX_ANNOUNCED_ENTITIES);
    const requestId = form.get('requestId');
    if (!selection || !isCanonicalUuid(requestId)) return badInput();
    const outcome = await writer.announceInvitations(selection.type, selection.ids, requestId);
    if (outcome.type !== 'success') {
      if (outcome.type === 'failure' && (outcome.status === 401 || outcome.status === 403)) return forbidden();
      return internalError(LOG_PREFIX, 'announce');
    }
    const { mailed, failed, more } = outcome;
    return { type: 'announced' as const, mailed, failed, more };
  }),

  writeMail: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const search = form.get('query');
    const query = typeof search === 'string' ? parseContestantListQuery(new URLSearchParams(search)) : null;
    const selection = query ? { type: query.tab, group: query } : selectionOf(form, MAX_MAILING_IDS);
    if (!selection) return badInput();
    const outcome = await writer.createMailing(selection.type, 'group' in selection ? selection.group : selection);
    if (outcome.type === 'success') return { type: 'created' as const, id: outcome.id };
    // A new draft has no earlier version and no row to miss.
    return adminRpcFailure(
      outcome.type === 'changed' || outcome.type === 'not-found' ? { type: 'failure' } : outcome,
      LOG_PREFIX,
      'writeMail'
    );
  })
};

/** The type and the different ids a form names, or null for none, for too many or for anything else. */
function selectionOf(form: FormData, max: number): { type: ServedEntityType; ids: Array<string> } | null {
  const type = form.get('entityType') as ServedEntityType;
  const ids = jsonFieldOf(form.get('ids'), z.array(z.string()).min(1).max(max));
  if (!SERVED_ENTITY_TYPES.includes(type) || !ids?.every(isCanonicalUuid)) return null;
  return { type, ids: [...new Set(ids)] };
}
