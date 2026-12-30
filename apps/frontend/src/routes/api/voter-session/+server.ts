import { json } from '@sveltejs/kit';
import { COOKIE } from '#lib/cookies/index.ts';
import { constants } from '#lib/server/constants.ts';
import { isSameOriginRequest } from '#lib/server/http/sameOriginJson.ts';
import { countVoterSession } from '#lib/server/voterSession.ts';
import { isSignedVisit, signVisit } from '#lib/server/voterSessionKeys.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * Let a browser in to the project's questions and results, and count it once until it is closed.
 *
 * A visit that was let in is remembered in a session cookie that holds the project's id, signed by this server, and nothing about the visitor. The visitor's address is never read. While `IDENTITY_CALLBACK_SERVER_SECRET` is unset no visit is counted and no cookie is set.
 *
 * @returns `{ admitted }`, false when the project has had all the visits it may have; 403 for a request from another site and 404 for one that names no project.
 */
export async function POST({ cookies, fetch, locals, request, url }: RequestEvent): Promise<Response> {
  if (!isSameOriginRequest(request.headers, url.origin)) return new Response(null, { status: 403 });
  const { projectId } = locals;
  if (projectId === undefined) return new Response(null, { status: 404 });
  const secret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
  if (secret && isSignedVisit(secret, cookies.get(COOKIE.voterSession), projectId)) return json({ admitted: true });

  const admitted = await countVoterSession({ fetch, locals, projectId });
  if (admitted && secret)
    cookies.set(COOKIE.voterSession, signVisit(secret, projectId), { path: '/', httpOnly: true, sameSite: 'lax' });
  return json({ admitted });
}
