import { json } from '@sveltejs/kit';
import { getActiveJobs, requestAbort } from '#lib/server/admin/jobs/jobStore.ts';
import { requireVerifiedAdmin } from '#lib/server/admin/requireVerifiedAdmin.ts';

type AbortAllResponse =
  | {
      message: string;
      targetedJobs: number;
      abortRequestedFor: number;
    }
  | { error: string };

export async function POST({ fetch, locals, request }) {
  // TODO: Consider checking the user role with claims in the server hook when the route matches /api/admin
  const denied = await requireVerifiedAdmin({ fetch, locals });
  if (denied) return denied;

  try {
    // Body is optional
    let reason: string | undefined;
    try {
      const body = (await request.json()) as { reason?: string };
      if (body && typeof body.reason === 'string') reason = body.reason;
    } catch {
      // ignore invalid/empty body
    }

    // Collect current active jobs to target (both running and aborting)
    const active = getActiveJobs();
    const targets = active.filter((j) => j.status === 'running' || j.status === 'aborting');
    const targetIds = targets.map((j) => j.id);

    // Request abort for jobs that are still running
    let requested = 0;
    for (const job of targets) {
      if (job.status === 'running') {
        requestAbort(job.id, reason ?? 'Admin-initiated emergency cleanup');
        requested++;
      }
    }

    // Fire-and-forget: UI will observe 'aborting' → 'aborted' via polling
    return json(
      {
        message: 'Abort requested for all running jobs',
        targetedJobs: targetIds.length,
        abortRequestedFor: requested
      } as AbortAllResponse,
      { status: 202 }
    );
  } catch (error) {
    console.error('Error aborting all jobs:', error);
    return json({ error: 'Failed to abort all jobs' } as AbortAllResponse, { status: 500 });
  }
}
