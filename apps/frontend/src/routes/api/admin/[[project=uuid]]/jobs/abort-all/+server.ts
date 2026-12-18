import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';

type AbortAllResponse =
  | {
      message: string;
      targetedJobs: number;
      abortRequestedFor: number;
    }
  | { error: string };

/**
 * POST /api/admin/jobs/abort-all Ask every running job of the project to stop.
 *
 * Each `running` row is set to `aborting`; the task running the job reads that on its next write and stops at its next abort check. `targetedJobs` counts the project's live jobs, `abortRequestedFor` those this request set to `aborting`.
 */
export async function POST({ fetch, locals }) {
  const denied = await requireVerifiedAdmin({ fetch, locals });
  if (denied) return denied;

  try {
    const writer = createAdminWriter({ fetch, locals });
    const targeted = await writer.listJobRecords({ live: true });
    const requested = await writer.requestJobAbort();

    // Fire-and-forget: UI will observe 'aborting' → 'aborted' via polling
    return json(
      {
        message: 'Abort requested for all running jobs',
        targetedJobs: targeted.length,
        abortRequestedFor: requested
      } as AbortAllResponse,
      { status: 202 }
    );
  } catch (error) {
    log.error('Admin job request failed', { route: 'abort-all', err: error });
    return json({ error: 'Failed to abort all jobs' } as AbortAllResponse, { status: 500 });
  }
}
