/**
 * What the page of the official nomination list does on the server: reads what a list is compared with, asks whom its identifiers name and writes the administrator's choices. The list itself stays in the browser; its identifiers pass through `match`, which neither logs nor answers one.
 *
 * - `matchListIdentifiers`: `{ type: 'matched', matches, unidentified }`.
 * - `applyList`: `{ type: 'applied', written, created }`, or `fail(422, { type: 'refused', index, reason })` when a change kept its batch from being written.
 *
 * Either can also answer a 400, a 403 or a 500 with `{ type: 'error', error }`.
 */

import {
  OFFICIAL_LIST_MAX_CHANGES,
  OFFICIAL_LIST_MAX_ROWS,
  OFFICIAL_LIST_MAX_VALUE_LENGTH,
  OfficialListChangeSchema,
  PERSONAL_IDENTIFIER_KINDS
} from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import { pagePermission } from '#lib/admin/features.ts';
import { t } from '#lib/i18n/index.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { adminRpcFailure, badInput } from './actionFailures';
import { jsonFieldOf } from './formFields';
import type { OfficialListData } from '@openvaa/app-shared';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** The writer's methods over an official list. */
export type OfficialListWriter = Pick<AdminWriter, 'getOfficialListData' | 'matchIdentifiers' | 'applyOfficialList'>;

/** What the page loads. `mayConfirm` is false for a caller who may not confirm nominations, and `list` null when nothing was read or the project has no election. */
export type OfficialListPageData = { mayConfirm: boolean; list: OfficialListData | null };

const LOG_PREFIX = '[Admin App official list]';

const KindSchema = z.enum(PERSONAL_IDENTIFIER_KINDS);
const ValuesSchema = z.array(z.string().max(OFFICIAL_LIST_MAX_VALUE_LENGTH)).max(OFFICIAL_LIST_MAX_ROWS);
const ChangesSchema = z.array(OfficialListChangeSchema).min(1).max(OFFICIAL_LIST_MAX_CHANGES);

/**
 * Load what a list is compared with.
 * @throws A 404 for an election the project does not have, a 500 for a failed read.
 */
export async function loadOfficialList(
  writer: OfficialListWriter,
  { admitted, permissions }: PageAccess,
  params: URLSearchParams
): Promise<OfficialListPageData> {
  if (!admitted || (permissions && !permissions.includes(pagePermission('AdminAppOfficialList'))))
    return { mayConfirm: false, list: null };
  const election = params.get('election') ?? undefined;
  if (election && !isCanonicalUuid(election)) error(404, t('error.404'));
  const outcome = await writer.getOfficialListData(election);
  if (outcome.type === 'failure') error(500, t('error.500'));
  if (outcome.type === 'not-found' && election) error(404, t('error.404'));
  return { mayConfirm: true, list: outcome.type === 'success' ? outcome.data : null };
}

/** Ask whom the posted `values`, a JSON list of the posted `kind`, name. The posted `election` is the one whose date an age among birth dates is counted on. */
export async function matchListIdentifiers(writer: OfficialListWriter, form: FormData) {
  const kind = KindSchema.safeParse(form.get('kind'));
  const values = jsonFieldOf(form.get('values'), ValuesSchema);
  const election = form.get('election');
  if (!kind.success || !values || (election !== null && !(typeof election === 'string' && isCanonicalUuid(election))))
    return badInput();
  const outcome = await writer.matchIdentifiers(kind.data, values, election ?? undefined);
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'matchIdentifiers');
  const { matches, unidentified } = outcome;
  return { type: 'matched' as const, matches, unidentified };
}

/** Write the posted `changes`, a JSON list, all or none. */
export async function applyList(writer: OfficialListWriter, form: FormData) {
  const changes = jsonFieldOf(form.get('changes'), ChangesSchema);
  if (!changes) return badInput();
  const outcome = await writer.applyOfficialList(changes);
  if (outcome.type === 'success')
    return { type: 'applied' as const, written: outcome.written, created: outcome.created };
  if (outcome.type === 'refused')
    return fail(422, { type: 'refused' as const, index: outcome.index, reason: outcome.reason });
  return adminRpcFailure(outcome, LOG_PREFIX, 'applyOfficialList');
}
