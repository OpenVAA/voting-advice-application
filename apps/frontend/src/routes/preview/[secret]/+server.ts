/**
 * # A preview link
 *
 * Where a preview link leads: the address an administrator gives to somebody with no account, to show them the project's Voter App while the public may not open it. A link that works is counted as opened once and its secret is kept in a cookie until the link runs out; the requests of the visit carry it to the database, which lets them read the project as if it were open. Any other address of this shape leads to the Voter App as everybody sees it.
 *
 * Tested in `server.test.ts`.
 */

import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { PREVIEW_SECRET_PATTERN } from '#lib/preview/preview.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { RequestEvent } from './$types';

/**
 * Open the link and redirect to the Voter App.
 * @param event - The request.
 */
export async function GET({ cookies, fetch, locals, params, url }: RequestEvent): Promise<never> {
  const { secret } = params;
  if (locals.projectId !== undefined && PREVIEW_SECRET_PATTERN.test(secret)) {
    let expires: Date | null = null;
    try {
      expires = await createDataWriter({ fetch, locals }).openPreviewLink(secret);
    } catch (e) {
      log.error('A preview link could not be opened.', { err: e });
    }
    if (expires) {
      // Scripts read the cookie: the browser's own requests to the database carry the secret too.
      cookies.set(COOKIE.preview, secret, {
        path: '/',
        expires,
        httpOnly: false,
        sameSite: 'lax',
        secure: url.protocol === 'https:'
      });
    }
  }
  redirect(303, buildRoute({ route: 'Home', locale: locals.currentLocale }));
}
