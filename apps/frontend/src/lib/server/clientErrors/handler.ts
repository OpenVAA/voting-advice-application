/**
 * The client error handler: the one place a browser's error report is judged and turned into a log line.
 *
 * It is a function over the request and its dependencies rather than a route, so that what it reads, what it keeps and what it writes can be tested with no server.
 *
 * ## What it reads
 *
 * Five request headers by name, `sec-fetch-site`, `origin`, `content-type`, `content-length` and `sec-gpc`, and the body; `sec-gpc` is read only to decide the forward. No other header is read and no client address or cookie is taken, so the visitor's address, software and session never reach the line.
 *
 * ## What it keeps
 *
 * Only the fields the closed vocabulary admits, each scrubbed again here whatever the browser did: the kind, the route id when it is a page route of the apps, the app it belongs to, a navigation status, the browser's build id, the error's type, its message only for an engine error class and redacted, and at most five path-only stack frames. The server adds its own build id and the receive time.
 *
 * ## Where it goes
 *
 * The line is always written. The record it was written from is then handed to the optional `forward`, only when the request carries no `Sec-GPC`; the drop-count line is never forwarded.
 *
 * ## When it answers
 *
 * After the line is written. A report the bucket refuses is answered 429 and only counted; the count is written as its own line before the next accepted report.
 */
import { log } from '@openvaa/app-shared';
import { appOfRoute } from '#lib/analytics/appOfRoute.ts';
import {
  CLIENT_ERROR_DROPPED_LOG_MESSAGE,
  CLIENT_ERROR_LOG_MESSAGE,
  MAX_CLIENT_ERROR_BODY_BYTES
} from '#lib/clientErrors/clientErrorReport.ts';
import { parseWireReport } from '#lib/clientErrors/scrub.ts';
import { readCappedBody } from '#lib/server/http/readCappedBody.ts';
import { isJsonRequest, isSameOriginRequest } from '#lib/server/http/sameOriginJson.ts';
import type { LogRecord } from '@openvaa/app-shared';
import type { ScrubbedReport } from '#lib/clientErrors/scrub.ts';
import type { TokenBucket } from './rateLimit';

/** What the route hands the handler. */
export type ClientErrorInput = {
  /** The incoming request. */
  request: Request;
  /** The server's own origin, against which the request's origin is checked. */
  origin: string;
};

/** What the handler may use from its surroundings. */
export type ClientErrorDeps = {
  /** The rate limit every accepted report passes. */
  limiter: TokenBucket;
  /** Writes one line, given with its trailing newline. */
  write: (line: string) => void;
  /** The server's own build id. */
  build: string;
  /** The handler's clock in epoch milliseconds; `Date.now` by default. */
  now?: () => number;
  /** Receives the record of each accepted report whose request carries no `Sec-GPC`, after its line is written. */
  forward?: (record: LogRecord) => void;
};

/** The statuses the handler answers with: 204 written, 400 not a report, 403 not same-origin, 413 too large, 415 not JSON, 429 over the rate limit. */
export type ClientErrorStatus = 204 | 400 | 403 | 413 | 415 | 429;

/**
 * Judge one client error report and write it as one JSON line.
 *
 * The steps run in order and each returns as soon as it decides: same origin, media type, size, the body, the vocabulary, the rate limit, the line.
 *
 * @param input - The request and the server's own origin.
 * @param deps - The limiter, the writer, the server's build id and an optional clock.
 * @returns The status to answer with. It never throws for anything a client sends.
 */
export async function handleClientError(
  { request, origin }: ClientErrorInput,
  { limiter, write, build, now = Date.now, forward }: ClientErrorDeps
): Promise<ClientErrorStatus> {
  const { headers } = request;
  if (!isSameOriginRequest(headers, origin)) return 403;
  if (!isJsonRequest(headers)) return 415;
  const declaredLength = headers.get('content-length');
  if (declaredLength !== null && Number(declaredLength) > MAX_CLIENT_ERROR_BODY_BYTES) return 413;

  const body = await readCappedBody(request, MAX_CLIENT_ERROR_BODY_BYTES);
  if ('status' in body) return body.status;

  let json: unknown;
  try {
    json = JSON.parse(body.text);
  } catch {
    return 400;
  }
  const parsed = parseWireReport(json);
  if (!parsed.ok) return 400;

  if (!limiter.take()) return 429;

  const time = now();
  const lines = new Array<LogRecord>();
  const dropped = limiter.takeDropped();
  if (dropped > 0) lines.push(droppedRecord(dropped, time));
  const record = reportRecord(parsed.report, build, time);
  lines.push(record);

  let failed = 0;
  for (const record of lines) {
    try {
      write(`${JSON.stringify(record)}\n`);
    } catch {
      failed += 1;
    }
  }
  // The count only: the caught error may quote the line it could not write.
  if (failed > 0) log.warn('Client error handler could not write lines', { failed });

  if (forward !== undefined && headers.get('sec-gpc') === null) {
    try {
      forward(record);
    } catch {
      // A failed forward is not logged: its error may quote the record.
    }
  }
  return 204;
}

/**
 * The line a scrubbed report becomes.
 *
 * @param report - A report that passed the vocabulary.
 * @param build - The server's own build id.
 * @param time - The receive time.
 */
function reportRecord(
  { kind, routeId, build: clientBuild, status, error }: ScrubbedReport,
  build: string,
  time: number
): LogRecord {
  const err: NonNullable<LogRecord['err']> = { type: error.type, message: error.message ?? '' };
  if (error.frames.length > 0) err.stack = error.frames.join('\n');
  return {
    level: 50,
    severityText: 'ERROR',
    time,
    msg: CLIENT_ERROR_LOG_MESSAGE,
    err,
    attributes: {
      kind,
      app: routeId === null ? null : (appOfRoute(routeId) ?? null),
      routeId,
      ...(status === undefined ? {} : { status }),
      build,
      clientBuild
    }
  };
}

/**
 * The line that counts the reports the rate limit refused.
 *
 * @param dropped - How many were refused since the last such line.
 * @param time - The receive time of the report that follows it.
 */
function droppedRecord(dropped: number, time: number): LogRecord {
  return { level: 40, severityText: 'WARN', time, msg: CLIENT_ERROR_DROPPED_LOG_MESSAGE, attributes: { dropped } };
}
