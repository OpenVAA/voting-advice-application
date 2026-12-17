/**
 * POST /api/admin/jobs/[id]/abort Request a cooperative abort for a specific job
 */
import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';

type AbortSingleResponse = { message: string; jobId: string } | { error: string };

/**
 * Set the job's row to `aborting`. The task running the job reads that on its next write and stops at its next abort check. Answers 404 when the project has no running job with the id.
 */
export async function POST({ params, fetch, locals }) {
  const denied = await requireVerifiedAdmin({ fetch, locals });
  if (denied) return denied;

  try {
    const { jobId } = params;
    if (!jobId) {
      return json({ error: 'Job ID is required' } as AbortSingleResponse, { status: 400 });
    }

    const requested = await createAdminWriter({ fetch, locals }).requestJobAbort(jobId);
    if (!requested) return json({ error: 'No running job with this id' } as AbortSingleResponse, { status: 404 });

    // Fire-and-forget: UI will observe 'aborting' → 'aborted' via polling
    return json({ message: 'Abort requested', jobId } as AbortSingleResponse, { status: 202 });
  } catch (error) {
    log.error('Admin job request failed', { route: 'single/abort', err: error });
    return json({ error: 'Failed to request abort' } as AbortSingleResponse, { status: 500 });
  }
}
