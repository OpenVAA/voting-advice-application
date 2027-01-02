import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from '$app/state';
import {
  CLIENT_ERROR_PATH,
  ERROR_TYPE_PATTERN,
  LEAVING_WINDOW_MS,
  MAX_CLIENT_ERROR_REPORT_BYTES,
  MAX_REPORTS_PER_PAGE
} from './clientErrorReport';
import {
  createClientErrorReporter,
  recentClientErrors,
  setClientErrorForwardPolicy,
  toReportableMediaError
} from './reporter';
import type * as ReporterModuleNamespace from './reporter';
import type { ClientErrorReporter } from './reporter';

/** The reporter module's exports. */
type ReporterModule = typeof ReporterModuleNamespace;

/**
 * The browser reporter: what it catches, what it sends, what it drops, and that reporting never raises an error of its own.
 */

/** The page's origin under jsdom. */
const ORIGIN = window.location.origin;

/** The voter route id the page is on. */
const VOTER_ROUTE = '/(voters)/elections';

/** Strings that must never leave the browser. */
const PII = ['Matti', 'Meikäläinen', 'Meikalainen', 'Mannerheimintie', 'matti@example.org', 'token=abc', '#frag'];

let fetchStub: ReturnType<typeof vi.fn>;
let reporter: ClientErrorReporter;

/** Let pending promise callbacks run, so a rejection that nobody handles would surface. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** The parsed body of every report sent so far. */
function sentBodies(): Array<Record<string, unknown> & { error: Record<string, unknown> }> {
  return fetchStub.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

/**
 * Dispatch an `error` event on the window, as an uncaught error raises it.
 *
 * @param error - The error object, or `null` for an opaque cross-origin error.
 * @param filename - The script the error came from.
 */
function raiseError(error: unknown, filename = `${ORIGIN}/_app/a.js`): void {
  window.dispatchEvent(new ErrorEvent('error', { error, filename, message: 'uncaught' }));
}

/**
 * Dispatch an `unhandledrejection` event on the window.
 *
 * @param reason - The rejection reason.
 */
function raiseRejection(reason: unknown): void {
  window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
}

/**
 * A V8-shaped error whose stack begins with its message.
 *
 * @param ErrorClass - The error class.
 * @param message - The message.
 * @param frames - The frame lines after the message.
 */
function v8Error(ErrorClass: ErrorConstructor, message: string, frames: Array<string>): Error {
  const error = new ErrorClass(message);
  error.stack = [`${error.name}: ${message}`, ...frames].join('\n');
  return error;
}

beforeEach(() => {
  fetchStub = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchStub);
  page.route.id = VOTER_ROUTE;
  reporter = createClientErrorReporter();
  reporter.install();
});

afterEach(() => {
  setClientErrorForwardPolicy(
    () => false,
    () => 'public'
  );
  reporter.uninstall();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  page.route.id = null;
});

describe('an uncaught error', () => {
  it('is sent as one keepalive POST without cookies, in the closed vocabulary', () => {
    raiseError(new TypeError('x is not a function'));
    expect(fetchStub).toHaveBeenCalledTimes(1);
    const [url, init] = fetchStub.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(CLIENT_ERROR_PATH);
    expect(init).toMatchObject({
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' }
    });
    const [body] = sentBodies();
    expect(body).toMatchObject({
      kind: 'error',
      routeId: VOTER_ROUTE,
      build: 'test',
      error: { type: 'TypeError', message: 'x is not a function' },
      forward: false
    });
    expect(Object.keys(body).sort()).toEqual(['build', 'error', 'forward', 'kind', 'routeId']);
    expect(Array.isArray(body.error.frames)).toBe(true);
  });

  it('carries the route id of the moment it is reported', () => {
    raiseError(new TypeError('first'));
    page.route.id = '/contestant/(protected)';
    raiseError(new TypeError('second'));
    expect(sentBodies().map((body) => body.routeId)).toEqual([VOTER_ROUTE, '/contestant/(protected)']);
  });

  it('sends a null route id for a route that is not a page of the apps', () => {
    page.route.id = '/api/health';
    raiseError(new TypeError('x'));
    expect(sentBodies()[0].routeId).toBeNull();
  });

  it('withholds the message of an application error class', () => {
    raiseError(new Error('Matti Meikäläinen, Mannerheimintie 1, matti@example.org'));
    const [body] = sentBodies();
    expect(body.error).not.toHaveProperty('message');
    const text = fetchStub.mock.calls[0][1].body as string;
    for (const value of PII) expect(text).not.toContain(value);
  });

  it('redacts an engine message', () => {
    raiseError(new TypeError('cannot reach matti@example.org at https://vaa.example/x?token=abc#frag'));
    const [body] = sentBodies();
    expect(body.error.message).toBe('cannot reach [email] at [url]');
  });

  it('keeps only same-origin frames, as paths without query, in the Chrome and Firefox shapes', () => {
    const error = new TypeError('x');
    error.stack = [
      'TypeError: x',
      `    at fn (${ORIGIN}/_app/x.js?v=1:2:3)`,
      '    at other (https://cdn.example/lib.js:1:1)',
      `g@${ORIGIN}/src/y.ts:4:5`
    ].join('\n');
    raiseError(error);
    expect(sentBodies()[0].error.frames).toEqual(['fn /_app/x.js:2:3', 'g /src/y.ts:4:5']);
  });

  it('reads frames only after the message, so a frame-shaped line of a message is not a frame', () => {
    const message = `bad\n    at Matti Meikalainen (${ORIGIN}/_app/x.js:1:1)`;
    raiseError(v8Error(TypeError, message, [`    at fn (${ORIGIN}/_app/y.js:2:3)`]));
    raiseError(v8Error(Error, message, [`    at fn (${ORIGIN}/_app/y.js:2:3)`]));
    const bodies = sentBodies();
    expect(bodies).toHaveLength(2);
    for (const body of bodies) expect(body.error.frames).toEqual(['fn /_app/y.js:2:3']);
    expect(bodies[1].error).not.toHaveProperty('message');
    const text = fetchStub.mock.calls.map(([, init]) => (init as RequestInit).body).join('\n');
    expect(text).not.toContain('Matti');
    expect(text).not.toContain('Meikalainen');
  });

  it('keeps a body within the browser cap', () => {
    const error = new TypeError(`${'word '.repeat(400)}`);
    error.stack = [
      'TypeError: x',
      ...Array.from({ length: 20 }, (_, i) => `    at f${i} (${ORIGIN}/_app/${'d'.repeat(120)}.js:${i}:1)`)
    ].join('\n');
    raiseError(error);
    const body = fetchStub.mock.calls[0][1].body as string;
    expect(new Blob([body]).size).toBeLessThanOrEqual(MAX_CLIENT_ERROR_REPORT_BYTES);
  });
});

describe('an unhandled rejection', () => {
  it('is sent with kind rejection', () => {
    raiseRejection(new TypeError('y is undefined'));
    expect(sentBodies()[0]).toMatchObject({
      kind: 'rejection',
      error: { type: 'TypeError', message: 'y is undefined' }
    });
  });

  it('with a reason that is not an error is sent as NonError with no message', () => {
    raiseRejection('Matti Meikäläinen, matti@example.org');
    const [body] = sentBodies();
    expect(body.error).toEqual({ type: 'NonError', frames: [] });
  });
});

describe('what is dropped', () => {
  it.each([
    ['an opaque cross-origin error', () => raiseError(null)],
    ['an error from an extension', () => raiseError(new TypeError('x'), 'chrome-extension://abc/x.js')],
    ['an error from a script of another origin', () => raiseError(new TypeError('x'), 'https://cdn.example/lib.js')],
    ['an aborted request', () => raiseRejection(new DOMException('x', 'AbortError'))]
  ])('drops %s', (_name, raise) => {
    raise();
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('sends the same error once', () => {
    raiseError(new TypeError('same'));
    raiseError(new TypeError('same'));
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('sends at most ten reports per page', () => {
    for (let i = 0; i < 11; i++) raiseError(new TypeError(`distinct ${'x'.repeat(i + 1)}`));
    expect(fetchStub).toHaveBeenCalledTimes(10);
  });

  describe('while the page is being left', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('drops what the browser raises as it cancels the page loads, between beforeunload and the next page', () => {
      vi.useFakeTimers();
      window.dispatchEvent(new Event('beforeunload'));
      raiseRejection(new TypeError('Importing a module script failed.'));
      raiseError(new TypeError('cancelled'));
      expect(fetchStub).not.toHaveBeenCalled();
    });

    it('reports again once a navigation that did not leave the page has had time to settle', () => {
      vi.useFakeTimers();
      window.dispatchEvent(new Event('beforeunload'));
      vi.advanceTimersByTime(LEAVING_WINDOW_MS);
      raiseRejection(new TypeError('after a download link'));
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });
  });
});

describe('reporting never raises an error of its own', () => {
  it('swallows a fetch that rejects, without an unhandled rejection', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      fetchStub.mockRejectedValue(new TypeError('Failed to fetch'));
      expect(() => raiseError(new TypeError('a'))).not.toThrow();
      await settle();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
    expect(unhandled).not.toHaveBeenCalled();
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('swallows a fetch that throws synchronously', async () => {
    fetchStub.mockImplementation(() => {
      throw new TypeError('keepalive quota exceeded');
    });
    expect(() => raiseError(new TypeError('b'))).not.toThrow();
    await settle();
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});

describe('the forward policy', () => {
  it('marks each report with the registered policy, read when the report is built', () => {
    let allowed = true;
    setClientErrorForwardPolicy(
      () => allowed,
      () => 'preview'
    );
    raiseError(new TypeError('first'));
    allowed = false;
    raiseError(new TypeError('second'));
    expect(sentBodies().map((body) => body.forward)).toEqual([true, false]);
    expect(
      sentBodies().map((body) => body.usage),
      'only a report that may be forwarded says the usage'
    ).toEqual(['preview', undefined]);
  });

  it('still sends the report, not to be forwarded, when the policy throws', () => {
    setClientErrorForwardPolicy(
      () => {
        throw new Error('policy unavailable');
      },
      () => 'public'
    );
    expect(() => raiseError(new TypeError('c'))).not.toThrow();
    expect(sentBodies().map((body) => body.forward)).toEqual([false]);
  });
});

describe('reportNavigationError', () => {
  it('sends kind navigation with the status and the given route id', () => {
    page.route.id = null;
    reporter.reportNavigationError(new TypeError('y'), VOTER_ROUTE, 500);
    expect(sentBodies()[0]).toMatchObject({ kind: 'navigation', status: 500, routeId: VOTER_ROUTE });
  });
});

describe('recentClientErrors', () => {
  it('answers the last five reports sent, in the order sent, each as it was posted', () => {
    for (let i = 0; i < 6; i++) raiseError(new RangeError(`recent ${i}`));

    const recent = recentClientErrors();

    expect(recent).toHaveLength(5);
    expect(recent).toEqual(sentBodies().slice(-5));
    expect(recent.map((report) => report.error.message)).toEqual([1, 2, 3, 4, 5].map((i) => `recent ${i}`));
  });

  it('answers a copy, so a change to it leaves the record as it was', () => {
    raiseError(new RangeError('kept as sent'));
    const before = recentClientErrors();

    (before as Array<unknown>).length = 0;
    const again = recentClientErrors();
    (again[again.length - 1].error as { message?: string }).message = 'changed';

    expect(recentClientErrors().at(-1)!.error.message).toBe('kept as sent');
  });
});

describe('the installer', () => {
  it('attaches the listeners once however often it is called', async () => {
    reporter.uninstall();
    vi.resetModules();
    const added = vi.spyOn(window, 'addEventListener');
    const { installClientErrorReporter } = await import('./reporter');
    installClientErrorReporter();
    installClientErrorReporter();
    const types = added.mock.calls.map(([type]) => type);
    expect(types.filter((type) => type === 'error')).toHaveLength(1);
    expect(types.filter((type) => type === 'unhandledrejection')).toHaveLength(1);
  });
});

describe('reportCaughtError', () => {
  /**
   * A fresh copy of the module, so each case starts with an empty page reporter, and the `$app/state` stub that copy reads.
   */
  async function freshModule(): Promise<ReporterModule> {
    reporter.uninstall();
    vi.resetModules();
    const state = await import('$app/state');
    state.page.route.id = VOTER_ROUTE;
    return import('./reporter');
  }

  it('sends a caught error under the given kind', async () => {
    const { reportCaughtError } = await freshModule();
    reportCaughtError(new DOMException('x', 'NotSupportedError'), 'rejection');
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentBodies()[0]).toMatchObject({
      kind: 'rejection',
      routeId: VOTER_ROUTE,
      error: { type: 'NotSupportedError' }
    });
  });

  it('defaults to kind rejection', async () => {
    const { reportCaughtError } = await freshModule();
    reportCaughtError(new TypeError('x'));
    expect(sentBodies()[0].kind).toBe('rejection');
  });

  it('sends the same error once', async () => {
    const { reportCaughtError } = await freshModule();
    const error = new DOMException('x', 'NotSupportedError');
    reportCaughtError(error, 'rejection');
    reportCaughtError(error, 'rejection');
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('drops an aborted request', async () => {
    const { reportCaughtError } = await freshModule();
    reportCaughtError(new DOMException('aborted', 'AbortError'), 'rejection');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('sends at most MAX_REPORTS_PER_PAGE reports per page', async () => {
    const { reportCaughtError } = await freshModule();
    for (let i = 0; i <= MAX_REPORTS_PER_PAGE; i++) reportCaughtError(new TypeError(`distinct ${'x'.repeat(i + 1)}`));
    expect(fetchStub).toHaveBeenCalledTimes(MAX_REPORTS_PER_PAGE);
  });

  it('sends a media error under its code-derived name, without its message or URL', async () => {
    const { reportCaughtError, toReportableMediaError } = await freshModule();
    const mediaError = { code: 4, message: 'https://cdn.example/v.mp4?token=abc' };
    reportCaughtError(toReportableMediaError(mediaError), 'error');
    const [body] = sentBodies();
    expect(body).toMatchObject({ kind: 'error', error: { type: 'MediaErrSrcNotSupported' } });
    expect(body.error).not.toHaveProperty('message');
    const text = fetchStub.mock.calls[0][1].body as string;
    expect(text).not.toContain('cdn.example');
    expect(text).not.toContain('token');
  });
});

describe('toReportableMediaError', () => {
  it.each([
    [1, 'MediaErrAborted'],
    [2, 'MediaErrNetwork'],
    [3, 'MediaErrDecode'],
    [4, 'MediaErrSrcNotSupported'],
    [0, 'MediaErrUnknown'],
    [5, 'MediaErrUnknown'],
    [undefined, 'MediaErrUnknown']
  ])('names code %s %s', (code, name) => {
    const error = toReportableMediaError(code === undefined ? {} : { code });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe(name);
    expect(error.name).toMatch(ERROR_TYPE_PATTERN);
  });

  it.each([null, undefined])('names a missing media error (%s) MediaErrNoSource', (value) => {
    const error = toReportableMediaError(value);
    expect(error.name).toBe('MediaErrNoSource');
    expect(error.name).toMatch(ERROR_TYPE_PATTERN);
  });

  it('never copies the media error message', () => {
    const mediaError = { code: 2, message: 'https://cdn.example/v.mp4?token=abc' };
    const error = toReportableMediaError(mediaError);
    expect(error.message).toBe('');
  });
});
