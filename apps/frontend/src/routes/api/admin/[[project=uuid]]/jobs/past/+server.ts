import { log } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import qs from 'qs';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { JobInfo, PastJobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';

type PastJobsResponse = Array<JobInfo> | { error: string };

/**
 * GET /api/admin/jobs/past Query params:
 * - jobType?: string
 * - statuses?: PastJobStatus[]  // array format
 * - startFrom?: ISO timestamp (delta mode: only jobs whose row was written after it)
 *
 * Returns: JobInfo[], the project's ended jobs, read from `admin_jobs`, newest first.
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

    const jobs = await createAdminWriter({ fetch, locals }).listJobRecords({
      live: false,
      jobType,
      statuses,
      updatedAfter: parseStartFromParam(startFromRaw)
    });
    return json(jobs as PastJobsResponse);
  } catch (error) {
    log.error('Admin job request failed', { route: 'past', err: error });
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
