import { log } from '@openvaa/app-shared';
import { SUPABASE_COOKIE_PREFIX } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { ADMIN_GRANTS, hasAnyGrant } from '#lib/auth/index.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { PREVIEW_SECRET_PATTERN } from '#lib/preview/preview.ts';
import { adminAppHost, adminAppHref } from '#lib/server/project/appOrigins.ts';
import type { ServerLoadEvent } from '@sveltejs/kit';
import type { AppPreview } from '#lib/preview/preview.ts';

/**
 * Whether the request's visitor may see the project's apps while the public may not.
 *
 * A request with no project, or with neither a session cookie nor a preview link's, is answered without a read. With a session the caller's grants on the project are read, and for a caller with a grant that opens the Admin App, whether the Voter App is open to everybody. Any other request that carries a preview link's secret is asked whether the link works. The database decides what such a caller reads; this only tells the pages why they are shown.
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
}: Pick<ServerLoadEvent, 'cookies' | 'fetch' | 'locals' | 'untrack' | 'url'>): Promise<AppPreview | null> {
  if (locals.projectId === undefined) return null;
  const all = cookies.getAll();
  const hasSession = all.some(({ name }) => name.startsWith(SUPABASE_COOKIE_PREFIX));
  const hasLink = all.some(({ name, value }) => name === COOKIE.preview && PREVIEW_SECRET_PATTERN.test(value));
  if (!hasSession && !hasLink) return null;
  try {
    const writer = createDataWriter({ fetch, locals });
    if (hasSession && hasAnyGrant(await writer.getProjectGrants(), ADMIN_GRANTS)) {
      return {
        by: 'grant',
        voterAppOpenWithoutPreview: await writer.isOpenWithoutPreview(),
        adminHref: adminAppHref(adminAppHost({ url, locals, untrack }), {
          route: 'AdminAppHome',
          locale: locals.currentLocale
        })
      };
    }
    if (hasLink && (await writer.previewsByLink()))
      return { by: 'link', voterAppOpenWithoutPreview: await writer.isOpenWithoutPreview() };
    return null;
  } catch (e) {
    log.error('Whether the visitor previews the project could not be read.', { err: e });
    return null;
  }
}
