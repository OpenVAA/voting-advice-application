/**
 * The process runtime the endpoint calls: a burst through it is limited by the process's own bucket, and its lines go to the process's error stream.
 *
 * The runtime builds its bucket when the module loads, so each case loads a fresh copy under fake timers.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_ERROR_BUCKET_CAPACITY,
  CLIENT_ERROR_DROPPED_LOG_MESSAGE,
  CLIENT_ERROR_LOG_MESSAGE,
  CLIENT_ERROR_PATH
} from '#lib/clientErrors/clientErrorReport.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';

const enqueueClientErrorEvents = vi.hoisted(() => vi.fn((events: ReadonlyArray<AnalyticsEvent>) => events.length));

vi.mock('#lib/server/analytics/runtime.ts', () => ({ enqueueClientErrorEvents }));

const requestStamp = vi.hoisted(() => vi.fn());

vi.mock('#lib/server/analytics/stamp.ts', () => ({ requestStamp }));

/** The stamp every request gets in a case that does not give its own. */
const STAMP = { project: '00000000-0000-0000-0000-0000000000c1', host: 'vaa.example.org' };

/** The server's own origin. */
const ORIGIN = 'https://vaa.example.org';

/**
 * A same-origin JSON report.
 *
 * @param routeId - The route id it carries.
 * @param forward - Whether the browser allows the forward.
 */
function report(routeId: string | null = '/(voters)/elections', forward = true): Request {
  return new Request(`${ORIGIN}${CLIENT_ERROR_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({
      kind: 'rejection',
      routeId,
      build: 'client-build-1',
      error: { type: 'TypeError', message: 'x is not a function', frames: [] },
      forward
    })
  });
}

/** Every line written to the error stream in the current case. */
let written: Array<string>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  written = [];
  enqueueClientErrorEvents.mockClear();
  requestStamp.mockReset();
  requestStamp.mockReturnValue(STAMP);
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    written.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('handleClientErrorRequest', () => {
  it('refuses the report after the bucket capacity with 429, and counts it before the next accepted report', async () => {
    const { handleClientErrorRequest } = await import('./runtime');

    const statuses = new Array<number>();
    for (let i = 0; i <= CLIENT_ERROR_BUCKET_CAPACITY; i++)
      statuses.push(await handleClientErrorRequest(report(), ORIGIN));
    expect(statuses.slice(0, CLIENT_ERROR_BUCKET_CAPACITY).every((status) => status === 204)).toBe(true);
    expect(statuses[CLIENT_ERROR_BUCKET_CAPACITY]).toBe(429);
    expect(written).toHaveLength(CLIENT_ERROR_BUCKET_CAPACITY);
    expect(written.every((line) => JSON.parse(line).msg === CLIENT_ERROR_LOG_MESSAGE)).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(await handleClientErrorRequest(report(), ORIGIN)).toBe(204);
    const [dropLine, reportLine] = written.slice(CLIENT_ERROR_BUCKET_CAPACITY).map((line) => JSON.parse(line));
    expect(dropLine).toMatchObject({ msg: CLIENT_ERROR_DROPPED_LOG_MESSAGE, attributes: { dropped: 1 } });
    expect(reportLine).toMatchObject({ msg: CLIENT_ERROR_LOG_MESSAGE, attributes: { build: 'test' } });
  });

  it('queues an accepted voter report as one $exception event', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN)).toBe(204);
    expect(enqueueClientErrorEvents).toHaveBeenCalledOnce();
    const [events] = enqueueClientErrorEvents.mock.calls[0];
    expect(events.map((event) => event.name)).toEqual(['$exception']);
  });

  it('queues nothing for a report the browser did not allow to be forwarded, and still writes its line', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(undefined, false), ORIGIN)).toBe(204);
    expect(written).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('gives the event of each report the project and host asked for on that request', async () => {
    const stampA = { project: '00000000-0000-0000-0000-00000000000a', host: 'a.vaa.example.org' };
    const stampB = { project: '00000000-0000-0000-0000-00000000000b', host: 'b.vaa.example.org' };
    requestStamp.mockReturnValueOnce(stampA).mockReturnValueOnce(stampB);
    const { handleClientErrorRequest } = await import('./runtime');

    expect(await handleClientErrorRequest(report(), ORIGIN)).toBe(204);
    expect(await handleClientErrorRequest(report(), ORIGIN)).toBe(204);

    expect(requestStamp.mock.calls).toEqual([[ORIGIN], [ORIGIN]]);
    const queued = enqueueClientErrorEvents.mock.calls.map(([events]) => events);
    expect(queued.map((events) => events.map(({ name, project, host }) => ({ name, project, host })))).toEqual([
      [{ name: '$exception', ...stampA }],
      [{ name: '$exception', ...stampB }]
    ]);
  });

  it('queues nothing for a report on a route that is not a page of the apps', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(null), ORIGIN)).toBe(204);
    expect(written).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('queues nothing for the report a burst refuses', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    for (let i = 0; i < CLIENT_ERROR_BUCKET_CAPACITY; i++) await handleClientErrorRequest(report(), ORIGIN);
    expect(enqueueClientErrorEvents).toHaveBeenCalledTimes(CLIENT_ERROR_BUCKET_CAPACITY);
    expect(await handleClientErrorRequest(report(), ORIGIN)).toBe(429);
    expect(enqueueClientErrorEvents).toHaveBeenCalledTimes(CLIENT_ERROR_BUCKET_CAPACITY);
  });
});
