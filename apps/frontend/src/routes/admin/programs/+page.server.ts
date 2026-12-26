import { error, fail, redirect } from '@sveltejs/kit';
import {
  answerProgramRequest,
  listConnectedPrograms,
  readProgramRequest,
  removeConnectedProgram
} from '#lib/api/connectedPrograms.ts';
import { ADMIN_GRANTS, hasAnyGrant, readSessionGrants } from '#lib/auth/index.ts';
import { t } from '#lib/i18n/index.ts';
import { buildRoute, loginRedirectTargetOf } from '#lib/routes/index.ts';
import { isSwitchedOn } from '#lib/server/envSwitch.ts';
import { env } from '#lib/server/privateEnv.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * # The programs that may act for an administrator
 *
 * With `authorization_id` in the address, as Supabase Auth's OAuth server opens it, the page asks whether the program that made the request may act for the signed-in user. Without it, the page lists the programs the user has allowed.
 *
 * The page answers 404 unless `CONNECTED_PROGRAMS` is `true`, its actions included. It is outside the protected pages because it concerns the user and no project. So it sends a visitor with no session to the login page itself, and turns away a user with no Admin App grant anywhere.
 */

export async function load({ locals, url, setHeaders }) {
  await requireAdministrator({ locals, url });
  // A page that asks for consent must not be shown inside another site's frame.
  setHeaders({ 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY' });

  const authorizationId = url.searchParams.get('authorization_id');
  if (!authorizationId)
    return { connectedPrograms: true as const, request: null, programs: (await listConnectedPrograms(locals)) ?? null };
  const request = await readProgramRequest(locals, authorizationId);
  if (request.type === 'answered') redirect(303, request.redirectUrl, { external: true });
  return { connectedPrograms: true as const, request, programs: null };
}

export const actions = {
  allow: (event: RequestEvent) => answer(event, true),
  deny: (event: RequestEvent) => answer(event, false),
  remove: async ({ locals, url, request }: RequestEvent) => {
    await requireAdministrator({ locals, url });
    const id = (await request.formData()).get('id');
    if (typeof id !== 'string' || !id) return fail(400, { removed: false });
    return (await removeConnectedProgram(locals, id)) ? { removed: true } : fail(500, { removed: false });
  }
};

/** Take the user's answer to the request the address names back to its program. */
async function answer({ locals, url }: RequestEvent, allow: boolean) {
  await requireAdministrator({ locals, url });
  const authorizationId = url.searchParams.get('authorization_id');
  const redirectUrl = authorizationId && (await answerProgramRequest(locals, authorizationId, allow));
  // The load then finds the request gone, and the page says so.
  if (!redirectUrl) return fail(410);
  redirect(303, redirectUrl, { external: true });
}

/** End the request unless the page is switched on and an administrator is signed in. */
async function requireAdministrator({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>): Promise<void> {
  if (!isSwitchedOn(env.CONNECTED_PROGRAMS)) error(404, t('error.404'));
  const { session } = await locals.safeGetSession();
  if (!session)
    redirect(
      303,
      buildRoute({ route: 'AdminAppLogin', locale: locals.currentLocale, redirectTo: loginRedirectTargetOf(url) })
    );
  if (!hasAnyGrant(readSessionGrants(session), ADMIN_GRANTS)) error(403, t('error.403'));
}
