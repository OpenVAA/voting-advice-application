import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireAdminIdentity } from './requireAdminIdentity';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The ENDPOINT presentation of {@link requireAdminIdentity}: the same decision, a different rejection.
 *
 * This is one of exactly two wrappers over the shared decision, and the only thing it contains is the shape of the refusal. Its sibling `requireAdminAction` returns a SvelteKit action failure for the Admin App's form actions; this one returns a JSON `Response` for the five `/api/admin/[[project=uuid]]/jobs/**` endpoints. Neither re-derives what "admin" means.
 *
 * ## What moved, and what did not
 *
 * The two-step check this helper used to perform inline — the verifying `safeGetSession()` round-trip, then the admin-role test — now lives in `requireAdminIdentity`, together with the reasoning that explains why reading a token is not verifying one. That argument belongs with the DECISION rather than with one of its two presentations, and it is why the extraction moved the docstring rather than deleting it with the body.
 *
 * NOTHING a caller can observe changed. The exported name, the parameter shape and both rejection statuses are unchanged: 401 carrying `{ error: 'Unauthorized' }` for a request with no session or one whose token fails verification, 403 carrying `{ error: 'Forbidden' }` for a verified caller without the admin role, and `undefined` for a verified admin. `requireAdminIdentity.test.ts` asserts all three, so a future change to the decision that loosened one of the five endpoints would redden here rather than ship.
 * @param source.fetch - The endpoint's request-scoped `fetch`.
 * @param source.locals - The endpoint's `event.locals`, carrying this request's client and `safeGetSession`.
 * @returns The `Response` the endpoint must return when the caller is rejected, or `undefined` when the caller is a verified admin.
 */
export async function requireVerifiedAdmin({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: App.Locals;
}): Promise<Response | undefined> {
  const verdict = await requireAdminIdentity({ fetch, locals });

  switch (verdict.outcome) {
    case 'unauthenticated':
      return json({ error: 'Unauthorized' }, { status: 401 });
    case 'forbidden':
      return json({ error: 'Forbidden' }, { status: 403 });
    case 'allowed':
      return undefined;
  }
}

/**
 * An admin job endpoint that runs {@link requireVerifiedAdmin} first, answers its refusal when there is one, and only then builds the request's admin writer for the handler. A handler that throws is logged under its route and answered with a 500 that names nothing internal.
 * @param route - The endpoint's name in the log record.
 * @param failure - The fixed text a 500 answers.
 * @param handler - The endpoint's body, given the event and the writer.
 * @returns The request handler.
 */
export function adminJobEndpoint<TEvent extends RequestEvent>(
  route: string,
  failure: string,
  handler: (event: TEvent, writer: ReturnType<typeof createAdminWriter>) => Promise<Response>
): (event: TEvent) => Promise<Response> {
  return async (event) => {
    const { fetch, locals } = event;
    const denied = await requireVerifiedAdmin({ fetch, locals });
    if (denied) return denied;
    try {
      return await handler(event, createAdminWriter({ fetch, locals }));
    } catch (err) {
      log.error('Admin job request failed', { route, err });
      return json({ error: failure }, { status: 500 });
    }
  };
}
