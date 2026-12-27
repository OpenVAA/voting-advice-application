import { log } from '@openvaa/app-shared';
import { invokeWithEdgeRuntimeRetry } from '#lib/api/adapters/supabase/utils/edgeRuntimeRefusal.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { constants } from '#lib/server/constants.ts';

/** How long a visit waits to be counted before it is let in uncounted. */
const COUNT_TIMEOUT_MS = 2500;

/** Whether this process has said that it counts no visits. */
let saidUncounted = false;

/**
 * Count one visit to the request's project through the `voter-session` Edge Function, which answers this server alone, and ask whether it may go on.
 *
 * A signed-in caller who may read the project's entities works on it and is not counted. While `IDENTITY_CALLBACK_SERVER_SECRET` is unset no visit is counted, which is logged once.
 *
 * Never rejects: a call that fails or takes longer than {@link COUNT_TIMEOUT_MS} is logged and lets the visit in.
 * @returns `false` when the project has had all the visits it may have.
 */
export async function countVoterSession({
  fetch,
  locals,
  projectId
}: {
  fetch: typeof globalThis.fetch;
  locals: App.Locals;
  projectId: string;
}): Promise<boolean> {
  const secret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
  if (!secret) {
    if (!saidUncounted) log.warn('Visits are not counted: IDENTITY_CALLBACK_SERVER_SECRET is unset');
    saidUncounted = true;
    return true;
  }
  try {
    const { user } = await locals.safeGetSession();
    if (user && (await createAdminWriter({ fetch, locals }).callerMayOnProject('project.read_entities'))) return true;

    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      locals.supabase.functions.invoke('voter-session', {
        // The function's `SERVER_CREDENTIAL_HEADER`.
        headers: { 'x-identity-callback-secret': secret },
        body: { project_id: projectId },
        timeout: COUNT_TIMEOUT_MS
      })
    );
    if (error) throw error;
    return (data as { admitted?: unknown } | null)?.admitted !== false;
  } catch (e) {
    log.error('The visit could not be counted', { reason: e instanceof Error ? e.message : String(e) });
    return true;
  }
}
