import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createSessionWriter } from '#lib/api/sessionWriter.ts';
import { withdrawLogoutDeadline } from '#lib/server/auth/logoutDeadline.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';

/**
 * Server-side logout endpoint.
 *
 * Signs out on the request's own client, so that the httpOnly session cookies are cleared on this response. A sign-out in the browser alone cannot remove them.
 *
 * The scope is deliberately local: this clears the session on this device only and leaves the user's other sessions alone.
 *
 * Before the sign-out, `withdrawLogoutDeadline` expires every count of the logout modal the request carries, so that no count a closed tab left can end a session this browser signs in later; a sign-out that then fails is answered as below.
 *
 * A failed sign-out is answered with status 502 and a failure. The auth client may or may not have removed the session by then: it has when the auth service's answer is what failed, and has not when the session could not be read to begin with. So a caller must not take the user for signed out.
 *
 * The answer carries no `Clear-Site-Data`: Chrome holds a response with `"cache"` back until it has gone through its whole cache, which can take over half a minute, and the page waits for the answer. Back shows no signed-in page without it, because `securityHeadersHandle` sends every page of the signed-in apps with `no-store`.
 *
 * @returns A json `Response` with a `DataApiActionResult`.
 */
export async function POST(event: RequestEvent): Promise<Response> {
  withdrawLogoutDeadline(event);
  const { error } = await createSessionWriter(event).signOut();
  if (error) {
    log.error(`[auth/logout] sign-out failed: ${error.name}`);
    return json({ ok: false, type: 'failure' } as DataApiActionResult, { status: 502 });
  }
  return json({ ok: true, type: 'success' } as DataApiActionResult);
}
