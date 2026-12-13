/**
 * The bounded in-memory queue between the relay and the provider.
 *
 * The relay puts events in and returns at once; the queue hands them to the provider later, on its own timer, so no request ever waits for a provider. The queue has a cap: while a provider is slow or down, events beyond the cap are dropped and only their number is reported, so a flood cannot grow the server's memory without bound.
 *
 * A flush takes its slices from the queue one at a time, so the events it has not yet sent stay queued. A timer tick is skipped while the timer's previous flush is still running, so a provider that hangs holds at most one slice besides the queue: the events held never exceed the cap plus the batch size.
 *
 * ## Shutdown
 *
 * `registerShutdownFlush` flushes the whole queue once when the process emits `sveltekit:shutdown`: everything still queued, including what a running timer flush has not yet sent, goes to the provider in one `capture` call, so the shutdown makes one forward. The cap bounds that call. adapter-node emits the event before the process exits; the Vite dev server does not, so in development whatever is still queued when the server stops is lost.
 */
import { log } from '@openvaa/app-shared';
import { SHUTDOWN_EVENT } from '#lib/server/shutdown/shutdownLog.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { SignalTarget } from '#lib/server/shutdown/shutdownLog.ts';
import type { AnalyticsProvider } from './providers';

/** The most events the queue holds when not given a cap. */
const DEFAULT_MAX_SIZE = 1000;

/** The most events handed to the provider in one call when not given a batch size. */
const DEFAULT_BATCH_SIZE = 100;

/** A bounded queue of events waiting for the provider. */
export type EventQueue = {
  /**
   * Add events without waiting for anything. Events beyond the cap are dropped.
   *
   * @param events - The events to add, in order.
   * @returns How many of them were kept.
   */
  enqueue(events: ReadonlyArray<AnalyticsEvent>): number;
  /** Hand the events queued when it starts to the provider, in slices of the batch size, one `capture` call after another. The promise always resolves. */
  flush(): Promise<void>;
  /** Hand every queued event to the provider in one `capture` call, whatever the batch size. The promise always resolves. */
  flushAll(): Promise<void>;
  /** How many events are waiting. */
  size(): number;
  /** Stop the timer. Queued events stay until the next `flush`. */
  stop(): void;
};

/**
 * Create a queue in front of a provider, with its own flush timer. Each call makes a new queue that shares nothing with any other.
 *
 * The timer does not keep the process alive. A tick is skipped while the timer's previous flush is still running, which bounds the events held to the cap plus one slice; a `flush` or `flushAll` called directly runs regardless.
 *
 * @param options.provider - Where the queued events go.
 * @param options.maxSize - The most events held at once; default 1000.
 * @param options.batchSize - The most events per `capture` call of a `flush`; default 100. A `flushAll` is not sliced.
 * @param options.flushIntervalMs - How often the queue flushes on its own, in milliseconds.
 * @returns The queue.
 */
export function createQueue({
  provider,
  maxSize = DEFAULT_MAX_SIZE,
  batchSize = DEFAULT_BATCH_SIZE,
  flushIntervalMs
}: {
  provider: AnalyticsProvider;
  maxSize?: number;
  batchSize?: number;
  flushIntervalMs: number;
}): EventQueue {
  const pending = new Array<AnalyticsEvent>();
  const sliceSize = Math.max(1, Math.floor(batchSize));
  let dropped = 0;

  function enqueue(events: ReadonlyArray<AnalyticsEvent>): number {
    const room = Math.max(0, maxSize - pending.length);
    const kept = Math.min(room, events.length);
    for (let i = 0; i < kept; i++) pending.push(events[i]);
    dropped += events.length - kept;
    return kept;
  }

  function reportDropped(): void {
    if (dropped === 0) return;
    // The count only: a dropped event is never described.
    log.warn('Analytics queue was full and dropped events', { dropped });
    dropped = 0;
  }

  async function send(events: ReadonlyArray<AnalyticsEvent>): Promise<void> {
    try {
      await provider.capture(events);
    } catch {
      // A provider is not meant to reject; one that does loses these events and the rest are still sent.
    }
  }

  async function flush(): Promise<void> {
    reportDropped();
    let remaining = pending.length;
    while (remaining > 0) {
      const slice = pending.splice(0, Math.min(sliceSize, remaining));
      // A `flushAll` has taken the rest.
      if (slice.length === 0) return;
      remaining -= slice.length;
      await send(slice);
    }
  }

  async function flushAll(): Promise<void> {
    reportDropped();
    const taken = pending.splice(0, pending.length);
    if (taken.length > 0) await send(taken);
  }

  let inFlight: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (inFlight) return;
    inFlight = flush().finally(() => {
      inFlight = undefined;
    });
  }, flushIntervalMs);
  timer.unref();

  return {
    enqueue,
    flush,
    flushAll,
    size: () => pending.length,
    stop: () => clearInterval(timer)
  };
}

/**
 * Flush the whole queue once, in one `capture` call, and stop its timer, when the target emits `sveltekit:shutdown`.
 *
 * @param queue - The queue to flush.
 * @param target - What emits the event; the process by default.
 */
export function registerShutdownFlush(queue: EventQueue, target: Pick<SignalTarget, 'once'> = process): void {
  target.once(SHUTDOWN_EVENT, () => {
    queue.stop();
    void queue.flushAll();
  });
}
