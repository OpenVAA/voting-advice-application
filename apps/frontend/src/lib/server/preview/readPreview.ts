import { log } from '@openvaa/app-shared';
import { SUPABASE_COOKIE_PREFIX } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { ADMIN_GRANTS, hasAnyGrant } from '#lib/auth/index.ts';
import { adminAppHost, adminAppHref } from '#lib/server/project/appOrigins.ts';
import type { ServerLoadEvent } from '@sveltejs/kit';
import type { Preview } from '#lib/preview/preview.ts';

/**
 * Whether the request's visitor may see the project's apps while the public may not.
 *
 * A request with no project, or with no session cookie, is answered without a read. Otherwise the caller's grants on the project are read, and for a caller with a grant that opens the Admin App, whether the Voter App is open to everybody. The database decides what such a caller reads; this only tells the pages why they are shown.
 *
 * @param event - The request.
 * @returns The preview, or `null` for everybody else and when a read failed, which is logged.
 */
export async function readPreview({
  cookies,
  fetch,
  locals,
  untrack,
  url
}: Pick<ServerLoadEvent, 'cookies' | 'fetch' | 'locals' | 'untrack' | 'url'>): Promise<Preview> {
  if (locals.projectId === undefined) return null;
  if (!cookies.getAll().some(({ name }) => name.startsWith(SUPABASE_COOKIE_PREFIX))) return null;
  try {
    const writer = createDataWriter({ fetch, locals });
    if (!hasAnyGrant(await writer.getProjectGrants(), ADMIN_GRANTS)) return null;
    return {
      by: 'grant',
      voterAppOpen: await writer.isOpenForVoters(),
      adminHref: adminAppHref(adminAppHost({ url, locals, untrack }), {
        route: 'AdminAppHome',
        locale: locals.currentLocale
      })
    };
  } catch (e) {
    log.error('Whether the visitor previews the project could not be read.', { err: e });
    return null;
  }
}
