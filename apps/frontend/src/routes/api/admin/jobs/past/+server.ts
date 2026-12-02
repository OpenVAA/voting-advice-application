import { json } from '@sveltejs/kit';
import qs from 'qs';
import { getPastJobs } from '#lib/server/admin/jobs/jobStore.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { JobInfo, PastJobStatus } from '#lib/server/admin/jobs/jobStore.type.ts';

type PastJobsResponse = Array<JobInfo> | { error: string };

/**
 * GET /api/admin/jobs/past Query params:
 * - jobType?: string
 * - statuses?: PastJobStatus[]  // array format
 * - startFrom?: ISO timestamp (delta mode)
 *
 * Returns: JobInfo[]
 */
export async function GET({ url, fetch, locals }) {
  const denied = await requireVerifiedAdmin({ fetch, locals });
  if (denied) return denied;

  try {
    const params = qs.parse(url.search.replace(/^\?/g, '')) as {
      jobType?: string | Array<string>;
      statuses?: string | Array<string>;
      startFrom?: string | Array<string>;
    };

    const jobType = (Array.isArray(params.jobType) ? params.jobType[0] : params.jobType) as AdminFeature | undefined;
    const statuses = Array.isArray(params.statuses) ? (params.statuses as Array<PastJobStatus>) : undefined;
    const startFromRaw = Array.isArray(params.startFrom) ? params.startFrom[0] : params.startFrom;
    const startFrom = parseStartFromParam(startFromRaw);

    // Get and filter jobs
    let jobs = getPastJobs();
    if (jobType) jobs = jobs.filter((j) => j.jobType === jobType);
    if (startFrom) jobs = jobs.filter((j) => j.endTime && new Date(j.endTime) > startFrom);
    if (statuses) jobs = jobs.filter((j) => statuses.includes(j.status as PastJobStatus));
    return json(jobs as PastJobsResponse);
  } catch (error) {
    console.error('Error getting past jobs:', error);
    return json({ error: 'Failed to get past jobs' } as PastJobsResponse, { status: 500 });
  }
}

/**
 * Parse `startFrom` value into a Date.
 */
function parseStartFromParam(raw?: string | null): Date | undefined {
  if (!raw) return undefined;
  const ts = new Date(raw);
  return Number.isNaN(ts.getTime()) ? undefined : ts;
}
