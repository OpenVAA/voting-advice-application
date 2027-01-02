/**
 * The browser half of client error reporting: it catches runtime errors and sends each, reduced to the closed vocabulary, to the same-origin client error endpoint.
 *
 * ## What it catches
 *
 * Uncaught errors (`error` on the window) and unhandled promise rejections (`unhandledrejection`), once the client `init` hook has installed the listeners, the unexpected navigation and render errors the client `handleError` hook hands to {@link reportNavigationError}, and the errors code catches and handles but still wants seen, which it hands to {@link reportCaughtError}; {@link toReportableMediaError} turns a media element's `MediaError` into such an error. It drops an opaque cross-origin error (no error object), an error raised by a script of another origin or scheme, such as a browser extension, an aborted request, and what the window raises in the {@link LEAVING_WINDOW_MS} after `beforeunload`, while the browser cancels the page's loads.
 *
 * ## What it sends
 *
 * Only what the scrubber of `scrub.ts` admits: the kind, the page's route id when it is a page route of the apps, the browser's build id, a navigation status, the error's type, its message only for an engine error class and redacted, and at most five same-origin frames reduced to their paths. It never reads the page's URL, query, fragment, route parameters, locale or cookies, and sends without credentials. At most {@link MAX_REPORTS_PER_PAGE} reports leave one page, and the same error is sent once.
 *
 * The last {@link RECENT_REPORTS} reports sent are kept for the page, as they were sent, so that a support request can carry them: see {@link recentClientErrors}.
 *
 * Each report also says whether the server may forward it to the analytics provider: the policy registered with {@link setClientErrorForwardPolicy}, which the tracking service sets to its own event send policy. A report that may be forwarded also says whose use of the apps the error was met in. Until a policy is registered, no report may be forwarded.
 *
 * ## What it never does
 *
 * Raise an error of its own: a failed or throwing send is swallowed, and an error raised while a report is being built is not reported.
 */
import { errorName } from '#lib/utils/errorName.ts';
import { postKeepalive } from '#lib/utils/postKeepalive.ts';
import { version } from '$app/env';
import { page } from '$app/state';
import {
  CLIENT_ERROR_PATH,
  LEAVING_WINDOW_MS,
  MAX_CLIENT_ERROR_REPORT_BYTES,
  MAX_REPORTS_PER_PAGE
} from './clientErrorReport';
import { keptMessage, safeBuild, safeErrorType, safeFrames, safeRouteId } from './scrub';
import type { AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { ClientErrorKind, WireReport } from './clientErrorReport';

/** The type a rejection reason that is not an error is reported as. */
const NON_ERROR_TYPE = 'NonError';

/** The name of the error an aborted request rejects with. */
const ABORT_ERROR = 'AbortError';

/** A Chrome stack line: `at fn (url:line:column)` or `at url:line:column`. */
const CHROME_FRAME = /^\s*at (?:(.+?) \()?(\S+?):(\d+):(\d+)\)?\s*$/;

/** A Firefox stack line: `fn@url:line:column`. */
const FIREFOX_FRAME = /^(.*?)@(\S+?):(\d+):(\d+)$/;

/** The forward policy until one is registered: no report may be forwarded. */
function forwardNothing(): boolean {
  return false;
}

/** How many of the reports sent last {@link recentClientErrors} answers. */
export const RECENT_REPORTS = 5;

/** The last reports sent from this page, oldest first, as their posted JSON. */
const recentReports = new Array<string>();

/**
 * The last {@link RECENT_REPORTS} reports this page sent, oldest first, each a copy of what was posted.
 *
 * @returns A new array of new objects; changing it changes nothing kept.
 */
export function recentClientErrors(): ReadonlyArray<WireReport> {
  return recentReports.map((body) => JSON.parse(body) as WireReport);
}

/**
 * Keep a sent report's body among the recent ones.
 *
 * @param body - The posted JSON.
 */
function rememberReport(body: string): void {
  recentReports.push(body);
  if (recentReports.length > RECENT_REPORTS) recentReports.splice(0, recentReports.length - RECENT_REPORTS);
}

/** Whether the server may forward a report to the analytics provider; read once per report. */
let forwardPolicy: () => boolean = forwardNothing;

/** Whose use of the apps the page's visit is; read once per report that may be forwarded. */
let readUsage: (() => AnalyticsUsage) | undefined;

/**
 * Register the policy that decides, for each report, whether the server may forward it to the analytics provider. The server writes its log line either way.
 *
 * @param policy - Read when a report is built; `true` allows the forward.
 * @param usage - Read for a report that may be forwarded: whose use of the apps the visit is.
 */
export function setClientErrorForwardPolicy(policy: () => boolean, usage: () => AnalyticsUsage): void {
  forwardPolicy = policy;
  readUsage = usage;
}

/**
 * Read the forward policy; a policy that throws allows nothing.
 */
function mayForward(): boolean {
  try {
    return forwardPolicy() === true;
  } catch {
    return false;
  }
}

/** A reporter bound to one page. */
export type ClientErrorReporter = {
  /** Attach the window listeners; a second call does nothing. */
  install(): void;
  /** Remove the window listeners. */
  uninstall(): void;
  /**
   * Report an unexpected navigation or render error.
   *
   * @param error - The error.
   * @param routeId - The route id of the navigation's target.
   * @param status - The status of the error page, 500 to 599.
   */
  reportNavigationError(error: unknown, routeId: string | null, status: number): void;
  /**
   * Report an error the app caught and handled, on the current page's route.
   *
   * @param error - The error.
   * @param kind - Whether it was thrown (`error`) or a promise rejected with it (`rejection`).
   */
  reportCaughtError(error: unknown, kind: 'error' | 'rejection'): void;
};

/**
 * Create a reporter for the current page, with its own per-page cap and its own record of the errors already sent.
 *
 * @returns The reporter. Nothing is attached until `install` is called.
 */
export function createClientErrorReporter(): ClientErrorReporter {
  const origin = window.location.origin;
  const fingerprints = new Set<string>();
  let reporting = false;
  let installed = false;
  let leavingTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Build, deduplicate, cap and send one report. Never throws.
   *
   * @param kind - What raised it.
   * @param value - The error or rejection reason.
   * @param routeId - The route id to report.
   * @param status - The status of a navigation error.
   */
  function report(kind: ClientErrorKind, value: unknown, routeId: string | null, status?: number): void {
    if (reporting || fingerprints.size >= MAX_REPORTS_PER_PAGE) return;
    reporting = true;
    try {
      if (errorName(value) === ABORT_ERROR) return;
      const wire = buildWireReport(kind, value, routeId, origin, mayForward(), status);
      const fingerprint = [kind, wire.error.type, wire.error.message ?? '', wire.error.frames[0] ?? ''].join('|');
      if (fingerprints.has(fingerprint)) return;
      fingerprints.add(fingerprint);
      const body = JSON.stringify(wire);
      postKeepalive(CLIENT_ERROR_PATH, body);
      rememberReport(body);
    } catch {
      // A report that cannot be built is dropped.
    } finally {
      reporting = false;
    }
  }

  /**
   * The `error` listener.
   *
   * @param event - The window's error event.
   */
  function onError(event: ErrorEvent): void {
    if (event.error === null || event.error === undefined) return;
    if (event.filename && !isSameOrigin(event.filename, origin)) return;
    if (leavingTimer !== undefined) return;
    report('error', event.error, page.route.id);
  }

  /**
   * The `unhandledrejection` listener.
   *
   * @param event - The window's rejection event.
   */
  function onRejection(event: PromiseRejectionEvent): void {
    if (leavingTimer !== undefined) return;
    report('rejection', event.reason, page.route.id);
  }

  /**
   * The `beforeunload` listener: what the window raises for {@link LEAVING_WINDOW_MS} from now is dropped.
   */
  function onBeforeUnload(): void {
    clearTimeout(leavingTimer);
    leavingTimer = setTimeout(() => {
      leavingTimer = undefined;
    }, LEAVING_WINDOW_MS);
  }

  return {
    install() {
      if (installed) return;
      installed = true;
      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);
      window.addEventListener('beforeunload', onBeforeUnload);
    },
    uninstall() {
      installed = false;
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('beforeunload', onBeforeUnload);
      clearTimeout(leavingTimer);
      leavingTimer = undefined;
    },
    reportNavigationError(error, routeId, status) {
      report('navigation', error, routeId, status);
    },
    reportCaughtError(error, kind) {
      report(kind, error, page.route.id);
    }
  };
}

/** The page's reporter, created when it is first installed. */
let pageReporter: ClientErrorReporter | undefined;

/**
 * Install the page's reporter: attach the `error` and `unhandledrejection` listeners once.
 */
export function installClientErrorReporter(): void {
  pageReporter ??= createClientErrorReporter();
  pageReporter.install();
}

/**
 * Report an unexpected navigation or render error through the page's reporter.
 *
 * @param error - The error.
 * @param routeId - The route id of the navigation's target.
 * @param status - The status of the error page, 500 to 599.
 */
export function reportNavigationError(error: unknown, routeId: string | null, status: number): void {
  pageReporter ??= createClientErrorReporter();
  pageReporter.reportNavigationError(error, routeId, status);
}

/**
 * Report an error the app caught and handled through the page's reporter, with the same scrubbing, deduplication and per-page cap as an unhandled one. An aborted request is dropped.
 *
 * @param error - The error.
 * @param kind - Whether it was thrown (`error`) or a promise rejected with it (`rejection`, the default).
 */
export function reportCaughtError(error: unknown, kind: 'error' | 'rejection' = 'rejection'): void {
  pageReporter ??= createClientErrorReporter();
  pageReporter.reportCaughtError(error, kind);
}

/** The error names of the `MediaError` codes. Each matches the scrubber's error type pattern. */
const MEDIA_ERROR_NAMES: Readonly<Record<number, string>> = Object.freeze({
  1: 'MediaErrAborted',
  2: 'MediaErrNetwork',
  3: 'MediaErrDecode',
  4: 'MediaErrSrcNotSupported'
});

/** The name for a media element that failed with no `MediaError`, as when every `<source>` failed. */
const MEDIA_ERROR_NO_SOURCE = 'MediaErrNoSource';

/** The name for a `MediaError` with an unknown or missing code. */
const MEDIA_ERROR_UNKNOWN = 'MediaErrUnknown';

/**
 * Turn a media element's `MediaError` into an error that can be reported: named after its code, with no message, because a media error's message can carry the media URL and its query.
 *
 * @param mediaError - The element's `error`, or `null` or `undefined` when it has none.
 * @returns An `Error` with an empty message whose `name` is `MediaErrAborted`, `MediaErrNetwork`, `MediaErrDecode` or `MediaErrSrcNotSupported` by code, `MediaErrNoSource` for no media error and `MediaErrUnknown` for any other code.
 */
export function toReportableMediaError(mediaError: { code?: number } | null | undefined): Error {
  const name =
    mediaError === null || mediaError === undefined
      ? MEDIA_ERROR_NO_SOURCE
      : ((typeof mediaError.code === 'number' ? MEDIA_ERROR_NAMES[mediaError.code] : undefined) ?? MEDIA_ERROR_UNKNOWN);
  return Object.assign(new Error(), { name });
}

/**
 * Reduce an error or a rejection reason to the wire report, within the browser's size cap.
 *
 * @param kind - What raised it.
 * @param value - The error or rejection reason.
 * @param routeId - The route id to report.
 * @param origin - The page's origin; only frames of it are kept.
 * @param forward - Whether the server may forward the report to the analytics provider.
 * @param status - The status of a navigation error.
 */
function buildWireReport(
  kind: ClientErrorKind,
  value: unknown,
  routeId: string | null,
  origin: string,
  forward: boolean,
  status?: number
): WireReport {
  const isError = typeof value === 'object' && value !== null && typeof errorName(value) === 'string';
  const type = isError ? safeErrorType(errorName(value)) : NON_ERROR_TYPE;
  const rawMessage = isError ? (value as { message?: unknown }).message : undefined;
  const message = isError ? keptMessage(type, rawMessage) : undefined;
  const frames = isError
    ? safeFrames(parseFrames((value as { stack?: unknown }).stack, rawMessage, origin))
    : new Array<string>();
  const wire: WireReport = {
    kind,
    routeId: safeRouteId(routeId),
    build: safeBuild(version) ?? '',
    ...(kind === 'navigation' && status !== undefined && status >= 500 && status <= 599 ? { status } : {}),
    error: { type, ...(message === undefined ? {} : { message }), frames },
    forward,
    ...(forward ? { usage: readUsage?.() } : {})
  };
  while (byteSize(wire) > MAX_CLIENT_ERROR_REPORT_BYTES && wire.error.frames.length > 0) wire.error.frames.pop();
  if (byteSize(wire) > MAX_CLIENT_ERROR_REPORT_BYTES) delete wire.error.message;
  return wire;
}

/**
 * Parse a stack into `function path:line:column` frames of the page's origin.
 *
 * V8 begins a stack with the error's name and message, and a message of several lines puts its lines before the frames, where one could look like a frame. So when the message occurs in the stack, only the text after it is parsed.
 *
 * @param stack - The error's stack, of any type.
 * @param message - The error's message, of any type.
 * @param origin - The page's origin.
 */
function parseFrames(stack: unknown, message: unknown, origin: string): Array<string> {
  if (typeof stack !== 'string') return [];
  let text = stack;
  if (typeof message === 'string' && message !== '') {
    const at = stack.indexOf(message);
    if (at >= 0) text = stack.slice(at + message.length);
  }
  const frames = new Array<string>();
  for (const line of text.split('\n')) {
    const match = CHROME_FRAME.exec(line) ?? FIREFOX_FRAME.exec(line);
    if (match === null) continue;
    const [, name = '', url, lineNumber, column] = match;
    const path = sameOriginPath(url, origin);
    if (path !== undefined) frames.push(`${name} ${path}:${lineNumber}:${column}`);
  }
  return frames;
}

/**
 * The path of a script URL of the page's origin, without its query or fragment.
 *
 * @param url - A script URL from a stack or an error event.
 * @param origin - The page's origin.
 * @returns The path, or `undefined` for another origin or a value that is not a URL.
 */
function sameOriginPath(url: string, origin: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.origin === origin ? parsed.pathname : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether a script URL is of the page's origin.
 *
 * @param url - The script URL.
 * @param origin - The page's origin.
 */
function isSameOrigin(url: string, origin: string): boolean {
  return sameOriginPath(url, origin) !== undefined;
}

/**
 * The size in bytes of a report's JSON.
 *
 * @param wire - The report.
 */
function byteSize(wire: WireReport): number {
  return new TextEncoder().encode(JSON.stringify(wire)).byteLength;
}
