/**
 * The process runtime the endpoint calls: a burst through it is limited by the process's own bucket, its lines go to the process's error stream, and its events reach the analytics queue only for a project whose analytics switch is on.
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
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type { AnalyticsConfig } from '#lib/server/analytics/config.ts';

const enqueueClientErrorEvents = vi.hoisted(() => vi.fn((events: ReadonlyArray<AnalyticsEvent>) => events.length));

vi.mock('#lib/server/analytics/runtime.ts', () => ({ enqueueClientErrorEvents }));

const requestStamp = vi.hoisted(() => vi.fn());

vi.mock('#lib/server/analytics/stamp.ts', () => ({ requestStamp }));

/** The analytics configuration the runtime reads; each case sets its provider. */
const analyticsConfig = vi.hoisted((): AnalyticsConfig => ({
  provider: 'posthog',
  consentMode: 'gated',
  visitIdMode: 'memory',
  flushIntervalMs: 2000
}));

vi.mock('#lib/server/analytics/env.ts', () => ({ analyticsConfig }));

const settingsFor = vi.hoisted(() =>
  vi.fn(async (_project: string): Promise<ProjectAnalyticsSettings | undefined> => ({}))
);

vi.mock('#lib/server/analytics/projectAnalytics.ts', () => ({ projectAnalytics: { settingsFor } }));

/** The stamp every request gets in a case that does not give its own. */
const STAMP = { project: '00000000-0000-0000-0000-0000000000c1', host: 'vaa.example.org' };

/** The server's own origin. */
const ORIGIN = 'https://vaa.example.org';

/** The project the request is resolved to in a case that does not give its own. */
const PROJECT = STAMP.project;

/**
 * A same-origin JSON report.
 *
 * @param routeId - The route id it carries.
 * @param forward - Whether the browser allows the forward.
 */
function report(
  routeId: string | null = '/(voters)/elections',
  forward = true,
  headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' },
  origin: string = ORIGIN
): Request {
  return new Request(`${origin}${CLIENT_ERROR_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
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

/** Let the forward the handler started after its answer run to its end. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  written = [];
  enqueueClientErrorEvents.mockClear();
  requestStamp.mockReset();
  requestStamp.mockReturnValue(STAMP);
  analyticsConfig.provider = 'posthog';
  settingsFor.mockReset();
  settingsFor.mockResolvedValue({});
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
      statuses.push(await handleClientErrorRequest(report(), ORIGIN, PROJECT));
    expect(statuses.slice(0, CLIENT_ERROR_BUCKET_CAPACITY).every((status) => status === 204)).toBe(true);
    expect(statuses[CLIENT_ERROR_BUCKET_CAPACITY]).toBe(429);
    expect(written).toHaveLength(CLIENT_ERROR_BUCKET_CAPACITY);
    expect(written.every((line) => JSON.parse(line).msg === CLIENT_ERROR_LOG_MESSAGE)).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    const [dropLine, reportLine] = written.slice(CLIENT_ERROR_BUCKET_CAPACITY).map((line) => JSON.parse(line));
    expect(dropLine).toMatchObject({ msg: CLIENT_ERROR_DROPPED_LOG_MESSAGE, attributes: { dropped: 1 } });
    expect(reportLine).toMatchObject({ msg: CLIENT_ERROR_LOG_MESSAGE, attributes: { build: 'test' } });
  });

  it('queues an accepted voter report as one $exception event', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    await settle();
    expect(enqueueClientErrorEvents).toHaveBeenCalledOnce();
    const [events] = enqueueClientErrorEvents.mock.calls[0];
    expect(events.map((event) => event.name)).toEqual(['$exception']);
  });

  it('queues nothing for a report the browser did not allow to be forwarded, and still writes its line', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(undefined, false), ORIGIN, PROJECT)).toBe(204);
    expect(written).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('gives the event of each report the project and host asked for on that request', async () => {
    const stampA = { project: '00000000-0000-0000-0000-00000000000a', host: 'a.vaa.example.org' };
    const stampB = { project: '00000000-0000-0000-0000-00000000000b', host: 'b.vaa.example.org' };
    requestStamp.mockReturnValueOnce(stampA).mockReturnValueOnce(stampB);
    const { handleClientErrorRequest } = await import('./runtime');

    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    await settle();

    expect(requestStamp.mock.calls).toEqual([
      [PROJECT, ORIGIN],
      [PROJECT, ORIGIN]
    ]);
    const queued = enqueueClientErrorEvents.mock.calls.map(([events]) => events);
    expect(queued.map((events) => events.map(({ name, project, host }) => ({ name, project, host })))).toEqual([
      [{ name: '$exception', ...stampA }],
      [{ name: '$exception', ...stampB }]
    ]);
  });

  it('queues nothing for a report on a route that is not a page of the apps', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(null), ORIGIN, PROJECT)).toBe(204);
    await settle();
    expect(written).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('queues nothing for the report a burst refuses', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    for (let i = 0; i < CLIENT_ERROR_BUCKET_CAPACITY; i++) await handleClientErrorRequest(report(), ORIGIN, PROJECT);
    await settle();
    expect(enqueueClientErrorEvents).toHaveBeenCalledTimes(CLIENT_ERROR_BUCKET_CAPACITY);
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(429);
    await settle();
    expect(enqueueClientErrorEvents).toHaveBeenCalledTimes(CLIENT_ERROR_BUCKET_CAPACITY);
  });
});

describe("handleClientErrorRequest: the project's analytics switch", () => {
  /** The report lines written in the current case. */
  function reportLines(): Array<unknown> {
    return written.map((line) => JSON.parse(line)).filter(({ msg }) => msg === CLIENT_ERROR_LOG_MESSAGE);
  }

  it('with the switch off, writes the line but queues no event', async () => {
    settingsFor.mockResolvedValue({ enabled: false });
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    await settle();
    expect(reportLines()).toHaveLength(1);
    expect(settingsFor.mock.calls).toEqual([[STAMP.project]]);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('control: with nothing stored, writes the line and queues the event', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    await settle();
    expect(reportLines()).toHaveLength(1);
    expect(settingsFor.mock.calls).toEqual([[STAMP.project]]);
    expect(enqueueClientErrorEvents).toHaveBeenCalledOnce();
  });

  it('queues no event for a project whose settings were never read, and still writes the line', async () => {
    settingsFor.mockResolvedValue(undefined);
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    await settle();
    expect(reportLines()).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it.each(['log', 'none'] as const)(
    'with provider %s, reads no settings and still writes the line',
    async (provider) => {
      analyticsConfig.provider = provider;
      const { handleClientErrorRequest } = await import('./runtime');
      expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
      await settle();
      expect(reportLines()).toHaveLength(1);
      expect(settingsFor).not.toHaveBeenCalled();
    }
  );

  it('answers without waiting for the settings', async () => {
    settingsFor.mockReturnValue(new Promise(() => {}));
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    expect(reportLines()).toHaveLength(1);
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });
});

describe("handleClientErrorRequest: the request's project", () => {
  it('with no project, writes the line, queues nothing and reads no settings', async () => {
    requestStamp.mockImplementation((projectId: string | undefined, origin: string) => ({
      project: projectId ?? '',
      host: new URL(origin).host
    }));
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, undefined)).toBe(204);
    await settle();
    expect(written.filter((line) => JSON.parse(line).msg === CLIENT_ERROR_LOG_MESSAGE)).toHaveLength(1);
    expect(settingsFor).not.toHaveBeenCalled();
    expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
  });

  it('names the project on the line it writes', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, PROJECT)).toBe(204);
    expect(JSON.parse(written[0]).attributes.project).toBe(PROJECT);
  });

  it('names no project on the line of a request with none', async () => {
    const { handleClientErrorRequest } = await import('./runtime');
    expect(await handleClientErrorRequest(report(), ORIGIN, undefined)).toBe(204);
    expect(JSON.parse(written[0]).attributes).not.toHaveProperty('project');
  });

  describe("the request's own host", () => {
    const TENANT = 'https://t1.vaalit.example';

    it('queues the event of a report from its own host', async () => {
      const { handleClientErrorRequest } = await import('./runtime');
      expect(await handleClientErrorRequest(report(undefined, true, { origin: TENANT }, TENANT), TENANT, PROJECT)).toBe(
        204
      );
      await settle();
      expect(enqueueClientErrorEvents).toHaveBeenCalledOnce();
    });

    it('refuses a report from another tenant host as it refuses any cross-origin post', async () => {
      const { handleClientErrorRequest } = await import('./runtime');
      expect(
        await handleClientErrorRequest(
          report(undefined, true, { origin: 'https://t2.vaalit.example' }, TENANT),
          TENANT,
          PROJECT
        )
      ).toBe(403);
      await settle();
      expect(written).toHaveLength(0);
      expect(enqueueClientErrorEvents).not.toHaveBeenCalled();
    });
  });
});
