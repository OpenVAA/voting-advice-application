/** What the page of the official nomination list loads. The list itself stays in the browser. */

import { error } from '@sveltejs/kit';
import { pagePermission } from '#lib/admin/features.ts';
import { t } from '#lib/i18n/index.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { OfficialListData } from '@openvaa/app-shared';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** The writer's read of an official list's page. */
export type OfficialListWriter = Pick<AdminWriter, 'getOfficialListData'>;

/** What the page loads. `mayConfirm` is false for a caller who may not confirm nominations, and `list` null when nothing was read or the project has no election. */
export type OfficialListPageData = { mayConfirm: boolean; list: OfficialListData | null };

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
