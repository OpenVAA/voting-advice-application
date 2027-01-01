/**
 * # The preview entry
 *
 * Where the Admin App sends an administrator who opens the project's apps while the public may not. A caller with a session goes on to the Voter App, which the root load opens for a caller who administers or edits the project. A caller with none is asked to sign in first and comes back here: on the Contestant App's sign-in page where administrators sign in on a project's own host, otherwise on the Admin App's.
 *
 * Tested in `server.test.ts`.
 */

import { redirect } from '@sveltejs/kit';
import { buildRoute, PREVIEW_REDIRECT_TARGET } from '#lib/routes/index.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { RequestEvent } from './$types';

/**
 * Redirect a caller to the Voter App, or to sign in first.
 * @param event - The request.
 */
export async function GET({ locals }: RequestEvent): Promise<never> {
  const locale = locals.currentLocale;
  const { session } = await locals.safeGetSession();
  if (session) redirect(303, buildRoute({ route: 'Home', locale }));
  const route = projectResolution().mode === 'host' ? 'ContestantAppLoginEmail' : 'AdminAppLogin';
  redirect(303, `${buildRoute({ route, locale })}?redirectTo=${PREVIEW_REDIRECT_TARGET}`);
}
