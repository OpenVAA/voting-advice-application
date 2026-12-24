import { json } from '@sveltejs/kit';
import qs from 'qs';
import { adminJobEndpoint } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';
import type { RequestHandler } from './$types';

type ActiveJobsResponse = Array<JobInfo> | { error: string };

/**
 * GET /api/admin/[<project>/]jobs/active Query params:
 * - jobType?: string
 *
 * Returns: JobInfo[], the project's live (`running` or `aborting`) jobs, read from `admin_jobs`.
 */
export const GET: RequestHandler = adminJobEndpoint('active', 'Failed to get active jobs', async ({ url }, writer) => {
  const params = qs.parse(url.search.replace(/^\?/g, '')) as { jobType?: AdminFeature };
  const jobs = await writer.listJobRecords({ live: true, jobType: params.jobType });
  return json(jobs as ActiveJobsResponse);
});
