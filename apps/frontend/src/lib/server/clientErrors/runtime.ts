/**
 * The client error runtime of this server process: the one token bucket, built once, and the handler the client error endpoint calls.
 *
 * This is the only module of client error reporting that touches the process's own error stream. The bucket is shared by every request the process serves and keyed by nothing, because a per-visitor key would need the client's address.
 */
import { CLIENT_ERROR_BUCKET_CAPACITY, CLIENT_ERROR_REFILL_PER_SECOND } from '#lib/clientErrors/clientErrorReport.ts';
import { enqueueClientErrorEvents } from '#lib/server/analytics/runtime.ts';
import { requestStamp } from '#lib/server/analytics/stamp.ts';
import { version } from '$app/env';
import { handleClientError } from './handler';
import { createTokenBucket } from './rateLimit';
import { toExceptionEvent } from './toExceptionEvent';
import type { ClientErrorStatus } from './handler';

const limiter = createTokenBucket({
  capacity: CLIENT_ERROR_BUCKET_CAPACITY,
  refillPerSecond: CLIENT_ERROR_REFILL_PER_SECOND
});

/**
 * Judge one client error report with the handler, write it to the process's error stream, and hand its event, stamped with the project and host asked for on this request, to the analytics queue, which keeps it only on a deployment that forwards client errors.
 *
 * @param request - The incoming request; its body is read by the handler, never before.
 * @param origin - The server's own origin.
 * @returns The status the endpoint answers with.
 */
export async function handleClientErrorRequest(request: Request, origin: string): Promise<ClientErrorStatus> {
  return handleClientError(
    { request, origin },
    {
      limiter,
      write: (line) => {
        process.stderr.write(line);
      },
      build: version,
      forward: (record) => {
        const event = toExceptionEvent(record, requestStamp(origin));
        if (event) enqueueClientErrorEvents([event]);
      }
    }
  );
}
