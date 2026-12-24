/**
 * POST /api/admin/[<project>/]jobs/single/[jobId]/abort Request a cooperative abort for a specific job
 */
import { json } from '@sveltejs/kit';
import { adminJobEndpoint } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { RequestHandler } from './$types';

type AbortSingleResponse = { message: string; jobId: string } | { error: string };

/**
 * Set the job's row to `aborting`. The task running the job reads that on its next write and stops at its next abort check. Answers 404 when the project has no running job with the id.
 */
export const POST: RequestHandler = adminJobEndpoint(
  'single/abort',
  'Failed to request abort',
  async ({ params }, writer) => {
    const { jobId } = params;
    if (!jobId) {
      return json({ error: 'Job ID is required' } as AbortSingleResponse, { status: 400 });
    }

    const requested = await writer.requestJobAbort(jobId);
    if (!requested) return json({ error: 'No running job with this id' } as AbortSingleResponse, { status: 404 });

    // Fire-and-forget: UI will observe 'aborting' → 'aborted' via polling
    return json({ message: 'Abort requested', jobId } as AbortSingleResponse, { status: 202 });
  }
);
