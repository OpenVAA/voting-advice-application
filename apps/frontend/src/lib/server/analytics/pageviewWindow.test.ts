/**
 * The hour window of server pageview counts: nothing leaves before the boundary, everything released carries the window start as its time, and the window is bounded.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { PAGEVIEW_TIME_WINDOW_MS } from '$lib/analytics/constants';
import { createPageviewWindow } from './pageviewWindow';
import type { AnalyticsEvent } from '$lib/analytics/analyticsEvent.type';
import type { PageviewKey } from './serverPageview';

const HOUR = PAGEVIEW_TIME_WINDOW_MS;
/** A clock reading 17 minutes and 3 seconds into an hour. */
const START = 1_700_000_000_000 - (1_700_000_000_000 % HOUR);
const INSIDE = START + 17 * 60 * 1000 + 3000;

const home: PageviewKey = { app: 'voter', routeId: '/(voters)', locale: 'en', params: {} };
const question: PageviewKey = {
  app: 'voter',
  routeId: '/(voters)/(located)/questions/[questionId]',
  locale: 'fi',
  params: { questionId: 'q-1' }
};

/** A window driven by a settable clock and a timer the test fires by hand. */
function harness(options: { maxKeys?: number; sliceSize?: number } = {}): {
  window: ReturnType<typeof createPageviewWindow>;
  batches: Array<Array<AnalyticsEvent>>;
  setNow(value: number): void;
  fire(): void;
  timers: Array<{ delayMs: number; cancelled: boolean }>;
} {
  let clock = INSIDE;
  const batches: Array<Array<AnalyticsEvent>> = [];
  const timers: Array<{ delayMs: number; cancelled: boolean; callback: () => void }> = [];
  const window = createPageviewWindow({
    capture: vi.fn((events: ReadonlyArray<AnalyticsEvent>) => {
      batches.push([...events]);
      return Promise.resolve();
    }),
    now: () => clock,
    setTimer: (callback, delayMs) => {
      const timer = { delayMs, cancelled: false, callback };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    ...options
  });
  return {
    window,
    batches,
    timers,
    setNow: (value) => (clock = value),
    fire: () => {
      const live = timers.filter((t) => !t.cancelled);
      live[live.length - 1]?.callback();
    }
  };
}

/** Let the release's awaited captures run. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('createPageviewWindow', () => {
  it('releases every count at the boundary, each stamped with the window start and nothing else of time or visit', async () => {
    const { window, batches, fire, timers } = harness();
    window.add(home);
    window.add(home);
    window.add(home);
    window.add(question);

    expect(batches).toHaveLength(0);
    expect(timers[0].delayMs).toBe(START + HOUR - INSIDE);
    fire();
    await settle();

    const events = batches.flat();
    expect(events).toHaveLength(4);
    for (const event of events) {
      expect(event.name).toBe('pageview');
      expect(event.time).toBe(START);
      expect(event).not.toHaveProperty('visitId');
      expect(event.attributes).not.toHaveProperty('duration');
    }
    expect(events.filter((e) => e.attributes.routeId === home.routeId)).toHaveLength(3);
    expect(events.find((e) => e.attributes.routeId === question.routeId)).toStrictEqual({
      name: 'pageview',
      app: 'voter',
      time: START,
      attributes: { routeId: question.routeId, locale: 'fi', params: { questionId: 'q-1' } }
    });
  });

  it('releases in key order, not arrival order', async () => {
    const first = harness();
    first.window.add(home);
    first.window.add(question);
    first.fire();
    const second = harness();
    second.window.add(question);
    second.window.add(home);
    second.fire();
    await settle();

    expect(first.batches.flat()).toStrictEqual(second.batches.flat());
  });

  it('treats two keys whose params differ only in order as one', async () => {
    const { window, batches, fire } = harness();
    window.add({ ...home, params: { a: '1', b: '2' } });
    window.add({ ...home, params: { b: '2', a: '1' } });
    fire();
    await settle();

    const events = batches.flat();
    expect(events).toHaveLength(2);
    expect(events[0]).toStrictEqual(events[1]);
  });

  it('releases nothing before the boundary', async () => {
    const { window, batches } = harness();
    window.add(home);
    await settle();

    expect(batches).toHaveLength(0);
  });

  it('releases the current window on release(), as at shutdown, and cancels its timer', async () => {
    const { window, batches, timers } = harness();
    window.add(home);
    await window.release();

    expect(batches.flat()).toHaveLength(1);
    expect(batches[0][0].time).toBe(START);
    expect(timers[0].cancelled).toBe(true);
  });

  it('releases nothing on release() when nothing was added', async () => {
    const { window, batches, timers } = harness();
    await window.release();

    expect(batches).toHaveLength(0);
    expect(timers).toHaveLength(0);
  });

  it('closes the old window when an add arrives after its boundary, before counting in the new one', async () => {
    const { window, batches, setNow } = harness();
    window.add(home);
    setNow(START + HOUR + 5);
    window.add(question);
    await settle();

    expect(batches.flat()).toHaveLength(1);
    expect(batches[0][0].time).toBe(START);
    await window.release();
    expect(batches.flat()[1].time).toBe(START + HOUR);
  });

  it('hands more than a slice to capture in slices of at most the slice size', async () => {
    const { window, batches, fire } = harness();
    for (let i = 0; i < 250; i++) window.add(home);
    fire();
    await settle();

    expect(batches.map((b) => b.length)).toStrictEqual([100, 100, 50]);
  });

  it('drops a new key beyond the key cap and keeps counting the keys it has', async () => {
    const { window, batches, fire } = harness({ maxKeys: 1 });
    window.add(home);
    window.add(question);
    window.add(home);
    fire();
    await settle();

    const events = batches.flat();
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.attributes.routeId === home.routeId)).toBe(true);
  });

  it('defaults the key cap to 10 000', async () => {
    const { window, batches, fire } = harness();
    for (let i = 0; i < 10_001; i++) window.add({ ...home, params: { n: String(i) } });
    fire();
    await settle();

    expect(batches.flat()).toHaveLength(10_000);
  });

  it('stop() cancels the timer and keeps the counts for the next release', async () => {
    const { window, batches, timers } = harness();
    window.add(home);
    window.stop();
    expect(timers[0].cancelled).toBe(true);
    await window.release();

    expect(batches.flat()).toHaveLength(1);
  });
});
