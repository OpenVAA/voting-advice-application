import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { forbidden } from './actionFailures';
import { requireAdminIdentity } from './requireAdminIdentity';
import type { ActionFailure, RequestEvent } from '@sveltejs/kit';

/**
 * The body of the refusals that every write of the Admin App shares, whichever Command or form action it is.
 */
export type AdminActionFailure = { type: 'error'; error: string };

/**
 * The presentation of {@link requireAdminIdentity} for a Command and for a form action.
 *
 * This is one of exactly two wrappers over the shared decision, and the only thing it contains is the shape of the refusal. Its sibling `requireVerifiedAdmin` returns a JSON `Response` for the `/api/admin/[[project=uuid]]/jobs/**` endpoints; this one returns a SvelteKit action failure, for every Command of the Admin App and for a downstream's form actions. Neither re-derives what "admin" means, which is what makes every call site say the same thing.
 *
 * ## Why the two statuses are the ones they are, and must stay split
 *
 * **401 for a missing or unverifiable session; 403 for a verified caller without the admin role.** The split is deliberate: no session yields 401, an authenticated non-admin yields 403, and a verified `project_admin` is admitted. Collapsing them would tell a logged-in candidate to log in, and would tell an unauthenticated caller that the resource exists and is merely closed to them.
 *
 * ## Why the gate comes before the write
 *
 * The Command that starts a job writes the job's `admin_jobs` row itself, so this gate, with the table's row-level security behind it, is what stands between a caller and the job's LLM spend. Refusing here answers an authorization failure as one, rather than as a database refusal reported as a server error, and does no work for a caller who may not.
 *
 * ## Order is the property, not presence
 *
 * Call this FIRST, before the payload or the form is read and before any writer is constructed. A gate placed after the writer call would let exactly the same work happen and would only change what is reported afterwards. `runAdminCommand` makes that order structural for a Command, and {@link adminFormAction} for a form action.
 * @param source.fetch - The request-scoped `fetch`.
 * @param source.locals - The request's `locals`, carrying this request's client and `safeGetSession`.
 * @returns The `ActionFailure` to answer when the caller is rejected, or `undefined` when the caller is a verified admin.
 */
export async function requireAdminAction({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: App.Locals;
}): Promise<ActionFailure<AdminActionFailure> | undefined> {
  const verdict = await requireAdminIdentity({ fetch, locals });

  switch (verdict.outcome) {
    case 'unauthenticated':
      return fail(401, { type: 'error', error: 'Authentication required' });
    case 'forbidden':
      return forbidden();
    case 'allowed':
      return undefined;
  }
}

/**
 * An Admin App form action that runs {@link requireAdminAction} first, answers its refusal when there is one, and only then reads the form and builds the request's admin writer for the handler.
 * @param handler - The action's body, given the event, the posted form and the writer.
 * @returns The form action.
 */
export function adminFormAction<TEvent extends RequestEvent, TResult>(
  handler: (event: TEvent, form: FormData, writer: ReturnType<typeof createAdminWriter>) => Promise<TResult>
): (event: TEvent) => Promise<TResult | ActionFailure<AdminActionFailure>> {
  return async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    return handler(event, form, createAdminWriter({ fetch: event.fetch, locals: event.locals }));
  };
}
