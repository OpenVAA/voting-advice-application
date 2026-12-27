/** What the pages of the mass mails load. Each function takes the admin writer of the request, whose project is the adapter's. */

import { error } from '@sveltejs/kit';
import { serializeContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { pagePermission } from '#lib/admin/features.ts';
import { MAILING_QUERY } from '#lib/admin/mailings/mailingQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { contestantFiltersOf, MAILINGS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { mayRead } from './collectionPages';
import type { Mailing, MailingSummary } from '@openvaa/app-shared';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** The writer's reads of mailings. */
export type MailingWriter = Pick<AdminWriter, 'listMailings' | 'getMailing' | 'getProjectSettings'>;

/** What the list page loads. `rows` is null when nothing was read, `error` true when the read failed. */
export type MailingListData = {
  page: number;
  rows: Array<MailingSummary> | null;
  total: number;
  pageCount: number;
  error: boolean;
};

/** What the page of one mailing loads. `search`: the address part of the contestant list that shows its group, for a group that a search describes. `paused`: the mailing is under way, but the project is suspended or archived, which keeps it from being sent. */
export type MailingData = { mailing: Mailing; search: string | null; paused: boolean };

/** Load one page of the list. */
export async function loadMailings(
  writer: MailingWriter,
  access: PageAccess,
  params: URLSearchParams
): Promise<MailingListData> {
  const { page } = MAILING_QUERY.parse(params);
  const none = { page, rows: null, total: 0, pageCount: 1 };
  if (!mayRead(access, pagePermission('AdminAppMailings'))) return { ...none, error: false };
  const outcome = await writer.listMailings(page);
  if (outcome.type === 'failure') return { ...none, error: true };
  const { rows, total } = outcome.list;
  return { page, rows, total, pageCount: pageCount(total, MAILINGS_PAGE_SIZE), error: false };
}

/**
 * Load one mailing.
 * @returns The mailing, or null when nothing was read.
 * @throws A 403 without the permission, a 404 for a mailing the project does not have, a 500 for a failed read.
 */
export async function loadMailing(writer: MailingWriter, access: PageAccess, id: string): Promise<MailingData | null> {
  if (!mayRead(access, pagePermission('AdminAppMailings'))) return null;
  const outcome = await writer.getMailing(id);
  if (outcome.type === 'not-found') error(404, t('error.404'));
  if (outcome.type === 'failure') error(500, t('error.500'));
  const { mailing } = outcome;
  const { group } = mailing;
  const project = mailing.status === 'sending' ? await writer.getProjectSettings() : null;
  if (project?.type === 'failure') error(500, t('error.500'));
  return {
    mailing,
    paused: project !== null && project.project.status !== 'active',
    search:
      'ids' in group
        ? null
        : serializeContestantListQuery({
            tab: mailing.entity_type,
            page: 1,
            filters: contestantFiltersOf(group.filters),
            ...(group.query && { q: group.query })
          })
  };
}
