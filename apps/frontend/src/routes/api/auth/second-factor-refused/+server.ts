import { json } from '@sveltejs/kit';
import { logSecurityEvent } from '#lib/auth/securityEvent.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';

/**
 * Records that the auth service refused a second-factor code.
 *
 * The browser checks the code with the auth service itself and posts here when the code is refused, so that the refusal is a `security-event` line beside the refused sign-ins. `?throttled` marks a refusal at the auth service's rate limit. A caller who is not signed in is answered 401 and nothing is recorded. The auth service's own log remains the full record: a caller who never posts here is still in it.
 *
 * @returns A json `Response` with a `DataApiActionResult`.
 */
export async function POST({ locals, url }: RequestEvent): Promise<Response> {
  const { user } = await locals.safeGetSession();
  if (!user) return json({ ok: false, type: 'failure' } as DataApiActionResult, { status: 401 });
  logSecurityEvent(
    url.searchParams.has('throttled') ? 'second-factor-throttled' : 'second-factor-failed',
    '[auth/second-factor]'
  );
  return json({ ok: true, type: 'success' } as DataApiActionResult);
}
