/**
 * The window server pageview counts are held in until its hour ends.
 *
 * Counts are aggregated by key and released only at the window's boundary or at shutdown, every event stamped with the window's start and handed over in key order. Neither the time a provider receives an event nor the time a log line is written can then say when within the hour a page was loaded. See phase 211.
 *
 * The window is bounded: a new key beyond the key cap is dropped and only the number of drops is logged.
 */
import { log } from '@openvaa/app-shared';
import { PAGEVIEW_TIME_WINDOW_MS } from '$lib/analytics/constants';
import type { AnalyticsEvent } from '$lib/analytics/analyticsEvent.type';
import type { PageviewKey } from './serverPageview';

/** The most distinct keys one window holds when not given a cap. */
const DEFAULT_MAX_KEYS = 10_000;

/** The most events handed to `capture` in one call when not given a slice size. */
const DEFAULT_SLICE_SIZE = 100;

/**
 * Schedule `callback` once after `delayMs`. The timer must not keep the process alive.
 *
 * @returns A function that cancels the timer.
 */
export type SetTimer = (callback: () => void, delayMs: number) => () => void;

/** A window of pageview counts. */
export type PageviewWindow = {
  /** Count one pageview in the current window, first releasing a window whose hour has already ended. */
  add(key: PageviewKey): void;
  /** Release the current window now, as at shutdown, and cancel its timer. The promise always resolves. */
  release(): Promise<void>;
  /** Cancel the boundary timer. The counts stay until the next `release`. */
  stop(): void;
};

/** The counts of one window. */
type OpenWindow = {
  start: number;
  counts: Map<string, { key: PageviewKey; count: number }>;
  dropped: number;
  cancelTimer?: () => void;
};

/**
 * Create a window of pageview counts in front of a provider's `capture`.
 *
 * @param options.capture - Where released events go; the provider's `capture`.
 * @param options.now - The clock in epoch milliseconds.
 * @param options.windowMs - The window's length; one hour by default.
 * @param options.setTimer - Schedules the boundary release.
 * @param options.maxKeys - The most distinct keys held; default 10 000.
 * @param options.sliceSize - The most events per `capture` call; default 100.
 * @returns The window.
 */
export function createPageviewWindow({
  capture,
  now,
  windowMs = PAGEVIEW_TIME_WINDOW_MS,
  setTimer,
  maxKeys = DEFAULT_MAX_KEYS,
  sliceSize = DEFAULT_SLICE_SIZE
}: {
  capture: (events: ReadonlyArray<AnalyticsEvent>) => Promise<void>;
  now: () => number;
  windowMs?: number;
  setTimer: SetTimer;
  maxKeys?: number;
  sliceSize?: number;
}): PageviewWindow {
  const slice = Math.max(1, Math.floor(sliceSize));
  let current: OpenWindow | undefined;

  function take(): OpenWindow | undefined {
    const taken = current;
    current = undefined;
    taken?.cancelTimer?.();
    return taken;
  }

  async function send(taken: OpenWindow | undefined): Promise<void> {
    if (!taken) return;
    if (taken.dropped > 0) {
      // The count only: a dropped key is never described.
      log.debug('Analytics pageview window was full and dropped counts', { dropped: taken.dropped });
    }
    const events = new Array<AnalyticsEvent>();
    const ordered = [...taken.counts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (const [, { key, count }] of ordered) {
      for (let i = 0; i < count; i++) {
        events.push({
          name: 'pageview',
          app: key.app,
          time: taken.start,
          attributes: { routeId: key.routeId, locale: key.locale, params: { ...key.params } }
        });
      }
    }
    for (let start = 0; start < events.length; start += slice) {
      try {
        await capture(events.slice(start, start + slice));
      } catch {
        // A provider is not meant to reject; one that does loses this slice and the rest are still sent.
      }
    }
  }

  function add(key: PageviewKey): void {
    const time = now();
    const start = Math.floor(time / windowMs) * windowMs;
    if (current && current.start !== start) void send(take());
    if (!current) {
      const opened: OpenWindow = { start, counts: new Map(), dropped: 0 };
      opened.cancelTimer = setTimer(
        () => {
          if (current === opened) void send(take());
        },
        start + windowMs - time
      );
      current = opened;
    }
    const serialized = serializeKey(key);
    const entry = current.counts.get(serialized);
    if (entry) entry.count++;
    else if (current.counts.size < maxKeys) current.counts.set(serialized, { key, count: 1 });
    else current.dropped++;
  }

  return {
    add,
    release: () => send(take()),
    stop: () => {
      current?.cancelTimer?.();
      if (current) current.cancelTimer = undefined;
    }
  };
}

/**
 * A deterministic string for a key, with its parameters sorted by name.
 *
 * @param key - The key.
 */
function serializeKey({ app, routeId, locale, params }: PageviewKey): string {
  const sortedParams = Object.keys(params)
    .sort()
    .map((name) => [name, params[name]]);
  return JSON.stringify([app, routeId, locale, sortedParams]);
}
