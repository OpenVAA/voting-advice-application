/**
 * The client error handler as a function over a standard `Request`: what it refuses, the one line it writes for an accepted report, what that line never holds, and how a burst is limited.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  CLIENT_ERROR_BUCKET_CAPACITY,
  CLIENT_ERROR_DROPPED_LOG_MESSAGE,
  CLIENT_ERROR_LOG_MESSAGE,
  CLIENT_ERROR_PATH,
  CLIENT_ERROR_REFILL_PER_SECOND
} from '#lib/clientErrors/clientErrorReport.ts';
import { handleClientError } from './handler';
import { createTokenBucket } from './rateLimit';
import type { LogRecord } from '@openvaa/app-shared';
import type { ClientErrorDeps } from './handler';
import type { TokenBucket } from './rateLimit';

/** The server's own origin, as the route passes it in. */
const ORIGIN = 'https://vaa.example.org';

/** The handler's clock. */
const T = 1_792_400_000_000;

/** The server build id the handler is given. */
const BUILD = 'build-under-test';

/** A clean report from a voter page. */
const CLEAN_REPORT = {
  kind: 'error',
  routeId: '/(voters)/elections',
  build: 'client-build-1',
  error: { type: 'TypeError', message: 'x is not a function', frames: ['load /_app/immutable/x.js:10:20'] }
};

/** The clean report, with the browser's send policy allowing the forward. */
const FORWARDABLE_REPORT = { ...CLEAN_REPORT, forward: true, usage: 'preview' };

/**
 * A POST to the client error path. It is same-origin and JSON unless the headers say otherwise; a header given as `undefined` is left out.
 *
 * @param body - A value sent as JSON, or a string sent as it is.
 * @param headers - Headers added to, or removed from, the defaults.
 */
function post(body: unknown, headers: Record<string, string | undefined> = {}): Request {
  const merged = new Headers();
  const all: Record<string, string | undefined> = {
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
    ...headers
  };
  for (const [name, value] of Object.entries(all)) if (value !== undefined) merged.set(name, value);
  return new Request(`${ORIGIN}${CLIENT_ERROR_PATH}`, {
    method: 'POST',
    headers: merged,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

/** A bucket that never refuses. */
const OPEN_BUCKET: TokenBucket = { take: () => true, takeDropped: () => 0 };

/**
 * Run the handler with a recording `write`.
 *
 * @param request - The request.
 * @param deps - Dependencies replacing the defaults.
 */
async function call(request: Request, deps: Partial<ClientErrorDeps> = {}) {
  const lines = new Array<string>();
  const status = await handleClientError(
    { request, origin: ORIGIN },
    { limiter: OPEN_BUCKET, write: (line) => lines.push(line), build: BUILD, now: () => T, ...deps }
  );
  return { status, lines };
}

describe('an accepted report', () => {
  it('answers 204 and writes one JSON line with the build and the route id', async () => {
    const { status, lines } = await call(post(CLEAN_REPORT));
    expect(status).toBe(204);
    expect(lines).toHaveLength(1);
    const [line] = lines;
    expect(line.endsWith('\n')).toBe(true);
    expect(line.indexOf('\n')).toBe(line.length - 1);
    expect(JSON.parse(line)).toEqual({
      level: 50,
      severityText: 'ERROR',
      time: T,
      msg: CLIENT_ERROR_LOG_MESSAGE,
      err: { type: 'TypeError', message: 'x is not a function', stack: 'load /_app/immutable/x.js:10:20' },
      attributes: {
        kind: 'error',
        app: 'voter',
        routeId: '/(voters)/elections',
        build: BUILD,
        clientBuild: 'client-build-1'
      }
    });
  });

  it('keeps the status of a navigation report and names the contestant app', async () => {
    const { lines } = await call(
      post({ ...CLEAN_REPORT, kind: 'navigation', status: 503, routeId: '/contestant/(protected)' })
    );
    const record = JSON.parse(lines[0]);
    expect(record.attributes).toMatchObject({ kind: 'navigation', status: 503, app: 'contestant' });
  });

  it('writes a null route id and app for a route that is not a page of the apps', async () => {
    const { lines } = await call(post({ ...CLEAN_REPORT, routeId: '/en/elections?email=a@b.fi' }));
    const record = JSON.parse(lines[0]);
    expect(record.attributes.routeId).toBeNull();
    expect(record.attributes.app).toBeNull();
    expect(lines[0]).not.toContain('a@b.fi');
  });

  it('answers 204 without throwing when the write fails', async () => {
    const { status } = await call(post(CLEAN_REPORT), {
      write: () => {
        throw new Error('stream closed');
      }
    });
    expect(status).toBe(204);
  });
});

describe('a report holding personal data, sent raw', () => {
  it('withholds the message of an application error class', async () => {
    const { lines } = await call(
      post({
        ...CLEAN_REPORT,
        error: {
          type: 'Error',
          message: 'Matti Meikäläinen, Mannerheimintie 1, matti@example.org, answer: "Kyllä"',
          frames: []
        }
      })
    );
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).err.message).toBe('');
    for (const leaked of ['Matti', 'Mannerheimintie', 'matti@', 'Kyllä']) expect(lines[0]).not.toContain(leaked);
  });

  it('redacts an engine message', async () => {
    const message = [
      'Cannot read "Matti Meikäläinen" of matti@example.org',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
      '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b',
      'postcode 00100',
      'at https://x.example/p?token=abc#f'
    ].join(' ');
    const { lines } = await call(post({ ...CLEAN_REPORT, error: { type: 'TypeError', message, frames: [] } }));
    expect(lines).toHaveLength(1);
    for (const leaked of [
      'Matti',
      'Meikäläinen',
      'matti@example.org',
      'eyJhbGci',
      '3f2b8c1e',
      '00100',
      'x.example',
      '?token',
      '#f'
    ])
      expect(lines[0]).not.toContain(leaked);
  });

  it('drops a frame that is a URL and a frame whose name is two words', async () => {
    const { lines } = await call(
      post({
        ...CLEAN_REPORT,
        error: {
          type: 'TypeError',
          message: 'x is not a function',
          frames: [
            'fn https://vaa.example/_app/x.js?v=1:1:1',
            'Matti Meikalainen /_app/x.js:1:1',
            'kept /_app/y.js:2:3'
          ]
        }
      })
    );
    const record = JSON.parse(lines[0]);
    expect(record.err.stack).toBe('kept /_app/y.js:2:3');
    expect(lines[0]).not.toContain('Matti');
    expect(lines[0]).not.toContain('?v=1');
  });
});

describe('a refused request writes nothing', () => {
  it.each([
    [
      'the status of the same-origin JSON preamble, 403 for a cross-site request',
      post(CLEAN_REPORT, { 'sec-fetch-site': 'cross-site' }),
      403
    ],
    ['400 for an unknown key', post({ ...CLEAN_REPORT, url: '/en/elections' }), 400],
    ['400 for a body of null', post('null'), 400]
  ])('answers %s', async (_name, request, expected) => {
    const { status, lines } = await call(request);
    expect(status).toBe(expected);
    expect(lines).toEqual([]);
  });
});

describe('a burst', () => {
  it('refuses the report after the capacity with 429, and counts it before the next accepted report', async () => {
    const clock = { now: T };
    const limiter = createTokenBucket({
      capacity: CLIENT_ERROR_BUCKET_CAPACITY,
      refillPerSecond: CLIENT_ERROR_REFILL_PER_SECOND,
      now: () => clock.now
    });
    const lines = new Array<string>();
    const deps: ClientErrorDeps = { limiter, write: (line) => lines.push(line), build: BUILD, now: () => clock.now };
    function send() {
      return handleClientError({ request: post(CLEAN_REPORT), origin: ORIGIN }, deps);
    }

    for (let i = 0; i < CLIENT_ERROR_BUCKET_CAPACITY; i++) expect(await send()).toBe(204);
    expect(lines).toHaveLength(CLIENT_ERROR_BUCKET_CAPACITY);
    expect(await send()).toBe(429);
    expect(lines).toHaveLength(CLIENT_ERROR_BUCKET_CAPACITY);

    clock.now += 1000;
    expect(await send()).toBe(204);
    const [dropLine, reportLine] = lines.slice(CLIENT_ERROR_BUCKET_CAPACITY).map((line) => JSON.parse(line));
    expect(lines).toHaveLength(CLIENT_ERROR_BUCKET_CAPACITY + 2);
    expect(dropLine).toMatchObject({
      level: 40,
      msg: CLIENT_ERROR_DROPPED_LOG_MESSAGE,
      attributes: { dropped: 1 }
    });
    expect(reportLine.msg).toBe(CLIENT_ERROR_LOG_MESSAGE);
  });
});

describe("the request's project", () => {
  const PROJECT = '00000000-0000-0000-0000-0000000000c1';

  it('names the project on the report line and not on the drop-count line', async () => {
    let dropped = 1;
    const limiter: TokenBucket = { take: () => true, takeDropped: () => dropped-- };
    const lines = new Array<string>();
    const status = await handleClientError(
      { request: post(CLEAN_REPORT), origin: ORIGIN, projectId: PROJECT },
      { limiter, write: (line) => lines.push(line), build: BUILD, now: () => T }
    );
    expect(status).toBe(204);
    const [dropLine, reportLine] = lines.map((line) => JSON.parse(line));
    expect(dropLine.attributes).toEqual({ dropped: 1 });
    expect(reportLine.attributes).toMatchObject({ project: PROJECT, build: BUILD });
  });

  it('names no project for a request with none', async () => {
    const lines = new Array<string>();
    await handleClientError(
      { request: post(CLEAN_REPORT), origin: ORIGIN, projectId: undefined },
      { limiter: OPEN_BUCKET, write: (line) => lines.push(line), build: BUILD, now: () => T }
    );
    expect(JSON.parse(lines[0]).attributes).not.toHaveProperty('project');
  });
});

describe('the forward', () => {
  /**
   * Run the handler with a recording `write` and a recording `forward`.
   *
   * @param request - The request.
   * @param deps - Dependencies replacing the defaults.
   */
  async function callWithForward(request: Request, deps: Partial<ClientErrorDeps> = {}) {
    const forwarded = new Array<LogRecord>();
    const outcome = await call(request, { forward: (record) => forwarded.push(record), ...deps });
    return { ...outcome, forwarded };
  }

  it('hands the record the line was written from to the forward when the browser allowed it', async () => {
    const { status, lines, forwarded } = await callWithForward(post(FORWARDABLE_REPORT));
    expect(status).toBe(204);
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0].attributes?.usage).toBe('preview');
    expect(`${JSON.stringify(forwarded[0])}\n`).toBe(lines[0]);
    expect(lines[0]).not.toContain('forward');
  });

  it.each([
    ['without a forward member', CLEAN_REPORT],
    ['with forward false', { ...CLEAN_REPORT, forward: false }]
  ])('writes the line but does not forward a report %s', async (_name, report) => {
    const { status, lines, forwarded } = await callWithForward(post(report));
    expect(status).toBe(204);
    expect(lines).toHaveLength(1);
    expect(forwarded).toEqual([]);
  });

  it('writes the line but does not forward a request that carries Sec-GPC', async () => {
    const { status, lines, forwarded } = await callWithForward(post(FORWARDABLE_REPORT, { 'sec-gpc': '1' }));
    expect(status).toBe(204);
    expect(lines).toHaveLength(1);
    expect(forwarded).toEqual([]);
  });

  it.each([
    ['403', post(FORWARDABLE_REPORT, { 'sec-fetch-site': 'cross-site' })],
    ['415', post(FORWARDABLE_REPORT, { 'content-type': 'text/plain' })],
    ['413', post(FORWARDABLE_REPORT, { 'content-length': '5000' })],
    ['400', post({ ...FORWARDABLE_REPORT, url: '/x' })]
  ])('forwards nothing for a request answered %s', async (_status, request) => {
    const { forwarded } = await callWithForward(request);
    expect(forwarded).toEqual([]);
  });

  it('forwards nothing for a report the bucket refuses', async () => {
    const refusing: TokenBucket = { take: () => false, takeDropped: () => 0 };
    const { status, forwarded } = await callWithForward(post(FORWARDABLE_REPORT), { limiter: refusing });
    expect(status).toBe(429);
    expect(forwarded).toEqual([]);
  });

  it('forwards only the report, never the drop-count line', async () => {
    const counting: TokenBucket = { take: () => true, takeDropped: () => 2 };
    const { lines, forwarded } = await callWithForward(post(FORWARDABLE_REPORT), { limiter: counting });
    expect(lines).toHaveLength(2);
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0].msg).toBe(CLIENT_ERROR_LOG_MESSAGE);
  });

  it('answers 204 after writing the line when the forward throws', async () => {
    const { status, lines } = await call(post(FORWARDABLE_REPORT), {
      forward: () => {
        throw new Error('queue gone');
      }
    });
    expect(status).toBe(204);
    expect(lines).toHaveLength(1);
  });
});
