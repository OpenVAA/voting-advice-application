/**
 * The analytics runtime of this server process: the one provider and the one queue, built once from the resolved configuration, the handler the usage endpoint calls, and the enqueue the client error runtime hands its events to.
 *
 * This is the only analytics module that touches the process's own output stream and the global `fetch`; the provider and the queue take them from here. With provider `none` nothing is built at all, so no timer runs and no shutdown listener is attached.
 */
import { analyticsConfig } from './env';
import { projectAnalytics } from './projectAnalytics';
import { createProvider } from './providers';
import { createQueue, registerShutdownFlush } from './queue';
import { relay } from './relay';
import { requestStamp } from './stamp';
import type { AnalyticsEvent, ExceptionEvent } from '#lib/analytics/analyticsEvent.type.ts';

/** Puts events in the queue without waiting and returns how many were kept. */
type Enqueue = (events: ReadonlyArray<AnalyticsEvent>) => number;

/**
 * Build the process's provider and queue, and attach the queue's shutdown flush to the server's shutdown.
 *
 * @returns The queue's `enqueue`, or one that keeps nothing when the provider is `none`.
 */
function createEnqueue(): Enqueue {
  if (analyticsConfig.provider === 'none') return () => 0;
  const provider = createProvider(analyticsConfig, {
    fetch: globalThis.fetch.bind(globalThis),
    write: (line) => {
      process.stdout.write(line);
    },
    randomId: () => crypto.randomUUID()
  });
  const queue = createQueue({ provider, flushIntervalMs: analyticsConfig.flushIntervalMs });
  registerShutdownFlush(queue);
  return queue.enqueue;
}

const enqueue = createEnqueue();

/**
 * Put client error events in the analytics queue without waiting, when the provider is `posthog`, and return how many were kept. It accepts the `$exception` event only.
 *
 * With any other provider it keeps nothing: with `none` there is no queue, and with `log` the log provider would write a second line for an error the client error handler has already written as one line on the error stream.
 */
export const enqueueClientErrorEvents: (events: ReadonlyArray<ExceptionEvent>) => number =
  analyticsConfig.provider === 'posthog' ? enqueue : () => 0;

/**
 * Judge one usage request with the relay and queue what it carries, stamped with the request's project and host, under that project's stored analytics settings.
 *
 * @param request - The incoming request; its body is read by the relay, never before.
 * @param origin - The server's own origin.
 * @param projectId - The request's project, `locals.projectId`; a request with none is dropped by the relay.
 * @returns The status the endpoint answers with.
 */
export async function handleUsageRequest(
  request: Request,
  origin: string,
  projectId: string | undefined
): Promise<number> {
  return relay(
    { request, origin, stamp: requestStamp(projectId, origin) },
    { config: analyticsConfig, enqueue, settingsFor: projectAnalytics.settingsFor }
  );
}
