import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireAdminIdentity } from './requireAdminIdentity';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The presentation of {@link requireAdminIdentity} for an endpoint: the refusal is a JSON `Response`, 401 for a request with no verified session and 403 for a verified caller without the admin role.
 *
 * Its sibling `requireAdminAction` answers the same decision to a Command and to a downstream's form action.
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
