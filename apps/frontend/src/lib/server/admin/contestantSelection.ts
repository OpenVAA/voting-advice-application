/**
 * What the contestant list does with many contestants at once: find every one a search matches, make registration codes, and announce invitations.
 *
 * - `collectContestants`: `{ type: 'collected', ids }` for the posted `query`, the search part of a list's address; `fail(422, { type: 'refused', reason: 'too-many' })` for more than an announcement can name.
 * - `createCodes`: `{ type: 'codes', codes, contestants, projectName }` for the posted `ids`, with what names each contestant, or `fail(422, { type: 'refused', reason: 'mode' })` when the project does not allow registering with a code. The codes are told in this answer alone and are never logged.
 * - `getAudience`: `{ type: 'audience', audience }`, whom an announcement to the posted `ids` reaches.
 * - `announce`: `{ type: 'announced', recipients }`, how many addresses the announcement is being sent to, or `fail(422, { type: 'refused', reason })` with `empty`, `limit`, `changed` or `closed`. Posted again with the same `requestId`, it answers for the announcement already started.
 * - `writeMail`: `{ type: 'created', id }`, a new draft of a mass mail to the posted `ids`, or, for a posted `query`, to everyone that search finds until the mail is sent.
 *
 * Each answers 400 for a malformed form, 403 or 500.
 */

import {
  EXISTING_INVITATION_CHOICES,
  MAX_ANNOUNCED_ENTITIES,
  MAX_MAILING_IDS,
  SERVED_ENTITY_TYPES
} from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { CODES_BATCH_SIZE } from '#lib/admin/contestants/contestantTargets.ts';
import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { adminRpcFailure, badInput, internalError } from './actionFailures';
import { contestantAdminFailure } from './contestantLinks';
import { jsonFieldOf } from './formFields';
import { adminFormAction } from './requireAdminAction';
import type { ExistingInvitationChoice, ServedEntityType } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';

const LOG_PREFIX = '[Admin App contestants]';

/** The actions of the contestant list. */
export const contestantSelectionActions = {
  collectContestants: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const search = form.get('query');
    if (typeof search !== 'string') return badInput();
    const outcome = await writer.listContestantIds(parseContestantListQuery(new URLSearchParams(search)));
    if (outcome.type !== 'success') return internalError(LOG_PREFIX, 'collectContestants');
    if (outcome.ids.length > MAX_ANNOUNCED_ENTITIES)
      return fail(422, { type: 'refused' as const, reason: 'too-many' as const });
    return { type: 'collected' as const, ids: outcome.ids };
  }),

  createCodes: adminFormAction(async (_event: RequestEvent, form, writer) => {
    const selection = selectionOf(form, CODES_BATCH_SIZE);
    const existing = form.get('existing') as ExistingInvitationChoice;
    if (!selection || !EXISTING_INVITATION_CHOICES.includes(existing)) return badInput();
    // The names are read first: a code is told only once, so nothing may fail after the codes are made.
    const [names, projectName] = await Promise.all([
      writer.listContestantNames(selection.type, selection.ids),
      writer.getProjectName()
    ]);
    if (names.type !== 'success') return internalError(LOG_PREFIX, 'createCodes');
    const outcome = await writer.createCodes(selection.type, selection.ids, existing);
    if (outcome.type === 'mode') return fail(422, { type: 'refused' as const, reason: 'mode' as const });
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'createCodes');
    return { type: 'codes' as const, codes: outcome.codes, contestants: names.contestants, projectName };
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
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'announce');
    return { type: 'announced' as const, recipients: outcome.recipients };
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
