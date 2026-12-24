import { json } from '@sveltejs/kit';
import { adminJobEndpoint } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { RequestHandler } from './$types';

type AbortAllResponse =
  | {
      message: string;
      targetedJobs: number;
      abortRequestedFor: number;
    }
  | { error: string };

/**
 * POST /api/admin/[<project>/]jobs/abort-all Ask every running job of the project to stop.
 *
 * Each `running` row is set to `aborting`; the task running the job reads that on its next write and stops at its next abort check. `targetedJobs` counts the project's live jobs, `abortRequestedFor` those this request set to `aborting`.
 */
export const POST: RequestHandler = adminJobEndpoint(
  'abort-all',
  'Failed to abort all jobs',
  async (_event, writer) => {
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
  }
);
