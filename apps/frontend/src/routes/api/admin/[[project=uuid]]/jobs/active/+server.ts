import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import qs from 'qs';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';

type ActiveJobsResponse = Array<JobInfo> | { error: string };

/**
 * GET /api/admin/jobs/active Query params:
 * - jobType?: string
 *
 * Returns: JobInfo[], the project's live (`running` or `aborting`) jobs, read from `admin_jobs`.
 */
export async function GET({ url, fetch, locals }) {
  const denied = await requireVerifiedAdmin({ fetch, locals });
  if (denied) return denied;

  try {
    const params = qs.parse(url.search.replace(/^\?/g, '')) as { jobType?: AdminFeature };
    const jobs = await createAdminWriter({ fetch, locals }).listJobRecords({ live: true, jobType: params.jobType });
    return json(jobs as ActiveJobsResponse);
  } catch (error) {
    log.error('Admin job request failed', { route: 'active', err: error });
    return json({ error: 'Failed to get active jobs' } as ActiveJobsResponse, { status: 500 });
  }
}
