import { sessionProjectionLoad } from '#lib/server/auth/accountLoads.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The Contestant App's outermost server load: the request's session as the apps' shared projection, and whether administrators sign in on this host to act as a contestant, which they do when the Admin App is served on another.
 * @param event - The request's locals.
 * @returns The projection and the flag.
 */
export async function load({ locals }: Pick<RequestEvent, 'locals'>) {
  return {
    ...(await sessionProjectionLoad({ locals })),
    adminsSignInHere: projectResolution().mode === 'host'
  };
}
