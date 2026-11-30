/**
 * The analytics runtime of this server process: the one provider, the one queue and the one pageview window, built once from the resolved configuration, the handler the usage endpoint calls and the handle that counts server-rendered pageviews.
 *
 * The queue carries what the relay keeps; the window holds the server's own pageview counts until the end of their hour. Both hand their events to the same provider, and both are released once more when the server shuts down.
 *
 * This is the only analytics module that touches the process's own output stream, the global `fetch` and the process timers; the provider, the queue and the window take them from here. With provider `none` nothing is built at all, so no timer runs, no shutdown listener is attached and the pageview handle only passes the request on.
 */
import { anonVoterAppOpenLookup } from '$lib/api/dataProvider';
import { SHUTDOWN_EVENT } from '$lib/server/shutdown/shutdownLog';
import { analyticsConfig } from './env';
import { createPageviewWindow } from './pageviewWindow';
import { createProvider } from './providers';
import { createQueue, registerShutdownFlush } from './queue';
import { relay } from './relay';
import { createServerPageviewHandle } from './serverPageview';
import { createVoterAppOpen } from './voterAppOpen';
import type { Handle } from '@sveltejs/kit';
import type { AnalyticsEvent } from '$lib/analytics/analyticsEvent.type';

/** Puts events in the queue without waiting and returns how many were kept. */
type Enqueue = (events: ReadonlyArray<AnalyticsEvent>) => number;

/** What the runtime exposes: the queue's `enqueue`, the voter-open check and the pageview handle. */
type Runtime = { enqueue: Enqueue; voterAppOpen: () => Promise<boolean>; pageviewHandle: Handle };

/**
 * Build the process's provider, queue and pageview window, and attach their release to the server's shutdown.
 *
 * @returns The queue's `enqueue`, the one cached voter-open check the relay and the counting handle share, and the counting handle; or an `enqueue` that keeps nothing, a check that answers closed and a pass-through handle when the provider is `none`.
 */
function createRuntime(): Runtime {
  if (analyticsConfig.provider === 'none')
    return {
      enqueue: () => 0,
      voterAppOpen: async () => false,
      pageviewHandle: ({ event, resolve }) => resolve(event)
    };
  const provider = createProvider(analyticsConfig, {
    fetch: globalThis.fetch.bind(globalThis),
    write: (line) => {
      process.stdout.write(line);
    },
    randomId: () => crypto.randomUUID()
  });
  const queue = createQueue({ provider, flushIntervalMs: analyticsConfig.flushIntervalMs });
  registerShutdownFlush(queue);
  const pageviewWindow = createPageviewWindow({
    capture: (events) => provider.capture(events),
    now: Date.now,
    setTimer: (callback, delayMs) => {
      const timer = setTimeout(callback, delayMs);
      timer.unref();
      return () => clearTimeout(timer);
    }
  });
  process.once(SHUTDOWN_EVENT, () => {
    void pageviewWindow.release();
  });
  const voterAppOpen = createVoterAppOpen({
    lookup: anonVoterAppOpenLookup({ fetch: globalThis.fetch.bind(globalThis) }),
    now: Date.now
  });
  const pageviewHandle = createServerPageviewHandle({
    active: () => analyticsConfig.provider !== 'none',
    voterAppOpen,
    add: pageviewWindow.add
  });
  return { enqueue: queue.enqueue, voterAppOpen, pageviewHandle };
}

const { enqueue, voterAppOpen, pageviewHandle } = createRuntime();

/**
 * Count a server-rendered pageview of any of the three apps. It must be the last handle of `hooks.server.ts`'s sequence; see `createServerPageviewHandle`.
 */
export const serverPageviewHandle: Handle = pageviewHandle;

/**
 * Judge one usage request with the relay and queue what it carries.
 *
 * @param request - The incoming request; its body is read by the relay, never before.
 * @param origin - The server's own origin.
 * @returns The status the endpoint answers with.
 */
export async function handleUsageRequest(request: Request, origin: string): Promise<number> {
  return relay({ request, origin }, { config: analyticsConfig, enqueue, voterAppOpen });
}
