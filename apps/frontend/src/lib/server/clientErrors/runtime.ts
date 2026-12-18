/**
 * The client error runtime of this server process: the one token bucket, built once, and the handler the client error endpoint calls.
 *
 * This is the only module of client error reporting that touches the process's own error stream. The bucket is shared by every request the process serves and keyed by nothing, because a per-visitor key would need the client's address.
 *
 * A report's line is always written. Its event reaches the analytics queue only on a deployment that forwards client errors, provider `posthog`, only for a request that has a project, and only for a project whose stored analytics switch is on: the project's settings are read from the same memo the usage relay reads, after the answer, and a project whose settings have never been read gets no event.
 */
import { CLIENT_ERROR_BUCKET_CAPACITY, CLIENT_ERROR_REFILL_PER_SECOND } from '#lib/clientErrors/clientErrorReport.ts';
import { analyticsConfig } from '#lib/server/analytics/env.ts';
import { projectAnalytics } from '#lib/server/analytics/projectAnalytics.ts';
import { enqueueClientErrorEvents } from '#lib/server/analytics/runtime.ts';
import { requestStamp } from '#lib/server/analytics/stamp.ts';
import { version } from '$app/env';
import { handleClientError } from './handler';
import { createTokenBucket } from './rateLimit';
import { toExceptionEvent } from './toExceptionEvent';
import type { ExceptionEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { ClientErrorStatus } from './handler';

const limiter = createTokenBucket({
  capacity: CLIENT_ERROR_BUCKET_CAPACITY,
  refillPerSecond: CLIENT_ERROR_REFILL_PER_SECOND
});

/**
 * Judge one client error report with the handler, write it to the process's error stream naming the request's project, and hand its event, stamped with the request's project and host, to the analytics queue when the deployment forwards client errors, the request has a project and that project's analytics switch is on.
 *
 * @param request - The incoming request; its body is read by the handler, never before.
 * @param origin - The server's own origin.
 * @param projectId - The request's project, `locals.projectId`; a report of a request with none is written but never queued.
 * @returns The status the endpoint answers with.
 */
export async function handleClientErrorRequest(
  request: Request,
  origin: string,
  projectId: string | undefined
): Promise<ClientErrorStatus> {
  return handleClientError(
    { request, origin, projectId },
    {
      limiter,
      write: (line) => {
        process.stderr.write(line);
      },
      build: version,
      forward: (record) => {
        if (analyticsConfig.provider !== 'posthog') return;
        const stamp = requestStamp(projectId, origin);
        if (stamp.project === '') return;
        const event = toExceptionEvent(record, stamp);
        if (event) void enqueueWhenAnalyticsOn(event, stamp.project);
      }
    }
  );
}

/**
 * Queue a client error event when the project's stored analytics switch is on. The handler has answered by then; this never rejects.
 *
 * @param event - The report's event.
 * @param project - The project the request was stamped with.
 */
async function enqueueWhenAnalyticsOn(event: ExceptionEvent, project: string): Promise<void> {
  try {
    const settings = await projectAnalytics.settingsFor(project);
    if (settings === undefined || settings.enabled === false) return;
    enqueueClientErrorEvents([event]);
  } catch {
    // A failed forward is not logged: its error may quote the event.
  }
}
