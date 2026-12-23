/**
 * GET /api/admin/[<project>/]jobs/single/[jobId]/progress Get progress and status for a specific job
 */

import { json } from '@sveltejs/kit';
import { adminJobEndpoint } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';
import type { RequestHandler } from './$types';

type JobProgressResponse = JobInfo | { error: string };

export const GET: RequestHandler = adminJobEndpoint(
  'single/progress',
  'Failed to get job progress',
  async ({ params }, writer) => {
    const { jobId } = params;

    if (!jobId) {
      return json({ error: 'Job ID is required' } as JobProgressResponse, { status: 400 });
    }

    const job = await writer.getJobRecord(jobId);

    if (!job) {
      return json({ error: 'Job not found' } as JobProgressResponse, { status: 404 });
    }

    return json(job as JobProgressResponse);
  }
);

/**
 * The result returned by /api/admin/[<project>/]jobs/single/[jobId]/progress
 */
export type JobProgressResult = JobProgressResponse;
